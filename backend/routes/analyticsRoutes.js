const router = require('express').Router();
const {
  getRiskLevels, getHotspots, getPeakHours, getPredictedCrimeTypes,
  runPredictions, immediateReport, historicalReport, predictionReport,
  dashboardMetrics, officerDashboard, dailyTrend
} = require('../controllers/predictionsController');
const { exportReportPDF } = require('../controllers/pdfController');
const { authenticate, adminOnly } = require('../middleware/auth');

router.use(authenticate);

// Predictions
router.get('/predictions/risk-levels', getRiskLevels);
router.get('/predictions/hotspots', getHotspots);
router.get('/predictions/peak-hours', getPeakHours);
router.get('/predictions/crime-types', getPredictedCrimeTypes);
router.post('/predictions/run', adminOnly, runPredictions);

// Analytics
router.get('/analytics/dashboard', dashboardMetrics);
router.get('/analytics/daily-trend', dailyTrend);
router.get('/analytics/officer-dashboard', officerDashboard);
router.get('/analytics/immediate', immediateReport);
router.get('/analytics/historical', historicalReport);
router.get('/analytics/prediction', predictionReport);

// PDF Export
router.get('/analytics/export/pdf', exportReportPDF);

module.exports = router;
