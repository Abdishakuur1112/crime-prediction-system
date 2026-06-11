const bcrypt = require('bcrypt');
const { pool } = require('../config/database');
const { generateToken } = require('../config/jwt');
const { logActivity } = require('../middleware/activityLogger');

/**
 * POST /api/auth/login
 * Login user with email and password
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.'
      });
    }

    const [rows] = await pool.query(
      `SELECT u.*, d.name as district_name
       FROM users u
       LEFT JOIN districts d ON u.district_id = d.id
       WHERE u.email = ?`,
      [email]
    );

    if (rows.length === 0) {
      await logActivity({
        req, actionType: 'login_failed', status: 'failure',
        description: `Failed login attempt for unknown email: ${email}`,
        actorName: email, actorRole: 'unknown',
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.'
      });
    }

    const user = rows[0];

    if (!user.is_active) {
      return res.status(403).json({
        success: false,
        message: 'Your account has been deactivated. Contact administrator.'
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      await logActivity({
        req, actionType: 'login_failed', status: 'failure',
        description: `Failed login (wrong password): ${user.full_name}`,
        actorId: user.id, actorName: user.full_name, actorRole: user.role,
        targetType: 'user', targetId: user.id, targetLabel: user.full_name,
      });
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials.'
      });
    }

    // Update last login
    await pool.query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

    // Log this login action
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, ip_address) VALUES (?, ?, ?)',
      [user.id, 'LOGIN', req.ip]
    );

    await logActivity({
      req, actionType: 'login', status: 'success',
      description: `${user.full_name} logged in`,
      actorId: user.id, actorName: user.full_name, actorRole: user.role,
      targetType: 'user', targetId: user.id, targetLabel: user.full_name,
    });

    const token = generateToken({
      id: user.id,
      email: user.email,
      role: user.role
    });

    delete user.password;

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Login failed.' });
  }
};

/**
 * GET /api/auth/me
 * Get the currently authenticated user
 */
const me = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.service_id, u.full_name, u.email, u.phone, u.role, u.rank,
              u.district_id, u.is_active, u.last_login, d.name as district_name
       FROM users u
       LEFT JOIN districts d ON u.district_id = d.id
       WHERE u.id = ?`,
      [req.user.id]
    );

    res.json({
      success: true,
      user: rows[0]
    });
  } catch (error) {
    console.error('Me error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch user.' });
  }
};

/**
 * POST /api/auth/logout
 * Log out (clears server-side audit, client clears token)
 */
const logout = async (req, res) => {
  try {
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, ip_address) VALUES (?, ?, ?)',
      [req.user.id, 'LOGOUT', req.ip]
    );
    res.json({ success: true, message: 'Logout successful' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Logout failed.' });
  }
};

module.exports = { login, me, logout };
