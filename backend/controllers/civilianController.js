const { pool } = require('../config/database');
const path = require('path');
const notificationService = require('../services/notificationService');
const analysisService = require('../services/analysisService');
const { logActivity } = require('../middleware/activityLogger');
const { getUploadedFiles, classifyFile } = require('../middleware/uploadHandler');

/** Insert uploaded files into report_evidence. */
async function saveEvidence({ files, civilianReportId = null, crimeReportId = null, uploadedByUserId = null }) {
  if (!files || files.length === 0) return;
  const values = files.map(f => [
    civilianReportId, crimeReportId,
    `/uploads/civilian/${f.filename}`,
    classifyFile(f),
    f.originalname || null,
    uploadedByUserId,
  ]);
  await pool.query(
    `INSERT INTO report_evidence
       (civilian_report_id, crime_report_id, file_path, file_type, original_name, uploaded_by_user_id)
     VALUES ?`,
    [values]
  );
}
exports.saveEvidence = saveEvidence;

// ===========================================================
// Helper: Generate unique submission code (CIV-2026-NNNN)
// ===========================================================
async function generateSubmissionCode() {
  const year = new Date().getFullYear();
  const [rows] = await pool.query(
    "SELECT COUNT(*) AS count FROM civilian_reports WHERE submission_code LIKE ?",
    [`CIV-${year}-%`]
  );
  const seq = (rows[0].count + 1).toString().padStart(4, '0');
  return `CIV-${year}-${seq}`;
}

// ===========================================================
// Helper: Strip PII for non-super-admin viewers
// ===========================================================
function stripPII(report, userRole) {
  if (userRole === 'super_admin' || userRole === 'admin') return report;
  const safe = { ...report };
  safe.full_name = 'Anonymous citizen';
  safe.phone = '[PROTECTED]';
  safe.email = '[PROTECTED]';
  safe.ip_address = null;
  safe.user_agent = null;
  return safe;
}

