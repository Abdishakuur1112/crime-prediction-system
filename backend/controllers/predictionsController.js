const { pool } = require('../config/database');
const axios = require('axios');

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:5001';

/**
 * GET /api/predictions/risk-levels
 * District risk levels with current AI predictions
 */
const getRiskLevels = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.*, d.name as district_name, d.center_latitude, d.center_longitude,
             ct.name as predicted_crime_type_name
      FROM predictions p
      JOIN districts d ON p.district_id = d.id
      LEFT JOIN crime_types ct ON p.predicted_crime_type_id = ct.id
      WHERE p.valid_until > NOW()
      ORDER BY p.risk_score DESC
    `);
    res.json({ success: true, count: rows.length, predictions: rows });
  } catch (error) {
    console.error('Risk levels error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch risk levels.' });
  }
};

/**
 * GET /api/predictions/hotspots
 * Crime hotspot zones for heatmap rendering
 */
const getHotspots = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT h.*, d.name as district_name
      FROM hotspots h
      JOIN districts d ON h.district_id = d.id
      ORDER BY h.intensity DESC
    `);
    res.json({ success: true, count: rows.length, hotspots: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch hotspots.' });
  }
};

/**
 * GET /api/predictions/peak-hours
 * Hourly distribution of incidents (last 30 days)
 */
const getPeakHours = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT HOUR(occurred_at) as hour, COUNT(*) as count
      FROM crime_reports
      WHERE occurred_at >= NOW() - INTERVAL 30 DAY
      GROUP BY HOUR(occurred_at)
      ORDER BY hour
    `);

    // Fill in missing hours with 0
    const hours = Array.from({ length: 24 }, (_, h) => {
      const found = rows.find(r => r.hour === h);
      return { hour: h, count: found ? found.count : 0 };
    });

    res.json({ success: true, hours });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch peak hours.' });
  }
};

/**
 * GET /api/predictions/crime-types
 * Predicted crime type distribution
 */
const getPredictedCrimeTypes = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT ct.id, ct.name, ct.category, COUNT(cr.id) as historical_count,
             ROUND(COUNT(cr.id) * 100.0 / (SELECT COUNT(*) FROM crime_reports WHERE occurred_at >= NOW() - INTERVAL 30 DAY), 1) as predicted_percentage
      FROM crime_types ct
      LEFT JOIN crime_reports cr ON cr.crime_type_id = ct.id AND cr.occurred_at >= NOW() - INTERVAL 30 DAY
      GROUP BY ct.id
      HAVING historical_count > 0
      ORDER BY historical_count DESC
    `);
    res.json({ success: true, crime_types: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch crime types.' });
  }
};

/**
 * POST /api/predictions/run
 * Trigger AI engine to recalculate predictions
 */
const runPredictions = async (req, res) => {
  try {
    const response = await axios.post(`${AI_ENGINE_URL}/predict`, {}, { timeout: 60000 });

    await pool.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'RUN_AI_PREDICTIONS', JSON.stringify(response.data)]
    );

    res.json({ success: true, message: 'Predictions recalculated', result: response.data });
  } catch (error) {
    console.error('AI engine error:', error.message);
    res.status(500).json({
      success: false,
      message: 'AI engine unreachable. Ensure the Python service is running on port 5001.'
    });
  }
};

/**
 * GET /api/analytics/immediate
 * Immediate response report - current active situation
 */
const immediateReport = async (req, res) => {
  try {
    const [counts] = await pool.query(`
      SELECT
        SUM(CASE WHEN status = 'open' AND reported_at >= NOW() - INTERVAL 1 HOUR THEN 1 ELSE 0 END) as new_last_hour,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as awaiting,
        SUM(CASE WHEN status IN ('dispatched', 'in_progress') THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'resolved' AND resolved_at >= NOW() - INTERVAL 1 DAY THEN 1 ELSE 0 END) as resolved_24h
      FROM crime_reports
    `);

    const [active] = await pool.query(`
      SELECT cr.id, cr.report_code, cr.severity, cr.status, cr.occurred_at,
             COALESCE(ct.name, cr.crime_type_text) as crime_type_name, d.name as district_name,
             u.full_name as reported_by_name
      FROM crime_reports cr
      LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
      JOIN districts d ON cr.district_id = d.id
      JOIN users u ON cr.reported_by = u.id
      WHERE cr.status IN ('open', 'dispatched', 'in_progress')
      ORDER BY cr.occurred_at DESC
      LIMIT 20
    `);

    res.json({ success: true, summary: counts[0], active_reports: active });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to generate immediate report.' });
  }
};

/**
 * GET /api/analytics/historical
 * Deep analysis of historical data
 */
