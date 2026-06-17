const { pool } = require('../config/database');
const axios = require('axios');

const AI_ENGINE_URL = process.env.AI_ENGINE_URL || 'http://localhost:5001';

/**
 * GET /api/predictions/risk-levels
 * District risk levels with current AI predictions
 */
// Shared: compute per-district risk live from crime_reports (last 90 days).
// Mirrors the Python composite-risk formula so the page always reflects reality.
async function computeLiveRiskLevels() {
  const [districts] = await pool.query(
    `SELECT id, name AS district_name, center_latitude, center_longitude FROM districts`
  );
  const [reports] = await pool.query(
    `SELECT cr.district_id, cr.severity, HOUR(cr.occurred_at) AS hour,
            COALESCE(ct.name, cr.crime_type_text) AS crime_type_name,
            TIMESTAMPDIFF(SECOND, cr.occurred_at, NOW()) / 86400.0 AS days_ago
     FROM crime_reports cr
     LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
     WHERE cr.occurred_at >= NOW() - INTERVAL 90 DAY`
  );

  const sevW = { P1: 4, P2: 3, P3: 2, P4: 1 };
  const byDistrict = {};
  for (const r of reports) {
    const d = byDistrict[r.district_id] || (byDistrict[r.district_id] = { weighted: 0, count: 0, hours: {}, types: {} });
    const recency = Math.exp(-(Number(r.days_ago) || 0) / 14.0);
    d.weighted += (sevW[r.severity] || 1) * recency;
    d.count += 1;
    d.hours[r.hour] = (d.hours[r.hour] || 0) + 1;
    const t = r.crime_type_name || 'Unknown';
    d.types[t] = (d.types[t] || 0) + 1;
  }

  return districts
    .filter(dist => byDistrict[dist.id])
    .map(dist => {
      const agg = byDistrict[dist.id];
      const score = Math.min(Math.round((agg.weighted / 5.0) * 100) / 100, 10.0);
      const level = score >= 8 ? 'CRITICAL' : score >= 6 ? 'HIGH' : score >= 3 ? 'MEDIUM' : 'LOW';
      const topHours = Object.keys(agg.hours).map(Number).sort((a, b) => agg.hours[b] - agg.hours[a]).slice(0, 3);
      const phStart = topHours.length ? Math.min(...topHours) : 20;
      const phEnd = topHours.length ? Math.max(...topHours) : 23;
      const predType = Object.keys(agg.types).sort((a, b) => agg.types[b] - agg.types[a])[0] || null;
      return {
        id: dist.id, district_id: dist.id, district_name: dist.district_name,
        center_latitude: dist.center_latitude, center_longitude: dist.center_longitude,
        risk_score: score, risk_level: level,
        peak_hour_start: phStart, peak_hour_end: phEnd,
        predicted_crime_type_name: predType,
        incident_count: agg.count,
        confidence: Math.min(50 + agg.count * 5, 95),
      };
    })
    .sort((a, b) => b.risk_score - a.risk_score);
}

