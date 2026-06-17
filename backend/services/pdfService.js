const PDFDocument = require('pdfkit');
const path = require('path');
const fs = require('fs');

// ============================================================
// OFFICIAL COLOR PALETTE (from the SPF logo: #103B70)
// ============================================================
const COLORS = {
  navy: '#103B70',
  dark: '#0F1729',
  gray: '#64748B',
  lightGray: '#F1F5F9',
  border: '#DDE5EF',
  white: '#FFFFFF',
  red: '#DC2626',
  amber: '#D97706',
  green: '#16A34A',
  blue: '#2563EB',
  purple: '#7C3AED',
  cyan: '#0891B2',
  redBg: '#FEF2F2',
  amberBg: '#FFF7ED',
  blueBg: '#EFF6FF',
  greenBg: '#F0FDF4',
};

const LOGO_PATH = path.join(__dirname, '../assets/cip_logo.png');

const PIE_PALETTE = [COLORS.navy, COLORS.red, COLORS.amber, COLORS.green, COLORS.blue, COLORS.purple, COLORS.cyan];

// ============================================================
// PDFKit-NATIVE CHART DRAWING (no external chart library needed)
// ============================================================

/**
 * Draw a vertical bar chart directly on the PDF.
 */
function drawBarChart(doc, x, y, w, h, labels, values, barColors, yLabel) {
  const padLeft = 34, padBottom = 28, padTop = 10;
  const plotW = w - padLeft;
  const plotH = h - padBottom - padTop;
  const maxVal = Math.max(...values, 1);
  const niceMax = Math.ceil(maxVal / 5) * 5 || 5;

  // Y-axis gridlines + labels
  doc.font('Helvetica').fontSize(7).fillColor(COLORS.gray);
  const steps = 5;
  for (let i = 0; i <= steps; i++) {
    const val = (niceMax / steps) * i;
    const gy = y + padTop + plotH - (plotH * i / steps);
    doc.strokeColor(COLORS.lightGray).lineWidth(0.6)
      .moveTo(x + padLeft, gy).lineTo(x + w, gy).stroke();
    doc.fillColor(COLORS.gray).text(String(Math.round(val)), x, gy - 4, { width: padLeft - 6, align: 'right' });
  }

  // Bars
  const n = values.length;
  const slot = plotW / n;
  const barW = slot * 0.6;
  values.forEach((v, i) => {
    const bh = (v / niceMax) * plotH;
    const bx = x + padLeft + i * slot + (slot - barW) / 2;
    const by = y + padTop + plotH - bh;
    const color = Array.isArray(barColors) ? barColors[i] : barColors;
    doc.rect(bx, by, barW, bh).fill(color);
    // Value label on top
    doc.fillColor(COLORS.dark).font('Helvetica').fontSize(7)
      .text(String(v), bx - 4, by - 11, { width: barW + 8, align: 'center' });
    // X-axis label
    doc.fillColor(COLORS.gray).fontSize(6.5)
      .text(String(labels[i]), bx - slot * 0.2, y + padTop + plotH + 5, { width: barW + slot * 0.4, align: 'center' });
  });

  // Y label
  if (yLabel) {
    doc.save();
    doc.rotate(-90, { origin: [x + 6, y + h / 2] });
    doc.fillColor(COLORS.gray).fontSize(7).text(yLabel, x + 6 - 30, y + h / 2 - 4, { width: 60, align: 'center' });
    doc.restore();
  }
}

/**
 * Draw a line chart (for daily trend).
 */
