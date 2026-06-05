const { pool } = require('../config/database');

/**
 * GET /api/chat/messages
 * Fetch recent chat messages (shared channel).
 * Query: ?before=<id> for pagination (older messages).
 */
const listMessages = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const before = req.query.before ? parseInt(req.query.before) : null;

    let query = `
      SELECT m.id, m.user_id, m.message, m.created_at,
             u.full_name, u.service_id, u.role, u.rank,
             d.name as district_name
      FROM chat_messages m
      JOIN users u ON m.user_id = u.id
      LEFT JOIN districts d ON u.district_id = d.id
    `;
    const params = [];

    if (before) {
      query += ' WHERE m.id < ?';
      params.push(before);
    }

    query += ' ORDER BY m.id DESC LIMIT ?';
    params.push(limit);

    
    if (!['admin', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Chat is restricted to administrators only.',
      });
    }

    const [rows] = await pool.query(query, params);
    // Return oldest-first for chronological rendering
    res.json({ success: true, messages: rows.reverse() });
  } catch (error) {
    console.error('List chat messages error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch messages.' });
  }
};

/**
 * POST /api/chat/messages
 * Post a new message to the shared channel.
 * Broadcasts via Socket.io to all connected users.
 */
const sendMessage = async (req, res) => {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Message cannot be empty.' });
    }
    if (message.length > 1000) {
      return res.status(400).json({ success: false, message: 'Message too long (max 1000 chars).' });
    }

    const [result] = await pool.query(
      'INSERT INTO chat_messages (user_id, message) VALUES (?, ?)',
      [req.user.id, message.trim()]
    );

    // Fetch the full message with user info
    const [rows] = await pool.query(`
      SELECT m.id, m.user_id, m.message, m.created_at,
             u.full_name, u.service_id, u.role, u.rank,
             d.name as district_name
      FROM chat_messages m
      JOIN users u ON m.user_id = u.id
      LEFT JOIN districts d ON u.district_id = d.id
      WHERE m.id = ?
    `, [result.insertId]);

    const messageObj = rows[0];

    // Broadcast to all connected clients
    const io = req.app.get('io');
    if (io) io.emit('chat_message', messageObj);

    res.json({ success: true, message: messageObj });
  } catch (error) {
    console.error('Send chat message error:', error);
    res.status(500).json({ success: false, message: 'Failed to send message.' });
  }
};

module.exports = { listMessages, sendMessage };
