const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const { requireRole } = require('../middleware/roleGuard');
const civilianController = require('../controllers/civilianController');

router.use(authenticate);

// Officer/admin/super_admin can view & act
router.get('/', civilianController.listCivilianReports);
router.get('/:id/evidence', civilianController.getCivilianEvidence);
router.get('/:id', civilianController.getCivilianReport);
router.post('/:id/accept', civilianController.acceptCivilianReport);
router.post('/:id/reject', civilianController.rejectCivilianReport);
router.post('/:id/resolve', civilianController.resolveCivilianReport);

// Super admin only — view PII
router.get('/:id/pii', requireRole(['super_admin', 'admin']), civilianController.getCivilianPII);

module.exports = router;
