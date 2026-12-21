/**
 * Protected message-management endpoints (JWT required):
 *
 *   GET    /api/messages              list + stats (?status=unread&q=...)
 *   PATCH  /api/messages/:id/status   update status (read | unread | replied)
 *   POST   /api/messages/:id/reply    send a reply email + log it in Firestore
 *   DELETE /api/messages/:id          delete a message
 */

const express = require('express');
const { db, FieldValue } = require('../config/firebase');
const { transporter, FROM, REPLY_TO } = require('../config/mailer');
const { replyEmail } = require('../utils/emails');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

const VALID_STATUSES = ['unread', 'read', 'replied'];
const REPLY_SUBJECT = 'Re: Message from your portfolio inquiry';
const PAGE_SIZE = 200; // plenty for a personal portfolio inbox

/** Convert a Firestore doc into a clean JSON object for the admin panel. */
function serialize(doc) {
  const data = doc.data();
  return {
    id: doc.id,
    name: data.name || '',
    email: data.email || '',
    message: data.message || '',
    status: VALID_STATUSES.includes(data.status) ? data.status : 'unread',
    replyText: data.replyText || null,
    repliedAt: data.repliedAt?.toDate?.().toISOString() || null,
    createdAt: data.createdAt?.toDate?.().toISOString() || null,
  };
}

/* ------------------------------------------------------------------ */
/* GET /api/messages                                                   */
/* ------------------------------------------------------------------ */
router.get('/', async (req, res) => {
  const statusFilter = VALID_STATUSES.includes(req.query.status)
    ? req.query.status
    : 'all';
  const q = String(req.query.q || '').trim().toLowerCase();

  try {
    // Single ordered query avoids the composite Firestore index that a
    // where() + orderBy() combination would require; filtering for status
    // and search is done in memory (volumes here are small).
    const snapshot = await db
      .collection('messages')
      .orderBy('createdAt', 'desc')
      .limit(PAGE_SIZE)
      .get();

    const all = snapshot.docs.map(serialize);

    const stats = {
      total: all.length,
      unread: all.filter((m) => m.status === 'unread').length,
      read: all.filter((m) => m.status === 'read').length,
      replied: all.filter((m) => m.status === 'replied').length,
    };

    let messages = all;
    if (statusFilter !== 'all') {
      messages = messages.filter((m) => m.status === statusFilter);
    }
    if (q) {
      messages = messages.filter(
        (m) =>
          m.name.toLowerCase().includes(q) || m.email.toLowerCase().includes(q)
      );
    }

    res.json({ count: messages.length, stats, messages });
  } catch (err) {
    console.error('[messages] Failed to list messages:', err);
    res.status(500).json({ error: 'Failed to load messages from Firestore.' });
  }
});

/* ------------------------------------------------------------------ */
/* PATCH /api/messages/:id/status                                      */
/* ------------------------------------------------------------------ */
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body || {};

  if (!VALID_STATUSES.includes(status)) {
    return res
      .status(400)
      .json({ error: `Invalid status. Use one of: ${VALID_STATUSES.join(', ')}.` });
  }

  try {
    const ref = db.collection('messages').doc(req.params.id);
    const doc = await ref.get();

    if (!doc.exists) {
      return res.status(404).json({ error: 'Message not found.' });
    }

    await ref.update({ status, updatedAt: FieldValue.serverTimestamp() });
    const updated = await ref.get();

    res.json({ ok: true, message: serialize(updated) });
  } catch (err) {
    console.error('[messages] Failed to update status:', err);
    res.status(500).json({ error: 'Failed to update the message status.' });
  }
});

/* ------------------------------------------------------------------ */
/* POST /api/messages/:id/reply                                        */
/* ------------------------------------------------------------------ */
router.post('/:id/reply', async (req, res) => {
  const replyText = String(req.body?.replyText ?? '').trim();

  if (!replyText) {
    return res.status(400).json({ error: 'Reply text is required.' });
  }
  if (replyText.length > 10000) {
    return res.status(400).json({ error: 'Reply is too long (max 10000 characters).' });
  }

  try {
    const ref = db.collection('messages').doc(req.params.id);
    const doc = await ref.get();

    if (!doc.exists) {
      return res.status(404).json({ error: 'Message not found.' });
    }

    const data = doc.data();

    // 1. Send the reply email.
    await transporter.sendMail({
      from: FROM,
      to: data.email,
      replyTo: REPLY_TO,
      subject: REPLY_SUBJECT,
      html: replyEmail({
        name: data.name,
        replyText,
        originalMessage: data.message,
        originalDate: data.createdAt?.toDate?.().toISOString() || null,
      }),
      text: replyPlainText(replyText, data),
    });

    // 2. Log the reply in Firestore and mark the message as replied.
    await ref.update({
      status: 'replied',
      replyText,
      repliedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const updated = await ref.get();
    res.json({ ok: true, message: serialize(updated) });
  } catch (err) {
    console.error('[messages] Failed to send reply:', err);
    res.status(500).json({ error: 'Reply could not be sent. Please try again.' });
  }
});

/** Plain-text version of the reply email. */
function replyPlainText(text, data) {
  return [
    `Hi ${String(data.name || '').split(' ')[0]},`,
    '',
    text,
    '',
    '----------',
    `On ${data.createdAt?.toDate?.().toISOString() || 'unknown date'}, you wrote:`,
    String(data.message || ''),
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/* DELETE /api/messages/:id                                            */
/* ------------------------------------------------------------------ */
router.delete('/:id', async (req, res) => {
  try {
    const ref = db.collection('messages').doc(req.params.id);
    const doc = await ref.get();

    if (!doc.exists) {
      return res.status(404).json({ error: 'Message not found.' });
    }

    await ref.delete();
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    console.error('[messages] Failed to delete message:', err);
    res.status(500).json({ error: 'Failed to delete the message.' });
  }
});

module.exports = router;