function drawLineChart(doc, x, y, w, h, labels, values) {
  const padLeft = 30, padBottom = 22, padTop = 10;
  const plotW = w - padLeft;
  const plotH = h - padBottom - padTop;
  const maxVal = Math.max(...values, 1);
  const niceMax = Math.ceil(maxVal) || 5;

  // Gridlines
  const steps = 5;
  for (let i = 0; i <= steps; i++) {
    const gy = y + padTop + plotH - (plotH * i / steps);
    doc.strokeColor(COLORS.lightGray).lineWidth(0.6)
      .moveTo(x + padLeft, gy).lineTo(x + w, gy).stroke();
    doc.fillColor(COLORS.gray).font('Helvetica').fontSize(7)
      .text(String(Math.round((niceMax / steps) * i)), x, gy - 4, { width: padLeft - 6, align: 'right' });
  }

  const n = values.length;
  const stepX = plotW / Math.max(n - 1, 1);
  const points = values.map((v, i) => ({
    px: x + padLeft + i * stepX,
    py: y + padTop + plotH - (v / niceMax) * plotH,
  }));

  // Fill area
  doc.save();
  doc.moveTo(points[0].px, y + padTop + plotH);
  points.forEach(p => doc.lineTo(p.px, p.py));
  doc.lineTo(points[points.length - 1].px, y + padTop + plotH);
  doc.fillOpacity(0.08).fill(COLORS.navy);
  doc.restore();

  // Line
  doc.strokeColor(COLORS.navy).lineWidth(1.5);
  points.forEach((p, i) => {
    if (i === 0) doc.moveTo(p.px, p.py);
    else doc.lineTo(p.px, p.py);
  });
  doc.stroke();

  // Points
  points.forEach(p => doc.circle(p.px, p.py, 2).fill(COLORS.navy));

  // X labels (every few)
  const labelEvery = Math.ceil(n / 8);
  labels.forEach((lb, i) => {
    if (i % labelEvery === 0) {
      doc.fillColor(COLORS.gray).font('Helvetica').fontSize(6.5)
        .text(String(lb), points[i].px - 10, y + padTop + plotH + 5, { width: 20, align: 'center' });
    }
  });
}

/**
 * Draw a pie chart with legend.
 */
function drawPieChart(doc, cx, cy, radius, labels, values) {
  const total = values.reduce((a, b) => a + b, 0) || 1;
  let startAngle = -Math.PI / 2;

  values.forEach((v, i) => {
    const sliceAngle = (v / total) * Math.PI * 2;
    const endAngle = startAngle + sliceAngle;
    const color = PIE_PALETTE[i % PIE_PALETTE.length];

    doc.save();
    doc.moveTo(cx, cy);
    doc.lineTo(cx + radius * Math.cos(startAngle), cy + radius * Math.sin(startAngle));
    // Approximate arc with line segments
    const segs = Math.max(2, Math.ceil(sliceAngle / 0.1));
    for (let s = 0; s <= segs; s++) {
      const a = startAngle + (sliceAngle * s / segs);
      doc.lineTo(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
    }
    doc.closePath().fillAndStroke(color, COLORS.white);
    doc.restore();

    // Percentage label
    const midAngle = startAngle + sliceAngle / 2;
    const labelR = radius * 0.6;
    const pct = Math.round((v / total) * 100);
    if (pct >= 5) {
      doc.fillColor(COLORS.white).font('Helvetica-Bold').fontSize(7)
        .text(`${pct}%`,
          cx + labelR * Math.cos(midAngle) - 10,
          cy + labelR * Math.sin(midAngle) - 4,
          { width: 20, align: 'center' });
    }
    startAngle = endAngle;
  });

  // Legend (right of pie)
  const legendX = cx + radius + 16;
  let legendY = cy - radius;
  labels.forEach((lb, i) => {
    const color = PIE_PALETTE[i % PIE_PALETTE.length];
    doc.rect(legendX, legendY, 9, 9).fill(color);
    doc.fillColor(COLORS.dark).font('Helvetica').fontSize(8)
      .text(`${lb} (${values[i]})`, legendX + 14, legendY, { width: 140 });
    legendY += 16;
  });
}

// ============================================================
// PDF DRAWING HELPERS
// ============================================================
const PAGE = { width: 595.28, height: 841.89, margin: 42 };

function drawHeaderFooter(doc, pageNum) {
  const w = PAGE.width;
  // Header band
  doc.rect(0, 0, w, 85).fill(COLORS.navy);
  // Logo
  try {
    if (fs.existsSync(LOGO_PATH)) {
      doc.image(LOGO_PATH, 38, 14, { fit: [58, 60], align: 'center' });
    }
  } catch (e) { /* ignore */ }
  // Title text
  doc.fillColor(COLORS.white).font('Helvetica-Bold').fontSize(15)
    .text('CRIME INTELLIGENCE PLATFORM', 105, 26);
  doc.font('Helvetica').fontSize(9)
    .text('Crime Intelligence Platform  -  Operations Command', 105, 46);
  // Classification (right)
  const now = new Date();
  const dateStr = now.toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).toUpperCase();
  doc.font('Helvetica-Bold').fontSize(8)
    .text('// LAW ENFORCEMENT USE //', w - 240, 26, { width: 200, align: 'right' });
  doc.font('Helvetica').fontSize(8)
    .text(`${dateStr} EAT`, w - 240, 40, { width: 200, align: 'right' });
  doc.fontSize(7)
    .text(`Document ref: CIP-${now.toISOString().slice(0, 10).replace(/-/g, '')}`, w - 240, 54, { width: 200, align: 'right' });

  // Footer
  doc.strokeColor(COLORS.border).lineWidth(0.5)
    .moveTo(PAGE.margin, PAGE.height - 42).lineTo(w - PAGE.margin, PAGE.height - 42).stroke();
  doc.fillColor(COLORS.gray).font('Helvetica').fontSize(7)
    .text('CONFIDENTIAL - Contains law enforcement sensitive information', PAGE.margin, PAGE.height - 34);
  doc.font('Helvetica-Bold').fontSize(7)
    .text('Crime Intelligence Platform', 0, PAGE.height - 34, { width: w, align: 'center' });
  doc.font('Helvetica').fontSize(7)
    .text(`Page ${pageNum}`, w - PAGE.margin - 60, PAGE.height - 34, { width: 60, align: 'right' });
}

