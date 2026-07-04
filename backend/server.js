// ==========================================================
// SERVER.JS — Crime Intelligence Platform (SPF)
// Complete with v17a + v17b
// IMPORTANT: Order of routes matters!
// Public routes MUST come before /api catch-all routes
// ==========================================================

const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
require('dotenv').config();

// ========== Route imports ==========
const authRoutes = require('./routes/authRoutes');
const usersRoutes = require('./routes/usersRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const alertsRoutes = require('./routes/alertsRoutes');
const chatRoutes = require('./routes/chatRoutes');
const ordersRoutes = require('./routes/ordersRoutes');
const superAdminRoutes = require('./routes/superAdminRoutes');
const activityLogRoutes = require('./routes/activityLogRoutes');
const civilianPublicRoutes = require('./routes/civilianPublicRoutes');
const civilianRoutes = require('./routes/civilianRoutes');
const commanderRoutes = require('./routes/commanderRoutes');
const systemRoutes = require('./routes/systemRoutes'); // v87: email diagnostics

// ========== App setup ==========
const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
});

// ========== Middleware ==========
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve uploaded photos (civilian portal)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Attach io to app for use in controllers
app.set('io', io);

// ========== Routes ==========
// ⭐ PUBLIC ROUTES FIRST (no auth)
app.use('/api/public', civilianPublicRoutes);

// ========== Authenticated routes ==========
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/activity-logs', activityLogRoutes);
app.use('/api/civilian-management', require('./routes/civilianManagementRoutes'));
app.use('/api/civilian-reports', civilianRoutes);
app.use('/api/commander', commanderRoutes);
app.use('/api/system', systemRoutes); // v87: admin-only email diagnostics

// analyticsRoutes is mounted at /api because the router internally
// defines /analytics/* AND /predictions/* paths.
// It runs `router.use(authenticate)` which would block public routes,
// so it MUST come AFTER /api/public routes (already mounted above).
app.use('/api/public/civilian', require('./routes/civilianAuthRoutes'));
app.use('/api', analyticsRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
require('dotenv').config();
// ========== Socket.io ==========
io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  socket.on('join_admin_room', () => {
    socket.join('admins');
    console.log(`Socket ${socket.id} joined admins room`);
  });

  socket.on('join_district', (districtId) => {
    if (districtId) {
      socket.join(`district_${districtId}`);
      console.log(`Socket ${socket.id} joined district_${districtId}`);
    }
  });

  socket.on('join_user', (userId) => {
    if (userId) {
      socket.join(`user_${userId}`);
    }
  });

  socket.on('disconnect', () => {
    console.log('Socket disconnected:', socket.id);
  });
});

// ========== Error handler ==========
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Internal server error',
  });
});

// ========== Start server ==========
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  require('./services/overdueMonitor').startOverdueMonitor(io);
  console.log(`
╔════════════════════════════════════════════╗
║  Crime Intelligence Platform — SPF         ║
║  Server running on port ${PORT}               ║
║  Frontend URL: ${process.env.FRONTEND_URL || 'http://localhost:3000'}    ║
║  Environment: ${process.env.NODE_ENV || 'development'}                  ║
╚════════════════════════════════════════════╝
  `);
});

module.exports = { app, io };
