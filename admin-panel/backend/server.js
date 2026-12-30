/**
 * Chami portfolio — Admin Panel backend
 * Express + Firebase Firestore (Admin SDK) + Nodemailer
 *
 *   POST   /api/auth/login              admin login -> JWT
 *   POST   /api/contact                 public: save contact form submission + auto-reply email
 *   GET    /api/messages                protected: list messages (+ ?status= &q= filters)
 *   PATCH  /api/messages/:id/status     protected: change status
 *   POST   /api/messages/:id/reply      protected: send reply email + log it
 *   DELETE /api/messages/:id            protected: delete message
 *
 * The admin panel UI is served statically at  /admin
 */

require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const authRoutes = require('./src/routes/auth');
const contactRoutes = require('./src/routes/contact');
const messageRoutes = require('./src/routes/messages');

// ---- Fail fast if required environment variables are missing ----
const REQUIRED_ENV = [
  'JWT_SECRET',
  'ADMIN_EMAIL',
  'ADMIN_PASSWORD',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_CLIENT_EMAIL',
  'FIREBASE_PRIVATE_KEY',
];
const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(
    `[server] Missing required environment variables: ${missing.join(', ')}\n` +
      '         Copy admin-panel/backend/.env.example to .env and fill them in\n' +
      '         (step-by-step guide: admin-panel/README.md).'
  );
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 5000;

// Behind reverse proxies (Render / Railway / Nginx) so express-rate-limit
// sees the real visitor IP.
app.set('trust proxy', 1);

// ---- Security & parsing ----
app.disable('x-powered-by');
// CSP is disabled because the admin panel is a small static SPA served from
// this same origin; helmet's other defaults remain active.
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '100kb' }));

// ---- CORS: allow the portfolio frontend (and anything else listed) ----
const allowedOrigins = String(process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// The admin panel is served by this same server, so its own origin must
// always be allowed (browsers send Origin on POST even for same-origin).
const selfOrigins = [
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  process.env.RENDER_EXTERNAL_URL,
].filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // No Origin header (curl, same-origin GET) or allow-listed origin -> allow.
      if (
        !origin ||
        allowedOrigins.length === 0 ||
        allowedOrigins.includes(origin) ||
        selfOrigins.includes(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// ---- Static admin panel UI ----
const adminDir = path.join(__dirname, '..', 'admin');
app.use('/admin', express.static(adminDir));
app.get('/', (req, res) => res.redirect('/admin'));

// ---- API routes ----
app.use('/api/auth', authRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/messages', messageRoutes);

// ---- 404 for unknown API paths ----
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

// ---- Central error handler ----
app.use((err, req, res, next) => {
  if (err) {
    console.error('[server]', err.message);
    return res.status(err.status || 500).json({ error: 'Internal server error.' });
  }
  return next();
});

app.listen(PORT, () => {
  console.log(`[server] Backend running      -> http://localhost:${PORT}`);
  console.log(`[server] Admin panel UI      -> http://localhost:${PORT}/admin`);
  console.log(`[server] Contact form target -> POST http://localhost:${PORT}/api/contact`);
});
