const { pool } = require('../config/database');
const notificationService = require('../services/notificationService');
const analysisService = require('../services/analysisService');

/**
 * Generate sequential report code: INC-XXXX
 * Finds the highest numeric code (not the highest ID) to avoid duplicates.
 */
const generateReportCode = async () => {
  const [rows] = await pool.query(
    `SELECT report_code FROM crime_reports
     ORDER BY CAST(REPLACE(report_code, 'INC-', '') AS UNSIGNED) DESC
     LIMIT 1`
  );
  if (rows.length === 0) return 'INC-1001';
  const lastNum = parseInt(rows[0].report_code.replace('INC-', '')) || 1000;
  return `INC-${lastNum + 1}`;
};

/**
 * POST /api/reports
 * Submit a new crime report
 */
const createReport = async (req, res) => {
  try {
    const {
      crime_type_text, sector, latitude, longitude,
      description, severity, occurred_at, witnesses_count = 0,
      casualties_count = 0, estimated_loss_usd = 0
    } = req.body;

    // District is taken automatically from the officer's profile —
    // officers can only file reports for their own district.
    const district_id = req.user.district_id;

    if (!district_id) {
      return res.status(400).json({
        success: false,
        message: 'Your account has no district assigned. Contact an administrator.'
      });
    }

    if (!crime_type_text || !crime_type_text.trim()) {
      return res.status(400).json({ success: false, message: 'Crime type is required.' });
    }
    if (!sector || !sector.trim()) {
      return res.status(400).json({ success: false, message: 'Area / sector is required.' });
    }
    if (!latitude || !longitude || !description || !severity || !occurred_at) {
      return res.status(400).json({
        success: false,
        message: 'Required: latitude, longitude, description, severity, occurred_at'
      });
    }

    // Try to match the typed crime type to a known type (for AI categorisation).
    // If no match, crime_type_id stays NULL — crime_type_text is always stored.
    let crimeTypeId = null;
    const [matchRows] = await pool.query(
      'SELECT id FROM crime_types WHERE LOWER(name) = LOWER(?) LIMIT 1',
      [crime_type_text.trim()]
    );
    if (matchRows.length > 0) {
      crimeTypeId = matchRows[0].id;
    }

    const reportCode = await generateReportCode();

    const [result] = await pool.query(
      `INSERT INTO crime_reports
        (report_code, reported_by, crime_type_id, crime_type_text, district_id, sector,
         latitude, longitude, description, severity, occurred_at,
         witnesses_count, casualties_count, estimated_loss_usd, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
      [reportCode, req.user.id, crimeTypeId, crime_type_text.trim(), district_id, sector.trim(),
       latitude, longitude, description, severity, occurred_at,
       witnesses_count, casualties_count, estimated_loss_usd]
    );

    // Fetch the full report with joins for the response
    const [reportRows] = await pool.query(
      `SELECT cr.*, COALESCE(ct.name, cr.crime_type_text) as crime_type_name,
              d.name as district_name,
              u.full_name as reported_by_name, u.service_id as reported_by_service_id
       FROM crime_reports cr
       LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
       JOIN districts d ON cr.district_id = d.id
       JOIN users u ON cr.reported_by = u.id
       WHERE cr.id = ?`,
      [result.insertId]
    );

    const newReport = reportRows[0];
    const io = req.app.get('io');

    // Respond to the officer immediately — heavy work runs in the background
    res.status(201).json({
      success: true,
      message: 'Crime report submitted successfully',
      report: newReport
    });

    // ===== BACKGROUND PROCESSING (does not block the response) =====
    (async () => {
      try {
        // 1. Notify based on severity (P1 = full alarm, others = silent store)
        await notificationService.notifyNewReport(newReport, io);

        // 2. AI auto-analysis — recalculate predictions without admin command
        await analysisService.triggerAutoAnalysis(newReport.district_id);

        // 3. Cluster detection — check if this district crossed the threshold
        const cluster = await analysisService.detectCluster(newReport.district_id);
        if (cluster) {
          await notificationService.notifyCluster(cluster, io);
        }
      } catch (err) {
        console.error('Background processing error:', err.message);
      }
    })();

    return;
  } catch (error) {
    console.error('Create report error:', error);
    res.status(500).json({ success: false, message: 'Failed to create report.' });
  }
};

/**
 * GET /api/reports
 * List reports with filters (officers see only their district, admins see all)
 */
const listReports = async (req, res) => {
  try {
    const { status, severity, district_id, crime_type_id, from_date, to_date, limit = 100 } = req.query;

    let query = `
      SELECT cr.*, COALESCE(ct.name, cr.crime_type_text) as crime_type_name,
             ct.category as crime_category,
             d.name as district_name, u.full_name as reported_by_name, u.service_id as reported_by_service_id
      FROM crime_reports cr
      LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
      JOIN districts d ON cr.district_id = d.id
      JOIN users u ON cr.reported_by = u.id
      WHERE 1=1
    `;
    const params = [];

    // Officers only see their own district's reports
    if (req.user.role === 'officer' && req.user.district_id) {
      query += ' AND cr.district_id = ?';
      params.push(req.user.district_id);
    }

    if (status) { query += ' AND cr.status = ?'; params.push(status); }
    if (severity) { query += ' AND cr.severity = ?'; params.push(severity); }
    if (district_id) { query += ' AND cr.district_id = ?'; params.push(district_id); }
    if (crime_type_id) { query += ' AND cr.crime_type_id = ?'; params.push(crime_type_id); }
    if (from_date) { query += ' AND cr.occurred_at >= ?'; params.push(from_date); }
    if (to_date) { query += ' AND cr.occurred_at <= ?'; params.push(to_date); }

    query += ' ORDER BY cr.occurred_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const [rows] = await pool.query(query, params);
    res.json({ success: true, count: rows.length, reports: rows });
  } catch (error) {
    console.error('List reports error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch reports.' });
  }
};

/**
 * GET /api/reports/:id
 * Get a single report's full details
 */
const getReport = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT cr.*, COALESCE(ct.name, cr.crime_type_text) as crime_type_name,
              ct.category as crime_category,
              d.name as district_name, u.full_name as reported_by_name, u.service_id as reported_by_service_id,
              u.phone as reported_by_phone
       FROM crime_reports cr
       LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
       JOIN districts d ON cr.district_id = d.id
       JOIN users u ON cr.reported_by = u.id
       WHERE cr.id = ?`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }

    res.json({ success: true, report: rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch report.' });
  }
};

/**
 * PUT /api/reports/:id/status
 * Update report status.
 *
 * Workflow:
 *   - Officers can move reports to: open → in_progress → pending_review
 *     (when an officer marks a report "resolved", it goes to pending_review
 *      so an admin can verify the work before final resolution.)
 *   - Admins can use any status, including resolved/closed, and can also
 *     reject a pending_review back to in_progress.
 */
const updateReportStatus = async (req, res) => {
  try {
    const { status: requestedStatus, resolution_notes } = req.body;
    const reportId = req.params.id;
    const isAdmin = req.user.role === 'admin';

    const adminStatuses = ['open', 'dispatched', 'in_progress', 'pending_review', 'resolved', 'closed'];
    const officerStatuses = ['open', 'in_progress', 'resolved'];
    const validStatuses = isAdmin ? adminStatuses : officerStatuses;

    if (!validStatuses.includes(requestedStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed: ${validStatuses.join(', ')}`,
      });
    }

    // When an officer asks for "resolved", route it through pending_review.
    // Admins can set "resolved" directly.
    let finalStatus = requestedStatus;
    let needsAdminReview = false;
    if (!isAdmin && requestedStatus === 'resolved') {
      finalStatus = 'pending_review';
      needsAdminReview = true;
    }

    // Fetch the report and verify access
    const [rows] = await pool.query(
      `SELECT cr.id, cr.district_id, cr.status as current_status, cr.report_code,
              cr.severity, d.name as district_name,
              COALESCE(ct.name, cr.crime_type_text) as crime_type_name
       FROM crime_reports cr
       JOIN districts d ON cr.district_id = d.id
       LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
       WHERE cr.id = ?`,
      [reportId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Report not found.' });
    }
    const report = rows[0];

    // Officers can only update reports in their own district
    if (!isAdmin && report.district_id !== req.user.district_id) {
      return res.status(403).json({
        success: false,
        message: 'You can only update reports in your assigned district.',
      });
    }

    // Build update query
    const updates = ['status = ?', 'status_updated_at = NOW()'];
    const params = [finalStatus];

    if (finalStatus === 'resolved' || finalStatus === 'closed') {
      updates.push('resolved_at = NOW()');
      updates.push('resolved_by = ?');
      params.push(req.user.id);
    }

    if (resolution_notes && resolution_notes.trim()) {
      updates.push('resolution_notes = ?');
      params.push(resolution_notes.trim());
    }

    params.push(reportId);

    await pool.query(
      `UPDATE crime_reports SET ${updates.join(', ')} WHERE id = ?`,
      params
    );

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, 'UPDATE_REPORT_STATUS', 'crime_reports', reportId,
       `Status: ${report.current_status} → ${finalStatus}${resolution_notes ? ' (with notes)' : ''}`]
    );

    const io = req.app.get('io');

    // === If an officer requested resolution → notify all admins for review ===
    if (needsAdminReview) {
      const [admins] = await pool.query(
        `SELECT id FROM users WHERE role = 'admin' AND is_active = 1`
      );
      const message = `${req.user.full_name} marked ${report.report_code} (${report.crime_type_name}) as resolved. Verification required.`;

      for (const admin of admins) {
        const [r] = await pool.query(
          `INSERT INTO alerts (recipient_user_id, crime_report_id, message, alert_type, category, district_id)
           VALUES (?, ?, ?, 'socket', 'pending_review', ?)`,
          [admin.id, reportId, message, report.district_id]
        );
        if (io) {
          io.to(`user_${admin.id}`).emit('pending_review_alert', {
            alert_id: r.insertId,
            report_id: reportId,
            report_code: report.report_code,
            message,
            officer_name: req.user.full_name,
          });
        }
      }
    }

    // Real-time status broadcast
    if (io) {
      io.emit('report_status_updated', {
        id: reportId, status: finalStatus, updated_by: req.user.full_name,
      });
    }

    res.json({
      success: true,
      message: needsAdminReview
        ? 'Resolution request submitted. An administrator will review and verify it.'
        : finalStatus === 'resolved'
        ? 'Report verified and marked as resolved. Great work!'
        : `Status updated to ${finalStatus.replace('_', ' ')}.`,
      status: finalStatus,
      pending_review: needsAdminReview,
    });
  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({ success: false, message: 'Failed to update status.' });
  }
};

/**
 * GET /api/reports/meta/types
 * Get list of available crime types (for dropdowns)
 */
const getCrimeTypes = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM crime_types ORDER BY name');
    res.json({ success: true, crime_types: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch crime types.' });
  }
};

/**
 * GET /api/reports/meta/districts
 * Get list of districts
 */
const getDistricts = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM districts ORDER BY name');
    res.json({ success: true, districts: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch districts.' });
  }
};

module.exports = {
  createReport, listReports, getReport, updateReportStatus,
  getCrimeTypes, getDistricts
};
