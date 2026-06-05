const { pool } = require('../config/database');

/**
 * AUTO ACTIVITY LOGGER MIDDLEWARE
 * 
 * Wraps res.json so that successful mutations are logged AFTER
 * authenticate has run (so req.user is available).
 * 
 * Install in server.js BEFORE routes are mounted:
 *   const autoActivityLogger = require('./middleware/autoActivityLogger');
 *   app.use('/api', autoActivityLogger);
 *   ... then mount routes ...
 */

// Map URL patterns to action types and descriptions
const ACTION_MAP = [
  // Reports
  { pattern: /^POST \/api\/reports$/,                  action: 'create_report',    desc: 'Created new crime report',           target: 'crime_report' },
  { pattern: /^PUT \/api\/reports\/\d+\/status$/,      action: 'update_status',    desc: 'Updated report status',              target: 'crime_report' },
  { pattern: /^PUT \/api\/reports\/\d+$/,              action: 'update_report',    desc: 'Updated report',                     target: 'crime_report' },
  { pattern: /^DELETE \/api\/reports\/\d+$/,           action: 'delete_report',    desc: 'Deleted report',                     target: 'crime_report' },

  // Orders
  { pattern: /^POST \/api\/orders$/,                   action: 'send_order',       desc: 'Sent order to officers',             target: 'order' },
  { pattern: /^POST \/api\/orders\/\d+\/reply$/,       action: 'reply_order',      desc: 'Replied to order',                   target: 'order' },
  { pattern: /^POST \/api\/orders\/\d+\/read$/,        action: 'read_order',       desc: 'Marked order as read',               target: 'order' },

  // Alerts
  { pattern: /^PUT \/api\/alerts\/\d+\/read$/,         action: 'read_alert',       desc: 'Marked alert as read',               target: 'alert' },
  { pattern: /^PUT \/api\/alerts\/read-all$/,          action: 'read_all_alerts',  desc: 'Marked all alerts as read',          target: 'alert' },

  // Chat
  { pattern: /^POST \/api\/chat\/messages$/,           action: 'send_message',     desc: 'Sent chat message',                  target: 'chat_message' },

  // Legacy users routes
  { pattern: /^POST \/api\/users$/,                    action: 'create_user',      desc: 'Created user',                       target: 'user' },
  { pattern: /^PUT \/api\/users\/\d+$/,                action: 'update_user',      desc: 'Updated user',                       target: 'user' },
  { pattern: /^DELETE \/api\/users\/\d+$/,             action: 'delete_user',      desc: 'Deleted user',                       target: 'user' },
  { pattern: /^PUT \/api\/users\/me$/,                 action: 'update_profile',   desc: 'Updated own profile',                target: 'user' },
  { pattern: /^PUT \/api\/users\/me\/password$/,       action: 'change_password',  desc: 'Changed own password',               target: 'user' },

  // Predictions
  { pattern: /^POST \/api\/predictions\/run$/,         action: 'run_predictions',  desc: 'Triggered AI predictions',           target: 'system' },
];

const autoActivityLogger = (req, res, next) => {
  // Skip GET requests (only log mutations)
  if (req.method === 'GET') return next();

  const route = `${req.method} ${req.originalUrl.split('?')[0]}`;

  // Find matching action
  const match = ACTION_MAP.find(m => m.pattern.test(route));
  if (!match) return next();

  // Wrap res.json — at THIS point req.user is NOT YET set,
  // but it WILL be set by the time the wrapped function is called.
  const originalJson = res.json.bind(res);
  res.json = (body) => {
    // Now req.user IS set (by authenticate middleware)
    if (!req.user) {
      // No authenticated user — skip logging
      return originalJson(body);
    }

    // Only log successful responses
    const isSuccess = res.statusCode >= 200 && res.statusCode < 300 && body?.success !== false;
    
    if (isSuccess) {
      const targetId = extractTargetId(req.path);
      const targetLabel = body?.report?.report_code || body?.order?.subject || body?.message || null;

      // Fire and forget — don't block response
      logToDatabase({
        user_id: req.user.id,
        user_full_name: req.user.full_name,
        user_role: req.user.role,
        action_type: match.action,
        action_description: match.desc,
        target_type: match.target,
        target_id: targetId,
        target_label: typeof targetLabel === 'string' ? targetLabel.substring(0, 200) : null,
        details: {
          method: req.method,
          path: req.path,
          body: sanitizeBody(req.body),
        },
        ip_address: req.ip || req.connection?.remoteAddress,
        user_agent: req.headers?.['user-agent'],
        status: 'success',
      });
    }

    return originalJson(body);
  };

  next();
};

function extractTargetId(path) {
  const match = path.match(/\/(\d+)(?:\/|$)/);
  return match ? parseInt(match[1]) : null;
}

function sanitizeBody(body) {
  if (!body || typeof body !== 'object') return null;
  const sanitized = { ...body };
  // Never log passwords
  delete sanitized.password;
  delete sanitized.new_password;
  delete sanitized.current_password;
  return sanitized;
}

async function logToDatabase(data) {
  try {
    await pool.query(
      `INSERT INTO activity_logs (
        user_id, user_full_name, user_role, action_type, action_description,
        target_type, target_id, target_label, details, ip_address, user_agent, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.user_id, data.user_full_name, data.user_role,
        data.action_type, data.action_description,
        data.target_type, data.target_id, data.target_label,
        JSON.stringify(data.details),
        data.ip_address, data.user_agent, data.status,
      ]
    );
  } catch (err) {
    // Silent — never break the request
    console.warn('[autoActivityLogger] Failed:', err.message);
  }
}

module.exports = autoActivityLogger;
