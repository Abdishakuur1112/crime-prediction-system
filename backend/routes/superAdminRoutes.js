const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/roleGuard');
const superAdminController = require('../controllers/superAdminController');

// All routes require authentication
router.use(authenticate);

// User list — super_admin AND admin (admin sees own scope filtered in controller)
router.get('/users', requireRole(['super_admin', 'admin']), superAdminController.listAllUsers);

// Create user — super_admin can create anyone, admin can create officers
router.post('/users', requireRole(['super_admin', 'admin']), superAdminController.createUser);

// Update — super_admin (any) or admin (officers only — enforced in controller)
router.put('/users/:id', requireRole(['super_admin', 'admin']), superAdminController.updateUser);

// Suspend / Unsuspend / Reset password / Delete — super_admin only by default,
// but admin can also do these for officers (enforced via canManageUser)
router.post('/users/:id/suspend', requireRole(['super_admin', 'admin']), superAdminController.suspendUser);
router.post('/users/:id/unsuspend', requireRole(['super_admin', 'admin']), superAdminController.unsuspendUser);
router.post('/users/:id/reset-password', requireRole(['super_admin', 'admin']), superAdminController.resetPassword);
router.delete('/users/:id', requireRole(['super_admin', 'admin']), superAdminController.deleteUser);

// System stats — super_admin only
router.get('/stats', requireRole('super_admin'), superAdminController.getSystemStats);
router.get('/next-service-id', requireRole(['super_admin', 'admin']), superAdminController.nextServiceId);

module.exports = router;
