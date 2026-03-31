const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Try both filenames: firebase_key.json (current) and serviceAccountKey.json (legacy)
const candidatePaths = [
  path.join(__dirname, 'firebase_key.json'),
  path.join(__dirname, 'serviceAccountKey.json'),
];
const serviceAccountPath = candidatePaths.find(p => fs.existsSync(p));

try {
  if (serviceAccountPath) {
    const serviceAccount = require(serviceAccountPath);
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount)
    });
    console.log(`✅ Firebase Admin initialized successfully (using ${path.basename(serviceAccountPath)}).`);
  } else {
    console.warn('\n⚠️ WARNING: No Firebase service account key found (checked firebase_key.json and serviceAccountKey.json). Push notifications will NOT work.\n');
  }
} catch (error) {
  console.error('❌ Failed to initialize Firebase Admin:', error.message);
}

module.exports = admin;