function sectionTitle(doc, text, y) {
  doc.fillColor(COLORS.navy).font('Helvetica-Bold').fontSize(12).text(text, PAGE.margin, y);
  return doc.y + 6;
}

function pageTitle(doc, title, subtitle) {
  doc.fillColor(COLORS.dark).font('Helvetica-Bold').fontSize(19).text(title, PAGE.margin, 105);
  doc.fillColor(COLORS.gray).font('Helvetica').fontSize(9).text(subtitle, PAGE.margin, doc.y + 2);
  const lineY = doc.y + 6;
  doc.strokeColor(COLORS.border).lineWidth(1)
    .moveTo(PAGE.margin, lineY).lineTo(PAGE.width - PAGE.margin, lineY).stroke();
  return lineY + 14;
}

function drawMetricCards(doc, y, cards) {
  const totalW = PAGE.width - PAGE.margin * 2;
  const gap = 10;
  const cardW = (totalW - gap * (cards.length - 1)) / cards.length;
  const cardH = 52;
  cards.forEach((c, i) => {
    const x = PAGE.margin + i * (cardW + gap);
    doc.roundedRect(x, y, cardW, cardH, 4).fillAndStroke(COLORS.lightGray, COLORS.border);
    doc.rect(x, y, cardW, 3).fill(c.color);
    doc.fillColor(COLORS.gray).font('Helvetica').fontSize(7)
      .text(c.label.toUpperCase(), x + 10, y + 10, { width: cardW - 20 });
    doc.fillColor(c.color).font('Helvetica-Bold').fontSize(20)
      .text(c.value, x + 10, y + 22, { width: cardW - 20 });
  });
  return y + cardH + 8;
}

