const nodemailer = require('nodemailer');
const { pool } = require('../config/database');

let twilioClient = null;
let emailTransporter = null;

// Initialize Twilio (only if credentials are provided)
try {
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_ACCOUNT_SID.startsWith('AC')) {
    const twilio = require('twilio');
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    console.log('✅ Twilio SMS service initialized');
  } else {
    console.log('⚠️  Twilio credentials missing — SMS disabled');
  }
} catch (err) {
  console.log('⚠️  Twilio init failed:', err.message);
}

// Initialize email transporter
try {
  if (process.env.EMAIL_HOST && process.env.EMAIL_USER) {
    emailTransporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: parseInt(process.env.EMAIL_PORT || 587),
      secure: process.env.EMAIL_SECURE === 'true',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
      }
    });
    console.log('✅ Email service initialized');
  } else {
    console.log('⚠️  Email credentials missing — email disabled');
  }
} catch (err) {
  console.log('⚠️  Email init failed:', err.message);
}

/**
 * Send SMS via Twilio
 */
const sendSMS = async (to, message) => {
  if (!twilioClient) return { success: false, reason: 'twilio_not_configured' };
  try {
    const result = await twilioClient.messages.create({
      body: message,
      from: process.env.TWILIO_PHONE_NUMBER,
      to
    });
    return { success: true, sid: result.sid };
  } catch (error) {
    console.error('SMS send error:', error.message);
    return { success: false, reason: error.message };
  }
};

/**
 * Send email via Nodemailer
 */
const sendEmail = async (to, subject, html) => {
  if (!emailTransporter) return { success: false, reason: 'email_not_configured' };
  try {
    const info = await emailTransporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to,
      subject,
      html
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Email send error:', error.message);
    return { success: false, reason: error.message };
  }
};

/**
 * Notify when a new crime report is submitted
 * - Real-time Socket.io broadcast to all admins
 * - SMS to admins (P1/P2 only)
 * - Email to admins (P1 only)
 */
/**
 * Notify when a new crime report is submitted.
 *
 * Logic (per user's requirements):
 *  - P1 Critical → instant alarm: in-app (all admins + district officers)
 *                  + SMS to admins + Email to admins + sound on frontend
 *  - P2 / P3 / P4 → just stored, no alarm (cluster detection handles patterns)
 */