// ===========================================================
// POST /api/public/submit-report  (public — no auth)
// ===========================================================
exports.submitReport = async (req, res) => {
  try {
    const {
      full_name, phone, email,
      crime_type, description, severity,
      district_id, sector, latitude, longitude,
      website_url, // honeypot — should always be empty
    } = req.body;

    // === Honeypot check ===
    if (website_url && typeof website_url === 'string' && website_url.trim().length > 0) {
      // Bot detected — silently reject
      return res.json({
        success: true,
        submission_code: 'CIV-2026-0000',
        message: 'Thank you for your submission.',
      });
    }

    // === Validation ===
    // For logged-in civilians, identity comes from the account (email optional there).
    const isLoggedInCivilian = !!req.civilian?.id;
    const missingIdentity = isLoggedInCivilian
      ? false
      : (!full_name || !phone || !email);
    if (missingIdentity || !crime_type || !description || !district_id || !latitude || !longitude) {
      return res.status(400).json({
        success: false,
        message: 'All required fields must be provided (name, phone, email, crime type, description, district, location).',
      });
    }

    // === AI keyword prediction decides the severity (client value ignored) ===
    const prediction = analysisService.predictSeverityFromText(crime_type, description);
    const sev = prediction.level || 'MEDIUM';

    // === Generate code ===
    const code = await generateSubmissionCode();

    // === Uploaded files (multer .fields: photo + evidence) ===
    const uploadedFiles = getUploadedFiles(req);
    const firstImage = uploadedFiles.find(f => classifyFile(f) === 'image');
    const photoPath = firstImage ? `/uploads/civilian/${firstImage.filename}` : null;

    // === Link to logged-in civilian account (v63) — NULL if anonymous ===
    const civilianUserId = req.civilian?.id || null;

    // === v64: for logged-in civilians, trust the ACCOUNT identity (read-only),
    // not the client-sent name/phone/email (which are locked in the UI). ===
    let safeName = full_name;
    let safePhone = phone;
    let safeEmail = email;
    if (civilianUserId) {
      try {
        const [acct] = await pool.query(
          'SELECT full_name, phone, email FROM civilian_users WHERE id = ?',
          [civilianUserId]
        );
        if (acct.length > 0) {
          safeName = acct[0].full_name || full_name;
          safePhone = acct[0].phone || phone;
          safeEmail = acct[0].email || email;
        }
      } catch (e) {
        console.warn('[submit] account identity lookup failed:', e.message);
      }
    }

    // === Insert ===
    const [result] = await pool.query(
      `INSERT INTO civilian_reports (
        civilian_user_id,
        submission_code, full_name, phone, email,
        ip_address, user_agent,
        crime_type, description, severity,
        district_id, sector, latitude, longitude, photo_path
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        civilianUserId,
        code, safeName, safePhone, safeEmail,
        req.ip || req.connection?.remoteAddress || null,
        req.headers?.['user-agent'] || null,
        crime_type, description, sev,
        district_id, sector || null, latitude, longitude, photoPath,
      ]
    );

    // === Auto in-app welcome message ===
    await pool.query(
      `INSERT INTO civilian_messages (civilian_report_id, sender_type, sender_name, message)
       VALUES (?, 'system', 'Crime Intelligence Platform',
        'Mahadsanid! Warbixintaada waa la helay. Police-ka ayaa baadhi doona arrintan. Submission code: ${code}')`,
      [result.insertId]
    );

    // === Real-time alerts (severity = AI prediction) ===
    const aiLevel = sev;

    const io = req.app.get('io');
    if (io) {
      const payload = {
        submission_code: code,
        severity: sev,
        ai_level: aiLevel,
        crime_type,
        district_id,
        message: aiLevel === 'CRITICAL'
          ? `🚨 AI CRITICAL: ${crime_type} (${code})${prediction.matched.length ? ` — matched: ${prediction.matched.slice(0, 4).join(', ')}` : ''}`
          : `New public report: ${crime_type} (${code})`,
      };

      if (aiLevel === 'CRITICAL') {
        // Severe danger detected → immediate alarm to BOTH admins and district officers
        io.to('admins').emit('critical_alert', payload);
        io.to(`district_${district_id}`).emit('critical_alert', payload);
      }
      // Incoming badge for the district officers (all levels)
      io.to(`district_${district_id}`).emit('civilian_new_report', payload);
    }

    // Persist CRITICAL alerts for admins + district officers
    if (aiLevel === 'CRITICAL') {
      try {
        const [recips] = await pool.query(
          `SELECT id FROM users
           WHERE role IN ('admin','super_admin')
              OR (role = 'officer' AND district_id = ?)`,
          [district_id]
        );
        if (recips.length > 0) {
          const msg = `🚨 AI flagged civilian report ${code} as CRITICAL (${crime_type})${prediction.matched.length ? ` — keywords: ${prediction.matched.slice(0, 5).join(', ')}` : ''}`;
          const values = recips.map(u => [u.id, msg, 'socket', 'critical', district_id, true]);
          await pool.query(
            `INSERT INTO alerts (recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
             VALUES ${values.map(() => '(?, ?, ?, ?, ?, ?, NOW())').join(', ')}`,
            values.flat()
          );
        }
      } catch (e) {
        console.warn('[ai-predict] alert persist failed:', e.message);
      }
    }

    await saveEvidence({ files: uploadedFiles, civilianReportId: result.insertId });

    await logActivity({
      req, actionType: 'civilian_report_submitted', status: 'success',
      actorName: 'Civilian (public)', actorRole: 'civilian',
      description: `Civilian submitted report: ${crime_type} (${code})`,
      targetType: 'civilian_report', targetId: result.insertId, targetLabel: code,
      details: { severity: sev, ai_level: aiLevel, ai_matched: prediction.matched, district_id },
    });

    res.status(201).json({
      success: true,
      submission_code: code,
      message: 'Mahadsanid! Warbixintaada waa la helay si guul leh.',
    });
  } catch (err) {
    console.error('submitReport error:', err);
    res.status(500).json({
      success: false,
      message: 'Failed to submit report. Please try again.',
    });
  }
};

// ===========================================================
// GET /api/public/track/:code  (public — no auth)
// ===========================================================
exports.trackStatus = async (req, res) => {
  try {
    const { code } = req.params;

    const [rows] = await pool.query(
      `SELECT
        cr.submission_code, cr.crime_type, cr.description, cr.severity,
        cr.status, cr.created_at, cr.resolved_at,
        cr.feedback_satisfied, cr.feedback_rating, cr.feedback_text,
        crs.status AS case_status,
        d.name AS district_name
      FROM civilian_reports cr
      LEFT JOIN crime_reports crs ON crs.id = cr.crime_report_id
      LEFT JOIN districts d ON cr.district_id = d.id
      WHERE cr.submission_code = ?`,
      [code]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Submission code not found.',
      });
    }

    const report = rows[0];

    // Fetch messages
    const [messages] = await pool.query(
      `SELECT id, sender_type, sender_name, message, created_at
       FROM civilian_messages
       WHERE civilian_report_id = (SELECT id FROM civilian_reports WHERE submission_code = ?)
       ORDER BY created_at ASC`,
      [code]
    );

    // ===== v69: build a simple milestone timeline for the civilian =====
    // Stages: submitted → dispatched → investigating → closed (resolved/transferred)
    const civStatus = (report.status || '').toLowerCase();
    const order = ['pending', 'dispatched', 'investigating', 'closed'];
    const stageOf = (s) => {
      if (s.includes('resolv') || s.includes('officer_closed') || s.includes('closed') || s.includes('reject')) return 3;
      if (s.includes('investigat') || s.includes('progress')) return 2;
      if (s.includes('dispatch') || s.includes('assign')) return 1;
      return 0; // pending
    };
    const currentStage = stageOf(civStatus);
    const isRejected = civStatus.includes('reject');
    const isTransferred = civStatus.includes('officer_closed') || (civStatus.includes('closed') && !civStatus.includes('resolv'));

    // Pull real timestamps from case_history when available
    let history = [];
    try {
      const [h] = await pool.query(
        `SELECT action_type, to_status, created_at
         FROM case_history
         WHERE crime_report_id = (SELECT crime_report_id FROM civilian_reports WHERE submission_code = ?)
         ORDER BY created_at ASC`,
        [code]
      );
      history = h;
    } catch (e) { /* case_history optional */ }

    const finalLabel = isRejected ? 'La diiday'
      : isTransferred ? 'La wareejiyay'
      : 'La xalliyay';

    const timeline = [
      { key: 'submitted', label: 'Warbixinta waa la gudbiyay', at: report.created_at, stage: 0 },
      { key: 'dispatched', label: 'Loo diray Taliye (Commander)', at: null, stage: 1 },
      { key: 'investigating', label: 'Baaritaan socda', at: null, stage: 2 },
      { key: 'closed', label: finalLabel, at: report.resolved_at, stage: 3 },
    ].map(step => ({
      ...step,
      done: step.stage < currentStage || (step.stage === currentStage && currentStage === 3),
      current: step.stage === currentStage && currentStage < 3,
      rejected: step.stage === 3 && isRejected,
    }));

    res.json({
      success: true,
      report,
      messages,
      timeline,
      history,
    });
  } catch (err) {
    console.error('trackStatus error:', err);
    res.status(500).json({ success: false, message: 'Failed to track status.' });
  }
};

// ===========================================================
// POST /api/public/feedback/:code  (public — civilian feedback)
// ===========================================================
exports.submitFeedback = async (req, res) => {
  try {
    const { code } = req.params;
    const { rating, text } = req.body;
    const stars = parseInt(rating, 10);

    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      return res.status(400).json({
        success: false,
        message: 'rating (1-5) is required.',
      });
    }

    const [rows] = await pool.query(
      `SELECT id, status, crime_report_id FROM civilian_reports WHERE submission_code = ?`,
      [code]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Submission not found.' });
    }

    const report = rows[0];

    const allowedFeedbackStatuses = ['resolved', 'officer_closed'];
    if (!allowedFeedbackStatuses.includes(report.status)) {
      return res.status(400).json({
        success: false,
        message: 'Feedback waxaa la bixin karaa kaliya marka kiiska la dhammeeyo.',
      });
    }

    // Update feedback (5-star rating + optional message)
    await pool.query(
      `UPDATE civilian_reports
       SET feedback_rating = ?, feedback_text = ?, feedback_at = NOW()
       WHERE id = ?`,
      [stars, text || null, report.id]
    );

    // Add feedback message
    await pool.query(
      `INSERT INTO civilian_messages (civilian_report_id, sender_type, sender_name, message)
       VALUES (?, 'civilian', 'You', ?)`,
      [
        report.id,
        `${'⭐'.repeat(stars)} (${stars}/5)${text ? ` — ${text}` : ''}`,
      ]
    );

    // Low ratings (1-2★) are logged in the case audit trail and flagged to admins
    if (stars <= 2 && report.crime_report_id) {
      try {
        await pool.query(
          `INSERT INTO case_history (
            crime_report_id, actor_user_id, actor_full_name, actor_role,
            action_type, from_status, to_status, comment, metadata
          ) VALUES (?, NULL, ?, 'civilian', 'civilian_low_rating', NULL, NULL, ?, ?)`,
          [
            report.crime_report_id,
            'Civilian',
            `${stars}/5${text ? ` — ${text}` : ''}`,
            JSON.stringify({ submission_code: code, rating: stars }),
          ]
        );
      } catch (e) {
        console.warn('[feedback] case_history log failed:', e.message);
      }
    }

    const io = req.app.get('io');
    if (stars <= 2 && io) {
      io.to('admins').emit('civilian_dispute', {
        submission_code: code,
        message: `Civilian rated ${code} only ${stars}/5${text ? `: ${text}` : ''}`,
      });
    }

    await logActivity({
      req, actionType: 'civilian_feedback', status: 'success',
      description: `Civilian-ku wuxuu siiyay feedback ${stars}/5 kiiska ${code}`,
      targetType: 'civilian_report', targetId: report.id || null, targetLabel: code,
      actorId: null, actorName: 'Civilian', actorRole: 'civilian',
      details: { submission_code: code, rating: stars },
    });

    res.json({
      success: true,
      message: 'Mahadsanid! Feedback-kaaga waa la helay.',
    });
  } catch (err) {
    console.error('submitFeedback error:', err);
    res.status(500).json({ success: false, message: 'Failed to submit feedback.' });
  }
};

// ===========================================================
// GET /api/civilian-reports  (officer/admin/super_admin)
// ===========================================================
exports.listCivilianReports = async (req, res) => {
  try {
    const { status, district_id, severity } = req.query;
    const conditions = [];
    const params = [];

    if (status) {
      conditions.push('cr.status = ?');
      params.push(status);
    }
    if (district_id) {
      conditions.push('cr.district_id = ?');
      params.push(district_id);
    } else if (req.user.role === 'officer' && req.user.district_id) {
      // Officers see only their district
      conditions.push('cr.district_id = ?');
      params.push(req.user.district_id);
    }
    if (severity) {
      conditions.push('cr.severity = ?');
      params.push(severity);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT cr.*, d.name AS district_name
       FROM civilian_reports cr
       LEFT JOIN districts d ON cr.district_id = d.id
       ${where}
       ORDER BY 
         FIELD(cr.severity, 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'),
         cr.created_at DESC
       LIMIT 100`,
      params
    );

    // Strip PII for non-super-admin viewers
    const sanitized = rows.map(r => stripPII(r, req.user.role));

    res.json({ success: true, count: sanitized.length, reports: sanitized });
  } catch (err) {
    console.error('listCivilianReports error:', err);
    res.status(500).json({ success: false, message: 'Failed to load reports.' });
  }
};

// ===========================================================
// GET /api/civilian-reports/:id  (officer/admin/super_admin)
// ===========================================================
exports.getCivilianReport = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query(
      `SELECT cr.*, d.name AS district_name
       FROM civilian_reports cr
       LEFT JOIN districts d ON cr.district_id = d.id
       WHERE cr.id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    const report = stripPII(rows[0], req.user.role);

    // Messages
    const [messages] = await pool.query(
      `SELECT id, sender_type, sender_name, message, created_at
       FROM civilian_messages
       WHERE civilian_report_id = ?
       ORDER BY created_at ASC`,
      [id]
    );

    res.json({ success: true, report, messages });
  } catch (err) {
    console.error('getCivilianReport error:', err);
    res.status(500).json({ success: false, message: 'Failed to load report.' });
  }
};

// ===========================================================
// POST /api/civilian-reports/:id/accept  (officer files official report)
// ===========================================================
exports.acceptCivilianReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { severity: confirmedSeverity } = req.body || {};

    const [rows] = await pool.query(
      `SELECT * FROM civilian_reports WHERE id = ?`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }
    const cr = rows[0];

    if (cr.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Cannot accept — already ${cr.status}.`,
      });
    }

    // ===== Map civilian severity to officer P1-P4 system =====
    const severityMap = {
      CRITICAL: 'P1',
      HIGH: 'P2',
      MEDIUM: 'P3',
      LOW: 'P4',
    };
    // Officer-confirmed severity (from the dispatch dialog) takes precedence;
    // fall back to the civilian-reported severity mapping.
    const officerSeverity = ['P1', 'P2', 'P3', 'P4'].includes(confirmedSeverity)
      ? confirmedSeverity
      : (severityMap[cr.severity] || 'P3');

    // ===== Generate unique report_code (RPT-YYYY-NNNN) =====
    const year = new Date().getFullYear();
    const [seqRows] = await pool.query(
      "SELECT COUNT(*) AS count FROM crime_reports WHERE report_code LIKE ?",
      [`RPT-${year}-%`]
    );
    const reportCode = `RPT-${year}-${(seqRows[0].count + 1).toString().padStart(4, '0')}`;

    // ===== Insert into crime_reports (official record) =====
    const description = `[CIVILIAN REPORT ${cr.submission_code}] ${cr.description}`;
    const [insertResult] = await pool.query(
      `INSERT INTO crime_reports (
        report_code, source_code, reported_by, crime_type_text, district_id, sector,
        latitude, longitude, description, severity, status,
        occurred_at, source, civilian_report_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, 'civilian', ?)`,
      [
        reportCode, cr.submission_code, req.user.id, cr.crime_type, cr.district_id,
        cr.sector || 'Not specified',
        cr.latitude, cr.longitude, description, officerSeverity,
        cr.created_at, id,
      ]
    );

    // ===== Update civilian_reports linking to official report =====
    await pool.query(
      `UPDATE civilian_reports 
       SET status='assigned', assigned_officer_id=?, crime_report_id=?
       WHERE id=?`,
      [req.user.id, insertResult.insertId, id]
    );

    // ===== Status message to civilian =====
    await pool.query(
      `INSERT INTO civilian_messages (civilian_report_id, sender_type, sender_user_id, sender_name, message)
       VALUES (?, 'system', ?, 'Crime Intelligence Platform', ?)`,
      [id, req.user.id, `Booliska ayaa hadda baadhayo arrintaada. Official report code: ${reportCode}`]
    );

    // ===== Real-time alert to admins =====
    const io = req.app.get('io');
    if (io) {
      io.to('admins').emit('new_report', {
        report: { id: insertResult.insertId, report_code: reportCode, severity: officerSeverity },
        message: `Civilian report accepted: ${reportCode} (was ${cr.submission_code})`,
      });
    }

    // ===== Critical alarm + cluster detection (same pipeline as officer-filed reports) =====
    const [drow] = await pool.query('SELECT name FROM districts WHERE id = ?', [cr.district_id]);
    const newReport = {
      id: insertResult.insertId,
      report_code: reportCode,
      severity: officerSeverity,
      district_id: cr.district_id,
      crime_type_name: cr.crime_type,
      district_name: drow[0]?.name || 'Unknown',
      reported_by_name: req.user.full_name || 'Officer',
      reported_by_service_id: req.user.service_id || 'N/A', // v88: was missing -> "(undefined)"
      latitude: cr.latitude,        // v88
      longitude: cr.longitude,      // v88
      description: description,     // v88
      occurred_at: cr.created_at,   // v88: civilian reports store incident time as created_at
    };
    (async () => {
      try {
        await notificationService.notifyNewReport(newReport, io);
        const cluster = await analysisService.detectCluster(cr.district_id);
        if (cluster) await notificationService.notifyCluster(cluster, io);
        const typeCluster = await analysisService.detectTypeCluster(cr.district_id);
        if (typeCluster) await notificationService.notifyTypeCluster(typeCluster, io);
      } catch (bgErr) {
        console.error('accept background processing error:', bgErr.message);
      }
    })();

    // Carry civilian evidence over to the official crime report
    await pool.query(
      'UPDATE report_evidence SET crime_report_id = ? WHERE civilian_report_id = ?',
      [insertResult.insertId, cr.id]
    );

    await logActivity({
      req, actionType: 'civilian_report_accepted', status: 'success',
      description: `Accepted civilian report ${cr.submission_code} → filed as ${reportCode}`,
      targetType: 'crime_report', targetId: insertResult.insertId, targetLabel: reportCode,
      details: { submission_code: cr.submission_code, severity: officerSeverity },
    });

    res.json({
      success: true,
      message: 'Report accepted and filed as official report.',
      report_code: reportCode,
      crime_report_id: insertResult.insertId,
    });
  } catch (err) {
    console.error('acceptCivilianReport error:', err);
    res.status(500).json({ success: false, message: 'Failed to accept: ' + err.message });
  }
};

