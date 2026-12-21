/**
 * Nodemailer transport (defaults to Gmail SMTP via App Password).
 * SMTP_USER / SMTP_PASS come from .env; host/port/secure can be overridden
 * for other providers (see .env.example).
 */

const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: Number(process.env.SMTP_PORT || 465),
  secure: String(process.env.SMTP_SECURE ?? 'true') === 'true',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// From address for outgoing mail, and where visitor replies land.
const FROM = process.env.SMTP_FROM || process.env.SMTP_USER;
const REPLY_TO = process.env.SMTP_USER;

module.exports = { transporter, FROM, REPLY_TO };