// Generic table drawer
function drawTable(doc, y, headers, rows, colWidths) {
  const startX = PAGE.margin;
  const rowH = 22;
  let curY = y;

  // Header row
  doc.rect(startX, curY, colWidths.reduce((a, b) => a + b, 0), rowH).fill(COLORS.navy);
  let cx = startX;
  headers.forEach((h, i) => {
    doc.fillColor(COLORS.white).font('Helvetica-Bold').fontSize(7.5)
      .text(h, cx + 6, curY + 7, { width: colWidths[i] - 8 });
    cx += colWidths[i];
  });
  curY += rowH;

  // Data rows
  rows.forEach((row, ri) => {
    const bg = ri % 2 === 0 ? COLORS.white : '#FAFBFC';
    doc.rect(startX, curY, colWidths.reduce((a, b) => a + b, 0), rowH).fill(bg);
    cx = startX;
    row.forEach((cell, i) => {
      if (cell && typeof cell === 'object' && cell.chip) {
        // Severity/level chip
        const chipW = colWidths[i] - 12;
        doc.roundedRect(cx + 6, curY + 4, Math.min(chipW, 50), rowH - 8, 2).fill(cell.bg);
        doc.fillColor(cell.fg).font('Helvetica-Bold').fontSize(7.5)
          .text(cell.text, cx + 6, curY + 7, { width: Math.min(chipW, 50), align: 'center' });
      } else {
        doc.fillColor(COLORS.dark).font(cell && cell.mono ? 'Courier' : 'Helvetica').fontSize(8)
          .text(cell && cell.text ? cell.text : (cell || ''), cx + 6, curY + 7, { width: colWidths[i] - 8 });
      }
      cx += colWidths[i];
    });
    // bottom border
    doc.strokeColor(COLORS.border).lineWidth(0.4)
      .moveTo(startX, curY + rowH).lineTo(startX + colWidths.reduce((a, b) => a + b, 0), curY + rowH).stroke();
    curY += rowH;
  });

  // Outer border
  doc.strokeColor(COLORS.border).lineWidth(0.5)
    .rect(startX, y, colWidths.reduce((a, b) => a + b, 0), curY - y).stroke();

  return curY + 6;
}

function severityChip(severity) {
  const map = {
    P1: { bg: COLORS.redBg, fg: COLORS.red }, P2: { bg: COLORS.amberBg, fg: COLORS.amber },
    P3: { bg: COLORS.blueBg, fg: COLORS.blue }, P4: { bg: COLORS.greenBg, fg: COLORS.green },
    CRITICAL: { bg: COLORS.redBg, fg: COLORS.red }, HIGH: { bg: COLORS.amberBg, fg: COLORS.amber },
    MEDIUM: { bg: COLORS.blueBg, fg: COLORS.blue }, LOW: { bg: COLORS.greenBg, fg: COLORS.green },
  };
  const c = map[severity] || { bg: COLORS.lightGray, fg: COLORS.gray };
  return { chip: true, text: severity, bg: c.bg, fg: c.fg };
}

// ============================================================
// MAIN: build a combined report PDF
// data = { type, generatedBy, immediate, historical, prediction }
// ============================================================
// ============================================================
// SECTION RENDERERS — each draws one report type
// ============================================================
function renderMetaBox(doc, data, y) {
  doc.roundedRect(PAGE.margin, y, PAGE.width - PAGE.margin * 2, 40, 3).fillAndStroke(COLORS.lightGray, COLORS.border);
  doc.fillColor(COLORS.gray).font('Helvetica-Bold').fontSize(7.5).text('SCOPE', PAGE.margin + 10, y + 8);
  doc.fillColor(COLORS.dark).font('Helvetica').fontSize(8).text(data.scopeLabel || 'All Districts', PAGE.margin + 10, y + 20);
  doc.fillColor(COLORS.gray).font('Helvetica-Bold').fontSize(7.5).text('GENERATED BY', PAGE.margin + 280, y + 8);
  doc.fillColor(COLORS.dark).font('Helvetica').fontSize(8).text(data.generatedBy || 'System', PAGE.margin + 280, y + 20);
  return y + 50;
}

