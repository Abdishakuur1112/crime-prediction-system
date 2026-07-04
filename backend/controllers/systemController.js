// ==========================================================
// systemController.js  —  v87
// Admin-only diagnostics for the email (Nodemailer / SMTP) setup.
// NO business logic is changed here. This only lets an admin verify
// that EMAIL_* env vars are configured and that mail actually sends,
// BEFORE relying on the live P1 / cluster alert pipeline that already
// exists in services/notificationService.js.
// ==========================================================

const notificationService = require('../services/notificationService');

// Mask an email so status output never leaks the full address.
function maskEmail(e) {
  const [name, domain] = String(e).split('@');
  if (!domain) return '***';
  const shown = name.slice(0, 2);
  return `${shown}${'*'.repeat(Math.max(name.length - 2, 1))}@${domain}`;
}

/**
 * GET /api/system/email-status   (admin only)
 * Reports whether the SMTP transporter is configured. Never returns secrets.
 */
const emailStatus = (req, res) => {
  const configured = Boolean(process.env.EMAIL_HOST && process.env.EMAIL_USER);
  res.json({
    success: true,
    email_configured: configured,
    host: process.env.EMAIL_HOST || null,
    port: process.env.EMAIL_PORT || '587 (default)',
    secure: process.env.EMAIL_SECURE === 'true',
    user: process.env.EMAIL_USER ? maskEmail(process.env.EMAIL_USER) : null,
    from: process.env.EMAIL_FROM || null,
    note: configured
      ? 'Email configured. Use GET /api/system/test-email?to=you@example.com to send a live test.'
      : 'Email NOT configured. Set EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD in .env (and Railway variables), then restart the backend.',
  });
};

/**
 * GET /api/system/test-email?to=someone@example.com   (admin only)
 * Sends a one-off test email to verify the SMTP config end-to-end.
 * Falls back to the logged-in admin's own email if ?to= is omitted.
 */
const testEmail = async (req, res) => {
  const to = String(req.query.to || req.user.email || '').trim();

  if (!to) {
    return res.status(400).json({
      success: false,
      message: 'Provide ?to=email@example.com (or set an email on your admin account).',
    });
  }

  if (!process.env.EMAIL_HOST || !process.env.EMAIL_USER) {
    return res.status(503).json({
      success: false,
      message:
        'Email not configured. Set EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD in .env (and Railway variables), then restart the backend.',
    });
  }

  const subject = '✅ CIP Email Test — Configuration OK';
  const html = `
    <div style="font-family: sans-serif; max-width: 560px; margin: 0 auto;">
      <div style="background: #0F172A; color: #fff; padding: 20px; border-radius: 8px 8px 0 0;">
        <h2 style="margin: 0;">✅ Email is working</h2>
        <p style="margin: 4px 0 0; opacity: 0.85; font-size: 12px;">Crime Intelligence Platform</p>
      </div>
      <div style="background: #fff; padding: 20px; border: 1px solid #DDE5EF; border-top: none; border-radius: 0 0 8px 8px; font-size: 14px; color: #1E293B;">
        <p>This is a test message sent from the CIP backend.</p>
        <p>If you can read this, your <strong>Nodemailer / SMTP</strong> configuration is correct, and
           P1 critical &amp; crime-cluster alert emails will be delivered to admins.</p>
        <p style="font-size: 12px; color: #94A3B8; margin-top: 20px;">
          Sent ${new Date().toISOString()} · triggered by ${req.user.full_name || 'admin'}.
        </p>
      </div>
    </div>`;

  const result = await notificationService.sendEmail(to, subject, html);

  if (result.success) {
    return res.json({
      success: true,
      message: `Test email sent to ${to}. Check the inbox (and Spam) folder.`,
      messageId: result.messageId,
    });
  }

  return res.status(502).json({
    success: false,
    message: 'Send failed. Check EMAIL_USER / EMAIL_PASSWORD (Gmail App Password, spaces removed) and try again.',
    reason: result.reason,
  });
};

module.exports = { emailStatus, testEmail };
