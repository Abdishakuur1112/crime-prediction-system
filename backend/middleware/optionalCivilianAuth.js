// ============================================================
// optionalCivilianAuth.js (v63)
// Soft auth: haddii civilian token jiro oo sax ah → req.civilian set.
// Haddii kale (token la'aan ama qaldan) → si nabad ah u sii wad (anonymous).
// NEVER blocks the request. Loogu talagalay submit-report (logged-in ku xidh).
// ============================================================

const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'spf_secret_key';

module.exports = function optionalCivilianAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (decoded.role === 'civilian') {
        req.civilian = { id: decoded.id, phone: decoded.phone, full_name: decoded.full_name };
      }
    }
  } catch (err) {
    // token qaldan / dhacay → anonymous, dhib ma laha
  }
  return next();
};