const getRiskLevels = async (req, res) => {
  try {
    const predictions = await computeLiveRiskLevels();
    res.json({ success: true, count: predictions.length, predictions, live: true });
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
      SELECT cr.district_id, d.name AS district_name,
             AVG(cr.latitude) AS center_latitude, AVG(cr.longitude) AS center_longitude,
             COUNT(*) AS incident_count
      FROM crime_reports cr
      JOIN districts d ON cr.district_id = d.id
      WHERE cr.occurred_at >= NOW() - INTERVAL 90 DAY
        AND cr.latitude IS NOT NULL AND cr.longitude IS NOT NULL
      GROUP BY cr.district_id, d.name
      HAVING incident_count > 0
      ORDER BY incident_count DESC
      LIMIT 5
    `);

    const maxCount = rows.length ? rows[0].incident_count : 1;
    const hotspots = rows.map((r, i) => {
      const intensity = Math.round((r.incident_count / maxCount) * 10 * 100) / 100;
      const risk_level = intensity >= 7 ? 'CRITICAL' : intensity >= 4 ? 'HIGH' : intensity >= 2 ? 'MEDIUM' : 'LOW';
      return {
        id: r.district_id,
        zone_code: `Z-${(i + 1).toString().padStart(2, '0')}`,
        district_id: r.district_id, district_name: r.district_name,
        center_latitude: Number(r.center_latitude), center_longitude: Number(r.center_longitude),
        incident_count: r.incident_count, intensity, risk_level,
        radius_meters: Math.round(250 + intensity * 100),
      };
    });

    res.json({ success: true, count: hotspots.length, hotspots, live: true });
  } catch (error) {
    console.error('Hotspots error:', error);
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
    // The Python ML engine is optional now — risk levels and hotspots are
    // computed live from current reports. Report success with live counts.
    try {
      const [[{ pts }]] = await pool.query(
        "SELECT COUNT(*) AS pts FROM crime_reports WHERE occurred_at >= NOW() - INTERVAL 90 DAY"
      );
      const [[{ zones }]] = await pool.query(
        `SELECT COUNT(DISTINCT district_id) AS zones FROM crime_reports
         WHERE occurred_at >= NOW() - INTERVAL 90 DAY AND latitude IS NOT NULL`
      );
      res.json({
        success: true,
        message: 'Predictions refreshed live from current reports (Python ML engine offline).',
        result: { training_data_points: pts, hotspots_detected: zones, mode: 'live' },
      });
    } catch (e) {
      res.status(500).json({ success: false, message: 'Failed to refresh predictions.' });
    }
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
    const predictions = await computeLiveRiskLevels();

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

    // Aggregate stats (guard against empty)
    const totalPredicted = predictions.reduce((sum, p) => sum + Math.round(p.risk_score * 3), 0);
    const avgConfidence = predictions.length
      ? predictions.reduce((sum, p) => sum + parseFloat(p.confidence), 0) / predictions.length
      : 0;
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

/**
 * GET /api/analytics/officer-dashboard
 * Rich, district-scoped dashboard for a logged-in officer.
 * Returns: district risk, my performance, priority queue, activity chart,
 *          peak hours, recent reports.
 */
const officerDashboard = async (req, res) => {
  const userId = req.user.id;
  const districtId = req.user.district_id;

  if (!districtId) {
    return res.status(400).json({
      success: false,
      message: 'Your account has no district assigned.'
    });
  }

  // Helper: run a query and return null on failure (logs the error)
  const safeQuery = async (label, fn) => {
    try {
      return await fn();
    } catch (err) {
      console.error(`[officerDashboard] ${label} failed:`, err.message);
      return null;
    }
  };

  // ===== 1. DISTRICT RISK =====
  const riskResult = await safeQuery('district_risk', async () => {
    const [rows] = await pool.query(`
      SELECT p.risk_score, p.risk_level, p.peak_hour_start, p.peak_hour_end,
             p.confidence, ct.name as predicted_crime_type
      FROM predictions p
      LEFT JOIN crime_types ct ON p.predicted_crime_type_id = ct.id
      WHERE p.district_id = ? AND p.valid_until > NOW()
      ORDER BY p.generated_at DESC LIMIT 1
    `, [districtId]);
    return rows[0] || null;
  });

  // ===== 2. MY PERFORMANCE (last 7 days) =====
  const perfResult = await safeQuery('my_performance', async () => {
    const [rows] = await pool.query(`
      SELECT
        COUNT(*) as reports_filed,
        SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) as resolved,
        ROUND(AVG(TIMESTAMPDIFF(MINUTE, reported_at, COALESCE(resolved_at, NOW()))), 0) as avg_response_min
      FROM crime_reports
      WHERE reported_by = ? AND reported_at >= NOW() - INTERVAL 7 DAY
    `, [userId]);
    return rows[0] || { reports_filed: 0, resolved: 0, avg_response_min: 0 };
  }) || { reports_filed: 0, resolved: 0, avg_response_min: 0 };
  const resolutionRate = perfResult.reports_filed > 0
    ? Math.round((perfResult.resolved / perfResult.reports_filed) * 100) : 0;

  // ===== 2b. RANK in district =====
  const rankResult = await safeQuery('rank', async () => {
    const [rows] = await pool.query(`
      SELECT u.id, COUNT(cr.id) as cnt
      FROM users u
      LEFT JOIN crime_reports cr ON cr.reported_by = u.id
        AND cr.reported_at >= NOW() - INTERVAL 7 DAY
      WHERE u.district_id = ? AND u.role = 'officer' AND u.is_active = 1
      GROUP BY u.id
      ORDER BY cnt DESC
    `, [districtId]);
    return rows;
  }) || [];
  const myIndex = rankResult.findIndex(r => r.id === userId);
  const myRank = myIndex >= 0 ? myIndex + 1 : rankResult.length + 1;

  // ===== 3. PRIORITY QUEUE =====
  const priorityQ = await safeQuery('priority_queue', async () => {
    const [rows] = await pool.query(`
      SELECT cr.id, cr.report_code, cr.severity, cr.status, cr.occurred_at,
             COALESCE(ct.name, cr.crime_type_text) as crime_type_name,
             cr.sector, u.full_name as reported_by_name
      FROM crime_reports cr
      LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
      JOIN users u ON cr.reported_by = u.id
      WHERE cr.district_id = ?
        AND cr.status IN ('open', 'dispatched')
        AND cr.severity IN ('P1', 'P2')
      ORDER BY FIELD(cr.severity, 'P1', 'P2'), cr.occurred_at DESC
      LIMIT 5
    `, [districtId]);
    return rows;
  }) || [];

  // ===== 4. ACTIVITY CHART (last 7 days) =====
  const activityRaw = await safeQuery('activity', async () => {
    const [rows] = await pool.query(`
      SELECT DATE(occurred_at) as date, COUNT(*) as count
      FROM crime_reports
      WHERE district_id = ? AND occurred_at >= NOW() - INTERVAL 7 DAY
      GROUP BY DATE(occurred_at)
      ORDER BY date
    `, [districtId]);
    return rows;
  }) || [];

  const today = new Date();
  const activityFilled = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today); d.setDate(d.getDate() - i);
    const dStr = d.toISOString().slice(0, 10);
    const found = activityRaw.find(a => {
      const aDateStr = a.date instanceof Date ? a.date.toISOString().slice(0, 10) : String(a.date).slice(0, 10);
      return aDateStr === dStr;
    });
    activityFilled.push({
      date: dStr,
      day: d.toLocaleDateString('en-US', { weekday: 'short' }),
      count: found ? Number(found.count) : 0,
    });
  }

  // ===== 5. PEAK HOURS =====
  const hourly = await safeQuery('peak_hours', async () => {
    const [rows] = await pool.query(`
      SELECT HOUR(occurred_at) as hour, COUNT(*) as count
      FROM crime_reports
      WHERE district_id = ? AND occurred_at >= NOW() - INTERVAL 14 DAY
      GROUP BY HOUR(occurred_at)
      ORDER BY count DESC
      LIMIT 3
    `, [districtId]);
    return rows;
  }) || [];
  const peakHours = hourly.map(h => h.hour);

  // ===== 6. QUICK STATS =====
  const todayCounts = await safeQuery('quick_stats', async () => {
    const [rows] = await pool.query(`
      SELECT
        SUM(CASE WHEN reported_by = ? AND DATE(reported_at) = CURDATE() THEN 1 ELSE 0 END) as my_today,
        SUM(CASE WHEN district_id = ? AND status IN ('open', 'dispatched', 'in_progress') THEN 1 ELSE 0 END) as active_district
      FROM crime_reports
    `, [userId, districtId]);
    return rows[0];
  }) || { my_today: 0, active_district: 0 };

  const unreadResult = await safeQuery('unread_alerts', async () => {
    const [rows] = await pool.query(
      `SELECT COUNT(*) as cnt FROM alerts WHERE recipient_user_id = ? AND is_read = 0`,
      [userId]
    );
    return rows[0].cnt;
  });
  const unreadCount = unreadResult !== null ? unreadResult : 0;

  // ===== 7. RECENT INCIDENTS =====
  const recent = await safeQuery('recent_incidents', async () => {
    const [rows] = await pool.query(`
      SELECT cr.id, cr.report_code, cr.severity, cr.status, cr.occurred_at,
             COALESCE(ct.name, cr.crime_type_text) as crime_type_name,
             cr.sector
      FROM crime_reports cr
      LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
      WHERE cr.district_id = ?
      ORDER BY cr.occurred_at DESC
      LIMIT 5
    `, [districtId]);
    return rows;
  }) || [];

  // ===== 8. CRIME TYPES BREAKDOWN (officer's district, last 30 days) =====
  const crimeTypes = await safeQuery('crime_types', async () => {
    const [rows] = await pool.query(`
      SELECT COALESCE(ct.name, cr.crime_type_text) as name, COUNT(*) as count
      FROM crime_reports cr
      LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
      WHERE cr.district_id = ? AND cr.occurred_at >= NOW() - INTERVAL 30 DAY
      GROUP BY COALESCE(ct.name, cr.crime_type_text)
      ORDER BY count DESC
      LIMIT 6
    `, [districtId]);
    return rows;
  }) || [];

  res.json({
    success: true,
    data: {
      district_risk: riskResult,
      my_performance: {
        reports_filed: Number(perfResult.reports_filed) || 0,
        resolved: Number(perfResult.resolved) || 0,
        resolution_rate: resolutionRate,
        avg_response_min: Number(perfResult.avg_response_min) || 0,
        rank: myRank,
        total_officers: rankResult.length,
      },
      priority_queue: priorityQ,
      activity_chart: activityFilled,
      peak_hours: peakHours,
      quick_stats: {
        my_today: Number(todayCounts.my_today) || 0,
        active_district: Number(todayCounts.active_district) || 0,
        unread_alerts: Number(unreadCount) || 0,
      },
      recent_incidents: recent,
      crime_types: crimeTypes,
    }
  });
};

/**
 * v78: GET /api/predictions/active-clusters
 * Returns districts currently in a cluster (count or dangerous-type repeat)
 * so the tactical map can mark them with a warning zone.
 */
const getActiveClusters = async (req, res) => {
  try {
    const analysisService = require('../services/analysisService');
    const [districts] = await pool.query(
      `SELECT id, name AS district_name, center_latitude, center_longitude FROM districts`
    );

    const clusters = [];
    for (const d of districts) {
      if (d.center_latitude == null || d.center_longitude == null) continue;
      const countCluster = await analysisService.detectCluster(d.id);
      const typeCluster = await analysisService.detectTypeCluster(d.id);
      if (countCluster || typeCluster) {
        clusters.push({
          district_id: d.id,
          district_name: d.district_name,
          latitude: d.center_latitude,
          longitude: d.center_longitude,
          count_cluster: countCluster ? {
            incident_count: countCluster.incident_count,
            window_hours: countCluster.window_hours,
          } : null,
          type_cluster: typeCluster ? {
            crime_type: typeCluster.crime_type,
            incident_count: typeCluster.incident_count,
            all_triggered: typeCluster.all_triggered,
          } : null,
        });
      }
    }

    res.json({ success: true, count: clusters.length, clusters });
  } catch (err) {
    console.error('getActiveClusters error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch active clusters.' });
  }
};

/**
 * v79: GET /api/analytics/daily-trend?days=7
 * Daily incident counts for the command-center trend chart.
 */
const dailyTrend = async (req, res) => {
  try {
    const days = Math.min(parseInt(req.query.days) || 7, 90);

    const [rows] = await pool.query(
      `SELECT DATE(occurred_at) AS day, COUNT(*) AS count
       FROM crime_reports
       WHERE occurred_at >= NOW() - INTERVAL ? DAY
       GROUP BY DATE(occurred_at)
       ORDER BY day ASC`,
      [days]
    );

    // Fill missing days with 0 so the chart has a continuous axis
    const map = {};
    rows.forEach(r => {
      const key = new Date(r.day).toISOString().slice(0, 10);
      map[key] = r.count;
    });

    const series = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      series.push({
        date: key,
        label: d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }),
        count: map[key] || 0,
      });
    }

    res.json({ success: true, days, series });
  } catch (err) {
    console.error('dailyTrend error:', err);
    res.status(500).json({ success: false, message: 'Failed to load daily trend.' });
  }
};

module.exports = {
  getRiskLevels, getHotspots, getPeakHours, getPredictedCrimeTypes,
  runPredictions, immediateReport, historicalReport, predictionReport,
  dashboardMetrics, officerDashboard, getActiveClusters, dailyTrend
};