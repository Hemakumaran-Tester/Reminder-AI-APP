const mysql = require('mysql2/promise');
require('dotenv').config();

async function run() {
  try {
    const db = await mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'ai_reminder_db',
    });
    console.log("Adding columns...");
    try {
      await db.query("ALTER TABLE reminders ADD COLUMN end_date DATE NULL AFTER reminder_date;");
      console.log("Added end_date to reminders.");
    } catch { console.log("end_date already exists"); }
    
    try {
      await db.query("ALTER TABLE users ADD COLUMN fcm_token VARCHAR(255) NULL AFTER active;");
      console.log("Added fcm_token to users.");
    } catch { console.log("fcm_token already exists"); }

    console.log("Success!");
    process.exit(0);
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  }
}
run();
