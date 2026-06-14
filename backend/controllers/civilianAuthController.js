// ============================================================
// civilianAuthController.js (v62)
// Civilian account registration + SMS OTP verification + login
// PUBLIC endpoints (no staff auth). Separate JWT (role: 'civilian').
// ============================================================

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/database'); // mysql2/promise pool (isla pattern-ka civilianController)
const db = pool;
const { sendOtpSMS } = require('../services/smsService');
const { logActivity } = require('../middleware/activityLogger');

const JWT_SECRET = process.env.JWT_SECRET || 'spf_secret_key';
const OTP_TTL_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_RESENDS = 3;

// ------------------------------------------------------------
// Helpers
// ------------------------------------------------------------

/**
 * Normalize a Somali mobile number to +252XXXXXXXXX.
 * Accepts: +2526..., 2526..., 06..., 6..., 07..., 7...
 * Returns null if invalid.
 */
function normalizeSomaliPhone(rawPhone) {
  if (!rawPhone) return null;
  let digits = String(rawPhone).replace(/\D/g, ''); // strip non-digits

  if (digits.startsWith('252')) digits = digits.slice(3);
  if (digits.startsWith('0')) digits = digits.slice(1);

  // Somali mobile: 9 digits starting with 6 or 7 (e.g. 61xxxxxxx Hormuud)
  if (!/^[67]\d{8}$/.test(digits)) return null;

  return `+252${digits}`;
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000)); // 6 digits
}

function otpExpiry() {
  return new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);
}

