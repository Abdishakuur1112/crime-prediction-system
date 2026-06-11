const { pool } = require('../config/database');
const { generateReportPDF } = require('../services/pdfService');
const { logActivity } = require('../middleware/activityLogger');

/**
 * Gather all report data (immediate + historical + prediction)
 * Reuses the same queries as the analytics endpoints.
 */
async function gatherImmediate(districtId = null) {
  const distFilter = districtId ? 'AND district_id = ?' : '';
  const distFilterCr = districtId ? 'AND cr.district_id = ?' : '';
  const p1 = districtId ? [districtId] : [];

  const [counts] = await pool.query(`
    SELECT
      SUM(CASE WHEN status = 'open' AND reported_at >= NOW() - INTERVAL 1 HOUR THEN 1 ELSE 0 END) as new_last_hour,
      SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as awaiting,
      SUM(CASE WHEN status IN ('dispatched', 'in_progress') THEN 1 ELSE 0 END) as in_progress,
      SUM(CASE WHEN status = 'resolved' AND resolved_at >= NOW() - INTERVAL 1 DAY THEN 1 ELSE 0 END) as resolved_24h
    FROM crime_reports
    WHERE 1=1 ${distFilter}
  `, p1);

  const [active] = await pool.query(`
    SELECT cr.id, cr.report_code, cr.severity, cr.status, cr.occurred_at,
           COALESCE(ct.name, cr.crime_type_text) as crime_type_name,
           d.name as district_name, u.full_name as reported_by_name
    FROM crime_reports cr
    LEFT JOIN crime_types ct ON cr.crime_type_id = ct.id
    JOIN districts d ON cr.district_id = d.id
    JOIN users u ON cr.reported_by = u.id
    WHERE cr.status IN ('open', 'dispatched', 'in_progress') ${distFilterCr}
    ORDER BY cr.occurred_at DESC
    LIMIT 20
  `, p1);

  return { summary: counts[0], active_reports: active };
}

async function gatherHistorical(days = 30, districtId = null) {
  const distFilter = districtId ? 'AND cr.district_id = ?' : '';
  const distFilterNoCr = districtId ? 'AND district_id = ?' : '';
  // params: days first, then optional districtId
  const pp = districtId ? [days, districtId] : [days];

  const [summary] = await pool.query(`
    SELECT
      COUNT(*) as total_incidents,
      ROUND(SUM(CASE WHEN status IN ('resolved', 'closed') THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) as resolution_rate,
      ROUND(AVG(TIMESTAMPDIFF(MINUTE, reported_at, COALESCE(resolved_at, NOW()))), 1) as avg_response_minutes
    FROM crime_reports
    WHERE occurred_at >= NOW() - INTERVAL ? DAY ${distFilterNoCr}
  `, pp);

  const [byType] = await pool.query(`
    SELECT cr.crime_type_text as name, COUNT(cr.id) as count
    FROM crime_reports cr
    WHERE cr.occurred_at >= NOW() - INTERVAL ? DAY ${distFilter}
    GROUP BY cr.crime_type_text
    ORDER BY count DESC
    LIMIT 7
  `, pp);

  const [byDistrict] = await pool.query(`
    SELECT d.name, COUNT(cr.id) as count
    FROM crime_reports cr
    JOIN districts d ON cr.district_id = d.id
    WHERE cr.occurred_at >= NOW() - INTERVAL ? DAY ${distFilter}
    GROUP BY d.id
    ORDER BY count DESC
  `, pp);

  const [daily] = await pool.query(`
    SELECT DATE(occurred_at) as date, COUNT(*) as count
    FROM crime_reports
    WHERE occurred_at >= NOW() - INTERVAL ? DAY ${distFilterNoCr}
    GROUP BY DATE(occurred_at)
    ORDER BY date
  `, pp);

  return {
    period_days: days,
    summary: summary[0],
    by_crime_type: byType,
    by_district: byDistrict,
    daily_trend: daily,
  };
}

