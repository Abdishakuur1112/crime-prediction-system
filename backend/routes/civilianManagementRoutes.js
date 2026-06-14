// ============================================================
// civilianManagementRoutes.js (v73) — super_admin only
// Mount in server.js (after public routes, with the staff routes):
//   app.use('/api/civilian-management', require('./routes/civilianManagementRoutes'));
// ============================================================

const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/roleGuard');
const ctrl = require('../controllers/civilianManagementController');

router.use(authenticate);
router.use(requireRole('super_admin'));

router.get('/', ctrl.listCivilians);
router.put('/:id/suspend', ctrl.toggleSuspend);
router.put('/:id/reset-password', ctrl.resetPassword);
router.delete('/:id', ctrl.deleteCivilian);

module.exports = router;
