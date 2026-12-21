/**
 * Professional HTML email templates (Nodemailer) for the portfolio contact
 * flow. Design tokens mirror the portfolio site (ink #101114, accent #0ea5e9,
 * Inter-ish system fonts). All dynamic values are HTML-escaped.
 */

const BRAND = {
  mark: 'CJ',
  name: process.env.OWNER_NAME || 'Chamindu Jayakody',
  role: process.env.OWNER_ROLE || 'President · Media Unit, Sanghabodhi College',
  accent: '#0ea5e9',
  ink: '#101114',
  muted: '#667085',
  line: '#e6e8ec',
  paper: '#f8fafc',
};

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

/** Shared outer layout: dark header bar, white content card, muted footer. */
function layout({ title, bodyHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f3f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${BRAND.ink};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f1f3f6;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;">

          <!-- Header -->
          <tr>
            <td style="background:${BRAND.ink};border-radius:16px 16px 0 0;padding:22px 30px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="width:38px;">
                    <div style="width:38px;height:38px;border-radius:11px;background:rgba(255,255,255,.12);color:#ffffff;font-size:12px;font-weight:700;letter-spacing:.04em;text-align:center;line-height:38px;">${escapeHtml(BRAND.mark)}</div>
                  </td>
                  <td style="padding-left:12px;color:#ffffff;font-size:16px;font-weight:700;">
                    Chaminduj<span style="color:${BRAND.accent};">.</span>
                  </td>
                  <td align="right" style="color:rgba(255,255,255,.55);font-size:11px;letter-spacing:.18em;text-transform:uppercase;">Portfolio</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background:#ffffff;border:1px solid ${BRAND.line};border-top:0;padding:38px 34px;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 34px 0;">
              <p style="margin:0;color:${BRAND.muted};font-size:11px;line-height:1.7;">
                You received this email because you used the contact form on
                ${escapeHtml(BRAND.name)}'s portfolio website. Please do not reply
                directly to this message — it is an automated notification.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** Greeting + signature block shared by both templates. */
function greetingAndSignature(name) {
  const firstName = String(name || '').split(' ')[0] || 'there';
  return { firstName };
}

/* ================================================================== */
/* 1. Auto-reply: "Thank you for contacting me"                        */
/* ================================================================== */

function thankYouEmail({ name, message }) {
  const { firstName } = greetingAndSignature(name);

  const bodyHtml = `
    <p style="margin:0 0 18px;font-size:15px;line-height:1.8;">Hi <strong>${escapeHtml(firstName)}</strong>,</p>

    <p style="margin:0 0 22px;font-size:15px;line-height:1.8;color:${BRAND.muted};">
      Thank you for reaching out through my portfolio website. Your message
      has been received safely — this is a quick confirmation that it landed
      in my inbox.
    </p>

    <div style="background:${BRAND.paper};border:1px solid ${BRAND.line};border-radius:14px;padding:20px 22px;margin:0 0 26px;">
      <p style="margin:0 0 12px;font-size:11px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:${BRAND.muted};">Your message</p>
      <p style="margin:0;font-size:14px;line-height:1.8;color:${BRAND.ink};white-space:pre-wrap;">${escapeHtml(message)}</p>
    </div>

    <p style="margin:0 0 26px;font-size:15px;line-height:1.8;color:${BRAND.muted};">
      I will get back to you at this email address as soon as I can —
      usually within a day or two. In the meantime, feel free to browse
      the rest of the site.
    </p>

    <p style="margin:0;font-size:15px;line-height:1.8;">Best regards,<br>
      <strong style="font-size:16px;">${escapeHtml(BRAND.name)}</strong><br>
      <span style="color:${BRAND.muted};font-size:13px;">${escapeHtml(BRAND.role)}</span>
    </p>`;

  return layout({ title: 'Thank you for contacting me', bodyHtml });
}

function thankYouText({ name, message }) {
  const { firstName } = greetingAndSignature(name);
  return [
    `Hi ${firstName},`,
    '',
    'Thank you for reaching out through my portfolio website. Your message has been received safely — this is a quick confirmation that it landed in my inbox.',
    '',
    'Your message:',
    `"${message}"`,
    '',
    'I will get back to you at this email address as soon as I can — usually within a day or two.',
    '',
    'Best regards,',
    `${BRAND.name}`,
    BRAND.role,
  ].join('\n');
}

/* ================================================================== */
/* 2. Custom reply sent from the Admin Panel                           */
/* ================================================================== */

function replyEmail({ name, replyText, originalMessage, originalDate }) {
  const { firstName } = greetingAndSignature(name);

  const bodyHtml = `
    <p style="margin:0 0 18px;font-size:15px;line-height:1.8;">Hi <strong>${escapeHtml(firstName)}</strong>,</p>

    <p style="margin:0 0 22px;font-size:15px;line-height:1.8;color:${BRAND.muted};">
      Thank you for your message through my portfolio — here is my reply:
    </p>

    <div style="background:#ffffff;border-left:3px solid ${BRAND.accent};border-radius:0 14px 14px 0;padding:20px 22px;margin:0 0 26px;">
      <p style="margin:0;font-size:15px;line-height:1.8;color:${BRAND.ink};white-space:pre-wrap;">${escapeHtml(replyText)}</p>
    </div>

    <div style="background:${BRAND.paper};border:1px solid ${BRAND.line};border-radius:14px;padding:20px 22px;margin:0 0 26px;">
      <p style="margin:0 0 12px;font-size:11px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:${BRAND.muted};">You wrote${originalDate ? ` on ${escapeHtml(new Date(originalDate).toLocaleString())}` : ''}:</p>
      <p style="margin:0;font-size:14px;line-height:1.8;color:${BRAND.muted};white-space:pre-wrap;">${escapeHtml(originalMessage)}</p>
    </div>

    <p style="margin:0;font-size:15px;line-height:1.8;">Best regards,<br>
      <strong style="font-size:16px;">${escapeHtml(BRAND.name)}</strong><br>
      <span style="color:${BRAND.muted};font-size:13px;">${escapeHtml(BRAND.role)}</span>
    </p>`;

  return layout({ title: 'Re: Message from your portfolio inquiry', bodyHtml });
}

module.exports = {
  escapeHtml,
  thankYouEmail,
  thankYouText,
  replyEmail,
};