async function gatherPrediction(districtId = null) {
  const distFilter = districtId ? 'AND p.district_id = ?' : '';
  const pp = districtId ? [districtId] : [];

  const [predictions] = await pool.query(`
    SELECT p.*, d.name as district_name, ct.name as predicted_crime_type_name
    FROM predictions p
    JOIN districts d ON p.district_id = d.id
    LEFT JOIN crime_types ct ON p.predicted_crime_type_id = ct.id
    WHERE p.valid_until > NOW() ${distFilter}
    ORDER BY p.risk_score DESC
  `, pp);

  if (predictions.length === 0) return null;

  const recommendations = [];
  predictions.forEach(p => {
    if (p.risk_level === 'CRITICAL') {
      recommendations.push({
        level: 'critical',
        message: `Deploy additional units to ${p.district_name} during ${p.peak_hour_start}:00-${p.peak_hour_end}:00 window.`,
      });
    } else if (p.risk_level === 'HIGH') {
      recommendations.push({
        level: 'high',
        message: `Increase patrol frequency in ${p.district_name} (predicted: ${p.predicted_crime_type_name || 'multiple types'}).`,
      });
    } else if (p.risk_level === 'LOW') {
      recommendations.push({
        level: 'low',
        message: `Maintain current coverage in ${p.district_name} - low risk forecast.`,
      });
    }
  });

  const totalPredicted = predictions.reduce((sum, p) => sum + Math.round(p.risk_score * 3), 0);
  const avgConfidence = predictions.reduce((sum, p) => sum + parseFloat(p.confidence), 0) / predictions.length;
  const criticalZones = predictions.filter(p => p.risk_level === 'CRITICAL').length;
  const highZones = predictions.filter(p => p.risk_level === 'HIGH').length;

  return {
    forecast_hours: 72,
    summary: {
      predicted_incidents: totalPredicted,
      avg_confidence: Math.round(avgConfidence * 10) / 10,
      critical_zones: criticalZones,
      high_zones: highZones,
    },
    predictions,
    recommendations: recommendations.slice(0, 5),
  };
}

/**
 * GET /api/reports/export/pdf
 * Generates and streams a full PDF report.
 * Query: ?days=30  (optional, for historical period)
 */
async function gatherCommanderPerformance(districtId = null, commanderId = null) {
  const conds = ["u.role = 'commander'"];
  const params = [];
  if (districtId) { conds.push('u.district_id = ?'); params.push(districtId); }
  if (commanderId) { conds.push('u.id = ?'); params.push(commanderId); }

  const [commanders] = await pool.query(
    `SELECT u.id, u.full_name, u.service_id, u.rank, d.name AS district_name
     FROM users u LEFT JOIN districts d ON u.district_id = d.id
     WHERE ${conds.join(' AND ')}
     ORDER BY d.name, u.full_name`,
    params
  );
  if (commanders.length === 0) return { commanders: [] };

  const ids = commanders.map(c => c.id);
  const [assignments] = await pool.query(
    `SELECT ca.commander_id, ca.status, ca.severity_at_dispatch AS severity,
            ca.response_deadline_minutes, ca.dispatched_at, ca.acknowledged_at, ca.completed_at,
            cr.report_code,
            TIMESTAMPDIFF(MINUTE, ca.dispatched_at, ca.acknowledged_at) AS response_min,
            TIMESTAMPDIFF(MINUTE, ca.dispatched_at, ca.completed_at) AS resolution_min
     FROM commander_assignments ca
     LEFT JOIN crime_reports cr ON ca.crime_report_id = cr.id
     WHERE ca.commander_id IN (?)
     ORDER BY ca.dispatched_at DESC`,
    [ids]
  );

  const byCmd = {};
  for (const a of assignments) (byCmd[a.commander_id] = byCmd[a.commander_id] || []).push(a);
  const avg = (arr) => arr.length ? Math.round((arr.reduce((s, x) => s + x, 0) / arr.length) * 10) / 10 : null;

  const list = commanders.map(c => {
    const a = byCmd[c.id] || [];
    const handled = a.filter(x => x.status !== 'reassigned');
    const resolved = a.filter(x => x.status === 'completed');
    const active = a.filter(x => ['dispatched', 'acknowledged', 'in_progress'].includes(x.status));
    const respVals = a.filter(x => x.response_min != null).map(x => x.response_min);
    const resVals = resolved.filter(x => x.resolution_min != null).map(x => x.resolution_min);
    const overdue = a.filter(x => x.status === 'timed_out' || (x.response_min != null && x.response_min > x.response_deadline_minutes)).length;
    const onTime = resolved.filter(x => x.response_min == null || x.response_min <= x.response_deadline_minutes).length;
    return {
      full_name: c.full_name, service_id: c.service_id, rank: c.rank, district_name: c.district_name,
      assigned: handled.length, resolved: resolved.length, active: active.length,
      avg_response_min: avg(respVals), avg_resolution_min: avg(resVals),
      overdue, on_time_rate: resolved.length ? Math.round((onTime / resolved.length) * 100) : null,
      cases: handled.map(x => ({
        report_code: x.report_code, severity: x.severity, status: x.status,
        response_min: x.response_min, resolution_min: x.resolution_min,
        on_time: x.response_min == null ? null : x.response_min <= x.response_deadline_minutes,
      })),
    };
  });
  return { commanders: list };
}

