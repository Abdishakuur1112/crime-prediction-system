// ============================================================
// civilianAuthRoutes.js (v62 + v63) — mounted at /api/public/civilian
//   app.use('/api/public/civilian', require('./routes/civilianAuthRoutes'));
// (BEFORE analyticsRoutes — see route-order rule)
// ============================================================

const express = require('express');
const router = express.Router();
const civilianAuth = require('../controllers/civilianAuthController');
const civilianController = require('../controllers/civilianController');
const civilianAuthenticate = require('../middleware/civilianAuth');
const handleAvatarUpload = require('../middleware/avatarUpload');

// ---- PUBLIC (no auth) ----
router.post('/register', civilianAuth.register);
router.post('/verify-otp', civilianAuth.verifyOtp);
router.post('/resend-otp', civilianAuth.resendOtp);
router.post('/login', civilianAuth.login);

// ---- PROTECTED (civilian JWT) ----
router.get('/me', civilianAuthenticate, civilianAuth.getMe);
router.put('/update-profile', civilianAuthenticate, civilianAuth.updateProfile);
router.put('/change-password', civilianAuthenticate, civilianAuth.changePassword);
router.post('/upload-avatar', civilianAuthenticate, handleAvatarUpload, civilianAuth.uploadAvatar);
router.get('/my-reports', civilianAuthenticate, civilianController.myReports);

module.exports = router;
