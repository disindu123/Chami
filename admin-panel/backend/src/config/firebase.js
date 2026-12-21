/**
 * Firestore initialization (Firebase Admin SDK).
 *
 * Credentials come from .env — see .env.example for where to find them.
 * The private key is stored with literal "\n" escapes; they are converted
 * back to real newlines here.
 */

const admin = require('firebase-admin');

const projectId = process.env.FIREBASE_PROJECT_ID;
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');

if (!projectId || !clientEmail || !privateKey) {
  console.error(
    '[firebase] Missing FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL or FIREBASE_PRIVATE_KEY.\n' +
      '           Copy admin-panel/backend/.env.example to .env and fill in the values\n' +
      '           from your Firebase service account key (see admin-panel/README.md).'
  );
  process.exit(1);
}

admin.initializeApp({
  credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
});

const db = admin.firestore();

module.exports = { db, FieldValue: admin.firestore.FieldValue };
