const bcrypt = require('bcrypt');
const { pool } = require('../config/database');

/**
 * GET /api/users
 * List all users (admin only)
 */
const listUsers = async (req, res) => {
  try {
    const { role, district_id, is_active, search } = req.query;
    let query = `
      SELECT u.id, u.service_id, u.full_name, u.email, u.phone, u.role, u.rank,
             u.district_id, d.name as district_name, u.is_active, u.last_login, u.created_at,
             (SELECT COUNT(*) FROM crime_reports WHERE reported_by = u.id) as reports_count
      FROM users u
      LEFT JOIN districts d ON u.district_id = d.id
      WHERE 1=1
    `;
    const params = [];

    // A regular admin manages officers only; super_admin sees every role.
    if (req.user.role !== 'super_admin') {
      query += ` AND u.role = 'officer'`;
    }

    if (role) { query += ' AND u.role = ?'; params.push(role); }
    if (district_id) { query += ' AND u.district_id = ?'; params.push(district_id); }
    if (is_active !== undefined) { query += ' AND u.is_active = ?'; params.push(is_active === 'true'); }
    if (search) {
      query += ' AND (u.full_name LIKE ? OR u.email LIKE ? OR u.service_id LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += ' ORDER BY u.created_at DESC';

    const [rows] = await pool.query(query, params);
    res.json({ success: true, count: rows.length, users: rows });
  } catch (error) {
    console.error('List users error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch users.' });
  }
};

/**
 * GET /api/users/:id
 * Get user details
 */
const getUser = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.service_id, u.full_name, u.email, u.phone, u.role, u.rank,
              u.district_id, d.name as district_name, u.is_active, u.last_login, u.created_at
       FROM users u
       LEFT JOIN districts d ON u.district_id = d.id
       WHERE u.id = ?`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    res.json({ success: true, user: rows[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch user.' });
  }
};

/**
 * POST /api/users
 * Create a new user (admin only)
 */
/**
 * Generate the next sequential service ID for a prefix, e.g. SPF-0004, CMD-003.
 */
async function nextServiceId(prefix, pad) {
  const [rows] = await pool.query(
    'SELECT service_id FROM users WHERE service_id LIKE ?',
    [prefix + '%']
  );
  let max = 0;
  const re = new RegExp('^' + prefix.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + '(\\d+)$');
  for (const r of rows) {
    const m = (r.service_id || '').match(re);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return prefix + String(max + 1).padStart(pad, '0');
}

const createUser = async (req, res) => {
  try {
    let { service_id, full_name, email, phone, password, role, rank, district_id } = req.body;

    if (!full_name || !email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: 'Required fields: full_name, email, password, role.'
      });
    }

    // Only a super admin may create admin / super_admin / commander accounts.
    if (['admin', 'super_admin', 'commander'].includes(role) && req.user.role !== 'super_admin') {
      return res.status(403).json({
        success: false,
        message: `Only a super admin can create a ${role} account.`
      });
    }

    // Auto-generate the service ID for officers (SPF-####) and commanders (CMD-###).
    if (!service_id || !service_id.trim()) {
      if (role === 'officer') service_id = await nextServiceId('SPF-', 4);
      else if (role === 'commander') service_id = await nextServiceId('CMD-', 3);
      else return res.status(400).json({ success: false, message: 'service_id is required.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [result] = await pool.query(
      `INSERT INTO users (service_id, full_name, email, phone, password, role, \`rank\`, district_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [service_id, full_name, email, phone, hashedPassword, role, rank, district_id || null]
    );

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, 'CREATE_USER', 'users', result.insertId, `Created user: ${full_name}`]
    );

    res.status(201).json({
      success: true,
      message: 'User created successfully',
      user_id: result.insertId
    });
  } catch (error) {
    console.error('Create user error:', error);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'A user with that email or service ID already exists.'
      });
    }
    res.status(500).json({ success: false, message: 'Failed to create user.' });
  }
};

/**
 * PUT /api/users/:id
 * Update user information
 */
const updateUser = async (req, res) => {
  try {
    const { full_name, email, phone, role, rank, district_id, is_active, password } = req.body;
    const userId = req.params.id;

    const fields = [];
    const values = [];

    if (full_name !== undefined) { fields.push('full_name = ?'); values.push(full_name); }
    if (email !== undefined) { fields.push('email = ?'); values.push(email); }
    if (phone !== undefined) { fields.push('phone = ?'); values.push(phone); }
    if (role !== undefined) { fields.push('role = ?'); values.push(role); }
    if (rank !== undefined) { fields.push('`rank` = ?'); values.push(rank); }
    if (district_id !== undefined) { fields.push('district_id = ?'); values.push(district_id); }
    if (is_active !== undefined) { fields.push('is_active = ?'); values.push(is_active); }
    if (password) {
      const hashed = await bcrypt.hash(password, 10);
      fields.push('password = ?');
      values.push(hashed);
    }

    if (fields.length === 0) {
      return res.status(400).json({ success: false, message: 'No fields to update.' });
    }

    values.push(userId);

    await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?)',
      [req.user.id, 'UPDATE_USER', 'users', userId]
    );

    res.json({ success: true, message: 'User updated successfully' });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ success: false, message: 'Failed to update user.' });
  }
};

/**
 * DELETE /api/users/:id
 * Soft-delete (deactivate) a user
 */
const deleteUser = async (req, res) => {
  try {
    if (parseInt(req.params.id) === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot deactivate your own account.'
      });
    }

    await pool.query('UPDATE users SET is_active = FALSE WHERE id = ?', [req.params.id]);

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES (?, ?, ?, ?)',
      [req.user.id, 'DEACTIVATE_USER', 'users', req.params.id]
    );

    res.json({ success: true, message: 'User deactivated successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to deactivate user.' });
  }
};

/**
 * PUT /api/users/me
 * Update own profile (name + phone). Officers and admins both allowed.
 */
const updateProfile = async (req, res) => {
  try {
    const { full_name, phone } = req.body;

    if (!full_name || !full_name.trim()) {
      return res.status(400).json({ success: false, message: 'Full name is required.' });
    }

    await pool.query(
      'UPDATE users SET full_name = ?, phone = ? WHERE id = ?',
      [full_name.trim(), phone ? phone.trim() : null, req.user.id]
    );

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'UPDATE_PROFILE', 'Updated own profile']
    );

    const [rows] = await pool.query(
      'SELECT id, service_id, full_name, email, phone, role, rank, district_id FROM users WHERE id = ?',
      [req.user.id]
    );

    res.json({ success: true, message: 'Profile updated successfully.', user: rows[0] });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ success: false, message: 'Failed to update profile.' });
  }
};

/**
 * PUT /api/users/me/password
 * Change own password. Requires current password.
 */
const changePassword = async (req, res) => {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return res.status(400).json({
        success: false,
        message: 'Both current and new password are required.'
      });
    }
    if (new_password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'New password must be at least 8 characters.'
      });
    }

    const [rows] = await pool.query(
      'SELECT password_hash FROM users WHERE id = ?',
      [req.user.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const isMatch = await bcrypt.compare(current_password, rows[0].password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect.' });
    }

    const newHash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'CHANGE_PASSWORD', 'Changed own password']
    );

    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ success: false, message: 'Failed to change password.' });
  }
};

module.exports = { listUsers, getUser, createUser, updateUser, deleteUser, updateProfile, changePassword };
