const express = require('express');
const router = express.Router();
const { authenticate, requireRoles } = require('../middleware/auth');
const { handleUpload } = require('../middleware/uploadHandler');
const cc = require('../controllers/commanderController');

router.use(authenticate);

// Officer endpoints
router.get('/available-commanders/:districtId', cc.getAvailableCommanders);
router.post('/dispatch', cc.dispatchToCommander);
router.get('/officer-cases', cc.getOfficerCases);
router.post('/cases/:reportId/officer-close', cc.officerCloseCase);
router.post('/cases/:reportId/request-evidence', cc.officerRequestMoreEvidence);
router.post('/cases/:reportId/remind', cc.remindCommander);

// Officer — manage commanders in own district
router.get('/district-commanders', requireRoles('officer', 'admin', 'super_admin'), cc.getDistrictCommanders);
router.post('/district-commanders', requireRoles('officer', 'admin', 'super_admin'), cc.createDistrictCommander);
router.delete('/district-commanders/:id', requireRoles('officer', 'admin', 'super_admin'), cc.deleteDistrictCommander);
router.post('/district-commanders/:id/reset-password', requireRoles('officer', 'admin', 'super_admin'), cc.resetDistrictCommanderPassword);
router.get('/team-performance', requireRoles('officer', 'admin'), cc.getCommanderPerformance);
router.get('/officer-performance', requireRoles('admin', 'super_admin'), cc.getOfficerPerformance);
router.get('/officer-performance/pdf', requireRoles('admin', 'super_admin'), cc.officerPerformancePdf);
router.get('/audit-trail', requireRoles('admin'), cc.getAuditTrail);

// Case history (audit trail) — accessible to officer/admin/super_admin
router.get('/case-history/:reportId', cc.getCaseHistory);

// Commander endpoints
router.get('/my-assignments', cc.getMyAssignments);
router.post('/assignments/:id/acknowledge', cc.acknowledgeAssignment);
router.post('/assignments/:id/complete', cc.completeAssignment);
router.post('/cases/:reportId/evidence', handleUpload, cc.addCaseEvidence);
router.delete('/cases/:reportId/evidence/:evidenceId', cc.deleteCaseEvidence);
router.post('/assignments/:id/refer-back', cc.referBackAssignment);
router.post('/toggle-availability', cc.toggleAvailability);
router.get('/performance', cc.getMyPerformance);

// Admin endpoints
router.get('/leaderboard', cc.getLeaderboard);

module.exports = router;
