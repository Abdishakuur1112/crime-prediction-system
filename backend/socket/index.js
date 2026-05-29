const { verifyToken } = require('../config/jwt');
const { pool } = require('../config/database');

/**
 * Initialize Socket.io with authentication & rooms
 */
const initializeSocket = (io) => {
  // Authenticate every socket connection
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) return next(new Error('Authentication required'));

      const decoded = verifyToken(token);
      if (!decoded) return next(new Error('Invalid token'));

      const [rows] = await pool.query(
        'SELECT id, full_name, role, district_id, is_active FROM users WHERE id = ?',
        [decoded.id]
      );

      if (rows.length === 0 || !rows[0].is_active) {
        return next(new Error('User not found or inactive'));
      }

      socket.user = rows[0];
      next();
    } catch (error) {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    console.log(`🔌 User connected: ${user.full_name} (${user.role})`);

    // Join role-based room
    if (user.role === 'admin') {
      socket.join('admins');
    }

    // Join district-based room
    if (user.district_id) {
      socket.join(`district_${user.district_id}`);
    }

    // Join personal room for direct messages
    socket.join(`user_${user.id}`);

    socket.on('disconnect', () => {
      console.log(`🔌 User disconnected: ${user.full_name}`);
    });

    // Allow client to ping for heartbeat
    socket.on('ping', () => socket.emit('pong'));
  });

  console.log('✅ Socket.io initialized');
};

module.exports = { initializeSocket };
