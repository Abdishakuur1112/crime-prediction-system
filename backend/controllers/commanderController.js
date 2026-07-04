const { pool } = require('../config/database');
const path = require('path');
const bcrypt = require('bcryptjs');
const { logActivity } = require('../middleware/activityLogger');
const { getUploadedFiles } = require('../middleware/uploadHandler');
const { saveEvidence } = require('./civilianController');

// ===========================================================
// Helpers
// ===========================================================
function getDeadlineMinutes(severity) {
  const map = { P1: 5, P2: 10, P3: 20, P4: 30 };
  return map[severity] || 30;
}

// Log audit trail entry — silent on failure
async function logCaseHistory({ crime_report_id, actor, action_type, from_status, to_status, comment, metadata }) {
  try {
    await pool.query(
      `INSERT INTO case_history (
        crime_report_id, actor_user_id, actor_full_name, actor_role,
        action_type, from_status, to_status, comment, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crime_report_id,
        actor?.id || null,
        actor?.full_name || null,
        actor?.role || null,
        action_type,
        from_status || null,
        to_status || null,
        comment || null,
        metadata ? JSON.stringify(metadata) : null,
      ]
    );
  } catch (err) {
    console.warn('[case_history] log failed:', err.message);
  }
}

// ===========================================================
// GET /api/commander/available-commanders/:districtId
// ===========================================================
exports.getAvailableCommanders = async (req, res) => {
  try {
    const { districtId } = req.params;
    const [commanders] = await pool.query(
      `SELECT u.id, u.full_name, u.service_id, u.rank, u.is_available,
        (SELECT COUNT(*) FROM commander_assignments ca 
         WHERE ca.commander_id = u.id 
         AND ca.status IN ('dispatched', 'acknowledged', 'in_progress')) as active_assignments
      FROM users u
      WHERE u.role = 'commander' AND u.is_active = TRUE AND u.district_id = ?
        AND NOT EXISTS (
          SELECT 1 FROM commander_assignments ca
          WHERE ca.commander_id = u.id
            AND ca.status IN ('dispatched', 'acknowledged', 'in_progress')
        )
      ORDER BY u.is_available DESC, u.full_name`,
      [districtId]
    );
    res.json({ success: true, commanders });
  } catch (err) {
    console.error('getAvailableCommanders error:', err);
    res.status(500).json({ success: false, message: 'Failed to load commanders.' });
  }
};

// ===========================================================
// POST /api/commander/dispatch
// Officer dispatches a report to a commander
// ===========================================================
exports.dispatchToCommander = async (req, res) => {
  try {
    const { crime_report_id, commander_id, notes, is_reassignment, previous_assignment_id, severity } = req.body;

    if (!crime_report_id || !commander_id) {
      return res.status(400).json({ success: false, message: 'crime_report_id and commander_id are required.' });
    }

    const [reports] = await pool.query(
      `SELECT id, severity, status, district_id, report_code FROM crime_reports WHERE id = ?`,
      [crime_report_id]
    );
    if (reports.length === 0) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }
    const report = reports[0];

    const [commanders] = await pool.query(
      `SELECT id, full_name, district_id, is_available FROM users 
       WHERE id = ? AND role = 'commander' AND is_active = TRUE`,
      [commander_id]
    );
    if (commanders.length === 0) {
      return res.status(404).json({ success: false, message: 'Commander not found.' });
    }
    const commander = commanders[0];

    if (commander.district_id !== report.district_id) {
      return res.status(400).json({ success: false, message: 'Commander is not in the same district.' });
    }

    if (!commander.is_available && !is_reassignment) {
      return res.status(400).json({ success: false, message: 'Commander is off duty.' });
    }

    // One active case per commander: refuse if they already hold one that is
    // not yet completed (applies to dispatch and reassignment alike).
    const [activeRows] = await pool.query(
      `SELECT COUNT(*) AS cnt FROM commander_assignments
       WHERE commander_id = ? AND status IN ('dispatched', 'acknowledged', 'in_progress')`,
      [commander_id]
    );
    if (activeRows[0].cnt > 0) {
      return res.status(400).json({
        success: false,
        message: `${commander.full_name} already has an active case. Wait until it is resolved.`,
      });
    }

    // Officer assesses severity at dispatch time (civilians no longer set it).
    // Accept the officer-provided P-level; fall back to the report's current one.
    const VALID_P = ['P1', 'P2', 'P3', 'P4'];
    const effectiveSeverity = VALID_P.includes(severity) ? severity : report.severity;
    if (effectiveSeverity !== report.severity) {
      await pool.query(
        `UPDATE crime_reports SET severity = ? WHERE id = ?`,
        [effectiveSeverity, crime_report_id]
      );
    }

    const deadlineMinutes = getDeadlineMinutes(effectiveSeverity);

    const [insertResult] = await pool.query(
      `INSERT INTO commander_assignments (
        crime_report_id, commander_id, dispatched_by_officer_id,
        dispatch_notes, severity_at_dispatch, response_deadline_minutes,
        is_reassignment, previous_assignment_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crime_report_id, commander_id, req.user.id,
        notes || null, effectiveSeverity, deadlineMinutes,
        is_reassignment || false, previous_assignment_id || null,
      ]
    );

    await pool.query(
      `UPDATE crime_reports SET status = 'dispatched' WHERE id = ?`,
      [crime_report_id]
    );

    // Keep the civilian-facing severity label in sync with the officer's
    // assessment (no-op if this report has no linked civilian report).
    const P_TO_HUMAN = { P1: 'CRITICAL', P2: 'HIGH', P3: 'MEDIUM', P4: 'LOW' };
    await pool.query(
      `UPDATE civilian_reports SET severity = ?, status = 'dispatched' WHERE crime_report_id = ?`,
      [P_TO_HUMAN[effectiveSeverity] || 'MEDIUM', crime_report_id]
    );

    // v68: notify the civilian their case was dispatched to a commander
    try {
      const [cl] = await pool.query(
        `SELECT id FROM civilian_reports WHERE crime_report_id = ?`,
        [crime_report_id]
      );
      for (const link of cl) {
        await pool.query(
          `INSERT INTO civilian_messages (civilian_report_id, sender_type, sender_user_id, sender_name, message)
           VALUES (?, 'police', ?, ?, ?)`,
          [link.id, req.user.id, req.user.full_name,
            'Kiiskaaga waxaa loo diray taliye (commander) si baaritaan loogu sameeyo.']
        );
      }
    } catch (e) { console.warn('[dispatch] civilian notify failed:', e.message); }

    // On reassignment, retire the prior assignment so it stops appearing as the
    // active record (avoids duplicate rows in the officer cases list).
    if (is_reassignment && previous_assignment_id) {
      await pool.query(
        `UPDATE commander_assignments SET status = 'reassigned' WHERE id = ?`,
        [previous_assignment_id]
      );
    }

    await logCaseHistory({
      crime_report_id,
      actor: req.user,
      action_type: is_reassignment ? 'reassigned_to_commander' : 'dispatched',
      from_status: report.status,
      to_status: 'dispatched',
      comment: notes || null,
      metadata: { commander_id, commander_name: commander.full_name, deadline_minutes: deadlineMinutes },
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('commander_assignment', {
        assignment_id: insertResult.insertId,
        commander_id,
        crime_report_id,
        severity: effectiveSeverity,
        deadline_minutes: deadlineMinutes,
        message: `🚨 New assignment! Respond within ${deadlineMinutes} minutes.`,
        dispatched_by: req.user.full_name,
        is_reassignment: is_reassignment || false,
      });
    }

    res.status(201).json({
      success: true,
      message: `Dispatched to ${commander.full_name}. Deadline: ${deadlineMinutes} minutes.`,
      assignment_id: insertResult.insertId,
      deadline_minutes: deadlineMinutes,
    });

    await logActivity({
      req, actionType: is_reassignment ? 'report_reassigned' : 'report_dispatched', status: 'success',
      description: `${is_reassignment ? 'Reassigned' : 'Dispatched'} report ${report.report_code || '#' + crime_report_id} to commander ${commander.full_name}`,
      targetType: 'crime_report', targetId: crime_report_id, targetLabel: report.report_code || `#${crime_report_id}`,
      details: { commander_id, commander_name: commander.full_name, deadline_minutes: deadlineMinutes },
    });
  } catch (err) {
    console.error('dispatchToCommander error:', err);
    res.status(500).json({ success: false, message: 'Failed to dispatch: ' + err.message });
  }
};

// ===========================================================
// GET /api/commander/my-assignments
// ===========================================================
exports.getMyAssignments = async (req, res) => {
  try {
    if (req.user.role !== 'commander') {
      return res.status(403).json({ success: false, message: 'Commander role required.' });
    }

    const [assignments] = await pool.query(
      `SELECT 
        ca.id, ca.crime_report_id, ca.status, ca.severity_at_dispatch,
        ca.response_deadline_minutes, ca.dispatched_at, ca.acknowledged_at,
        ca.completed_at, ca.dispatch_notes, ca.completion_notes,
        ca.is_reassignment,
        cr.report_code, cr.crime_type_text, cr.description, cr.latitude, cr.longitude,
        cr.sector, cr.status as report_status,
        d.name as district_name,
        officer.full_name as dispatched_by_name
      FROM commander_assignments ca
      JOIN crime_reports cr ON ca.crime_report_id = cr.id
      LEFT JOIN districts d ON cr.district_id = d.id
      LEFT JOIN users officer ON ca.dispatched_by_officer_id = officer.id
      WHERE ca.commander_id = ?
      ORDER BY 
        FIELD(ca.status, 'dispatched', 'acknowledged', 'in_progress', 'completed', 'timed_out', 'reassigned'),
        ca.dispatched_at DESC
      LIMIT 50`,
      [req.user.id]
    );

    res.json({ success: true, assignments });
  } catch (err) {
    console.error('getMyAssignments error:', err);
    res.status(500).json({ success: false, message: 'Failed to load assignments.' });
  }
};

// ===========================================================
// POST /api/commander/assignments/:id/acknowledge
// Commander "Start Investigation" — moves to under_investigation
// ===========================================================
exports.acknowledgeAssignment = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query(
      `SELECT * FROM commander_assignments WHERE id = ? AND commander_id = ?`,
      [id, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Assignment not found.' });
    }

    if (rows[0].status !== 'dispatched') {
      return res.status(400).json({ success: false, message: `Already ${rows[0].status}.` });
    }

    await pool.query(
      `UPDATE commander_assignments SET status = 'in_progress', acknowledged_at = NOW() WHERE id = ?`,
      [id]
    );

    // ⭐ Set crime_report status to 'in_progress' (Under Investigation)
    await pool.query(
      `UPDATE crime_reports SET status = 'in_progress' WHERE id = ?`,
      [rows[0].crime_report_id]
    );

    // v68: sync civilian-facing status → investigating
    await pool.query(
      `UPDATE civilian_reports SET status = 'investigating' WHERE crime_report_id = ?`,
      [rows[0].crime_report_id]
    );

    await logCaseHistory({
      crime_report_id: rows[0].crime_report_id,
      actor: req.user,
      action_type: 'investigation_started',
      from_status: 'dispatched',
      to_status: 'in_progress',
      comment: 'Commander started investigation',
    });

    await logActivity({
      req, actionType: 'investigation_started', status: 'success',
      description: `Commander ${req.user.full_name} started investigation on report #${rows[0].crime_report_id}`,
      targetType: 'crime_report', targetId: rows[0].crime_report_id, targetLabel: `#${rows[0].crime_report_id}`,
    });

    // Notify officer
    const io = req.app.get('io');
    if (io) {
      io.emit('investigation_started', {
        crime_report_id: rows[0].crime_report_id,
        commander_name: req.user.full_name,
        officer_id: rows[0].dispatched_by_officer_id,
        message: `Commander ${req.user.full_name} started investigation.`,
      });
    }

    res.json({ success: true, message: 'Investigation started. Status: Under Investigation.' });
  } catch (err) {
    console.error('acknowledgeAssignment error:', err);
    res.status(500).json({ success: false, message: 'Failed to start.' });
  }
};

