const { pool } = require('../config/database');

// How often to re-check and re-alarm overdue assignments.
// The alarm recurs every cycle until the case is resolved/closed.
// (Lower for demos, raise for production to avoid noise.)
const CHECK_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes

/**
 * Find commander assignments where the commander has NOT started investigating
 * (case still 'dispatched') by the response deadline, and alarm the dispatching
 * officer. The live socket alarm fires every cycle (recurring) until the
 * commander starts the investigation; the DB alert is stored only once.
 */
async function checkOverdue(io) {
  try {
    const [rows] = await pool.query(`
      SELECT ca.id AS assignment_id, ca.crime_report_id,
             ca.dispatched_by_officer_id AS officer_id,
             ca.response_deadline_minutes,
             TIMESTAMPDIFF(MINUTE, ca.dispatched_at, NOW()) AS mins_elapsed,
             cr.report_code, cr.district_id, cr.status AS report_status,
             cmd.full_name AS commander_name
      FROM commander_assignments ca
      JOIN crime_reports cr ON ca.crime_report_id = cr.id
      LEFT JOIN users cmd ON ca.commander_id = cmd.id
      WHERE ca.status IN ('dispatched','acknowledged')
        AND cr.status = 'dispatched'
        AND NOW() > DATE_ADD(ca.dispatched_at, INTERVAL ca.response_deadline_minutes MINUTE)
    `);

    for (const a of rows) {
      if (!a.officer_id) continue;
      const overBy = Math.max(0, (a.mins_elapsed || 0) - (a.response_deadline_minutes || 0));
      const message = `⏰ OVERTIME: Commander ${a.commander_name || 'assigned'} has not started investigating ${a.report_code} within the deadline (overdue by ${overBy} min). Please follow up.`;

      // Live recurring alarm to the dispatching officer
      if (io) {
        io.to(`user_${a.officer_id}`).emit('assignment_overdue', {
          assignment_id: a.assignment_id,
          crime_report_id: a.crime_report_id,
          report_code: a.report_code,
          commander_name: a.commander_name,
          officer_id: a.officer_id,
          overdue_minutes: overBy,
          message,
        });
      }

      // Store one alert per case (dedup) — keeps the Alerts page clean
      try {
        const [ex] = await pool.query(
          `SELECT id FROM alerts WHERE recipient_user_id = ? AND crime_report_id = ? AND category = 'overdue' LIMIT 1`,
          [a.officer_id, a.crime_report_id]
        );
        if (ex.length === 0) {
          await pool.query(
            `INSERT INTO alerts (recipient_user_id, crime_report_id, message, alert_type, category, district_id, is_sent, sent_at)
             VALUES (?, ?, ?, 'socket', 'overdue', ?, TRUE, NOW())`,
            [a.officer_id, a.crime_report_id, message, a.district_id]
          );
        }
      } catch (insErr) {
        // If the 'overdue' category enum hasn't been added yet, the live alarm
        // still works; just skip the DB record.
        console.warn('Overdue alert store skipped:', insErr.message);
      }
    }
  } catch (err) {
    console.error('Overdue monitor error:', err.message);
  }
}

function startOverdueMonitor(io) {
  setInterval(() => checkOverdue(io), CHECK_INTERVAL_MS);
  console.log(`⏰ Overdue assignment monitor started (every ${CHECK_INTERVAL_MS / 1000}s)`);
}

module.exports = { startOverdueMonitor, checkOverdue };