const notifyNewReport = async (report, io) => {
  const isCritical = report.severity === 'P1';

  // === NON-CRITICAL REPORTS: store silently, no alarm ===
  if (!isCritical) {
    // Still push a quiet in-app update to admins so dashboards refresh,
    // but flagged as non-alarming (no sound, no SMS, no email).
    if (io) {
      io.to('admins').emit('report_stored', { report });
    }
    console.log(`📥 ${report.severity} report ${report.report_code} stored (no alarm)`);
    return;
  }

  // === P1 CRITICAL: full alarm ===
  const message = `🚨 P1 CRITICAL: ${report.crime_type_name} in ${report.district_name}. Report #${report.report_code} filed by ${report.reported_by_name}.`;

  // 1. Real-time Socket.io broadcast — with alarm flag (triggers sound on frontend)
  if (io) {
    io.to('admins').emit('critical_alert', { report, message, sound: true });
    io.to(`district_${report.district_id}`).emit('critical_alert', { report, message, sound: true });
  }

  // 2. Get all active admins
  const [admins] = await pool.query(
    "SELECT id, full_name, email, phone FROM users WHERE role = 'admin' AND is_active = TRUE"
  );

  for (const admin of admins) {
    // In-app alert record
    await pool.query(
      `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
       VALUES (?, ?, ?, 'socket', 'critical', ?, TRUE, NOW())`,
      [report.id, admin.id, message, report.district_id]
    );

    // SMS to admins
    if (admin.phone) {
      const smsResult = await sendSMS(admin.phone, message);
      await pool.query(
        `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
         VALUES (?, ?, ?, 'sms', 'critical', ?, ?, ?)`,
        [report.id, admin.id, message, report.district_id, smsResult.success, smsResult.success ? new Date() : null]
      );
    }

    // Email to admins
    if (admin.email) {
      const subject = `🚨 P1 CRITICAL ALERT — ${report.crime_type_name} in ${report.district_name}`;
      const html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: #991B1B; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
            <h2 style="margin: 0;">🚨 P1 Critical Incident Alert</h2>
            <p style="margin: 4px 0 0; opacity: 0.9; font-size: 12px;">Crime Intelligence Platform</p>
          </div>
          <div style="background: white; padding: 20px; border: 1px solid #DDE5EF; border-top: none; border-radius: 0 0 8px 8px;">
            <p style="font-size: 16px; color: #DC2626; font-weight: 500;">Report Code: ${report.report_code}</p>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Crime Type</td><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>${report.crime_type_name}</strong></td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Severity</td><td style="padding: 8px; border-bottom: 1px solid #eee;"><span style="background: #FEF2F2; color: #991B1B; padding: 2px 8px; border-radius: 3px;">${report.severity}</span></td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">District</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${report.district_name}${report.sector ? ' · ' + report.sector : ''}</td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Coordinates</td><td style="padding: 8px; border-bottom: 1px solid #eee; font-family: monospace;">${(report.latitude != null && report.longitude != null) ? `${report.latitude}, ${report.longitude}` : 'N/A'}</td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Reported By</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${report.reported_by_name || 'Unknown'}${report.reported_by_service_id ? ` (${report.reported_by_service_id})` : ''}</td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Time of Incident</td><td style="padding: 8px; border-bottom: 1px solid #eee;">${report.occurred_at || 'N/A'}</td></tr>
            </table>
            <div style="background: #F8FAFC; padding: 12px; border-left: 3px solid #991B1B; margin-top: 16px; font-size: 13px;">
              <strong>Description:</strong><br>${report.description || 'N/A'}
            </div>
            <p style="font-size: 11px; color: #94A3B8; margin-top: 20px;">
              This is an automated alert. Log in to the Crime Intelligence Platform to dispatch units and update status.
            </p>
          </div>
        </div>
      `;
      const emailResult = await sendEmail(admin.email, subject, html);
      await pool.query(
        `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
         VALUES (?, ?, ?, 'email', 'critical', ?, ?, ?)`,
        [report.id, admin.id, subject, report.district_id, emailResult.success, emailResult.success ? new Date() : null]
      );
    }
  }

  // 3. In-app alert for officers in the same district (no SMS/email for them)
  const [districtOfficers] = await pool.query(
    "SELECT id FROM users WHERE role = 'officer' AND district_id = ? AND is_active = TRUE AND id != ?",
    [report.district_id, report.reported_by]
  );

  for (const officer of districtOfficers) {
    await pool.query(
      `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
       VALUES (?, ?, ?, 'socket', 'critical', ?, TRUE, NOW())`,
      [report.id, officer.id, `🚨 P1 Critical incident in your district: ${report.crime_type_name}`, report.district_id]
    );
  }

  console.log(`🚨 P1 CRITICAL alarm dispatched for ${report.report_code}`);
};

/**
 * Notify when a crime CLUSTER is detected in a district.
 *
 * Recipients (per user's requirements):
 *  - Admins → in-app + SMS + Email
 *  - Officers in that district → in-app only
 */
const notifyCluster = async (cluster, io) => {
  const topType = cluster.breakdown[0]?.crime_type || 'multiple crime types';
  const message = `⚠️ CRIME CLUSTER DETECTED: ${cluster.incident_count} incidents in ${cluster.district_name} within ${cluster.window_hours}h. Most frequent: ${topType}. Increased patrol recommended.`;

  // 1. Real-time broadcast — alarm flag for sound
  if (io) {
    io.to('admins').emit('cluster_alert', { cluster, message, sound: true });
    io.to(`district_${cluster.district_id}`).emit('cluster_alert', { cluster, message, sound: false });
  }

  // 2. Admins → in-app + SMS + Email
  const [admins] = await pool.query(
    "SELECT id, full_name, email, phone FROM users WHERE role = 'admin' AND is_active = TRUE"
  );

  for (const admin of admins) {
    await pool.query(
      `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
       VALUES (NULL, ?, ?, 'socket', 'cluster', ?, TRUE, NOW())`,
      [admin.id, message, cluster.district_id]
    );

    if (admin.phone) {
      const smsResult = await sendSMS(admin.phone, message);
      await pool.query(
        `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
         VALUES (NULL, ?, ?, 'sms', 'cluster', ?, ?, ?)`,
        [admin.id, message, cluster.district_id, smsResult.success, smsResult.success ? new Date() : null]
      );
    }

    if (admin.email) {
      const subject = `⚠️ Crime Cluster Alert — ${cluster.district_name}`;
      const breakdownRows = cluster.breakdown
        .map(b => `<tr><td style="padding:6px;border-bottom:1px solid #eee;">${b.crime_type}</td><td style="padding:6px;border-bottom:1px solid #eee;text-align:right;"><strong>${b.count}</strong></td></tr>`)
        .join('');
      const html = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: #D97706; color: white; padding: 20px; border-radius: 8px 8px 0 0;">
            <h2 style="margin: 0;">⚠️ Crime Cluster Detected</h2>
            <p style="margin: 4px 0 0; opacity: 0.9; font-size: 12px;">Crime Intelligence Platform</p>
          </div>
          <div style="background: white; padding: 20px; border: 1px solid #DDE5EF; border-top: none; border-radius: 0 0 8px 8px;">
            <p style="font-size: 15px;">A concentration of criminal activity has been detected by the AI system.</p>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 12px;">
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">District</td><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>${cluster.district_name}</strong></td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Total Incidents</td><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>${cluster.incident_count}</strong></td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Time Window</td><td style="padding: 8px; border-bottom: 1px solid #eee;">Last ${cluster.window_hours} hours</td></tr>
            </table>
            <p style="font-size: 13px; font-weight: 600; margin-bottom: 6px;">Breakdown by crime type:</p>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
              ${breakdownRows}
            </table>
            <div style="background: #FFF7ED; padding: 12px; border-left: 3px solid #D97706; margin-top: 16px; font-size: 13px;">
              <strong>Recommendation:</strong> Deploy additional units to ${cluster.district_name} and increase patrol frequency.
            </div>
          </div>
        </div>
      `;
      const emailResult = await sendEmail(admin.email, subject, html);
      await pool.query(
        `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
         VALUES (NULL, ?, ?, 'email', 'cluster', ?, ?, ?)`,
        [admin.id, subject, cluster.district_id, emailResult.success, emailResult.success ? new Date() : null]
      );
    }
  }

  // 3. Officers in that district → in-app ONLY
  const [districtOfficers] = await pool.query(
    "SELECT id FROM users WHERE role = 'officer' AND district_id = ? AND is_active = TRUE",
    [cluster.district_id]
  );

  for (const officer of districtOfficers) {
    await pool.query(
      `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
       VALUES (NULL, ?, ?, 'socket', 'cluster', ?, TRUE, NOW())`,
      [officer.id, message, cluster.district_id]
    );
  }

  console.log(`⚠️  CLUSTER alarm dispatched for ${cluster.district_name} (${cluster.incident_count} incidents)`);
};