// ===========================================================
// POST /api/commander/assignments/:id/complete
// Commander resolves → triggers civilian notification automatically
// ===========================================================
exports.completeAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { completion_notes } = req.body;

    const [rows] = await pool.query(
      `SELECT * FROM commander_assignments WHERE id = ? AND commander_id = ?`,
      [id, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Assignment not found.' });
    }

    const assignment = rows[0];
    if (!['acknowledged', 'in_progress'].includes(assignment.status)) {
      return res.status(400).json({ success: false, message: `Cannot complete — status is ${assignment.status}.` });
    }

    await pool.query(
      `UPDATE commander_assignments SET status = 'completed', completed_at = NOW(), completion_notes = ? WHERE id = ?`,
      [completion_notes || null, id]
    );

    // ⭐ Submit for officer review (officer closes the case after reviewing)
    await pool.query(
      `UPDATE crime_reports 
       SET status = 'pending_review', resolution_notes = ?
       WHERE id = ?`,
      [completion_notes || 'Report submitted by commander', assignment.crime_report_id]
    );

    await logCaseHistory({
      crime_report_id: assignment.crime_report_id,
      actor: req.user,
      action_type: 'report_submitted',
      from_status: 'in_progress',
      to_status: 'pending_review',
      comment: completion_notes,
    });

    await logActivity({
      req, actionType: 'case_report_submitted', status: 'success',
      description: `Commander ${req.user.full_name} submitted investigation report for #${assignment.crime_report_id} (awaiting officer review)`,
      targetType: 'crime_report', targetId: assignment.crime_report_id, targetLabel: `#${assignment.crime_report_id}`,
      details: { completion_notes: completion_notes || null },
    });

    // Alert + live notification to the dispatching officer (NOT the civilian yet)
    const officerId = assignment.dispatched_by_officer_id;
    if (officerId) {
      await pool.query(
        `INSERT INTO alerts (recipient_user_id, crime_report_id, message, alert_type, category, is_sent, sent_at)
         VALUES (?, ?, ?, 'socket', 'pending_review', TRUE, NOW())`,
        [officerId, assignment.crime_report_id,
         `${req.user.full_name} submitted the investigation report for case #${assignment.crime_report_id}. Review and close the case.`]
      );
    }

    const io = req.app.get('io');
    if (io && officerId) {
      io.to(`user_${officerId}`).emit('commander_report_submitted', {
        assignment_id: id,
        crime_report_id: assignment.crime_report_id,
        officer_id: officerId,
        commander_name: req.user.full_name,
        message: `${req.user.full_name} submitted the investigation report. Review and close the case.`,
      });
    }

    res.json({
      success: true,
      message: 'Report submitted to the officer for review.',
    });
  } catch (err) {
    console.error('completeAssignment error:', err);
    res.status(500).json({ success: false, message: 'Failed to complete.' });
  }
};

// ===========================================================
// POST /api/commander/toggle-availability
// ===========================================================
exports.toggleAvailability = async (req, res) => {
  try {
    if (req.user.role !== 'commander') {
      return res.status(403).json({ success: false, message: 'Commander role required.' });
    }
    const { is_available } = req.body;
    await pool.query(`UPDATE users SET is_available = ? WHERE id = ?`, [is_available ? 1 : 0, req.user.id]);
    res.json({
      success: true,
      is_available: !!is_available,
      message: is_available ? 'You are now ON DUTY.' : 'You are now OFF DUTY.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to update.' });
  }
};

