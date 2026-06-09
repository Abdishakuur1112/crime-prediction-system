const router = require('express').Router();
const { listAlerts, markAsRead, markAllAsRead, deleteAlert, clearAlerts } = require('../controllers/alertsController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/', listAlerts);
router.put('/read-all', markAllAsRead);
router.put('/:id/read', markAsRead);
router.delete('/clear', clearAlerts);
router.delete('/:id', deleteAlert);

module.exports = router;