function signCivilianToken(user) {
  return jwt.sign(
    { id: user.id, role: 'civilian', phone: user.phone, full_name: user.full_name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function publicUser(user) {
  return { id: user.id, full_name: user.full_name, phone: user.phone };
}

// ------------------------------------------------------------
// POST /api/public/civilian/register
// body: { full_name, phone, password }
// ------------------------------------------------------------
exports.register = async (req, res) => {
  try {
    const { full_name, phone, password } = req.body;

    if (!full_name || !String(full_name).trim() || !phone || !password) {
      return res.status(400).json({ message: 'Fadlan buuxi magaca, lambarka iyo password-ka.' });
    }
    if (String(full_name).trim().length < 3) {
      return res.status(400).json({ message: 'Magaca oo dhamaystiran geli (ugu yaraan 3 xaraf).' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password-ku waa inuu ugu yaraan 6 xaraf ka koobnaadaa.' });
    }

    const normalizedPhone = normalizeSomaliPhone(phone);
    if (!normalizedPhone) {
      return res.status(400).json({ message: 'Lambarka telefoonku sax ma aha. Tusaale: 0615551234 ama +252615551234.' });
    }

    const [existing] = await db.query(
      'SELECT * FROM civilian_users WHERE phone = ?',
      [normalizedPhone]
    );

    const hashed = await bcrypt.hash(String(password), 10);
    const otp = generateOtp();
    const expires = otpExpiry();

    if (existing.length > 0) {
      const user = existing[0];
      if (user.is_verified) {
        return res.status(409).json({
          message: 'Lambarkan account horey ayuu u leeyahay. Fadlan gal (login).'
        });
      }
      // Unverified account exists → update details + fresh OTP (better UX)
      await db.query(
        `UPDATE civilian_users
         SET full_name = ?, password = ?, otp_code = ?, otp_expires_at = ?,
             otp_attempts = 0, otp_last_sent_at = NOW(), otp_resend_count = 0
         WHERE id = ?`,
        [String(full_name).trim(), hashed, otp, expires, user.id]
      );
    } else {
      await db.query(
        `INSERT INTO civilian_users
           (full_name, phone, password, is_verified, otp_code, otp_expires_at,
            otp_attempts, otp_last_sent_at, otp_resend_count)
         VALUES (?, ?, ?, 0, ?, ?, 0, NOW(), 0)`,
        [String(full_name).trim(), normalizedPhone, hashed, otp, expires]
      );
    }

    await sendOtpSMS(normalizedPhone, otp);

    return res.status(201).json({
      message: 'Account waa la abuuray. Kood xaqiijin (OTP) ayaa SMS laguugu soo diray.',
      phone: normalizedPhone,
      otp_expires_in_seconds: OTP_TTL_MINUTES * 60
    });
  } catch (err) {
    console.error('civilian register error:', err);
    return res.status(500).json({ message: 'Khalad server ah ayaa dhacay. Mar kale isku day.' });
  }
};

// ------------------------------------------------------------
// POST /api/public/civilian/verify-otp
// body: { phone, otp }
// ------------------------------------------------------------
exports.verifyOtp = async (req, res) => {
  try {
    const { phone, otp } = req.body;
    const normalizedPhone = normalizeSomaliPhone(phone);

    if (!normalizedPhone || !otp) {
      return res.status(400).json({ message: 'Lambarka iyo koodka labadaba geli.' });
    }

    const [rows] = await db.query(
      'SELECT * FROM civilian_users WHERE phone = ?',
      [normalizedPhone]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Account lambarkan kuma jiro. Fadlan is-diiwaangeli.' });
    }

    const user = rows[0];

    if (user.is_verified) {
      return res.status(400).json({ message: 'Account-kan horey ayaa loo xaqiijiyay. Fadlan gal (login).' });
    }
    if (user.otp_attempts >= OTP_MAX_ATTEMPTS) {
      return res.status(429).json({
        message: 'Isku dayo badan oo qaldan. Fadlan kood cusub codso ("Dib u dir").'
      });
    }
    if (!user.otp_code || !user.otp_expires_at || new Date(user.otp_expires_at) < new Date()) {
      return res.status(410).json({ message: 'Koodku waa dhacay (expired). Fadlan kood cusub codso.' });
    }

    if (String(otp).trim() !== String(user.otp_code)) {
      await db.query(
        'UPDATE civilian_users SET otp_attempts = otp_attempts + 1 WHERE id = ?',
        [user.id]
      );
      const remaining = OTP_MAX_ATTEMPTS - user.otp_attempts - 1;
      return res.status(401).json({
        message: `Koodku waa qalad. Waxaa kuu hadhay ${Math.max(remaining, 0)} isku day.`
      });
    }

    // Success → verify account, clear OTP fields
    await db.query(
      `UPDATE civilian_users
       SET is_verified = 1, otp_code = NULL, otp_expires_at = NULL,
           otp_attempts = 0, otp_resend_count = 0, last_login_at = NOW()
       WHERE id = ?`,
      [user.id]
    );

    await logActivity({
      req, actionType: 'civilian_registered', status: 'success',
      description: `Civilian cusub ayaa is-diiwaangeliyay: ${user.full_name}`,
      targetType: 'civilian_user', targetId: user.id, targetLabel: user.full_name,
      actorId: null, actorName: user.full_name, actorRole: 'civilian',
    });

    const token = signCivilianToken(user);
    return res.json({
      message: 'Hambalyo! Account-kaaga waa la xaqiijiyay. 🎉',
      token,
      user: publicUser(user)
    });
  } catch (err) {
    console.error('civilian verifyOtp error:', err);
    return res.status(500).json({ message: 'Khalad server ah ayaa dhacay. Mar kale isku day.' });
  }
};

// ------------------------------------------------------------
// POST /api/public/civilian/resend-otp
// body: { phone }
// ------------------------------------------------------------
exports.resendOtp = async (req, res) => {
  try {
    const normalizedPhone = normalizeSomaliPhone(req.body.phone);
    if (!normalizedPhone) {
      return res.status(400).json({ message: 'Lambarka telefoonku sax ma aha.' });
    }

    const [rows] = await db.query(
      'SELECT * FROM civilian_users WHERE phone = ?',
      [normalizedPhone]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Account lambarkan kuma jiro. Fadlan is-diiwaangeli.' });
    }

    const user = rows[0];
    if (user.is_verified) {
      return res.status(400).json({ message: 'Account-kan horey ayaa loo xaqiijiyay. Fadlan gal (login).' });
    }

    // Cooldown 60s
    if (user.otp_last_sent_at) {
      const elapsed = (Date.now() - new Date(user.otp_last_sent_at).getTime()) / 1000;
      if (elapsed < OTP_RESEND_COOLDOWN_SECONDS) {
        return res.status(429).json({
          message: `Fadlan sug ${Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - elapsed)} ilbiriqsi ka hor inta aanad dib u dirin.`
        });
      }
    }
    if (user.otp_resend_count >= OTP_MAX_RESENDS) {
      return res.status(429).json({
        message: 'Waxaad gaadhay xadka dib-u-dirista (3 jeer). Fadlan dib u bilow is-diiwaangelinta.'
      });
    }

    const otp = generateOtp();
    await db.query(
      `UPDATE civilian_users
       SET otp_code = ?, otp_expires_at = ?, otp_attempts = 0,
           otp_last_sent_at = NOW(), otp_resend_count = otp_resend_count + 1
       WHERE id = ?`,
      [otp, otpExpiry(), user.id]
    );

    await sendOtpSMS(normalizedPhone, otp);

    return res.json({
      message: 'Kood cusub ayaa SMS laguugu soo diray.',
      otp_expires_in_seconds: OTP_TTL_MINUTES * 60
    });
  } catch (err) {
    console.error('civilian resendOtp error:', err);
    return res.status(500).json({ message: 'Khalad server ah ayaa dhacay. Mar kale isku day.' });
  }
};

// ------------------------------------------------------------
// POST /api/public/civilian/login
// body: { phone, password }
// ------------------------------------------------------------
exports.login = async (req, res) => {
  try {
    const { phone, password } = req.body;
    const normalizedPhone = normalizeSomaliPhone(phone);

    if (!normalizedPhone || !password) {
      return res.status(400).json({ message: 'Lambarka iyo password-ka labadaba geli.' });
    }

    const [rows] = await db.query(
      'SELECT * FROM civilian_users WHERE phone = ?',
      [normalizedPhone]
    );

    // Generic message — don't reveal whether the phone exists
    const invalidMsg = 'Lambarka ama password-ku waa qalad.';

    if (rows.length === 0) {
      return res.status(401).json({ message: invalidMsg });
    }

    const user = rows[0];
    const match = await bcrypt.compare(String(password), user.password);
    if (!match) {
      return res.status(401).json({ message: invalidMsg });
    }

    if (user.is_suspended) {
      return res.status(403).json({ message: 'Account-kaaga waa la hakiyay (suspended). Fadlan la xidhiidh maamulka.' });
    }

    if (!user.is_verified) {
      // Send a fresh OTP so they can complete verification
      const otp = generateOtp();
      await db.query(
        `UPDATE civilian_users
         SET otp_code = ?, otp_expires_at = ?, otp_attempts = 0,
             otp_last_sent_at = NOW(), otp_resend_count = 0
         WHERE id = ?`,
        [otp, otpExpiry(), user.id]
      );
      await sendOtpSMS(normalizedPhone, otp);
      return res.status(403).json({
        message: 'Account-kaaga weli lama xaqiijin. Kood cusub ayaa SMS laguugu soo diray.',
        needs_verification: true,
        phone: normalizedPhone
      });
    }

    await db.query('UPDATE civilian_users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    await logActivity({
      req, actionType: 'civilian_login', status: 'success',
      description: `Civilian-ka ${user.full_name} ayaa soo galay (login)`,
      targetType: 'civilian_user', targetId: user.id, targetLabel: user.full_name,
      actorId: null, actorName: user.full_name, actorRole: 'civilian',
    });

    const token = signCivilianToken(user);
    return res.json({
      message: `Ku soo dhawoow, ${user.full_name}!`,
      token,
      user: publicUser(user)
    });
  } catch (err) {
    console.error('civilian login error:', err);
    return res.status(500).json({ message: 'Khalad server ah ayaa dhacay. Mar kale isku day.' });
  }
};

// ============================================================
// v63 — PROFILE MANAGEMENT (protected by civilianAuth middleware)
// req.civilian = { id, phone, full_name }
// ============================================================

function fullPublicUser(row) {
  return {
    id: row.id,
    full_name: row.full_name,
    phone: row.phone,
    email: row.email || null,
    avatar_path: row.avatar_path || null,
    created_at: row.created_at,
    last_login_at: row.last_login_at,
  };
}

// ------------------------------------------------------------
// GET /api/public/civilian/me
// ------------------------------------------------------------
exports.getMe = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id, full_name, phone, email, avatar_path, created_at, last_login_at FROM civilian_users WHERE id = ?',
      [req.civilian.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Account lama helin.' });
    }
    return res.json({ user: fullPublicUser(rows[0]) });
  } catch (err) {
    console.error('civilian getMe error:', err);
    return res.status(500).json({ message: 'Khalad server ah ayaa dhacay.' });
  }
};

// ------------------------------------------------------------
// PUT /api/public/civilian/update-profile
// body: { full_name, email }
// ------------------------------------------------------------
exports.updateProfile = async (req, res) => {
  try {
    const { full_name, email } = req.body;

    if (!full_name || String(full_name).trim().length < 3) {
      return res.status(400).json({ message: 'Magaca oo dhamaystiran geli (ugu yaraan 3 xaraf).' });
    }

    let cleanEmail = null;
    if (email && String(email).trim()) {
      cleanEmail = String(email).trim();
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
      if (!emailOk) {
        return res.status(400).json({ message: 'Email-ku sax ma aha.' });
      }
    }

    await db.query(
      'UPDATE civilian_users SET full_name = ?, email = ? WHERE id = ?',
      [String(full_name).trim(), cleanEmail, req.civilian.id]
    );

    const [rows] = await db.query(
      'SELECT id, full_name, phone, email, avatar_path, created_at, last_login_at FROM civilian_users WHERE id = ?',
      [req.civilian.id]
    );
    return res.json({ message: 'Macluumaadkaaga waa la cusboonaysiiyay. ✅', user: fullPublicUser(rows[0]) });
  } catch (err) {
    console.error('civilian updateProfile error:', err);
    return res.status(500).json({ message: 'Khalad server ah ayaa dhacay.' });
  }
};

// ------------------------------------------------------------
// PUT /api/public/civilian/change-password
// body: { current_password, new_password }
// ------------------------------------------------------------
exports.changePassword = async (req, res) => {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return res.status(400).json({ message: 'Password-ka hadda iyo kan cusub labadaba geli.' });
    }
    if (String(new_password).length < 6) {
      return res.status(400).json({ message: 'Password-ka cusubi waa inuu ugu yaraan 6 xaraf ka koobnaadaa.' });
    }

    const [rows] = await db.query('SELECT password FROM civilian_users WHERE id = ?', [req.civilian.id]);
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Account lama helin.' });
    }

    const match = await bcrypt.compare(String(current_password), rows[0].password);
    if (!match) {
      return res.status(401).json({ message: 'Password-ka hadda waa qalad.' });
    }

    const hashed = await bcrypt.hash(String(new_password), 10);
    await db.query('UPDATE civilian_users SET password = ? WHERE id = ?', [hashed, req.civilian.id]);

    return res.json({ message: 'Password-ka waa la beddelay. ✅' });
  } catch (err) {
    console.error('civilian changePassword error:', err);
    return res.status(500).json({ message: 'Khalad server ah ayaa dhacay.' });
  }
};

// ------------------------------------------------------------
// POST /api/public/civilian/upload-avatar  (multipart: avatar)
// ------------------------------------------------------------
exports.uploadAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Sawir lama soo gelin.' });
    }
    const avatarPath = `/uploads/avatars/${req.file.filename}`;
    await db.query('UPDATE civilian_users SET avatar_path = ? WHERE id = ?', [avatarPath, req.civilian.id]);

    return res.json({ message: 'Sawirka waa la cusboonaysiiyay. ✅', avatar_path: avatarPath });
  } catch (err) {
    console.error('civilian uploadAvatar error:', err);
    return res.status(500).json({ message: 'Khalad server ah ayaa dhacay.' });
  }
};
