// ==========================================================
// systemRoutes.js  —  v87
// Admin-only system diagnostics. Currently: email (SMTP) verification.
// ==========================================================

const router = require('express').Router();
const { authenticate, adminOnly } = require('../middleware/auth');
const { emailStatus, testEmail } = require('../controllers/systemController');

// Every route here requires a logged-in admin.
router.use(authenticate);
router.use(adminOnly);

// GET /api/system/email-status
router.get('/email-status', emailStatus);

// GET /api/system/test-email?to=you@example.com
router.get('/test-email', testEmail);

module.exports = router;
