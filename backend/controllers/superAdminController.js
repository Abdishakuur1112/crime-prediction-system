const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');
const { logActivity } = require('../middleware/activityLogger');
const { canCreateRole, canManageUser } = require('../middleware/roleGuard');

// ===========================================================
// GET /api/super-admin/users  (list with filters)
// ===========================================================
exports.listAllUsers = async (req, res) => {
  try {
    const { role, district_id, suspended, search } = req.query;
    const conditions = [];
    const params = [];

    if (role) {
      conditions.push('u.role = ?');
      params.push(role);
    }
    if (district_id) {
      conditions.push('u.district_id = ?');
      params.push(district_id);
    }
    if (suspended === 'true') {
      conditions.push('u.is_suspended = TRUE');
    } else if (suspended === 'false') {
      conditions.push('u.is_suspended = FALSE');
    }
    if (search) {
      conditions.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.service_id LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [users] = await pool.query(
      `SELECT u.id, u.service_id, u.full_name, u.email, u.role, u.rank,
              u.district_id, u.phone,
              u.is_active, u.is_suspended, u.suspended_at, u.suspended_reason,
              u.last_active_at, u.must_change_password,
              u.created_at, u.created_by_user_id,
              d.name as district_name,
              creator.full_name as created_by_name
       FROM users u
       LEFT JOIN districts d ON u.district_id = d.id
       LEFT JOIN users creator ON u.created_by_user_id = creator.id
       ${where}
       ORDER BY FIELD(u.role, 'super_admin', 'admin', 'commander', 'officer'), u.id`,
      params
    );

    res.json({
      success: true,
      count: users.length,
      users,
    });
  } catch (err) {
    console.error('listAllUsers error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch users.' });
  }
};

// ===========================================================
// POST /api/super-admin/users  (create user — super_admin or admin)
// ===========================================================
exports.createUser = async (req, res) => {
  try {
    const {
      service_id, full_name, email, password, role, rank,
      district_id, phone,
    } = req.body;

    // Validation
    if (!service_id || !full_name || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'service_id, full_name, email, password, and role are required.',
      });
    }

    // Permission check
    if (!canCreateRole(req.user.role, role)) {
      await logActivity({
        req, actionType: 'create_user',
        description: `Unauthorized attempt to create ${role}`,
        status: 'failure',
        details: { target_role: role, target_email: email },
      });
      return res.status(403).json({
        success: false,
        message: `Your role (${req.user.role}) cannot create a ${role}.`,
      });
    }

    // Validate password strength
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters.',
      });
    }

    // Check for duplicate email/service_id
    const [existing] = await pool.query(
      'SELECT id FROM users WHERE email = ? OR service_id = ? LIMIT 1',
      [email, service_id]
    );
    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: 'A user with this email or service ID already exists.',
      });
    }

    // Hash password
    const hash = await bcrypt.hash(password, 10);

    // Insert
    const [result] = await pool.query(
      `INSERT INTO users (
        service_id, full_name, email, password, role, \`rank\`,
        district_id, phone, is_active,
        created_by_user_id, must_change_password
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?, TRUE)`,
      [
        service_id, full_name, email, hash, role, rank || null,
        district_id || null, phone || null,
        req.user.id,
      ]
    );

    await logActivity({
      req,
      actionType: 'create_user',
      description: `Created ${role}: ${full_name} (${service_id})`,
      targetType: 'user',
      targetId: result.insertId,
      targetLabel: full_name,
      details: { role, email, district_id: district_id || null },
    });

    res.status(201).json({
      success: true,
      message: `User ${full_name} created successfully.`,
      user_id: result.insertId,
    });
  } catch (err) {
    console.error('createUser error:', err);
    res.status(500).json({ success: false, message: 'Failed to create user.' });
  }
};

// ===========================================================
// PUT /api/super-admin/users/:id  (update user)
// ===========================================================
exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { full_name, email, rank, district_id, phone, is_active } = req.body;

    const [users] = await pool.query('SELECT id, full_name, role FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const target = users[0];

    if (!canManageUser(req.user.role, target.role)) {
      return res.status(403).json({
        success: false,
        message: `Your role cannot manage ${target.role} users.`,
      });
    }

    await pool.query(
      `UPDATE users SET
        full_name = COALESCE(?, full_name),
        email = COALESCE(?, email),
        \`rank\` = COALESCE(?, \`rank\`),
        district_id = COALESCE(?, district_id),
        phone = COALESCE(?, phone),
        is_active = COALESCE(?, is_active)
      WHERE id = ?`,
      [full_name, email, rank, district_id, phone, is_active, id]
    );

    await logActivity({
      req,
      actionType: 'update_user',
      description: `Updated user: ${target.full_name}`,
      targetType: 'user',
      targetId: parseInt(id),
      targetLabel: target.full_name,
      details: req.body,
    });

    res.json({ success: true, message: 'User updated successfully.' });
  } catch (err) {
    console.error('updateUser error:', err);
    res.status(500).json({ success: false, message: 'Failed to update user.' });
  }
};