// ===========================================================
// GET /api/commander/performance
// ===========================================================
exports.getMyPerformance = async (req, res) => {
  try {
    if (req.user.role !== 'commander') {
      return res.status(403).json({ success: false, message: 'Commander role required.' });
    }
    const [stats] = await pool.query(
      `SELECT 
        COUNT(*) as total_assignments,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN status IN ('dispatched','acknowledged','in_progress') THEN 1 ELSE 0 END) as active,
        SUM(CASE WHEN status = 'timed_out' THEN 1 ELSE 0 END) as timed_out,
        AVG(CASE WHEN acknowledged_at IS NOT NULL 
            THEN TIMESTAMPDIFF(SECOND, dispatched_at, acknowledged_at) 
            ELSE NULL END) as avg_ack_seconds
      FROM commander_assignments WHERE commander_id = ?`,
      [req.user.id]
    );
    res.json({ success: true, performance: stats[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load performance.' });
  }
};

// ===========================================================
// GET /api/commander/officer-cases
// Officer views cases by status (investigating, resolved, disputed)
// Query: ?status=in_progress|resolved|disputed
// ===========================================================
exports.getOfficerCases = async (req, res) => {
  try {
    const { status } = req.query;

    let statusFilter = '';
    const params = [req.user.id];
    if (status === 'investigating') {
      statusFilter = `AND cr.status = 'in_progress'`;
    } else if (status === 'dispatched') {
      statusFilter = `AND cr.status = 'dispatched'`;
    } else if (status === 'review') {
      statusFilter = `AND cr.status = 'pending_review'`;
    } else if (status === 'referred') {
      statusFilter = `AND cr.status = 'open' AND ca.status = 'reassigned'`;
    } else if (status === 'resolved') {
      statusFilter = `AND cr.status IN ('resolved','closed')`;
    } else if (status === 'disputed') {
      statusFilter = `AND cr.status = 'disputed'`;
    }

    const [rows] = await pool.query(
      `SELECT 
        cr.id, cr.report_code, cr.crime_type_text, cr.description, cr.severity,
        cr.status, cr.occurred_at, cr.resolved_at, cr.district_id, cr.resolution_notes,
        d.name as district_name,
        ca.id as assignment_id, ca.status as assignment_status,
        ca.completion_notes, ca.commander_id, ca.dispatched_at, ca.completed_at,
        commander.full_name as commander_name,
        commander.rank as commander_rank,
        civ.id as civilian_id, civ.submission_code, civ.feedback_satisfied, civ.feedback_text,
        (SELECT ch.comment FROM case_history ch
         WHERE ch.crime_report_id = cr.id AND ch.action_type = 'referred_back'
         ORDER BY ch.id DESC LIMIT 1) AS referback_comment
      FROM crime_reports cr
      JOIN commander_assignments ca ON ca.id = (
        SELECT ca2.id FROM commander_assignments ca2
        WHERE ca2.crime_report_id = cr.id
        ORDER BY ca2.dispatched_at DESC, ca2.id DESC
        LIMIT 1
      )
      LEFT JOIN users commander ON ca.commander_id = commander.id
      LEFT JOIN districts d ON cr.district_id = d.id
      LEFT JOIN civilian_reports civ ON civ.crime_report_id = cr.id
      WHERE ca.dispatched_by_officer_id = ?
        ${statusFilter}
      ORDER BY cr.occurred_at DESC
      LIMIT 100`,
      params
    );

    res.json({ success: true, cases: rows });
  } catch (err) {
    console.error('getOfficerCases error:', err);
    res.status(500).json({ success: false, message: 'Failed to load cases.' });
  }
};

// ===========================================================
// POST /api/commander/cases/:reportId/remind
// Officer nudges the assigned commander to open/start the case
// ===========================================================
exports.remindCommander = async (req, res) => {
  try {
    const { reportId } = req.params;
    const [rows] = await pool.query(
      `SELECT ca.id AS assignment_id, ca.commander_id, ca.status AS assignment_status,
              cr.report_code, cr.district_id, cmd.full_name AS commander_name
       FROM commander_assignments ca
       JOIN crime_reports cr ON ca.crime_report_id = cr.id
       LEFT JOIN users cmd ON ca.commander_id = cmd.id
       WHERE ca.crime_report_id = ? AND ca.dispatched_by_officer_id = ?
       ORDER BY ca.dispatched_at DESC, ca.id DESC LIMIT 1`,
      [reportId, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Assignment not found.' });
    }
    const a = rows[0];
    const message = `🔔 Reminder from ${req.user.full_name}: please open and start case ${a.report_code}.`;
    const io = req.app.get('io');
    if (io && a.commander_id) {
      io.to(`user_${a.commander_id}`).emit('assignment_reminder', {
        assignment_id: a.assignment_id,
        report_code: a.report_code,
        commander_id: a.commander_id,
        message,
      });
    }
    res.json({ success: true, message: `Reminder sent to ${a.commander_name || 'commander'}.` });
  } catch (err) {
    console.error('remindCommander error:', err);
    res.status(500).json({ success: false, message: 'Failed to send reminder.' });
  }
};

// ===========================================================
// POST /api/commander/cases/:reportId/officer-close
// Officer closes a disputed case without reassigning (final decision)
// ===========================================================
exports.officerCloseCase = async (req, res) => {
  try {
    const { reportId } = req.params;
    const { comment } = req.body;
    const outcome = req.body.outcome === 'resolved' ? 'resolved' : 'closed';

    const [rows] = await pool.query(`SELECT status FROM crime_reports WHERE id = ?`, [reportId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    await pool.query(
      `UPDATE crime_reports SET status = ?, resolved_at = NOW(), resolved_by = ? WHERE id = ?`,
      [outcome, req.user.id, reportId]
    );

    await logCaseHistory({
      crime_report_id: parseInt(reportId),
      actor: req.user,
      action_type: outcome === 'resolved' ? 'officer_resolved' : 'officer_closed',
      from_status: rows[0].status,
      to_status: outcome,
      comment: comment || `Officer reviewed and ${outcome} the case`,
    });

    await logActivity({
      req, actionType: outcome === 'resolved' ? 'case_resolved' : 'case_closed', status: 'success',
      description: `${req.user.full_name} reviewed and ${outcome} case #${reportId}`,
      targetType: 'crime_report', targetId: parseInt(reportId), targetLabel: `#${reportId}`,
      details: { comment: comment || null },
    });

    // Update civilian record + feedback message
    const [civilianLink] = await pool.query(
      `SELECT id FROM civilian_reports WHERE crime_report_id = ?`,
      [reportId]
    );
    if (civilianLink.length > 0) {
      // v68: civilian status follows the officer's final decision.
      //   resolved → 'resolved'  (La xalliyay)
      //   closed   → 'officer_closed' (La wareejiyay)
      const civStatus = outcome === 'resolved' ? 'resolved' : 'officer_closed';
      await pool.query(
        `UPDATE civilian_reports
         SET status = ?, resolved_at = NOW(),
             feedback_satisfied = NULL, feedback_text = NULL, feedback_at = NULL
         WHERE id = ?`,
        [civStatus, civilianLink[0].id]
      );
      const civMsg = outcome === 'resolved'
        ? `Mahadsanid! Kiiskaaga waa la baadhay waana la xaliyay.${comment ? ` Faahfaahin: ${comment}` : ''} Fadlan na sii feedback-kaaga.`
        : `Kiiskaaga waa la baadhay, waxaana loo gudbiyay (transfer) cid sare oo baaritaan u sii wadi doonta.${comment ? ` Faahfaahin: ${comment}` : ''} Fadlan na sii feedback-kaaga.`;
      await pool.query(
        `INSERT INTO civilian_messages (civilian_report_id, sender_type, sender_user_id, sender_name, message)
         VALUES (?, 'police', ?, ?, ?)`,
        [civilianLink[0].id, req.user.id, req.user.full_name, civMsg]
      );
    }

    res.json({ success: true, message: 'Case closed.' });
  } catch (err) {
    console.error('officerCloseCase error:', err);
    res.status(500).json({ success: false, message: 'Failed to close.' });
  }
};

// ===========================================================
// POST /api/commander/cases/:reportId/request-evidence  (v70)
// Officer review: cadeymihii ku filnayn → kiis dib ugu celi commander-ka
// si uu cadeyn dheeraad u soo daro (kama dambays MA aha).
// ===========================================================
exports.officerRequestMoreEvidence = async (req, res) => {
  try {
    const { reportId } = req.params;
    const { reason } = req.body;

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'Fadlan sharrax cadeynta dheeraadka ah ee loo baahan yahay.' });
    }

    const [rows] = await pool.query(`SELECT status FROM crime_reports WHERE id = ?`, [reportId]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    // Send the case back to the commander: crime_report → in_progress,
    // and reopen the related assignment so the commander can act again.
    await pool.query(
      `UPDATE crime_reports SET status = 'in_progress' WHERE id = ?`,
      [reportId]
    );
    await pool.query(
      `UPDATE commander_assignments
       SET status = 'in_progress'
       WHERE crime_report_id = ?
         AND status IN ('completed', 'acknowledged', 'in_progress', 'dispatched')`,
      [reportId]
    );

    await logCaseHistory({
      crime_report_id: parseInt(reportId),
      actor: req.user,
      action_type: 'more_evidence_requested',
      from_status: rows[0].status,
      to_status: 'in_progress',
      comment: `Officer requested more evidence: ${reason}`,
    });

    await logActivity({
      req, actionType: 'more_evidence_requested', status: 'success',
      description: `${req.user.full_name} requested more evidence on case #${reportId}`,
      targetType: 'crime_report', targetId: parseInt(reportId), targetLabel: `#${reportId}`,
      details: { reason },
    });

    // Notify the commander(s) assigned to this case (best-effort)
    try {
      const [assignedCommanders] = await pool.query(
        `SELECT DISTINCT commander_id FROM commander_assignments WHERE crime_report_id = ?`,
        [reportId]
      );
      for (const c of assignedCommanders) {
        await pool.query(
          `INSERT INTO alerts (recipient_user_id, crime_report_id, message, alert_type, category, is_sent, sent_at)
           VALUES (?, ?, ?, 'socket', 'pending_review', TRUE, NOW())`,
          [
            c.commander_id,
            parseInt(reportId),
            `Sarkaalku wuxuu ka codsaday cadeyn dheeraad ah kiiska #${reportId}: ${reason}`,
          ]
        );
      }
    } catch (e) {
      console.warn('[request-evidence] commander notify failed:', e.message);
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('case_evidence_requested', { crime_report_id: parseInt(reportId), officer: req.user.full_name });
    }

    res.json({ success: true, message: 'Codsiga cadeynta dheeraadka ah waa la diray. Kiiska wuxuu ku noqday baaritaan.' });
  } catch (err) {
    console.error('officerRequestMoreEvidence error:', err);
    res.status(500).json({ success: false, message: 'Failed to request more evidence.' });
  }
};

// ===========================================================
// POST /api/commander/cases/:reportId/evidence
// Commander uploads field evidence (photos/video/audio/docs)
// ===========================================================
exports.addCaseEvidence = async (req, res) => {
  try {
    const { reportId } = req.params;

    // Commander must hold the active assignment for this case
    const [rows] = await pool.query(
      `SELECT ca.*, cr.report_code FROM commander_assignments ca
       JOIN crime_reports cr ON cr.id = ca.crime_report_id
       WHERE ca.crime_report_id = ? AND ca.commander_id = ?
         AND ca.status IN ('dispatched','acknowledged','in_progress')
       ORDER BY ca.id DESC LIMIT 1`,
      [reportId, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(403).json({ success: false, message: 'No active assignment for this case.' });
    }
    const assignment = rows[0];

    const files = getUploadedFiles(req);
    if (files.length === 0) {
      return res.status(400).json({ success: false, message: 'No files uploaded.' });
    }

    await saveEvidence({
      files,
      crimeReportId: parseInt(reportId),
      uploadedByUserId: req.user.id,
    });

    await logCaseHistory({
      crime_report_id: parseInt(reportId),
      actor: req.user,
      action_type: 'evidence_added',
      from_status: null,
      to_status: null,
      comment: `Commander added ${files.length} evidence file(s)`,
    });

    await logActivity({
      req, actionType: 'evidence_added', status: 'success',
      description: `Commander ${req.user.full_name} added ${files.length} evidence file(s) to case ${assignment.report_code || '#' + reportId}`,
      targetType: 'crime_report', targetId: parseInt(reportId), targetLabel: assignment.report_code || `#${reportId}`,
      details: { count: files.length },
    });

    // Notify the dispatching officer
    const officerId = assignment.dispatched_by_officer_id;
    const io = req.app.get('io');
    if (io && officerId) {
      io.to(`user_${officerId}`).emit('case_evidence_added', {
        crime_report_id: parseInt(reportId),
        officer_id: officerId,
        commander_name: req.user.full_name,
        count: files.length,
        message: `${req.user.full_name} added ${files.length} evidence file(s) to case ${assignment.report_code || '#' + reportId}.`,
      });
    }

    res.json({ success: true, message: `${files.length} evidence file(s) uploaded.` });
  } catch (err) {
    console.error('addCaseEvidence error:', err);
    res.status(500).json({ success: false, message: 'Failed to upload evidence.' });
  }
};

// ===========================================================
// DELETE /api/commander/cases/:reportId/evidence/:evidenceId
// Commander removes a previously uploaded evidence file
// ===========================================================
exports.deleteCaseEvidence = async (req, res) => {
  try {
    const { reportId, evidenceId } = req.params;

    // Commander must hold the active assignment for this case
    const [rows] = await pool.query(
      `SELECT ca.id FROM commander_assignments ca
       WHERE ca.crime_report_id = ? AND ca.commander_id = ?
         AND ca.status IN ('dispatched','acknowledged','in_progress')
       ORDER BY ca.id DESC LIMIT 1`,
      [reportId, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(403).json({ success: false, message: 'No active assignment for this case.' });
    }

    const [evRows] = await pool.query(
      `SELECT id, file_path FROM report_evidence WHERE id = ? AND crime_report_id = ?`,
      [evidenceId, reportId]
    );
    if (evRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Evidence not found for this case.' });
    }

    await pool.query(`DELETE FROM report_evidence WHERE id = ?`, [evidenceId]);

    // Remove the file from disk (best-effort)
    try {
      const fs = require('fs');
      const filePath = path.join(__dirname, '..', evRows[0].file_path.replace(/^\//, ''));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch (_) {}

    await logCaseHistory({
      crime_report_id: parseInt(reportId),
      actor: req.user,
      action_type: 'evidence_removed',
      from_status: null,
      to_status: null,
      comment: 'Commander removed an evidence file',
    });

    res.json({ success: true, message: 'Evidence removed.' });
  } catch (err) {
    console.error('deleteCaseEvidence error:', err);
    res.status(500).json({ success: false, message: 'Failed to remove evidence.' });
  }
};

// ===========================================================
// GET /api/commander/case-history/:reportId
// Audit trail for a specific case
// ===========================================================
exports.getCaseHistory = async (req, res) => {
  try {
    const { reportId } = req.params;
    const [history] = await pool.query(
      `SELECT id, actor_user_id, actor_full_name, actor_role,
              action_type, from_status, to_status, comment, metadata, created_at
       FROM case_history WHERE crime_report_id = ?
       ORDER BY created_at ASC`,
      [reportId]
    );

    const enriched = history.map(h => ({
      ...h,
      metadata: typeof h.metadata === 'string' ? safeJsonParse(h.metadata) : h.metadata,
    }));

    res.json({ success: true, history: enriched });
  } catch (err) {
    console.error('getCaseHistory error:', err);
    res.status(500).json({ success: false, message: 'Failed to load history.' });
  }
};

function safeJsonParse(s) {
  try { return JSON.parse(s); } catch { return null; }
}

// ===========================================================
// GET /api/commander/leaderboard (admin/super_admin)
// ===========================================================
exports.getLeaderboard = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.full_name, u.service_id, u.rank,
        d.name as district_name, u.is_available,
        COUNT(ca.id) as total_assignments,
        SUM(CASE WHEN ca.status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN ca.status = 'timed_out' THEN 1 ELSE 0 END) as timed_out,
        AVG(CASE WHEN ca.acknowledged_at IS NOT NULL 
            THEN TIMESTAMPDIFF(SECOND, ca.dispatched_at, ca.acknowledged_at) 
            ELSE NULL END) as avg_ack_seconds
      FROM users u
      LEFT JOIN districts d ON u.district_id = d.id
      LEFT JOIN commander_assignments ca ON ca.commander_id = u.id
      WHERE u.role = 'commander' AND u.is_active = TRUE
      GROUP BY u.id
      ORDER BY completed DESC, avg_ack_seconds ASC`
    );
    res.json({ success: true, leaderboard: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load leaderboard.' });
  }
};

// ===========================================================
// OFFICER — Manage commanders in the officer's own district
// (district-scoped: create / delete / reset-password / status)
// ===========================================================

// GET /api/commander/district-commanders
exports.getDistrictCommanders = async (req, res) => {
  try {
    const districtId = req.user.district_id;
    if (!districtId) {
      return res.status(400).json({ success: false, message: 'Your account has no district assigned.' });
    }
    const [rows] = await pool.query(
      `SELECT u.id, u.service_id, u.full_name, u.email, u.rank,
              u.is_available, u.is_active,
        (SELECT COUNT(*) FROM commander_assignments ca
          WHERE ca.commander_id = u.id
            AND ca.status IN ('dispatched','acknowledged','in_progress')) AS active_cases,
        (SELECT cr.report_code FROM commander_assignments ca
          JOIN crime_reports cr ON cr.id = ca.crime_report_id
          WHERE ca.commander_id = u.id
            AND ca.status IN ('dispatched','acknowledged','in_progress')
          ORDER BY ca.dispatched_at DESC LIMIT 1) AS active_report_code
       FROM users u
       WHERE u.role = 'commander' AND u.district_id = ?
       ORDER BY u.full_name`,
      [districtId]
    );
    const commanders = rows.map(c => {
      let status = 'available';
      if (!c.is_active) status = 'inactive';
      else if (!c.is_available) status = 'offline';
      else if (c.active_cases > 0) status = 'busy';
      return { ...c, status };
    });
    res.json({ success: true, commanders });
  } catch (err) {
    console.error('getDistrictCommanders error:', err);
    res.status(500).json({ success: false, message: 'Failed to load commanders.' });
  }
};

// POST /api/commander/district-commanders
exports.createDistrictCommander = async (req, res) => {
  try {
    const districtId = req.user.district_id;
    if (!districtId) {
      return res.status(400).json({ success: false, message: 'Your account has no district assigned.' });
    }
    const { service_id, full_name, email, password, rank, phone } = req.body;
    if (!full_name || !email || !password) {
      return res.status(400).json({ success: false, message: 'full_name, email and password are required.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters.' });
    }

    // Auto-generate a CMD-NNN service id when the client doesn't supply one.
    let finalServiceId = (service_id || '').trim();
    if (!finalServiceId) {
      const [seq] = await pool.query(
        "SELECT service_id FROM users WHERE service_id LIKE 'CMD-%'"
      );
      let max = 0;
      for (const r of seq) {
        const m = /^CMD-(\d+)$/.exec(r.service_id);
        if (m) max = Math.max(max, parseInt(m[1], 10));
      }
      finalServiceId = `CMD-${String(max + 1).padStart(3, '0')}`;
    }

    const [existing] = await pool.query(
      'SELECT id FROM users WHERE email = ? OR service_id = ? LIMIT 1',
      [email, finalServiceId]
    );
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: 'A user with this email or service ID already exists.' });
    }
    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      `INSERT INTO users (
        service_id, full_name, email, password, role, \`rank\`,
        district_id, phone, is_active, is_available,
        created_by_user_id, must_change_password
      ) VALUES (?, ?, ?, ?, 'commander', ?, ?, ?, TRUE, TRUE, ?, TRUE)`,
      [finalServiceId, full_name, email, hash, rank || null, districtId, phone || null, req.user.id]
    );
    res.status(201).json({ success: true, message: `Commander ${full_name} created as ${finalServiceId}.`, id: result.insertId, service_id: finalServiceId });
  } catch (err) {
    console.error('createDistrictCommander error:', err);
    res.status(500).json({ success: false, message: 'Failed to create commander.' });
  }
};

// Shared helper: load a commander and confirm it belongs to the officer's district
async function loadManageableCommander(id, districtId) {
  const [rows] = await pool.query(
    `SELECT id, full_name, role, district_id FROM users WHERE id = ?`,
    [id]
  );
  if (rows.length === 0) return { error: 404, message: 'Commander not found.' };
  const target = rows[0];
  if (target.role !== 'commander' || target.district_id !== districtId) {
    return { error: 403, message: 'You can only manage commanders in your own district.' };
  }
  return { target };
}

// DELETE /api/commander/district-commanders/:id
exports.deleteDistrictCommander = async (req, res) => {
  try {
    const { id } = req.params;
    const check = await loadManageableCommander(id, req.user.district_id);
    if (check.error) return res.status(check.error).json({ success: false, message: check.message });

    // Clear ON DELETE RESTRICT dependencies in a transaction (mirrors the
    // super-admin deleteUser cleanup).
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query('UPDATE crime_reports SET reported_by = ? WHERE reported_by = ?', [req.user.id, id]);
      await conn.query(
        'DELETE FROM commander_assignments WHERE commander_id = ? OR dispatched_by_officer_id = ?',
        [id, id]
      );
      await conn.query('DELETE FROM users WHERE id = ?', [id]);
      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }
    res.json({ success: true, message: `Commander ${check.target.full_name} deleted.` });
  } catch (err) {
    console.error('deleteDistrictCommander error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete commander.' });
  }
};

// POST /api/commander/district-commanders/:id/reset-password
exports.resetDistrictCommanderPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { new_password } = req.body;
    if (!new_password || new_password.length < 8) {
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters.' });
    }
    const check = await loadManageableCommander(id, req.user.district_id);
    if (check.error) return res.status(check.error).json({ success: false, message: check.message });

    const hash = await bcrypt.hash(new_password, 10);
    await pool.query(
      `UPDATE users SET password = ?, password_changed_at = NOW(), must_change_password = TRUE WHERE id = ?`,
      [hash, id]
    );
    res.json({ success: true, message: `Password reset for ${check.target.full_name}.` });
  } catch (err) {
    console.error('resetDistrictCommanderPassword error:', err);
    res.status(500).json({ success: false, message: 'Failed to reset password.' });
  }
};

// ===========================================================
// COMMANDER — Refer a case back (release the assignment)
// POST /api/commander/assignments/:id/refer-back
// ===========================================================
exports.referBackAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const [rows] = await pool.query(
      `SELECT * FROM commander_assignments WHERE id = ? AND commander_id = ?`,
      [id, req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Assignment not found.' });
    }
    const a = rows[0];
    if (!['dispatched', 'acknowledged', 'in_progress'].includes(a.status)) {
      return res.status(400).json({ success: false, message: `Cannot refer back — status is ${a.status}.` });
    }

    await pool.query(`UPDATE commander_assignments SET status = 'reassigned' WHERE id = ?`, [id]);
    await pool.query(`UPDATE crime_reports SET status = 'open' WHERE id = ?`, [a.crime_report_id]);

    await logCaseHistory({
      crime_report_id: a.crime_report_id,
      actor: req.user,
      action_type: 'referred_back',
      from_status: a.status,
      to_status: 'open',
      comment: reason || 'Referred back by commander',
      metadata: { assignment_id: id },
    });

    await logActivity({
      req, actionType: 'referred_back', status: 'success',
      description: `Commander ${req.user.full_name} referred report #${a.crime_report_id} back to open`,
      targetType: 'crime_report', targetId: a.crime_report_id, targetLabel: `#${a.crime_report_id}`,
      details: { reason: reason || null },
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('assignment_referred_back', {
        crime_report_id: a.crime_report_id,
        commander_id: req.user.id,
        commander_name: req.user.full_name,
      });
    }
    res.json({ success: true, message: 'Case referred back. It is now open for reassignment.' });
  } catch (err) {
    console.error('referBackAssignment error:', err);
    res.status(500).json({ success: false, message: 'Failed to refer back.' });
  }
};

// ===========================================================
// COMMANDER PERFORMANCE — monitor commanders' workload & timing
// GET /api/commander/performance
// Officer -> own district; Admin -> all districts; super_admin excluded by route.
// ===========================================================
exports.getCommanderPerformance = async (req, res) => {
  try {
    const isOfficer = req.user.role === 'officer';
    const params = [];
    let districtFilter = '';
    if (isOfficer) {
      districtFilter = 'AND u.district_id = ?';
      params.push(req.user.district_id);
    }

    const [commanders] = await pool.query(
      `SELECT u.id, u.full_name, u.service_id, u.rank, u.district_id,
              d.name AS district_name, u.is_active, u.is_available
       FROM users u
       LEFT JOIN districts d ON u.district_id = d.id
       WHERE u.role = 'commander' ${districtFilter}
       ORDER BY d.name, u.full_name`,
      params
    );

    if (commanders.length === 0) {
      return res.json({ success: true, commanders: [] });
    }

    const ids = commanders.map(c => c.id);
    const [assignments] = await pool.query(
      `SELECT ca.commander_id, ca.status, ca.severity_at_dispatch AS severity,
              ca.response_deadline_minutes,
              ca.dispatched_at, ca.acknowledged_at, ca.completed_at,
              cr.report_code,
              TIMESTAMPDIFF(MINUTE, ca.dispatched_at, ca.acknowledged_at) AS response_min,
              TIMESTAMPDIFF(MINUTE, ca.dispatched_at, ca.completed_at) AS resolution_min
       FROM commander_assignments ca
       LEFT JOIN crime_reports cr ON ca.crime_report_id = cr.id
       WHERE ca.commander_id IN (?)
       ORDER BY ca.dispatched_at DESC`,
      [ids]
    );

    const byCmd = {};
    for (const a of assignments) {
      (byCmd[a.commander_id] = byCmd[a.commander_id] || []).push(a);
    }

    // Civilian star ratings (feedback) per commander
    const [ratings] = await pool.query(
      `SELECT ca.commander_id,
              ROUND(AVG(civ.feedback_rating), 1) AS avg_rating,
              COUNT(civ.feedback_rating) AS rating_count
       FROM commander_assignments ca
       JOIN civilian_reports civ ON civ.crime_report_id = ca.crime_report_id
       WHERE ca.commander_id IN (?) AND civ.feedback_rating IS NOT NULL
       GROUP BY ca.commander_id`,
      [ids]
    );
    const ratingByCmd = {};
    for (const r of ratings) ratingByCmd[r.commander_id] = r;

    const avg = (arr) => arr.length
      ? Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10
      : null;

    const result = commanders.map(c => {
      const list = byCmd[c.id] || [];
      const handled = list.filter(a => a.status !== 'reassigned');
      const active = list.filter(a => ['dispatched', 'acknowledged', 'in_progress'].includes(a.status));
      const resolved = list.filter(a => a.status === 'completed');

      const respVals = list.filter(a => a.response_min != null).map(a => a.response_min);
      const resVals = resolved.filter(a => a.resolution_min != null).map(a => a.resolution_min);

      const overdue = list.filter(a =>
        a.status === 'timed_out' ||
        (a.response_min != null && a.response_min > a.response_deadline_minutes)
      ).length;

      const onTimeResolved = resolved.filter(a =>
        a.response_min == null || a.response_min <= a.response_deadline_minutes
      ).length;
      const on_time_rate = resolved.length ? Math.round((onTimeResolved / resolved.length) * 100) : null;

      const cases = handled.map(a => ({
        report_code: a.report_code,
        severity: a.severity,
        status: a.status,
        dispatched_at: a.dispatched_at,
        acknowledged_at: a.acknowledged_at,
        completed_at: a.completed_at,
        response_min: a.response_min,
        resolution_min: a.resolution_min,
        on_time: a.response_min == null ? null : a.response_min <= a.response_deadline_minutes,
      }));

      return {
        id: c.id,
        full_name: c.full_name,
        service_id: c.service_id,
        rank: c.rank,
        district_id: c.district_id,
        district_name: c.district_name,
        is_active: c.is_active,
        is_available: c.is_available,
        assigned: handled.length,
        resolved: resolved.length,
        active: active.length,
        avg_response_min: avg(respVals),
        avg_resolution_min: avg(resVals),
        avg_rating: ratingByCmd[c.id] ? Number(ratingByCmd[c.id].avg_rating) : null,
        rating_count: ratingByCmd[c.id] ? Number(ratingByCmd[c.id].rating_count) : 0,
        overdue,
        on_time_rate,
        cases,
      };
    });

    res.json({ success: true, commanders: result });
  } catch (err) {
    console.error('getCommanderPerformance error:', err);
    res.status(500).json({ success: false, message: 'Failed to load commander performance.' });
  }
};

// ===========================================================
// GET /api/commander/officer-performance  (v76)
// Admin only. Per-officer summary + per-case audit trail.
// Officer ownership = commander_assignments.dispatched_by_officer_id
// (officer dispatches the case, then does the final review).
// ===========================================================
exports.getOfficerPerformance = async (req, res) => {
  try {
    const districtId = req.query.district_id;
    const officerId = req.query.officer_id && /^\d+$/.test(String(req.query.officer_id))
      ? req.query.officer_id : null;
    const params = [];
    let districtFilter = '';
    if (officerId) {
      districtFilter = 'AND u.id = ?';
      params.push(officerId);
    } else if (districtId && districtId !== 'all') {
      districtFilter = 'AND u.district_id = ?';
      params.push(districtId);
    }

    const [officers] = await pool.query(
      `SELECT u.id, u.full_name, u.service_id, u.rank, u.district_id,
              d.name AS district_name, u.is_active
       FROM users u
       LEFT JOIN districts d ON u.district_id = d.id
       WHERE u.role = 'officer' ${districtFilter}
       ORDER BY d.name, u.full_name`,
      params
    );

    if (officers.length === 0) {
      return res.json({ success: true, officers: [] });
    }

    const ids = officers.map(o => o.id);

    // Cases each officer dispatched (their workload)
    const [assignments] = await pool.query(
      `SELECT ca.dispatched_by_officer_id AS officer_id,
              ca.crime_report_id, ca.status, ca.severity_at_dispatch AS severity,
              ca.dispatched_at, ca.acknowledged_at, ca.completed_at,
              cr.report_code, cr.status AS report_status, cr.resolved_at,
              TIMESTAMPDIFF(MINUTE, ca.dispatched_at, ca.completed_at) AS handling_min
       FROM commander_assignments ca
       LEFT JOIN crime_reports cr ON ca.crime_report_id = cr.id
       WHERE ca.dispatched_by_officer_id IN (?)
       ORDER BY ca.dispatched_at DESC`,
      [ids]
    );

    // Audit trail (case_history) for those reports
    const reportIds = [...new Set(assignments.map(a => a.crime_report_id).filter(Boolean))];
    let historyByReport = {};
    if (reportIds.length > 0) {
      const [history] = await pool.query(
        `SELECT crime_report_id, actor_full_name, actor_role, action_type,
                from_status, to_status, comment, created_at
         FROM case_history
         WHERE crime_report_id IN (?)
         ORDER BY created_at ASC`,
        [reportIds]
      );
      for (const h of history) {
        (historyByReport[h.crime_report_id] = historyByReport[h.crime_report_id] || []).push(h);
      }
    }

    const byOfficer = {};
    for (const a of assignments) {
      (byOfficer[a.officer_id] = byOfficer[a.officer_id] || []).push(a);
    }

    // Dedupe: a report can have multiple assignments (reassignments).
    // Keep one row per crime_report_id (the most recent dispatch).
    for (const oid of Object.keys(byOfficer)) {
      const seen = new Map();
      for (const a of byOfficer[oid]) {
        const key = a.crime_report_id;
        if (!seen.has(key)) seen.set(key, a);
      }
      byOfficer[oid] = Array.from(seen.values());
    }

    const avg = (arr) => arr.length
      ? Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10
      : null;

    const result = officers.map(o => {
      const list = byOfficer[o.id] || [];
      const resolved = list.filter(a => a.report_status === 'resolved');
      const transferred = list.filter(a => a.report_status === 'closed');
      const active = list.filter(a => ['open', 'dispatched', 'in_progress', 'pending_review'].includes(a.report_status));
      const handleVals = list.filter(a => a.handling_min != null && a.handling_min >= 0).map(a => a.handling_min);

      const resolution_rate = list.length
        ? Math.round((resolved.length / list.length) * 100)
        : null;

      const cases = list.map(a => {
        // Build per-case audit trail with duration between steps
        const steps = (historyByReport[a.crime_report_id] || []).map((h, i, arr) => {
          const prev = i > 0 ? arr[i - 1].created_at : null;
          const dur = prev ? Math.round((new Date(h.created_at) - new Date(prev)) / 60000) : null;
          return {
            action_type: h.action_type,
            actor: h.actor_full_name,
            actor_role: h.actor_role,
            from_status: h.from_status,
            to_status: h.to_status,
            comment: h.comment,
            at: h.created_at,
            duration_from_prev_min: dur,
          };
        });
        return {
          report_code: a.report_code,
          severity: a.severity,
          status: a.report_status,
          dispatched_at: a.dispatched_at,
          completed_at: a.completed_at,
          resolved_at: a.resolved_at,
          handling_min: a.handling_min,
          trail: steps,
        };
      });

      return {
        id: o.id,
        full_name: o.full_name,
        service_id: o.service_id,
        rank: o.rank,
        district_id: o.district_id,
        district_name: o.district_name,
        is_active: o.is_active,
        total_handled: list.length,
        resolved: resolved.length,
        transferred: transferred.length,
        active: active.length,
        avg_handling_min: avg(handleVals),
        resolution_rate,
        cases,
      };
    });

    res.json({ success: true, officers: result });
  } catch (err) {
    console.error('getOfficerPerformance error:', err);
    res.status(500).json({ success: false, message: 'Failed to load officer performance.' });
  }
};

// ===========================================================
// GET /api/commander/officer-performance/pdf  (v77)
// Admin only. Professional PDF: logo, district header,
// clean action labels, skip officers with no cases,
// optional ?officer_id=X for a single-officer report.
// ===========================================================
exports.officerPerformancePdf = async (req, res) => {
  try {
    const PDFDocument = require('pdfkit');
    const fs = require('fs');
    const LOGO_PATH = path.join(__dirname, '../assets/cip_logo.png');

    // Reuse the same data-gathering as getOfficerPerformance
    const fakeReq = {
      query: { district_id: req.query.district || 'all', officer_id: req.query.officer_id },
      user: req.user,
    };
    let payload = null;
    const fakeRes = { json: (d) => { payload = d; }, status: () => fakeRes };
    await exports.getOfficerPerformance(fakeReq, fakeRes);
    let officers = (payload && payload.officers) || [];

    // Skip officers with no handled cases (keeps the report focused)
    officers = officers.filter(o => o.total_handled > 0);

    // Resolve the district label for the header (if a single district filtered)
    let districtLabel = 'All Districts';
    if (req.query.officer_id && officers.length > 0) {
      districtLabel = officers[0].district_name || '—';
    } else if (req.query.district && req.query.district !== 'all') {
      const [d] = await pool.query('SELECT name FROM districts WHERE id = ?', [req.query.district]);
      districtLabel = d.length ? d[0].name : '—';
    }

    const COLORS = {
      navy: '#103B70', gold: '#C9A961', dark: '#0f172a',
      gray: '#64748b', light: '#f1f5f9', white: '#ffffff', line: '#e2e8f0',
    };

    const ACTION_LABELS = {
      report_submitted: 'Report submitted',
      investigation_started: 'Investigation started',
      evidence_added: 'Evidence added',
      evidence_removed: 'Evidence removed',
      more_evidence_requested: 'More evidence requested',
      referred_back: 'Referred back',
      reassigned_to_commander: 'Reassigned to commander',
      dispatched: 'Dispatched to commander',
      case_resolved: 'Case resolved',
      officer_resolved: 'Officer resolved',
      officer_closed: 'Officer closed (transferred)',
      civilian_disputed: 'Civilian disputed',
      civilian_low_rating: 'Civilian low rating',
    };
    const STATUS_LABELS = {
      resolved: 'Resolved', closed: 'Transferred', in_progress: 'Investigating',
      dispatched: 'Dispatched', pending_review: 'Review', open: 'Open', disputed: 'Disputed',
    };

    const fmtMin = (m) => {
      if (m == null) return '-';
      const mins = Math.round(m);
      if (mins < 60) return `${mins}m`;
      return `${Math.floor(mins / 60)}h ${mins % 60}m`;
    };
    const fmtDate = (d) => {
      if (!d) return '-';
      const x = new Date(d);
      return x.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    };

    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="SPF-Officer-Performance-${new Date().toISOString().slice(0,10)}.pdf"`);
    doc.pipe(res);

    const PAGE_W = doc.page.width;
    const M = 40;
    const CW = PAGE_W - M * 2;

    const drawHeader = () => {
      doc.rect(0, 0, PAGE_W, 84).fill(COLORS.navy);
      try {
        if (fs.existsSync(LOGO_PATH)) doc.image(LOGO_PATH, M, 14, { fit: [56, 56] });
      } catch { /* logo optional */ }
      const tx = M + 66;
      doc.fillColor(COLORS.white).font('Helvetica-Bold').fontSize(16).text('Crime Intelligence Platform', tx, 18);
      doc.fillColor(COLORS.gold).font('Helvetica-Bold').fontSize(10).text('Officer Performance & Audit Trail', tx, 38);
      doc.fillColor('#cbd5e1').font('Helvetica').fontSize(8)
        .text(`District: ${districtLabel}`, tx, 54)
        .text(`Generated: ${new Date().toLocaleString('en-GB')}  -  By: ${req.user.full_name} (${req.user.service_id})`, tx, 65);
      doc.fillColor('black');
    };

    drawHeader();
    let y = 100;

    const ensure = (need) => {
      if (y + need > doc.page.height - 50) { doc.addPage(); y = 50; }
    };

    for (const o of officers) {
      ensure(80);

      // Officer summary card
      doc.roundedRect(M, y, CW, 60, 4).fill(COLORS.light);
      doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(12)
        .text(`${o.full_name}`, M + 12, y + 9);
      doc.fillColor(COLORS.gray).font('Helvetica').fontSize(8)
        .text(`${o.service_id}  -  ${o.rank || 'Officer'}  -  ${o.district_name || '-'}`, M + 12, y + 26);

      // Metrics row
      const metrics = [
        ['Handled', o.total_handled],
        ['Resolved', o.resolved],
        ['Transferred', o.transferred],
        ['Active', o.active],
        ['Resolution', `${o.resolution_rate ?? '-'}%`],
        ['Avg handling', fmtMin(o.avg_handling_min)],
      ];
      let mx = M + 12;
      const mw = (CW - 24) / metrics.length;
      metrics.forEach(([label, val]) => {
        doc.fillColor(COLORS.gray).font('Helvetica').fontSize(7).text(label.toUpperCase(), mx, y + 42);
        doc.fillColor(COLORS.dark).font('Helvetica-Bold').fontSize(10).text(String(val), mx, y + 50);
        mx += mw;
      });
      y += 70;

      // Cases + audit trail
      for (const c of o.cases) {
        const trailH = 16 + c.trail.length * 12 + 8;
        ensure(trailH);

        const sevTxt = c.severity || '-';
        const statTxt = STATUS_LABELS[(c.status || '').toLowerCase()] || c.status || '-';
        doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(9.5)
          .text(`${c.report_code}`, M + 8, y, { continued: true })
          .fillColor(COLORS.gray).font('Helvetica').fontSize(8)
          .text(`   ${sevTxt} · ${statTxt}   ·   handling time: ${fmtMin(c.handling_min)}`);
        y += 15;

        c.trail.forEach((s) => {
          ensure(14);
          const label = ACTION_LABELS[s.action_type] || s.action_type;
          const dur = s.duration_from_prev_min != null ? `  (+${fmtMin(s.duration_from_prev_min)})` : '';
          const toStat = s.to_status ? `  ->  ${STATUS_LABELS[s.to_status] || s.to_status}` : '';
          doc.fillColor('#334155').font('Helvetica').fontSize(8)
            .text(`${fmtDate(s.at)}   ${label}${toStat}${dur}`, M + 18, y, { width: CW - 130, continued: false });
          if (s.actor) {
            doc.fillColor('#94a3b8').fontSize(7.5).text(`[${s.actor}]`, M + CW - 110, y, { width: 110, align: 'right' });
          }
          y += 12;
        });
        y += 8;
        doc.moveTo(M + 8, y - 4).lineTo(M + CW - 8, y - 4).strokeColor(COLORS.line).lineWidth(0.5).stroke();
      }
      y += 12;
    }

    if (officers.length === 0) {
      doc.font('Helvetica').fontSize(11).fillColor(COLORS.gray)
        .text('No officer activity for the selected scope.', M, 120);
    }

    // Footer page numbers
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.fillColor(COLORS.gray).font('Helvetica').fontSize(7)
        .text(`Crime Intelligence Platform - Confidential  |  Page ${i + 1} of ${range.count}`,
          M, doc.page.height - 30, { width: CW, align: 'center' });
    }

    await logActivity({
      req, actionType: 'officer_performance_pdf', status: 'success',
      description: `${req.user.full_name} exported officer performance PDF${req.query.officer_id ? ' (single officer)' : ''}`,
    });

    doc.end();
  } catch (err) {
    console.error('officerPerformancePdf error:', err);
    if (!res.headersSent) res.status(500).json({ success: false, message: 'Failed to generate PDF.' });
  }
};

// ===========================================================
// GET /api/commander/audit-trail  (v83)
// Admin only. Full case audit trail — all cases + case_history.
// Filters: report_code (search), district_id, action_type, from/to date.
// ===========================================================
exports.getAuditTrail = async (req, res) => {
  try {
    const { search, district_id, action_type, from_date, to_date } = req.query;

    // 1. Gather matching cases
    const params = [];
    let where = 'WHERE 1=1';
    if (search) {
      where += ' AND cr.report_code LIKE ?';
      params.push(`%${search}%`);
    }
    if (district_id && district_id !== 'all') {
      where += ' AND cr.district_id = ?';
      params.push(district_id);
    }
    if (from_date) {
      where += ' AND cr.occurred_at >= ?';
      params.push(from_date + ' 00:00:00');
    }
    if (to_date) {
      where += ' AND cr.occurred_at <= ?';
      params.push(to_date + ' 23:59:59');
    }

    const [cases] = await pool.query(
      `SELECT cr.id, cr.report_code, cr.severity, cr.status, cr.occurred_at,
              cr.district_id, d.name AS district_name,
              COALESCE(ct.name, cr.crime_type_text) AS crime_type
       FROM crime_reports cr
       LEFT JOIN districts d ON cr.district_id = d.id
       LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
       ${where}
       ORDER BY cr.occurred_at DESC
       LIMIT 300`,
      params
    );

    if (cases.length === 0) {
      return res.json({ success: true, cases: [] });
    }

    // 2. Gather history for those cases
    const ids = cases.map(c => c.id);
    let histParams = [ids];
    let histActionFilter = '';
    if (action_type && action_type !== 'all') {
      histActionFilter = 'AND action_type = ?';
      histParams.push(action_type);
    }
    const [history] = await pool.query(
      `SELECT crime_report_id, actor_full_name, actor_role, action_type,
              from_status, to_status, comment, created_at
       FROM case_history
       WHERE crime_report_id IN (?) ${histActionFilter}
       ORDER BY created_at ASC`,
      histParams
    );

    const byReport = {};
    for (const h of history) {
      (byReport[h.crime_report_id] = byReport[h.crime_report_id] || []).push(h);
    }

    // 3. Build per-case trail with durations
    const result = cases.map(c => {
      const steps = (byReport[c.id] || []).map((h, i, arr) => {
        const prev = i > 0 ? arr[i - 1].created_at : null;
        const dur = prev ? Math.round((new Date(h.created_at) - new Date(prev)) / 60000) : null;
        return {
          action_type: h.action_type,
          actor: h.actor_full_name,
          actor_role: h.actor_role,
          from_status: h.from_status,
          to_status: h.to_status,
          comment: h.comment,
          at: h.created_at,
          duration_from_prev_min: dur,
        };
      });
      return {
        report_code: c.report_code,
        severity: c.severity,
        status: c.status,
        district_name: c.district_name,
        crime_type: c.crime_type,
        occurred_at: c.occurred_at,
        event_count: steps.length,
        trail: steps,
      };
    });

    // If filtering by action_type, hide cases with no matching events
    const filtered = (action_type && action_type !== 'all')
      ? result.filter(c => c.event_count > 0)
      : result;

    res.json({ success: true, cases: filtered });
  } catch (err) {
    console.error('getAuditTrail error:', err);
    res.status(500).json({ success: false, message: 'Failed to load audit trail.' });
  }
};
