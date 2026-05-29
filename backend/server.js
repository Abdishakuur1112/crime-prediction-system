const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const { Server } = require('socket.io');
require('dotenv').config();

const { testConnection } = require('./config/database');
const { initializeSocket } = require('./socket');
const { errorHandler, notFound } = require('./middleware/errorHandler');

// Route imports
const authRoutes = require('./routes/authRoutes');
const usersRoutes = require('./routes/usersRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const alertsRoutes = require('./routes/alertsRoutes');

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

// Initialize Socket.io
const io = new Server(server, {
  cors: { origin: FRONTEND_URL, credentials: true }
});
app.set('io', io);
initializeSocket(io);

// ===== Middleware =====
app.use(helmet());
app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Rate limiting (prevent abuse)
// Limits are relaxed in development to make testing easier.
const isDev = process.env.NODE_ENV !== 'production';

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDev ? 2000 : 200,
  message: { success: false, message: 'Too many requests. Please try again later.' }
});
app.use('/api/', limiter);

// Stricter rate limit on auth routes (prevent brute-force)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 100 : 10,
  message: { success: false, message: 'Too many login attempts. Please try again in 15 minutes.' }
});
app.use('/api/auth/login', authLimiter);

// ===== Routes =====
app.get('/', (req, res) => {
  res.json({
    name: 'Crime Prediction System API',
    version: '1.0.0',
    organization: 'Somali Police Force',
    status: 'operational',
    docs: '/api/health'
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api', analyticsRoutes); // includes /api/predictions/* and /api/analytics/*
app.use('/api/alerts', alertsRoutes);

// ===== Error handlers =====
app.use(notFound);
app.use(errorHandler);

// ===== Start server =====
const start = async () => {
  await testConnection();
  server.listen(PORT, () => {
    console.log('═══════════════════════════════════════════════════');
    console.log(`🚀 Crime Prediction System API`);
    console.log(`📍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`🌐 Server: http://localhost:${PORT}`);
    console.log(`🔌 Socket.io: ws://localhost:${PORT}`);
    console.log(`🎯 Frontend allowed: ${FRONTEND_URL}`);
    console.log('═══════════════════════════════════════════════════');
  });
};

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

module.exports = app;