const exportReportPDF = async (req, res) => {
  try {
    const days = parseInt(req.query.days || 30);

    // Which report sections to include: immediate, historical, prediction, or all
    const sectionParam = (req.query.sections || 'all').toLowerCase();
    let sections;
    if (sectionParam === 'all') {
      sections = ['immediate', 'historical', 'prediction'];
    } else {
      sections = sectionParam.split(',').map(s => s.trim())
        .filter(s => ['immediate', 'historical', 'prediction', 'commander_performance'].includes(s));
      if (sections.length === 0) sections = ['immediate', 'historical', 'prediction'];
    }

    // Scope: officers are locked to their district; admins may filter by district.
    let districtId = null;
    if (req.user.role === 'officer') districtId = req.user.district_id;
    else if (req.query.district) districtId = parseInt(req.query.district);
    const commanderId = req.query.commander ? parseInt(req.query.commander) : null;

    let scopeLabel;
    if (districtId) {
      const [dRows] = await pool.query('SELECT name FROM districts WHERE id = ?', [districtId]);
      scopeLabel = dRows.length > 0 ? `${dRows[0].name} District` : 'Your District';
    } else {
      scopeLabel = 'Operations Command';
    }

    // Only gather what's needed
    const tasks = {
      immediate: sections.includes('immediate') ? gatherImmediate(districtId) : Promise.resolve(null),
      historical: sections.includes('historical') ? gatherHistorical(days, districtId) : Promise.resolve(null),
      prediction: sections.includes('prediction') ? gatherPrediction(districtId) : Promise.resolve(null),
      commander_performance: sections.includes('commander_performance')
        ? gatherCommanderPerformance(districtId, commanderId) : Promise.resolve(null),
    };
    const [immediate, historical, prediction, commander_performance] = await Promise.all([
      tasks.immediate, tasks.historical, tasks.prediction, tasks.commander_performance,
    ]);

    const data = {
      generatedBy: `${req.user.full_name} (${req.user.service_id})`,
      scopeLabel,
      sections,
      immediate,
      historical,
      prediction,
      commander_performance,
    };

    // Log the export action
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'EXPORT_PDF', `Report PDF (${sections.join('+')}, ${days}-day, scope: ${scopeLabel})`]
    );

    await logActivity({
      req, actionType: 'report_generated', status: 'success',
      description: `${req.user.full_name} generated a PDF report (${sections.join('+')}, ${days}-day, ${scopeLabel})`,
      targetType: 'report_export', targetLabel: scopeLabel,
      details: { sections, days, scope: scopeLabel },
    });

    const typeLabel = sections.length === 3 ? 'Full' :
      sections.map(s => s.charAt(0).toUpperCase() + s.slice(1)).join('-');
    const safeScope = scopeLabel.replace(/\s+/g, '-');
    const filename = `SPF-${typeLabel}-Report-${safeScope}-${new Date().toISOString().slice(0, 10)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

    await generateReportPDF(data, res);
  } catch (error) {
    console.error('PDF export error:', error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Failed to generate PDF report.' });
    }
  }
};

module.exports = { exportReportPDF };
