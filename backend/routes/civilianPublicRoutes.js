const express = require('express');
const router = express.Router();
const civilianController = require('../controllers/civilianController');
const { submitLimiter, trackLimiter, feedbackLimiter } = require('../middleware/publicRateLimit');
const { handleUpload } = require('../middleware/uploadHandler');

// PUBLIC — civilian submits a report
router.post('/submit-report', submitLimiter, handleUpload, civilianController.submitReport);

// PUBLIC — civilian tracks status
router.get('/track/:code', trackLimiter, civilianController.trackStatus);

// PUBLIC — civilian gives feedback
router.post('/feedback/:code', feedbackLimiter, civilianController.submitFeedback);

// PUBLIC — list districts (for form dropdown)
router.get('/districts', async (req, res) => {
  try {
    const { pool } = require('../config/database');
    const [rows] = await pool.query('SELECT id, name FROM districts ORDER BY name');
    res.json({ success: true, districts: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to load districts.' });
  }
});

module.exports = router;
