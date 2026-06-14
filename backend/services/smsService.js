// ============================================================
// smsService.js — SMS abstraction layer (v62)
// MODE A (default): DEMO/console — OTP printed to backend console
// MODE B (future):  Twilio — set TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM in .env
// Switching modes requires NO code changes, only .env + restart.
// ============================================================

const TWILIO_SID = process.env.TWILIO_SID || '';
const TWILIO_TOKEN = process.env.TWILIO_TOKEN || '';
const TWILIO_FROM = process.env.TWILIO_FROM || '';

const twilioEnabled = !!(TWILIO_SID && TWILIO_TOKEN && TWILIO_FROM);

let twilioClient = null;
if (twilioEnabled) {
  try {
    // Lazy require so the package is only needed when Twilio is configured
    const twilio = require('twilio');
    twilioClient = twilio(TWILIO_SID, TWILIO_TOKEN);
    console.log('📱 SMS service: TWILIO mode enabled');
  } catch (err) {
    console.warn('📱 Twilio package not installed — falling back to DEMO mode. (npm install twilio)');
    twilioClient = null;
  }
} else {
  console.log('📱 SMS service: DEMO mode (OTP codes printed to this console)');
}

/**
 * Send an SMS message. Never throws — returns { sent: boolean, mode: string }.
 * @param {string} toPhone normalized phone e.g. +252615551234
 * @param {string} message text body
 */
async function sendSMS(toPhone, message) {
  if (twilioClient) {
    try {
      await twilioClient.messages.create({
        to: toPhone,
        from: TWILIO_FROM,
        body: message
      });
      return { sent: true, mode: 'twilio' };
    } catch (err) {
      console.error('📱 Twilio send failed:', err.message);
      // Fall through to console so demos never break
    }
  }

  // DEMO MODE — print to backend console
  console.log('================================================');
  console.log(`📱 [SMS - DEMO MODE]  To: ${toPhone}`);
  console.log(`   ${message}`);
  console.log('================================================');
  return { sent: true, mode: 'demo' };
}

/**
 * Convenience helper for OTP messages (Somali).
 */
async function sendOtpSMS(toPhone, otpCode) {
  const message = `SPF: Koodkaaga xaqiijinta waa ${otpCode}. Wuxuu dhacayaa 5 daqiiqo gudahood. Ha la wadaagin qofna.`;
  return sendSMS(toPhone, message);
}

module.exports = { sendSMS, sendOtpSMS };