function renderImmediate(doc, data, pageNum, showMeta) {
  drawHeaderFooter(doc, pageNum);
  let y = pageTitle(doc, 'Immediate Situation Report',
    'Real-time operational overview  -  Generated by the Crime Intelligence Platform');

  if (showMeta) y = renderMetaBox(doc, data, y);

  const im = data.immediate.summary;
  y = sectionTitle(doc, 'Situation Summary', y);
  y = drawMetricCards(doc, y, [
    { label: 'New (last hour)', value: String(im.new_last_hour || 0), color: COLORS.red },
    { label: 'Awaiting response', value: String(im.awaiting || 0), color: COLORS.amber },
    { label: 'In progress', value: String(im.in_progress || 0), color: COLORS.blue },
    { label: 'Resolved (24h)', value: String(im.resolved_24h || 0), color: COLORS.green },
  ]);

  y = sectionTitle(doc, 'Active Incident Reports', y + 6);
  const activeRows = (data.immediate.active_reports || []).slice(0, 14).map(r => ([
    { text: r.report_code, mono: true },
    severityChip(r.severity),
    r.crime_type_name,
    r.district_name,
    r.reported_by_name,
    r.status,
  ]));
  if (activeRows.length === 0) {
    doc.fillColor(COLORS.gray).font('Helvetica').fontSize(9)
      .text('No active incident reports.', PAGE.margin, y + 6);
  } else {
    drawTable(doc, y,
      ['CODE', 'SEVERITY', 'CRIME TYPE', 'DISTRICT', 'REPORTED BY', 'STATUS'],
      activeRows,
      [70, 70, 100, 90, 100, 81]);
  }
}

function renderHistorical(doc, data, startPageNum, showMeta) {
  let pageNum = startPageNum;
  drawHeaderFooter(doc, pageNum);
  let y = pageTitle(doc, 'Historical Analysis Report',
    `Deep analysis of crime data over the last ${data.historical.period_days || 30} days`);

  if (showMeta) y = renderMetaBox(doc, data, y);

  const hs = data.historical.summary;
  y = sectionTitle(doc, 'Performance Summary', y);
  y = drawMetricCards(doc, y, [
    { label: 'Total incidents', value: String(hs.total_incidents || 0), color: COLORS.blue },
    { label: 'Resolution rate', value: `${hs.resolution_rate || 0}%`, color: COLORS.green },
    { label: 'Avg response', value: `${Math.round(hs.avg_response_minutes || 0)} min`, color: COLORS.amber },
  ]);

  if (data.historical.daily_trend && data.historical.daily_trend.length > 0) {
    y = sectionTitle(doc, 'Daily Incident Trend', y + 6);
    const trendLabels = data.historical.daily_trend.map(d => new Date(d.date).getDate());
    const trendData = data.historical.daily_trend.map(d => d.count);
    drawLineChart(doc, PAGE.margin, y, 460, 160, trendLabels, trendData);
    y += 170;
  }

  if (data.historical.by_crime_type && data.historical.by_crime_type.length > 0) {
    y = sectionTitle(doc, 'Incidents by Crime Type', y);
    const pieLabels = data.historical.by_crime_type.map(c => c.name);
    const pieData = data.historical.by_crime_type.map(c => c.count);
    drawPieChart(doc, PAGE.margin + 70, y + 65, 60, pieLabels, pieData);
  }

  // District page
  doc.addPage({ size: 'A4', margin: 0 });
  pageNum++;
  drawHeaderFooter(doc, pageNum);
  y = pageTitle(doc, 'Historical Analysis (continued)', 'Geographic distribution of incidents');

  if (data.historical.by_district && data.historical.by_district.length > 0) {
    y = sectionTitle(doc, 'Incidents by District', y);
    const distLabels = data.historical.by_district.map(d => d.name);
    const distData = data.historical.by_district.map(d => d.count);
    drawBarChart(doc, PAGE.margin, y, 460, 175, distLabels, distData, COLORS.navy, 'Incidents');
    y += 185;

    y = sectionTitle(doc, 'District Breakdown', y);
    const distRows = data.historical.by_district.map(d => ([d.name, String(d.count)]));
    drawTable(doc, y, ['DISTRICT', 'INCIDENTS'], distRows, [255, 256]);
  }
  return pageNum;
}

