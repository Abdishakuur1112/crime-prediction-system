const { pool } = require('../config/database');

/**
 * GET /api/activity-logs
 * Filter params: user_id, action_type, target_type, status, days, search
 * Pagination: limit, offset
 */
exports.listLogs = async (req, res) => {
  try {
    const {
      user_id, action_type, target_type, status,
      days = 7, search, limit = 100, offset = 0,
    } = req.query;

    const conditions = ['al.created_at >= NOW() - INTERVAL ? DAY'];
    const params = [parseInt(days)];

    if (user_id) {
      conditions.push('al.user_id = ?');
      params.push(user_id);
    }
    if (action_type) {
      conditions.push('al.action_type = ?');
      params.push(action_type);
    }
    if (target_type) {
      conditions.push('al.target_type = ?');
      params.push(target_type);
    }
    if (status) {
      conditions.push('al.status = ?');
      params.push(status);
    }
    if (search) {
      conditions.push(`(al.action_description LIKE ? OR al.user_full_name LIKE ? OR al.target_label LIKE ?)`);
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const [logs] = await pool.query(
      `SELECT 
        al.id, al.user_id, al.user_full_name, al.user_role,
        al.action_type, al.action_description,
        al.target_type, al.target_id, al.target_label,
        al.details, al.ip_address, al.status, al.created_at
      FROM activity_logs al
      ${where}
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), parseInt(offset)]
    );

    // Parse JSON details safely
    const enriched = logs.map(log => ({
      ...log,
      details: typeof log.details === 'string'
        ? safeJsonParse(log.details)
        : log.details,
    }));

    const [countRows] = await pool.query(
      `SELECT COUNT(*) as total FROM activity_logs al ${where}`,
      params
    );

    res.json({
      success: true,
      count: enriched.length,
      total: countRows[0].total,
      logs: enriched,
    });
  } catch (err) {
    console.error('listLogs error:', err);
    res.status(500).json({ success: false, message: 'Failed to load activity logs.' });
  }
};

/**
 * GET /api/activity-logs/summary
 * Returns counts by action_type for the period
 */
exports.getSummary = async (req, res) => {
  try {
    const { days = 7 } = req.query;

    const [byAction] = await pool.query(
      `SELECT action_type, COUNT(*) as count
       FROM activity_logs
       WHERE created_at >= NOW() - INTERVAL ? DAY
       GROUP BY action_type
       ORDER BY count DESC`,
      [parseInt(days)]
    );

    const [byUser] = await pool.query(
      `SELECT user_id, user_full_name, user_role, COUNT(*) as count
       FROM activity_logs
       WHERE created_at >= NOW() - INTERVAL ? DAY AND user_id IS NOT NULL
       GROUP BY user_id, user_full_name, user_role
       ORDER BY count DESC
       LIMIT 10`,
      [parseInt(days)]
    );

    const [byHour] = await pool.query(
      `SELECT HOUR(created_at) as hour, COUNT(*) as count
       FROM activity_logs
       WHERE created_at >= NOW() - INTERVAL ? DAY
       GROUP BY HOUR(created_at)
       ORDER BY hour`,
      [parseInt(days)]
    );

    res.json({
      success: true,
      by_action: byAction,
      top_users: byUser,
      by_hour: byHour,
    });
  } catch (err) {
    console.error('getSummary error:', err);
    res.status(500).json({ success: false, message: 'Failed to load summary.' });
  }
};

function safeJsonParse(str) {
  if (!str) return null;
  try { return JSON.parse(str); } catch { return null; }
}
