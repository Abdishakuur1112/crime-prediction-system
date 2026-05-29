const router = require('express').Router();
const {
  createReport, listReports, getReport, updateReportStatus,
  getCrimeTypes, getDistricts
} = require('../controllers/reportsController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// Meta routes (must come BEFORE /:id route)
router.get('/meta/types', getCrimeTypes);
router.get('/meta/districts', getDistricts);

router.get('/', listReports);
router.post('/', createReport);
router.get('/:id', getReport);
router.put('/:id/status', updateReportStatus);

module.exports = router;
