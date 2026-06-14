// ============================================================
// civilianManagementController.js (v73)
// Super Admin — manage civilian self-registered accounts:
// list, suspend/unsuspend, reset password, delete.
// ============================================================

const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');
const { logActivity } = require('../middleware/activityLogger');

// GET /api/civilian-management
exports.listCivilians = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT cu.id, cu.full_name, cu.phone, cu.email, cu.is_verified, cu.is_suspended,
              cu.avatar_path, cu.created_at, cu.last_login_at,
              (SELECT COUNT(*) FROM civilian_reports cr WHERE cr.civilian_user_id = cu.id) AS report_count
       FROM civilian_users cu
       ORDER BY cu.created_at DESC`
    );
    res.json({ success: true, civilians: rows });
  } catch (err) {
    console.error('listCivilians error:', err);
    res.status(500).json({ success: false, message: 'Failed to load civilian accounts.' });
  }
};

// PUT /api/civilian-management/:id/suspend   body: { suspend: true|false }
exports.toggleSuspend = async (req, res) => {
  try {
    const { id } = req.params;
    const suspend = req.body.suspend ? 1 : 0;

    const [rows] = await pool.query('SELECT full_name FROM civilian_users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Account lama helin.' });
    }

    await pool.query('UPDATE civilian_users SET is_suspended = ? WHERE id = ?', [suspend, id]);

    await logActivity({
      req,
      actionType: suspend ? 'civilian_suspended' : 'civilian_unsuspended',
      status: 'success',
      description: `${req.user.full_name} ${suspend ? 'suspended' : 'unsuspended'} civilian account: ${rows[0].full_name}`,
      targetType: 'civilian_user', targetId: parseInt(id), targetLabel: rows[0].full_name,
    });

    res.json({
      success: true,
      message: suspend ? 'Account waa la hakiyay (suspended).' : 'Account waa la furay (unsuspended).',
    });
  } catch (err) {
    console.error('toggleSuspend error:', err);
    res.status(500).json({ success: false, message: 'Failed to update account.' });
  }
};

// PUT /api/civilian-management/:id/reset-password   body: { new_password }
exports.resetPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { new_password } = req.body;

    if (!new_password || String(new_password).length < 6) {
      return res.status(400).json({ success: false, message: 'Password-ku waa inuu ugu yaraan 6 xaraf ka koobnaadaa.' });
    }

    const [rows] = await pool.query('SELECT full_name FROM civilian_users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Account lama helin.' });
    }

    const hashed = await bcrypt.hash(String(new_password), 10);
    await pool.query('UPDATE civilian_users SET password = ? WHERE id = ?', [hashed, id]);

    await logActivity({
      req, actionType: 'civilian_password_reset', status: 'success',
      description: `${req.user.full_name} reset password for civilian account: ${rows[0].full_name}`,
      targetType: 'civilian_user', targetId: parseInt(id), targetLabel: rows[0].full_name,
    });

    res.json({ success: true, message: 'Password-ka waa la beddelay.' });
  } catch (err) {
    console.error('resetPassword error:', err);
    res.status(500).json({ success: false, message: 'Failed to reset password.' });
  }
};

// DELETE /api/civilian-management/:id
// Account kaliya tirtir; reports → anonymous (civilian_user_id = NULL)
exports.deleteCivilian = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query('SELECT full_name FROM civilian_users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Account lama helin.' });
    }

    // Detach reports first (keep history — they become anonymous)
    await pool.query('UPDATE civilian_reports SET civilian_user_id = NULL WHERE civilian_user_id = ?', [id]);
    await pool.query('DELETE FROM civilian_users WHERE id = ?', [id]);

    await logActivity({
      req, actionType: 'civilian_deleted', status: 'success',
      description: `${req.user.full_name} deleted civilian account: ${rows[0].full_name} (reports kept as anonymous)`,
      targetType: 'civilian_user', targetId: parseInt(id), targetLabel: rows[0].full_name,
    });

    res.json({ success: true, message: 'Account waa la tirtiray. Warbixinnadiisii waxay noqdeen anonymous.' });
  } catch (err) {
    console.error('deleteCivilian error:', err);
    res.status(500).json({ success: false, message: 'Failed to delete account.' });
  }
};
