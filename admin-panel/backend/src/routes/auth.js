/**
 * POST /api/auth/login
 * Issues a 12-hour JWT when the credentials match ADMIN_EMAIL / ADMIN_PASSWORD.
 * Brute force is blunted with a rate limit (10 attempts / 15 min / IP).
 */

const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' },
});

/** Constant-time string comparison to avoid timing attacks. */
function safeEqual(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) {
    crypto.timingSafeEqual(ab, ab); // burn similar time, then reject
    return false;
  }
  return crypto.timingSafeEqual(ab, bb);
}

router.post('/login', loginLimiter, (req, res) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const okEmail = safeEqual(
    email.trim().toLowerCase(),
    String(process.env.ADMIN_EMAIL || '').toLowerCase()
  );
  const okPass = safeEqual(password, String(process.env.ADMIN_PASSWORD || ''));

  if (!okEmail || !okPass) {
    return res.status(401).json({ error: 'Invalid admin credentials.' });
  }

  const token = jwt.sign(
    { sub: 'admin', email: String(process.env.ADMIN_EMAIL) },
    process.env.JWT_SECRET,
    { expiresIn: '12h' }
  );

  res.json({ token, expiresIn: '12h' });
});

module.exports = router;
