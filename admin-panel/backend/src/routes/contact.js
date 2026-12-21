/**
 * POST /api/contact  — PUBLIC endpoint used by the portfolio contact form.
 *
 * 1. Validates name / email / message.
 * 2. Saves the submission to the Firestore "messages" collection with
 *    createdAt + status: "unread"  (saved FIRST, before any email work).
 * 3. Sends an automatic "Thank you for contacting me" HTML email to the
 *    visitor via Nodemailer. If that fails, the message is still saved and
 *    the API still succeeds — the response reports `emailSent: false`.
 */

const express = require('express');
const rateLimit = require('express-rate-limit');
const { db, FieldValue } = require('../config/firebase');
const { transporter, FROM, REPLY_TO } = require('../config/mailer');
const { thankYouEmail, thankYouText } = require('../utils/emails');

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many messages sent from this address. Please try again later.' },
});

function validate(body) {
  const errors = {};
  const values = {
    name: String(body?.name ?? '').trim(),
    email: String(body?.email ?? '').trim().toLowerCase(),
    message: String(body?.message ?? '').trim(),
  };

  if (!values.name) errors.name = 'Name is required.';
  else if (values.name.length > 120) errors.name = 'Name is too long (max 120 characters).';

  if (!values.email) errors.email = 'Email is required.';
  else if (!EMAIL_RE.test(values.email) || values.email.length > 254)
    errors.email = 'Please provide a valid email address.';

  if (!values.message) errors.message = 'Message is required.';
  else if (values.message.length > 5000)
    errors.message = 'Message is too long (max 5000 characters).';

  return { errors, values };
}

router.post('/', contactLimiter, async (req, res) => {
  const { errors, values } = validate(req.body);

  if (Object.keys(errors).length) {
    return res
      .status(400)
      .json({ error: Object.values(errors)[0], fields: errors });
  }

  // ---- 1. Save to Firestore FIRST (email must never block the save) ----
  let docRef;
  try {
    docRef = await db.collection('messages').add({
      name: values.name,
      email: values.email,
      message: values.message,
      status: 'unread',
      replyText: null,
      repliedAt: null,
      createdAt: FieldValue.serverTimestamp(),
      ip: (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || null,
      userAgent: req.headers['user-agent'] || null,
    });
  } catch (err) {
    console.error('[contact] Failed to save message to Firestore:', err);
    return res
      .status(500)
      .json({ error: 'Could not save your message. Please try again later.' });
  }

  // ---- 2. Auto-reply thank-you email (failure tolerated) ----
  let emailSent = true;
  try {
    await transporter.sendMail({
      from: FROM,
      to: values.email,
      replyTo: REPLY_TO,
      subject: 'Thank you for contacting me',
      html: thankYouEmail({ name: values.name, message: values.message }),
      text: thankYouText({ name: values.name, message: values.message }),
    });
  } catch (err) {
    emailSent = false;
    console.error(
      `[contact] Auto-reply email to ${values.email} failed (message was still saved):`,
      err.message
    );
  }

  return res.status(201).json({
    ok: true,
    id: docRef.id,
    emailSent,
    message: 'Message received. Thank you!',
  });
});

module.exports = router;