// ===========================================================
// POST /api/super-admin/users/:id/suspend
// ===========================================================
exports.suspendUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot suspend yourself.' });
    }

    const [users] = await pool.query('SELECT id, full_name, role FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const target = users[0];

    if (!canManageUser(req.user.role, target.role)) {
      return res.status(403).json({
        success: false,
        message: `Your role cannot suspend ${target.role} users.`,
      });
    }

    await pool.query(
      `UPDATE users SET is_suspended = TRUE, suspended_at = NOW(), suspended_reason = ? WHERE id = ?`,
      [reason || null, id]
    );

    await logActivity({
      req,
      actionType: 'suspend_user',
      description: `Suspended ${target.role}: ${target.full_name}`,
      targetType: 'user',
      targetId: parseInt(id),
      targetLabel: target.full_name,
      details: { reason },
    });

    res.json({ success: true, message: `${target.full_name} has been suspended.` });
  } catch (err) {
    console.error('suspendUser error:', err);
    res.status(500).json({ success: false, message: 'Failed to suspend user.' });
  }
};

// ===========================================================
// POST /api/super-admin/users/:id/unsuspend
// ===========================================================
exports.unsuspendUser = async (req, res) => {
  try {
    const { id } = req.params;

    const [users] = await pool.query('SELECT id, full_name, role FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const target = users[0];

    if (!canManageUser(req.user.role, target.role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    await pool.query(
      `UPDATE users SET is_suspended = FALSE, suspended_at = NULL, suspended_reason = NULL WHERE id = ?`,
      [id]
    );

    await logActivity({
      req,
      actionType: 'unsuspend_user',
      description: `Unsuspended user: ${target.full_name}`,
      targetType: 'user',
      targetId: parseInt(id),
      targetLabel: target.full_name,
    });

    res.json({ success: true, message: `${target.full_name} has been reactivated.` });
  } catch (err) {
    console.error('unsuspendUser error:', err);
    res.status(500).json({ success: false, message: 'Failed to unsuspend.' });
  }
};

// ===========================================================
// POST /api/super-admin/users/:id/reset-password
// ===========================================================
exports.resetPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { new_password } = req.body;

    if (!new_password || new_password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 8 characters.',
      });
    }

    const [users] = await pool.query('SELECT id, full_name, role FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const target = users[0];

    if (!canManageUser(req.user.role, target.role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const hash = await bcrypt.hash(new_password, 10);
    await pool.query(
      `UPDATE users SET password = ?, password_changed_at = NOW(), must_change_password = TRUE WHERE id = ?`,
      [hash, id]
    );

    await logActivity({
      req,
      actionType: 'reset_password',
      description: `Reset password for: ${target.full_name}`,
      targetType: 'user',
      targetId: parseInt(id),
      targetLabel: target.full_name,
    });

    res.json({
      success: true,
      message: `Password for ${target.full_name} reset. They must change it on next login.`,
    });
  } catch (err) {
    console.error('resetPassword error:', err);
    res.status(500).json({ success: false, message: 'Failed to reset password.' });
  }
};

// ===========================================================
// DELETE /api/super-admin/users/:id
// ===========================================================
exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot delete yourself.' });
    }

    const [users] = await pool.query('SELECT id, full_name, role FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    const target = users[0];

    if (!canManageUser(req.user.role, target.role)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    // A user may have rows referenced by ON DELETE RESTRICT foreign keys
    // (crime_reports.reported_by, commander_assignments.commander_id /
    // .dispatched_by_officer_id). These must be cleared first or the delete
    // fails. Audit-style FKs (case_history, activity_logs, civilian_messages)
    // are ON DELETE SET NULL and resolve automatically. Done in a transaction
    // so a partial failure rolls back.
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Reassign crime reports filed by this user to the acting admin
      // (reported_by is NOT NULL, so it cannot be set to NULL).
      await conn.query(
        'UPDATE crime_reports SET reported_by = ? WHERE reported_by = ?',
        [req.user.id, id]
      );

      // Remove commander assignments where this user is the commander or the
      // dispatching officer (both RESTRICT).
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

    await logActivity({
      req,
      actionType: 'delete_user',
      description: `Deleted ${target.role}: ${target.full_name}`,
      targetType: 'user',
      targetId: parseInt(id),
      targetLabel: target.full_name,
    });

    res.json({ success: true, message: `${target.full_name} has been deleted.` });
  } catch (err) {
    console.error('deleteUser error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete user.' });
  }
};