function renderPrediction(doc, data, startPageNum, showMeta) {
  let pageNum = startPageNum;
  drawHeaderFooter(doc, pageNum);
  let y = pageTitle(doc, 'AI Prediction Report',
    'Machine learning crime forecast  -  K-Means + Decision Tree  -  Next 72 hours');

  if (showMeta) y = renderMetaBox(doc, data, y);

  const ps = data.prediction.summary;
  y = sectionTitle(doc, 'Forecast Summary', y);
  y = drawMetricCards(doc, y, [
    { label: 'Predicted (72h)', value: String(ps.predicted_incidents || 0), color: COLORS.red },
    { label: 'Avg confidence', value: `${ps.avg_confidence || 0}%`, color: COLORS.blue },
    { label: 'Critical zones', value: String(ps.critical_zones || 0), color: COLORS.red },
    { label: 'High-risk zones', value: String(ps.high_zones || 0), color: COLORS.amber },
  ]);

  if (data.prediction.predictions && data.prediction.predictions.length > 0) {
    y = sectionTitle(doc, 'District Risk Scores', y + 6);
    const top = data.prediction.predictions.slice(0, 8);
    const riskLabels = top.map(p => p.district_name);
    const riskData = top.map(p => parseFloat(p.risk_score));
    const riskColors = top.map(p =>
      p.risk_level === 'CRITICAL' ? COLORS.red :
      p.risk_level === 'HIGH' ? COLORS.amber :
      p.risk_level === 'MEDIUM' ? COLORS.blue : COLORS.green);
    drawBarChart(doc, PAGE.margin, y, 460, 175, riskLabels, riskData, riskColors, 'Risk score');
  }

  // Risk table + recommendations page
  doc.addPage({ size: 'A4', margin: 0 });
  pageNum++;
  drawHeaderFooter(doc, pageNum);
  y = pageTitle(doc, 'District Risk Forecast Detail', 'Forecast horizon: next 72 hours');

  y = sectionTitle(doc, 'Risk Forecast by District', y);
  const riskRows = (data.prediction.predictions || []).map(p => ([
    { text: p.district_name },
    { text: `${p.risk_score} / 10`, mono: true },
    severityChip(p.risk_level),
    { text: `${p.peak_hour_start}:00-${p.peak_hour_end}:00`, mono: true },
    p.predicted_crime_type_name || '-',
    { text: `${Math.round(p.confidence)}%`, mono: true },
  ]));
  y = drawTable(doc, y,
    ['DISTRICT', 'RISK SCORE', 'LEVEL', 'PEAK HOURS', 'PREDICTED TYPE', 'CONFIDENCE'],
    riskRows,
    [85, 75, 75, 90, 105, 81]);

  if (data.prediction.recommendations && data.prediction.recommendations.length > 0) {
    y = sectionTitle(doc, 'AI Recommendations', y + 6);
    data.prediction.recommendations.forEach(rec => {
      const level = rec.level === 'critical' ? 'CRITICAL' : rec.level === 'high' ? 'HIGH' : 'LOW';
      const fg = rec.level === 'critical' ? COLORS.red : rec.level === 'high' ? COLORS.amber : COLORS.green;
      const bg = rec.level === 'critical' ? COLORS.redBg : rec.level === 'high' ? COLORS.amberBg : COLORS.greenBg;
      const recH = 34;
      doc.roundedRect(PAGE.margin, y, PAGE.width - PAGE.margin * 2, recH, 3).stroke(COLORS.border);
      doc.rect(PAGE.margin, y, 70, recH).fill(bg);
      doc.fillColor(fg).font('Helvetica-Bold').fontSize(8).text(level, PAGE.margin + 8, y + 13, { width: 56 });
      doc.fillColor(COLORS.dark).font('Helvetica').fontSize(8.5)
        .text(rec.message, PAGE.margin + 80, y + 9, { width: PAGE.width - PAGE.margin * 2 - 90 });
      y += recH + 6;
    });
  }

  doc.fillColor(COLORS.gray).font('Helvetica-Oblique').fontSize(7.5)
    .text('Model version: v1.0-kmeans-dtree  -  Training data: 90-day window  -  Forecast horizon: 72 hours. ' +
      'Predictions are statistical estimates and should support, not replace, operational judgment.',
      PAGE.margin, y + 8, { width: PAGE.width - PAGE.margin * 2 });

  return pageNum;
}

