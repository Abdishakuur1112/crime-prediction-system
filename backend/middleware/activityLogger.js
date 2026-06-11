const { pool } = require('../config/database');

/**
 * Log an activity to the activity_logs table.
 * Designed to NEVER throw — logging failures are silent.
 *
 * @param {Object} options
 * @param {Object} options.req - Express request (for user/ip)
 * @param {string} options.actionType - Short code (e.g. 'login', 'create_user')
 * @param {string} options.description - Human-readable description
 * @param {string} [options.targetType] - Target entity type
 * @param {number} [options.targetId] - Target entity id
 * @param {string} [options.targetLabel] - Display label for target
 * @param {Object} [options.details] - Extra context (JSON-safe)
 * @param {string} [options.status='success'] - 'success' or 'failure'
 */
async function logActivity({
  req,
  actionType,
  description,
  targetType = null,
  targetId = null,
  targetLabel = null,
  details = null,
  status = 'success',
  actorId,
  actorName,
  actorRole,
}) {
  try {
    const user = req?.user || {};
    const ip = req?.ip || req?.connection?.remoteAddress || null;
    const userAgent = req?.headers?.['user-agent'] || null;

    // actor* args override req.user (used for unauthenticated events, e.g. civilian)
    const uId = actorId !== undefined ? actorId : (user.id || null);
    const uName = actorName !== undefined ? actorName : (user.full_name || null);
    const uRole = actorRole !== undefined ? actorRole : (user.role || null);

    await pool.query(
      `INSERT INTO activity_logs (
        user_id, user_full_name, user_role,
        action_type, action_description,
        target_type, target_id, target_label,
        details, ip_address, user_agent, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uId,
        uName,
        uRole,
        actionType,
        description,
        targetType,
        targetId,
        targetLabel,
        details ? JSON.stringify(details) : null,
        ip,
        userAgent,
        status,
      ]
    );
  } catch (err) {
    // Never crash on logging failures
    console.error('[activityLogger] Failed to log:', err.message);
  }
}

/**
 * Update user's last_active_at timestamp.
 * Called from auth middleware on every authenticated request (throttled).
 */
async function touchUserActivity(userId) {
  if (!userId) return;
  try {
    await pool.query(
      'UPDATE users SET last_active_at = NOW() WHERE id = ?',
      [userId]
    );
  } catch (err) {
    // Silent
  }
}

module.exports = { logActivity, touchUserActivity };