const historicalReport = async (req, res) => {
  try {
    const days = parseInt(req.query.days || 30);

    const [summary] = await pool.query(`
      SELECT
        COUNT(*) as total_incidents,
        ROUND(SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) as resolution_rate,
        ROUND(AVG(TIMESTAMPDIFF(MINUTE, reported_at, COALESCE(resolved_at, NOW()))), 1) as avg_response_minutes
      FROM crime_reports
      WHERE occurred_at >= NOW() - INTERVAL ? DAY
    `, [days]);

    const [byType] = await pool.query(`
      SELECT cr.crime_type_text as name, COUNT(cr.id) as count
      FROM crime_reports cr
      WHERE cr.occurred_at >= NOW() - INTERVAL ? DAY
      GROUP BY cr.crime_type_text
      ORDER BY count DESC
    `, [days]);

    const [byDistrict] = await pool.query(`
      SELECT d.name, COUNT(cr.id) as count
      FROM crime_reports cr
      JOIN districts d ON cr.district_id = d.id
      WHERE cr.occurred_at >= NOW() - INTERVAL ? DAY
      GROUP BY d.id
      ORDER BY count DESC
    `, [days]);

    const [daily] = await pool.query(`
      SELECT DATE(occurred_at) as date, COUNT(*) as count
      FROM crime_reports
      WHERE occurred_at >= NOW() - INTERVAL ? DAY
      GROUP BY DATE(occurred_at)
      ORDER BY date
    `, [days]);

    res.json({
      success: true,
      period_days: days,
      summary: summary[0],
      by_crime_type: byType,
      by_district: byDistrict,
      daily_trend: daily
    });
  } catch (error) {
    console.error('Historical error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate historical report.' });
  }
};

/**
 * GET /api/analytics/prediction
 * Prediction report with AI forecast and recommendations
 */
const predictionReport = async (req, res) => {
  try {
    const [predictions] = await pool.query(`
      SELECT p.*, d.name as district_name, ct.name as predicted_crime_type_name
      FROM predictions p
      JOIN districts d ON p.district_id = d.id
      LEFT JOIN crime_types ct ON p.predicted_crime_type_id = ct.id
      WHERE p.valid_until > NOW()
      ORDER BY p.risk_score DESC
    `);

    // Generate AI recommendations based on risk scores
    const recommendations = [];
    predictions.forEach(p => {
      if (p.risk_level === 'CRITICAL') {
        recommendations.push({
          level: 'critical',
          icon: 'alert-octagon',
          message: `Deploy additional units to ${p.district_name} during ${p.peak_hour_start}:00–${p.peak_hour_end}:00 window.`
        });
      } else if (p.risk_level === 'HIGH') {
        recommendations.push({
          level: 'high',
          icon: 'alert-triangle',
          message: `Increase patrol frequency in ${p.district_name} (predicted: ${p.predicted_crime_type_name}).`
        });
      } else if (p.risk_level === 'LOW') {
        recommendations.push({
          level: 'low',
          icon: 'circle-check',
          message: `Maintain current coverage in ${p.district_name} — low risk forecast.`
        });
      }
    });

    // Aggregate stats
    const totalPredicted = predictions.reduce((sum, p) => sum + Math.round(p.risk_score * 3), 0);
    const avgConfidence = predictions.reduce((sum, p) => sum + parseFloat(p.confidence), 0) / predictions.length;
    const criticalZones = predictions.filter(p => p.risk_level === 'CRITICAL').length;
    const highZones = predictions.filter(p => p.risk_level === 'HIGH').length;

    res.json({
      success: true,
      forecast_hours: 72,
      summary: {
        predicted_incidents: totalPredicted,
        avg_confidence: Math.round(avgConfidence * 10) / 10,
        critical_zones: criticalZones,
        high_zones: highZones
      },
      predictions,
      recommendations: recommendations.slice(0, 5)
    });
  } catch (error) {
    console.error('Prediction report error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate prediction report.' });
  }
};

/**
 * GET /api/analytics/dashboard
 * Dashboard summary metrics
 */
const dashboardMetrics = async (req, res) => {
  try {
    const [metrics] = await pool.query(`
      SELECT
        SUM(CASE WHEN status IN ('open', 'dispatched', 'in_progress') THEN 1 ELSE 0 END) as active_incidents,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as pending_response,
        SUM(CASE WHEN reported_at >= NOW() - INTERVAL 1 DAY THEN 1 ELSE 0 END) as reports_24h,
        (SELECT COUNT(*) FROM users WHERE role = 'officer' AND is_active = TRUE) as active_officers
      FROM crime_reports
    `);

    const [topDistricts] = await pool.query(`
      SELECT d.name, p.risk_level, p.risk_score
      FROM predictions p
      JOIN districts d ON p.district_id = d.id
      WHERE p.valid_until > NOW()
      ORDER BY p.risk_score DESC
      LIMIT 5
    `);

    const [recentAlerts] = await pool.query(`
      SELECT cr.report_code, cr.severity, COALESCE(ct.name, cr.crime_type_text) as crime_type_name,
             d.name as district_name, cr.occurred_at
      FROM crime_reports cr
      LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
      JOIN districts d ON cr.district_id = d.id
      WHERE cr.status IN ('open', 'dispatched', 'in_progress')
      ORDER BY cr.occurred_at DESC
      LIMIT 5
    `);

    res.json({
      success: true,
      metrics: metrics[0],
      top_risk_districts: topDistricts,
      recent_alerts: recentAlerts
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch dashboard metrics.' });
  }
};

module.exports = {
  getRiskLevels, getHotspots, getPeakHours, getPredictedCrimeTypes,
  runPredictions, immediateReport, historicalReport, predictionReport,
  dashboardMetrics
};
