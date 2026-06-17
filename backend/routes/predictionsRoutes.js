const express = require('express');
const router = express.Router();
const axios = require('axios');
const { authenticate } = require('../middleware/auth');
const { pool } = require('../config/database');

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:5001';
const predictionsController = require('../controllers/predictionsController');

router.use(authenticate);

// v78: active crime clusters for the tactical map
router.get('/active-clusters', predictionsController.getActiveClusters);

// ============================================================
// GET /api/predictions/risk-levels  (district risk scores)
// ============================================================
router.get('/risk-levels', async (req, res) => {
  try {
    // Try AI engine first
    try {
      const aiRes = await axios.get(`${AI_ENGINE_URL}/api/predict/risk-levels`, { timeout: 3000 });
      if (aiRes.data && aiRes.data.success) {
        return res.json(aiRes.data);
      }
    } catch (err) {
      // AI engine unavailable — fallback to DB stats
    }

    // Fallback: compute risk from database
    const [rows] = await pool.query(`
      SELECT 
        d.id, d.name,
        COUNT(cr.id) as incident_count,
        SUM(CASE WHEN cr.severity = 'P1' THEN 4
                 WHEN cr.severity = 'P2' THEN 3
                 WHEN cr.severity = 'P3' THEN 2
                 ELSE 1 END) as weighted_score
      FROM districts d
      LEFT JOIN crime_reports cr ON cr.district_id = d.id 
        AND cr.occurred_at >= NOW() - INTERVAL 30 DAY
      GROUP BY d.id, d.name
      ORDER BY weighted_score DESC
    `);

    const maxScore = Math.max(...rows.map(r => r.weighted_score || 0), 1);
    const riskLevels = rows.map(r => {
      const score = Math.min(100, Math.round((r.weighted_score / maxScore) * 100));
      let level = 'LOW';
      if (score >= 75) level = 'CRITICAL';
      else if (score >= 50) level = 'HIGH';
      else if (score >= 25) level = 'MEDIUM';
      return {
        district_id: r.id,
        district_name: r.name,
        risk_score: score,
        risk_level: level,
        incident_count: r.incident_count || 0,
      };
    });

    res.json({ success: true, risk_levels: riskLevels });
  } catch (err) {
    console.error('risk-levels error:', err.message);
    res.json({ success: true, risk_levels: [] });
  }
});

// ============================================================
// GET /api/predictions/hotspots
// ============================================================
router.get('/hotspots', async (req, res) => {
  try {
    try {
      const aiRes = await axios.get(`${AI_ENGINE_URL}/api/predict/hotspots`, { timeout: 3000 });
      if (aiRes.data && aiRes.data.success) {
        return res.json(aiRes.data);
      }
    } catch (err) {}

    res.json({ success: true, hotspots: [] });
  } catch (err) {
    res.json({ success: true, hotspots: [] });
  }
});

// ============================================================
// GET /api/predictions/peak-hours
// ============================================================
router.get('/peak-hours', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT HOUR(occurred_at) as hour, COUNT(*) as count
      FROM crime_reports
      WHERE occurred_at >= NOW() - INTERVAL 30 DAY
      GROUP BY HOUR(occurred_at)
      ORDER BY hour
    `);

    // Fill in missing hours with 0
    const peakHours = [];
    for (let h = 0; h < 24; h++) {
      const found = rows.find(r => r.hour === h);
      peakHours.push({ hour: h, count: found ? found.count : 0 });
    }

    res.json({ success: true, peak_hours: peakHours });
  } catch (err) {
    console.error('peak-hours error:', err.message);
    res.json({ success: true, peak_hours: [] });
  }
});

// ============================================================
// GET /api/predictions/crime-types
// ============================================================
router.get('/crime-types', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT 
        COALESCE(ct.name, cr.crime_type_text, 'Other') as name,
        COUNT(*) as count
      FROM crime_reports cr
      LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
      WHERE cr.occurred_at >= NOW() - INTERVAL 30 DAY
      GROUP BY name
      ORDER BY count DESC
      LIMIT 10
    `);

    res.json({ success: true, crime_types: rows });
  } catch (err) {
    console.error('crime-types error:', err.message);
    res.json({ success: true, crime_types: [] });
  }
});

// ============================================================
// POST /api/predictions/run  (trigger AI re-run)
// ============================================================
router.post('/run', async (req, res) => {
  try {
    try {
      const aiRes = await axios.post(`${AI_ENGINE_URL}/api/predict/run`, { days: 30 }, { timeout: 10000 });
      return res.json({ success: true, message: 'AI predictions updated.', ...aiRes.data });
    } catch (err) {
      return res.json({
        success: false,
        message: 'AI engine unavailable. Make sure it is running on port 5001.',
      });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Failed to run predictions.' });
  }
});

module.exports = router;
