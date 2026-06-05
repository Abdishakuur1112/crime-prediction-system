require('dotenv').config();

const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');

const { testConnection } = require('./config/database');
const { authenticate } = require('./middleware/auth');

// Route imports
const authRoutes = require('./routes/authRoutes');
const usersRoutes = require('./routes/usersRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const alertsRoutes = require('./routes/alertsRoutes');
const chatRoutes = require('./routes/chatRoutes');
const ordersRoutes = require('./routes/ordersRoutes');
const superAdminRoutes = require('./routes/superAdminRoutes');
const activityLogRoutes = require('./routes/activityLogRoutes');
const autoActivityLogger = require('./middleware/autoActivityLogger');

const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

const app = express();
const server = http.createServer(app);

// Socket.io setup
const io = new Server(server, {
  cors: { origin: FRONTEND_URL, credentials: true },
});

// Middleware
app.use(helmet());
app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Make io accessible to route handlers
app.set('io', io);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: { success: false, message: 'Too many requests. Try again later.' },
});
app.use('/api/', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'Too many login attempts. Try again later.' },
});
app.use('/api/auth/login', authLimiter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'Crime Prediction Backend', timestamp: new Date().toISOString() });
});

// API routes
app.use('/api', autoActivityLogger);
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api', analyticsRoutes); // includes /api/predictions/* and /api/analytics/*
app.use('/api/alerts', alertsRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/activity-logs', activityLogRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint not found.' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ success: false, message: 'Internal server error.' });
});

// Socket.io authentication
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Authentication required'));

  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key');
    socket.userId = decoded.id;
    socket.userRole = decoded.role;
    next();
  } catch (err) {
    next(new Error('Invalid token'));
  }
});

io.on('connection', (socket) => {
  console.log(`🔌 Socket connected: user ${socket.userId} (${socket.userRole})`);
  socket.join(`user_${socket.userId}`);
  if (socket.userRole === 'admin') socket.join('admins');

  socket.on('disconnect', () => {
    console.log(`🔌 Socket disconnected: user ${socket.userId}`);
  });
});

// Start
const startServer = async () => {
  await testConnection();
  server.listen(PORT, () => {
    console.log('━'.repeat(60));
    console.log(`🚀 Crime Prediction Backend`);
    console.log(`🌐 Server: http://localhost:${PORT}`);
    console.log(`🔌 Socket.io: enabled`);
    console.log(`🌍 Allowing CORS from: ${FRONTEND_URL}`);
    console.log('━'.repeat(60));
  });
};

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