// ===========================================================
// POST /api/civilian-reports/:id/reject  (officer rejects spam)
// ===========================================================
exports.rejectCivilianReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    await pool.query(
      `UPDATE civilian_reports SET status='rejected', rejected_reason=? WHERE id=?`,
      [reason || 'No reason given', id]
    );

    await pool.query(
      `INSERT INTO civilian_messages (civilian_report_id, sender_type, sender_user_id, sender_name, message)
       VALUES (?, 'system', ?, 'Crime Intelligence Platform', ?)`,
      [id, req.user.id, `Warbixintaada lama qaadi karo. Sabab: ${reason || 'Not provided'}`]
    );

    await logActivity({
      req, actionType: 'civilian_report_rejected', status: 'success',
      description: `Rejected civilian report #${id}. Reason: ${reason || 'Not provided'}`,
      targetType: 'civilian_report', targetId: Number(id), targetLabel: `Civilian #${id}`,
    });

    res.json({ success: true, message: 'Report rejected.' });
  } catch (err) {
    console.error('rejectCivilianReport error:', err);
    res.status(500).json({ success: false, message: 'Failed to reject.' });
  }
};

// ===========================================================
// POST /api/civilian-reports/:id/resolve  (officer/admin marks resolved)
// ===========================================================
exports.resolveCivilianReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    // Get the civilian report (to find linked crime_report_id)
    const [crRows] = await pool.query(
      `SELECT crime_report_id FROM civilian_reports WHERE id = ?`,
      [id]
    );
    const linkedCrimeReportId = crRows[0]?.crime_report_id;

    // Update civilian report
    await pool.query(
      `UPDATE civilian_reports SET status='resolved', resolved_at=NOW() WHERE id=?`,
      [id]
    );

    // ===== Sync to crime_reports if linked =====
    if (linkedCrimeReportId) {
      await pool.query(
        `UPDATE crime_reports
         SET status='resolved', resolved_at=NOW(), resolved_by=?, resolution_notes=?
         WHERE id=?`,
        [req.user.id, notes || 'Resolved via civilian report workflow', linkedCrimeReportId]
      );
    }

    await pool.query(
      `INSERT INTO civilian_messages (civilian_report_id, sender_type, sender_user_id, sender_name, message)
       VALUES (?, 'police', ?, ?, ?)`,
      [
        id,
        req.user.id,
        req.user.full_name,
        `Shaqada waa la qabtay. Mahadsanid waqtigaaga!${notes ? ' ' + notes : ''}`,
      ]
    );

    res.json({ success: true, message: 'Report resolved.' });
  } catch (err) {
    console.error('resolveCivilianReport error:', err);
    res.status(500).json({ success: false, message: 'Failed to resolve.' });
  }
};