// ============================================================
function cmdVerdict(c) {
  if (!c.assigned) {
    return { label: 'NO ACTIVITY', color: COLORS.gray, bg: COLORS.lightGray,
      note: 'No cases assigned during this period.' };
  }
  const ot = c.on_time_rate == null ? 100 : c.on_time_rate;
  if (ot >= 90 && c.overdue === 0) {
    return { label: 'EXCELLENT', color: COLORS.green, bg: COLORS.greenBg,
      note: `Resolved ${c.resolved} of ${c.assigned} cases with no delays - consistently on time.` };
  }
  if (ot >= 70 && c.overdue <= 1) {
    return { label: 'GOOD', color: COLORS.blue, bg: COLORS.blueBg,
      note: `Resolved ${c.resolved} of ${c.assigned} cases; responds on time ${ot}% of the time.` };
  }
  if (ot >= 50) {
    return { label: 'FAIR', color: COLORS.amber, bg: COLORS.amberBg,
      note: `Resolved ${c.resolved} of ${c.assigned} cases; ${c.overdue} delayed - response time can improve.` };
  }
  return { label: 'NEEDS ATTENTION', color: COLORS.red, bg: COLORS.redBg,
    note: `Only ${ot}% on time with ${c.overdue} delay(s) - performance needs attention.` };
}

function commanderCard(doc, c, y) {
  const x = PAGE.margin;
  const w = PAGE.width - PAGE.margin * 2;
  const h = 96;
  const v = cmdVerdict(c);

  doc.roundedRect(x, y, w, h, 6).fillAndStroke(COLORS.white, COLORS.border);
  doc.rect(x, y, 5, h).fill(v.color);

  doc.fillColor(COLORS.dark).font('Helvetica-Bold').fontSize(13)
    .text(c.full_name, x + 16, y + 12, { width: w - 160 });
  const meta = [c.rank, c.district_name ? `${c.district_name} District` : null, c.service_id]
    .filter(Boolean).join('   -   ');
  doc.fillColor(COLORS.gray).font('Helvetica').fontSize(8.5)
    .text(meta, x + 16, y + 30, { width: w - 160 });

  // Rating badge
  const badgeW = 130, badgeH = 24, badgeX = x + w - badgeW - 14, badgeY = y + 14;
  doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 12).fill(v.bg);
  doc.fillColor(v.color).font('Helvetica-Bold').fontSize(10)
    .text(v.label, badgeX, badgeY + 7, { width: badgeW, align: 'center' });

  // Key stats
  const stats = [
    `Handled: ${c.assigned}`,
    `Resolved: ${c.resolved}`,
    `On-time: ${c.on_time_rate == null ? '-' : c.on_time_rate + '%'}`,
    `Avg resolution: ${c.avg_resolution_min != null ? Math.round(c.avg_resolution_min) + ' min' : '-'}`,
    `Civilian rating: ${c.avg_rating != null ? Number(c.avg_rating).toFixed(1) + '/5 (' + c.rating_count + ' review' + (c.rating_count === 1 ? '' : 's') + ')' : '-'}`,
    `Delays: ${c.overdue}`,
  ].join('       ');
  doc.fillColor(COLORS.dark).font('Helvetica-Bold').fontSize(9)
    .text(stats, x + 16, y + 52, { width: w - 30 });

  // Assessment line
  doc.fillColor(COLORS.gray).font('Helvetica').fontSize(8.5)
    .text(`Assessment:  ${v.note}`, x + 16, y + 70, { width: w - 30 });

  return y + h + 10;
}

