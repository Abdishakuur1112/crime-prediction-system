// Simple in-memory rate limiter for public endpoints
// Production should use Redis, but in-memory works for academic project

const buckets = {
  submit: new Map(),    // 3 per hour per IP
  track: new Map(),     // 30 per hour per IP
  feedback: new Map(),  // 5 per hour per IP
};

const LIMITS = {
  submit: { max: 3, windowMs: 60 * 60 * 1000 },
  track: { max: 30, windowMs: 60 * 60 * 1000 },
  feedback: { max: 5, windowMs: 60 * 60 * 1000 },
};

function makeLimiter(key) {
  return (req, res, next) => {
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    const now = Date.now();
    const bucket = buckets[key];
    const cfg = LIMITS[key];

    // Cleanup old entries
    if (Math.random() < 0.01) {
      for (const [k, v] of bucket.entries()) {
        if (now - v.first > cfg.windowMs) bucket.delete(k);
      }
    }

    const entry = bucket.get(ip);
    if (!entry || (now - entry.first) > cfg.windowMs) {
      bucket.set(ip, { count: 1, first: now });
      return next();
    }

    entry.count += 1;
    if (entry.count > cfg.max) {
      return res.status(429).json({
        success: false,
        message: `Too many requests. Please try again later.`,
      });
    }
    next();
  };
}

module.exports = {
  submitLimiter: makeLimiter('submit'),
  trackLimiter: makeLimiter('track'),
  feedbackLimiter: makeLimiter('feedback'),
};
