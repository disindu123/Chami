# Chami Portfolio — Contact Messages Admin Panel

A self-contained **backend + admin panel** that plugs into the existing
Chamindu Jayakody portfolio. The public contact form (`name`, `email`,
`message`) POSTs to this API, every submission is stored in **Firebase
Firestore**, the sender automatically receives a **"Thank you for contacting
me"** email, and you manage everything from a private **Admin Panel** inbox.

Nothing in the existing portfolio files is restructured — everything new lives
in this folder:

```
admin-panel/
├── README.md              <- you are here
├── backend/               <- Node.js + Express + Firebase Admin + Nodemailer
│   ├── server.js
│   ├── package.json
│   ├── .env.example       <- copy to .env and fill in
│   └── src/
│       ├── config/        (firebase.js, mailer.js)
│       ├── middleware/    (auth.js — JWT check)
│       ├── routes/        (auth.js, contact.js, messages.js)
│       └── utils/         (emails.js — HTML templates)
└── admin/                 <- Admin Panel UI (served at /admin)
    ├── index.html
    ├── admin.css
    └── admin.js
```

---

## 1. What you get

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `POST /api/auth/login` | public | Admin login → returns a 12-hour JWT |
| `POST /api/contact` | public | Portfolio form submissions. Validates fields, saves to the Firestore `messages` collection (`createdAt`, `status: "unread"`), then sends the auto-reply email. **The message is saved even if the email fails.** |
| `GET /api/messages` | JWT | All messages, newest first. Optional `?status=unread\|read\|replied` and `?q=name-or-email` search. Includes dashboard stats. |
| `PATCH /api/messages/:id/status` | JWT | Change status to `read`, `unread` or `replied` |
| `POST /api/messages/:id/reply` | JWT | Sends your reply email via Nodemailer, logs `replyText` + `repliedAt` in Firestore, marks the message `replied` |
| `DELETE /api/messages/:id` | JWT | Permanently deletes a message |

Admin Panel (at `/admin` on the same server):

- Simple secure login (env credentials + JWT, rate-limited to 10 tries / 15 min)
- Dashboard cards: **Total / Unread / Replied**
- Inbox list with search, status tabs, unread dots and badges
- Detail view: sender name, email, message, timestamp, status
- **Reply through site** — inline modal → `POST /api/messages/:id/reply`
- **Gmail (web)** + **Mail app** buttons — open a pre-filled compose window
  (`mailto:` and `https://mail.google.com/mail/?view=cm&to=...`) with subject
  *"Re: Message from your portfolio inquiry"* and the quoted original message
- Mark read/unread, delete (with confirmation modal), responsive layout that
  matches the portfolio's design language

---

## 2. Prerequisites

- Node.js **18 or newer**
- A free **Firebase** project
- A **Gmail** account (for sending emails)

---

## 3. Firebase setup (5 minutes)

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and
   create a project (e.g. `chami-portfolio`). Analytics can be disabled.
2. In the left menu open **Build → Firestore Database → Create database**.
   Start in **production mode** in any region (e.g. `asia-south1`). You do not
   need to change any security rules — the backend uses the Admin SDK which
   bypasses rules, and keeping the rules locked is the safe option.
3. Get the service account key:
   - Click the **gear icon → Project settings → Service accounts** tab.
   - Click **Generate new private key → Generate**. A JSON file downloads.
4. From that JSON file copy three values into `.env` (next step):
   - `project_id` → `FIREBASE_PROJECT_ID`
   - `client_email` → `FIREBASE_CLIENT_EMAIL`
   - `private_key` → `FIREBASE_PRIVATE_KEY`
     - Keep it on **one line**, keep the `\n` sequences, and wrap the whole
       value in double quotes (exactly like in `.env.example`).
   - **Never commit this JSON or your `.env` to GitHub.**

---

## 4. Gmail App Password (2 minutes)

1. Visit your Google Account → **Security**.
2. Enable **2-Step Verification** if it isn't already (required for App
   Passwords).