function renderCommanderPerformance(doc, data, startPageNum, showMeta) {
  let pageNum = startPageNum;
  drawHeaderFooter(doc, pageNum);
  const list = (data.commander_performance && data.commander_performance.commanders) || [];

  let y = pageTitle(doc, 'Commander Performance Report',
    `Performance assessment  -  ${data.scopeLabel}`);
  if (showMeta) y = renderMetaBox(doc, data, y);

  const resolved = list.reduce((s, c) => s + c.resolved, 0);
  const handled = list.reduce((s, c) => s + c.assigned, 0);
  doc.fillColor(COLORS.gray).font('Helvetica').fontSize(9)
    .text(`${list.length} commander(s) assessed  -  ${handled} cases handled, ${resolved} resolved.`,
      PAGE.margin, y);
  y += 22;

  if (list.length === 0) {
    doc.fillColor(COLORS.gray).font('Helvetica').fontSize(10)
      .text('No commanders found for this scope.', PAGE.margin, y + 6);
    return pageNum;
  }

  for (const c of list) {
    if (y + 106 > PAGE.height - 50) {
      doc.addPage({ size: 'A4', margin: 0 });
      pageNum++;
      drawHeaderFooter(doc, pageNum);
      y = pageTitle(doc, 'Commander Performance (continued)',
        `Performance assessment  -  ${data.scopeLabel}`);
    }
    y = commanderCard(doc, c, y);
  }

  return pageNum;
}

// MAIN: build a report PDF for the requested sections.
// data.sections = ['immediate'] | ['historical'] | ['prediction'] | ['immediate','historical','prediction']
// ============================================================
async function generateReportPDF(data, res) {
  const doc = new PDFDocument({ size: 'A4', margin: 0, bufferPages: true });
  doc.pipe(res);

  const sections = data.sections && data.sections.length > 0
    ? data.sections
    : ['immediate', 'historical', 'prediction'];

  let pageNum = 0;
  let first = true;

  // IMMEDIATE
  if (sections.includes('immediate')) {
    if (!first) { doc.addPage({ size: 'A4', margin: 0 }); }
    pageNum++;
    renderImmediate(doc, data, pageNum, first);
    first = false;
  }

  // HISTORICAL
  if (sections.includes('historical')) {
    if (!first) { doc.addPage({ size: 'A4', margin: 0 }); }
    pageNum++;
    pageNum = renderHistorical(doc, data, pageNum, first);
    first = false;
  }

  // PREDICTION
  if (sections.includes('prediction') && data.prediction) {
    if (!first) { doc.addPage({ size: 'A4', margin: 0 }); }
    pageNum++;
    pageNum = renderPrediction(doc, data, pageNum, first);
    first = false;
  }

  // COMMANDER PERFORMANCE
  if (sections.includes('commander_performance') && data.commander_performance) {
    if (!first) { doc.addPage({ size: 'A4', margin: 0 }); }
    pageNum++;
    pageNum = renderCommanderPerformance(doc, data, pageNum, first);
    first = false;
  }

  // Fallback: if nothing rendered (e.g. prediction-only but no data)
  if (first) {
    drawHeaderFooter(doc, 1);
    let y = pageTitle(doc, 'Report', 'No data available for the selected report type');
    doc.fillColor(COLORS.gray).font('Helvetica').fontSize(10)
      .text('There is no data available to generate this report at the moment.', PAGE.margin, y + 10);
  }

  doc.end();
}

module.exports = { generateReportPDF };
