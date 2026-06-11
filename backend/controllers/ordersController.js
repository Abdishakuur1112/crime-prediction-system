const { pool } = require('../config/database');
const { logActivity } = require('../middleware/activityLogger');

/**
 * Resolve which officer IDs receive a given target spec.
 * targetDistricts: 'all' | comma-separated list of district IDs (e.g. '1,3,5')
 */
async function resolveRecipients(targetDistricts) {
  let query;
  let params = [];
  if (!targetDistricts || targetDistricts === 'all') {
    query = `SELECT id, district_id FROM users WHERE role = 'officer' AND is_active = 1`;
  } else {
    const ids = targetDistricts.split(',').map(s => parseInt(s.trim())).filter(n => !isNaN(n));
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(',');
    query = `SELECT id, district_id FROM users
             WHERE role = 'officer' AND is_active = 1
               AND district_id IN (${placeholders})`;
    params = ids;
  }
  const [rows] = await pool.query(query, params);
  return rows;
}

/**
 * POST /api/orders  (admin only)
 * Send a new order to one or more districts.
 * Body: { subject, message, priority, target_districts }
 *   target_districts: 'all' or array of district IDs or comma-string
 */
const sendOrder = async (req, res) => {
  try {
    let { subject, message, priority = 'normal', target_districts } = req.body;

    if (!subject || !subject.trim()) {
      return res.status(400).json({ success: false, message: 'Subject is required.' });
    }
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Message is required.' });
    }
    if (!['normal', 'urgent'].includes(priority)) priority = 'normal';

    // Normalise target_districts to a string ('all' or '1,2,3')
    let targetSpec;
    if (Array.isArray(target_districts)) {
      if (target_districts.length === 0) {
        return res.status(400).json({ success: false, message: 'Pick at least one district (or "all").' });
      }
      targetSpec = target_districts.includes('all') ? 'all' : target_districts.join(',');
    } else if (typeof target_districts === 'string' && target_districts.trim()) {
      targetSpec = target_districts.trim();
    } else {
      return res.status(400).json({ success: false, message: 'Target districts required.' });
    }

    // Find recipients before inserting so we can warn if nothing matches
    const recipients = await resolveRecipients(targetSpec);
    if (recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No active officers in the selected districts.',
      });
    }

    // Insert the order itself
    const [result] = await pool.query(
      `INSERT INTO orders (sender_id, subject, message, priority, target_districts)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, subject.trim(), message.trim(), priority, targetSpec]
    );
    const orderId = result.insertId;

    // Insert one recipient row per officer (batch)
    const values = recipients.map(r => [orderId, r.id]);
    await pool.query(
      `INSERT INTO order_recipients (order_id, officer_id) VALUES ?`,
      [values]
    );

    // Audit log
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, 'SEND_ORDER', 'orders', orderId,
       `${priority.toUpperCase()} order to ${recipients.length} officers (target: ${targetSpec})`]
    );

    // Real-time delivery via Socket.io
    const io = req.app.get('io');
    if (io) {
      const payload = {
        order_id: orderId,
        subject: subject.trim(),
        priority,
        from: req.user.full_name,
      };
      for (const r of recipients) {
        io.to(`user_${r.id}`).emit('new_order', payload);
      }
    }

    res.json({
      success: true,
      message: `Order sent to ${recipients.length} officer${recipients.length > 1 ? 's' : ''}.`,
      order_id: orderId,
      recipient_count: recipients.length,
    });

    await logActivity({
      req, actionType: 'order_sent', status: 'success',
      description: `${req.user.full_name} sent ${priority} order "${subject.trim()}" to ${recipients.length} officer(s)`,
      targetType: 'order', targetId: orderId, targetLabel: subject.trim(),
      details: { priority, target: targetSpec, recipients: recipients.length },
    });
  } catch (error) {
    console.error('Send order error:', error);
    res.status(500).json({ success: false, message: 'Failed to send order.' });
  }
};

/**
 * GET /api/orders
 * - Admin: returns all orders they sent, with recipient/reply stats.
 * - Officer: returns orders addressed to them, with their own reply status.
 */
const listOrders = async (req, res) => {
  try {
    const isAdmin = req.user.role === 'admin';

    if (isAdmin) {
      const [orders] = await pool.query(`
        SELECT o.*, u.full_name as sender_name,
               (SELECT COUNT(*) FROM order_recipients WHERE order_id = o.id) as recipient_count,
               (SELECT COUNT(*) FROM order_recipients WHERE order_id = o.id AND reply_status != 'pending') as replied_count,
               (SELECT COUNT(*) FROM order_recipients WHERE order_id = o.id AND is_read = 1) as read_count
        FROM orders o
        JOIN users u ON o.sender_id = u.id
        ORDER BY o.created_at DESC
        LIMIT 100
      `);
      return res.json({ success: true, orders, viewer: 'admin' });
    }

    // Officer view — their personal inbox
    const [orders] = await pool.query(`
      SELECT o.id, o.subject, o.message, o.priority, o.created_at,
             u.full_name as sender_name, u.rank as sender_rank,
             r.id as recipient_id, r.is_read, r.read_at,
             r.reply_status, r.reply_message, r.replied_at
      FROM order_recipients r
      JOIN orders o ON r.order_id = o.id
      JOIN users u ON o.sender_id = u.id
      WHERE r.officer_id = ?
      ORDER BY o.created_at DESC
      LIMIT 100
    `, [req.user.id]);

    const [unread] = await pool.query(
      `SELECT COUNT(*) as cnt FROM order_recipients WHERE officer_id = ? AND is_read = 0`,
      [req.user.id]
    );

    res.json({
      success: true,
      orders,
      viewer: 'officer',
      unread_count: unread[0].cnt,
    });
  } catch (error) {
    console.error('List orders error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch orders.' });
  }
};

/**
 * GET /api/orders/:id
 * Detail view. Admin sees all recipients + their replies.
 * Officer sees just their own row + the order body.
 */
const getOrder = async (req, res) => {
  try {
    const orderId = req.params.id;
    const isAdmin = req.user.role === 'admin';

    const [orders] = await pool.query(`
      SELECT o.*, u.full_name as sender_name, u.rank as sender_rank
      FROM orders o
      JOIN users u ON o.sender_id = u.id
      WHERE o.id = ?
    `, [orderId]);

    if (orders.length === 0) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const order = orders[0];

    if (isAdmin) {
      const [recipients] = await pool.query(`
        SELECT r.*, u.full_name as officer_name, u.service_id, d.name as district_name
        FROM order_recipients r
        JOIN users u ON r.officer_id = u.id
        LEFT JOIN districts d ON u.district_id = d.id
        WHERE r.order_id = ?
        ORDER BY r.replied_at DESC, u.full_name
      `, [orderId]);

      return res.json({ success: true, order, recipients });
    }

    // Officer view — only their own row
    const [own] = await pool.query(`
      SELECT * FROM order_recipients WHERE order_id = ? AND officer_id = ?
    `, [orderId, req.user.id]);

    if (own.length === 0) {
      return res.status(403).json({ success: false, message: 'This order is not addressed to you.' });
    }

    res.json({ success: true, order, my_status: own[0] });
  } catch (error) {
    console.error('Get order error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch order.' });
  }
};

/**
 * POST /api/orders/:id/read
 * Officer marks the order as read (called when they open it).
 */
const markRead = async (req, res) => {
  try {
    await pool.query(
      `UPDATE order_recipients SET is_read = 1, read_at = NOW()
       WHERE order_id = ? AND officer_id = ? AND is_read = 0`,
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Mark order read error:', error);
    res.status(500).json({ success: false, message: 'Failed to mark as read.' });
  }
};

/**
 * POST /api/orders/:id/reply
 * Officer replies to an order.
 * Body: { reply_status: 'yes_sir'|'acknowledged'|'need_info', reply_message?: string }
 */
const replyToOrder = async (req, res) => {
  try {
    const { reply_status, reply_message } = req.body;
    const orderId = req.params.id;

    const allowed = ['yes_sir', 'acknowledged', 'need_info'];
    if (!allowed.includes(reply_status)) {
      return res.status(400).json({
        success: false,
        message: `Reply status must be one of: ${allowed.join(', ')}`,
      });
    }

    // Verify the officer is actually a recipient
    const [existing] = await pool.query(
      `SELECT id FROM order_recipients WHERE order_id = ? AND officer_id = ?`,
      [orderId, req.user.id]
    );
    if (existing.length === 0) {
      return res.status(403).json({ success: false, message: 'This order is not addressed to you.' });
    }

    await pool.query(
      `UPDATE order_recipients
       SET reply_status = ?, reply_message = ?, replied_at = NOW(),
           is_read = 1, read_at = COALESCE(read_at, NOW())
       WHERE order_id = ? AND officer_id = ?`,
      [reply_status, reply_message ? reply_message.trim() : null, orderId, req.user.id]
    );

    // Fetch sender to notify them
    const [orderRows] = await pool.query(
      `SELECT o.sender_id, o.subject FROM orders o WHERE o.id = ?`,
      [orderId]
    );

    const io = req.app.get('io');
    if (io && orderRows[0]) {
      io.to(`user_${orderRows[0].sender_id}`).emit('order_reply', {
        order_id: orderId,
        order_subject: orderRows[0].subject,
        officer_id: req.user.id,
        officer_name: req.user.full_name,
        reply_status,
        reply_message: reply_message || null,
      });
    }

    res.json({ success: true, message: 'Reply sent.' });
  } catch (error) {
    console.error('Reply to order error:', error);
    res.status(500).json({ success: false, message: 'Failed to send reply.' });
  }
};

module.exports = { sendOrder, listOrders, getOrder, markRead, replyToOrder };