/**
 * v78: Notify admins + district when a DANGEROUS crime type recurs.
 * (dil / kufsi / qarax / afduub reaching the type threshold)
 */
const TYPE_LABELS = { dil: 'Dil (Murder)', kufsi: 'Kufsi (Rape)', qarax: 'Qarax (Explosion)', afduub: 'Afduub (Kidnapping)' };

const notifyTypeCluster = async (cluster, io) => {
  const label = TYPE_LABELS[cluster.crime_type] || cluster.crime_type;
  const message = `🚨 DANGEROUS PATTERN: ${cluster.incident_count}x ${label} in ${cluster.district_name} within ${cluster.window_hours}h. Immediate attention required.`;

  if (io) {
    io.to('admins').emit('type_cluster_alert', { cluster, message, sound: true });
    io.to(`district_${cluster.district_id}`).emit('type_cluster_alert', { cluster, message, sound: true });
  }

  const [admins] = await pool.query(
    "SELECT id, full_name, email, phone FROM users WHERE role = 'admin' AND is_active = TRUE"
  );

  for (const admin of admins) {
    await pool.query(
      `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
       VALUES (NULL, ?, ?, 'socket', 'cluster', ?, TRUE, NOW())`,
      [admin.id, message, cluster.district_id]
    );
    if (admin.phone) {
      const smsResult = await sendSMS(admin.phone, message);
      await pool.query(
        `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
         VALUES (NULL, ?, ?, 'sms', 'cluster', ?, ?, ?)`,
        [admin.id, message, cluster.district_id, smsResult.success, smsResult.success ? new Date() : null]
      );
    }
    if (admin.email) {
      const subject = `🚨 Dangerous Crime Pattern — ${cluster.district_name}`;
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px;">
          <div style="background: #991B1B; color: white; padding: 16px;">
            <h2 style="margin: 0;">🚨 Dangerous Crime Pattern Detected</h2>
          </div>
          <div style="padding: 16px; border: 1px solid #eee;">
            <p>A dangerous crime type is recurring in <strong>${cluster.district_name}</strong>:</p>
            <table style="width: 100%; border-collapse: collapse;">
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Crime Type</td><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>${label}</strong></td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Occurrences</td><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>${cluster.incident_count}</strong></td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">Time Window</td><td style="padding: 8px; border-bottom: 1px solid #eee;">Last ${cluster.window_hours} hours</td></tr>
              <tr><td style="padding: 8px; border-bottom: 1px solid #eee; color: #64748B;">District</td><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>${cluster.district_name}</strong></td></tr>
            </table>
            <p style="margin-top: 16px; color: #991B1B;"><strong>Recommendation:</strong> Deploy units immediately and prioritise investigation in ${cluster.district_name}.</p>
          </div>
        </div>`;
      const emailResult = await sendEmail(admin.email, subject, html);
      await pool.query(
        `INSERT INTO alerts (crime_report_id, recipient_user_id, message, alert_type, category, district_id, is_sent, sent_at)
         VALUES (NULL, ?, ?, 'email', 'cluster', ?, ?, ?)`,
        [admin.id, message, cluster.district_id, emailResult.success, emailResult.success ? new Date() : null]
      );
    }
  }

  console.log(`🚨 TYPE-CLUSTER alarm: ${cluster.incident_count}x ${cluster.crime_type} in ${cluster.district_name}`);
};

module.exports = { sendSMS, sendEmail, notifyNewReport, notifyCluster, notifyTypeCluster };
