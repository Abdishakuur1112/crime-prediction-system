const router = require('express').Router();
const {
  createReport, listReports, getReport, updateReportStatus,
  getCrimeTypes, getDistricts, getReportEvidence, getEvidenceArchive, downloadEvidenceZip
} = require('../controllers/reportsController');
const { authenticate } = require('../middleware/auth');
const { handleUpload } = require('../middleware/uploadHandler');

router.use(authenticate);

// Meta routes (must come BEFORE /:id route)
router.get('/meta/types', getCrimeTypes);
router.get('/meta/districts', getDistricts);

router.get('/', listReports);
router.get('/evidence-archive', getEvidenceArchive);
router.post('/', handleUpload, createReport);
router.get('/:id/evidence/download', downloadEvidenceZip);
router.get('/:id/evidence', getReportEvidence);
router.get('/:id', getReport);
router.put('/:id/status', updateReportStatus);

module.exports = router;