// ===========================================================
// GET /api/super-admin/civilian/:id/pii  (super_admin only — view PII)
// ===========================================================
exports.getCivilianEvidence = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, file_path, file_type, original_name, created_at
       FROM report_evidence WHERE civilian_report_id = ? ORDER BY id`,
      [req.params.id]
    );
    res.json({ success: true, evidence: rows });
  } catch (err) {
    console.error('getCivilianEvidence error:', err);
    res.status(500).json({ success: false, message: 'Failed to load evidence.' });
  }
};

exports.getCivilianPII = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query(
      `SELECT id, submission_code, full_name, phone, email, ip_address, user_agent, created_at
       FROM civilian_reports WHERE id = ?`,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    res.json({ success: true, pii: rows[0] });
  } catch (err) {
    console.error('getCivilianPII error:', err);
    res.status(500).json({ success: false, message: 'Failed to load PII.' });
  }
};
// ===========================================================
// GET /api/public/civilian/my-reports  (v63 — protected by civilianAuth)
// Returns reports linked to the logged-in civilian (civilian_user_id)
// ===========================================================
exports.myReports = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, submission_code, crime_type, description, severity, status,
              sector, latitude, longitude, photo_path, created_at, resolved_at
       FROM civilian_reports
       WHERE civilian_user_id = ?
       ORDER BY created_at DESC`,
      [req.civilian.id]
    );

    // Summary counts for dashboard cards
    const summary = { total: rows.length, pending: 0, accepted: 0, transferred: 0, resolved: 0, rejected: 0 };
    rows.forEach(r => {
      const s = (r.status || '').toLowerCase();
      if (s.includes('pend')) summary.pending += 1;
      else if (s.includes('resolv')) summary.resolved += 1;
      else if (s.includes('reject')) summary.rejected += 1;
      else if (s.includes('officer_closed') || s.includes('closed') || s.includes('transfer') || s.includes('refer')) summary.transferred += 1;
      else if (s.includes('dispatch') || s.includes('assign') || s.includes('investigat') || s.includes('progress') || s.includes('accept')) summary.accepted += 1;
    });

    return res.json({ success: true, reports: rows, summary });
  } catch (err) {
    console.error('civilian myReports error:', err);
    return res.status(500).json({ success: false, message: 'Khalad ayaa dhacay markii la soo qaadayay warbixinnada.' });
  }
};
