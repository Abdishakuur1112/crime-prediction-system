// ============================================================
// civilianAuth.js (v62) — middleware for CIVILIAN-protected endpoints
// (used in v63 "My Reports"; included now so the infra is complete)
// Verifies the separate civilian JWT (role === 'civilian').
// Staff tokens are REJECTED here, and civilian tokens are rejected
// by the staff `authenticate` middleware — full separation.
// ============================================================

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'spf_secret_key';

module.exports = function civilianAuthenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    if (!token) {
      return res.status(401).json({ message: 'Fadlan gal (login) si aad u sii waddo.' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);

    if (decoded.role !== 'civilian') {
      return res.status(403).json({ message: 'Token-kan looguma talagelin civilian portal-ka.' });
    }

    req.civilian = {
      id: decoded.id,
      phone: decoded.phone,
      full_name: decoded.full_name
    };
    return next();
  } catch (err) {
    return res.status(401).json({ message: 'Session-kaagu waa dhacay. Fadlan dib u gal.' });
  }
};
