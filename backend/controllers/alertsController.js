const { pool } = require('../config/database');

/**
 * GET /api/alerts
 * Get alerts for the current user
 */
const listAlerts = async (req, res) => {
  try {
    const { is_read, category, limit = 50 } = req.query;

    let query = `
      SELECT a.*, cr.report_code, cr.severity, ct.name as crime_type_name,
             COALESCE(d.name, d2.name) as district_name
      FROM alerts a
      LEFT JOIN crime_reports cr ON a.crime_report_id = cr.id
      LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
      LEFT JOIN districts d ON cr.district_id = d.id
      LEFT JOIN districts d2 ON a.district_id = d2.id
      WHERE a.recipient_user_id = ? AND a.alert_type = 'socket'
    `;
    const params = [req.user.id];

    if (is_read !== undefined) {
      query += ' AND a.is_read = ?';
      params.push(is_read === 'true');
    }

    if (category) {
      query += ' AND a.category = ?';
      params.push(category);
    }

    query += ' ORDER BY a.created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const [rows] = await pool.query(query, params);

    const [unread] = await pool.query(
      "SELECT COUNT(*) as unread_count FROM alerts WHERE recipient_user_id = ? AND is_read = FALSE AND alert_type = 'socket'",
      [req.user.id]
    );

    res.json({
      success: true,
      unread_count: unread[0].unread_count,
      alerts: rows
    });
  } catch (error) {
    console.error('List alerts error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch alerts.' });
  }
};

/**
 * PUT /api/alerts/:id/read
 * Mark a single alert as read
 */
const markAsRead = async (req, res) => {
  try {
    await pool.query(
      'UPDATE alerts SET is_read = TRUE WHERE id = ? AND recipient_user_id = ?',
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed.' });
  }
};

/**
 * PUT /api/alerts/read-all
 * Mark all alerts as read
 */
const markAllAsRead = async (req, res) => {
  try {
    await pool.query(
      'UPDATE alerts SET is_read = TRUE WHERE recipient_user_id = ?',
      [req.user.id]
    );
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed.' });
  }
};

/**
 * DELETE /api/alerts/:id
 * Delete a single alert (only the recipient's own)
 */
const deleteAlert = async (req, res) => {
  try {
    await pool.query(
      'DELETE FROM alerts WHERE id = ? AND recipient_user_id = ?',
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed.' });
  }
};

/**
 * DELETE /api/alerts
 * Clear all of the current user's alerts (optionally only read ones)
 */
const clearAlerts = async (req, res) => {
  try {
    const onlyRead = req.query.onlyRead === 'true';
    const sql = onlyRead
      ? 'DELETE FROM alerts WHERE recipient_user_id = ? AND is_read = TRUE'
      : 'DELETE FROM alerts WHERE recipient_user_id = ?';
    await pool.query(sql, [req.user.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed.' });
  }
};

module.exports = { listAlerts, markAsRead, markAllAsRead, deleteAlert, clearAlerts };
