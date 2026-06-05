const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/roleGuard');
const activityLogController = require('../controllers/activityLogController');

router.use(authenticate);

// Activity logs viewable by super_admin only
router.get('/', requireRole('super_admin'), activityLogController.listLogs);
router.get('/summary', requireRole('super_admin'), activityLogController.getSummary);

module.exports = router;