3. Go to **Security → App passwords** (search "App passwords" in the settings
   bar if you can't find it).
4. Create one: name it e.g. "Portfolio Admin", app type **Mail**.
5. Google shows a **16-character password** — put it in `.env` as `SMTP_PASS`
   (with or without spaces both work, e.g. `abcdabcdefghijklmnop`).
6. `SMTP_USER` is your Gmail address. This address is what visitors will see in
   the "From" line, and it is where replies to the thank-you email will land.

> Gmail free accounts allow roughly 500 emails/day — plenty for a portfolio.

---

## 5. Configure and run

```bash
cd admin-panel/backend
cp .env.example .env
# edit .env with the values from steps 3 & 4
npm install
npm start          # or: npm run dev (auto-restart on file changes)
```

Open:

- Admin panel → **http://localhost:5000/admin**
- API check (GET messages without a token should return 401) → **http://localhost:5000/api/messages**

`.env` reference:

| Variable | Required | Notes |
| --- | --- | --- |
| `PORT` | no | Default `5000` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | yes | Your private login for `/admin` |
| `JWT_SECRET` | yes | `openssl rand -hex 32` |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | yes | From the service-account JSON |
| `SMTP_USER` / `SMTP_PASS` | yes | Gmail address + App Password |
| `SMTP_FROM` | no | e.g. `"Chamindu Jayakody <you@gmail.com>"` |
| `OWNER_NAME` / `OWNER_ROLE` | no | Branding used in the email templates |
| `FRONTEND_URL` | no | Comma-separated origins allowed to call `/api/contact` (CORS). Leave empty during local testing to allow all. |

---

## 6. Connect the portfolio contact form

The form in `index.html` had no submit handler. A small addition was made at
the end of `script.js` (included in this same pull request): it collects
`name`, `email`, `message`, POSTs them as JSON to `${API_URL}/api/contact`,
shows a status line under the button, and disables double-submits. Set
`API_URL` at the top of that block:

```js
const API_URL = "";            // ""  -> not connected yet (mailto fallback)
const API_URL = "http://localhost:5000";          // local testing
const API_URL = "https://your-backend.up.railway.app"; // production
```

Also add your portfolio origin to `FRONTEND_URL` in the backend `.env` so CORS
allows the request, e.g.:

```
FRONTEND_URL=http://localhost:5500,https://disindu123.github.io,https://chamindu.vercel.app
```

Minimal submit-handler equivalent (what was added to `script.js`):

```js
const res = await fetch(`${API_URL}/api/contact`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name, email, message }),
});
const json = await res.json();   // { ok: true, id, emailSent }
```

---

## 7. Deploying the backend

Any Node host works (Render, Railway, Fly.io, a VPS…). Render example:

1. New → **Web Service** → connect the `disindu123/Chami` repo.
2. Root directory: `admin-panel/backend` · Build: `npm install` · Start: `npm start`.
3. Add all `.env` variables in the dashboard (Environment tab).
   - `FIREBASE_PRIVATE_KEY` keeps its `\n` escapes — paste it as-is.
   - Set `FRONTEND_URL` to your portfolio URL.
4. Deploy, then set `API_URL` in the portfolio's `script.js` to the service URL.

> `JWT_SECRET`, `ADMIN_PASSWORD`, the Firebase key and the Gmail App Password
> must never be public. If a secret leaks, rotate it (Firebase: generate a new
> private key; Google: delete the app password; JWT: change the secret).

---

## 8. Firestore data model (`messages` collection)

```json
{
  "name":      "Kasun Perera",
  "email":     "kasun@example.com",
  "message":   "Hello, I'd like to collaborate…",
  "status":    "unread",
  "replyText": null,
  "repliedAt": null,
  "createdAt": "<serverTimestamp>",
  "ip":        "…", "userAgent": "…"
}
```

---

## 9. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `DECODER routines::unsupported` or invalid key on start | `FIREBASE_PRIVATE_KEY` lost its `\n` escapes or quotes — re-copy it from the JSON on one line |
| Auto-reply emails never arrive | Gmail blocked the login — confirm the App Password, or check spam; the API still returns `emailSent: false` |
| Contact form: CORS error in console | Add your portfolio origin to `FRONTEND_URL` and restart the backend |
| Admin login says invalid credentials | Check `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` (exact match, no spaces) |
| 401 after 12 hours | Expected — the JWT expired, just sign in again |
| Firestore `permission denied` | Admin SDK bypasses rules — this means the service-account env vars don't match the project; re-copy them |