// ===========================================================
// GET /api/super-admin/stats  (system overview)
// ===========================================================
exports.getSystemStats = async (req, res) => {
  try {
    // Wrap each query in try/catch so a missing column doesn't break everything
    const safeQuery = async (sql, params = []) => {
      try {
        const [rows] = await pool.query(sql, params);
        return rows;
      } catch (err) {
        console.warn('[getSystemStats] Query failed:', err.message);
        return null;
      }
    };

    const userCounts = await safeQuery(
      `SELECT role, COUNT(*) as count,
        SUM(CASE WHEN is_suspended THEN 1 ELSE 0 END) as suspended,
        SUM(CASE WHEN last_active_at > NOW() - INTERVAL 30 MINUTE THEN 1 ELSE 0 END) as active_now
      FROM users GROUP BY role`
    ) || [];

    // Try multiple date-column variants for the reports table
    let reportStats = await safeQuery(
      `SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status='resolved' THEN 1 ELSE 0 END) as resolved,
        SUM(CASE WHEN occurred_at >= CURDATE() THEN 1 ELSE 0 END) as today
      FROM crime_reports`
    );

    if (!reportStats) {
      reportStats = await safeQuery(
        `SELECT 
          COUNT(*) as total,
          SUM(CASE WHEN status='pending' THEN 1 ELSE 0 END) as pending,
          SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END) as in_progress,
          SUM(CASE WHEN status='resolved' THEN 1 ELSE 0 END) as resolved,
          0 as today
        FROM crime_reports`
      );
    }

    const reports = (reportStats && reportStats[0]) || {
      total: 0, pending: 0, in_progress: 0, resolved: 0, today: 0,
    };

    const recentActivity = await safeQuery(
      `SELECT COUNT(*) as count FROM activity_logs WHERE created_at >= NOW() - INTERVAL 24 HOUR`
    );

    // v74: latest 7 activity log entries for the overview feed
    const recentActivityFeed = await safeQuery(
      `SELECT id, user_full_name, user_role, action_type, action_description, status, created_at
       FROM activity_logs
       ORDER BY created_at DESC
       LIMIT 7`
    ) || [];

    res.json({
      success: true,
      users: userCounts,
      reports,
      activity_24h: (recentActivity && recentActivity[0]?.count) || 0,
      recent_activity: recentActivityFeed,
    });
  } catch (err) {
    console.error('getSystemStats error:', err);
    res.status(500).json({ success: false, message: 'Failed to load stats.' });
  }
};

// ===========================================================
// GET /api/super-admin/next-service-id?role=officer  (v75)
// Auto-generate the next Service ID for a role.
//   super_admin → SUPER-###   admin → ADMIN-###
//   commander   → CMD-###     officer → SPF-####
// Uses MAX existing number per prefix, +1, zero-padded.
// ===========================================================
exports.nextServiceId = async (req, res) => {
  try {
    const role = req.query.role;
    const CONFIG = {
      super_admin: { prefix: 'SUPER-', pad: 3 },
      admin:       { prefix: 'ADMIN-', pad: 3 },
      commander:   { prefix: 'CMD-',   pad: 3 },
      officer:     { prefix: 'SPF-',   pad: 4 },
    };
    const cfg = CONFIG[role];
    if (!cfg) {
      return res.status(400).json({ success: false, message: 'Invalid role.' });
    }

    // Find the highest existing numeric suffix for this prefix
    const [rows] = await pool.query(
      `SELECT service_id FROM users WHERE service_id LIKE ?`,
      [`${cfg.prefix}%`]
    );

    let max = 0;
    for (const r of rows) {
      const m = String(r.service_id).match(new RegExp(`^${cfg.prefix}(\\d+)$`));
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > max) max = n;
      }
    }

    const next = String(max + 1).padStart(cfg.pad, '0');
    res.json({ success: true, service_id: `${cfg.prefix}${next}` });
  } catch (err) {
    console.error('nextServiceId error:', err);
    res.status(500).json({ success: false, message: 'Failed to generate service ID.' });
  }
};
