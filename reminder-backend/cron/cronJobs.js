const cron = require('node-cron');
const db   = require('../config/db');
const admin = require('../config/firebase');
const groq = require('../services/groqService');

exports.start = () => {

  // Every minute — mark due notifications and send FCM push
  cron.schedule('* * * * *', async () => {
    try {
      const now  = new Date();
      const yyyy = now.getFullYear();
      const mm   = String(now.getMonth()+1).padStart(2,'0');
      const dd   = String(now.getDate()).padStart(2,'0');
      const HH   = String(now.getHours()).padStart(2,'0');
      const MM   = String(now.getMinutes()).padStart(2,'0');

      const nowDate  = `${yyyy}-${mm}-${dd}`;
      const nowTime  = `${HH}:${MM}:59`;
      const past3    = new Date(now.getTime() - 3*60*1000);
      const pastTime = `${String(past3.getHours()).padStart(2,'0')}:${String(past3.getMinutes()).padStart(2,'0')}:00`;

      const [rows] = await db.query(
        `SELECT n.id, n.notify_label, r.message, r.location, u.fcm_token, r.id as reminder_id, u.name as user_name
         FROM notifications n
         JOIN reminders r ON n.message_id=r.id
         JOIN users u ON r.user_id=u.id
         WHERE n.notification_date=?
           AND n.notification_time BETWEEN ? AND ?
           AND n.is_notified=false
           AND r.deleted=false AND r.closed=false`,
        [nowDate, pastTime, nowTime]
      );

      console.log(`🔍 [${nowDate} ${HH}:${MM}] Checking notifications between ${pastTime} and ${nowTime}. Found: ${rows.length}`);

      if (rows.length) {
        const ids = rows.map(r => r.id);
        await db.query('UPDATE notifications SET is_notified=true WHERE id IN (?)', [ids]);
        
        // Check if Firebase Admin is properly initialized
        const firebaseReady = admin && admin.apps && admin.apps.length > 0;
        if (!firebaseReady) {
          console.error('⚠️ Firebase Admin NOT initialized! Push notifications will fail.');
          console.error('   → Place serviceAccountKey.json in reminder-backend/config/');
        }

        for (const row of rows) {
          if (row.fcm_token) {
            let aiContext = 'Stay prepared!';
            try {
              aiContext = await groq.getGeneralContext(row.message, row.location) || 'Stay prepared!';
            } catch (aiErr) {
              console.log(`AI context generation failed for reminder ${row.reminder_id}:`, aiErr.message);
            }
            
            const payload = {
              token: row.fcm_token,
              notification: {
                title: `🔔 ${row.notify_label || 'Reminder'}`,
                body: row.message || 'You have a reminder!'
              },
              data: {
                aiContext: String(aiContext || 'Stay prepared!'),
                reminderId: String(row.reminder_id),
                type: 'REMINDER_ALERT'
              }
            };

            try {
              if (!firebaseReady) {
                console.log(`⚠️ [SKIPPED] Push for reminder ${row.reminder_id} (${row.user_name}) — Firebase not initialized`);
                console.log(`   📝 Message: "${row.message}"`);
                continue;
              }
              await admin.messaging().send(payload);
              console.log(`✅ Push sent: reminder ${row.reminder_id} → ${row.user_name}`);
            } catch (err) {
              console.error(`❌ FCM send FAILED for reminder ${row.reminder_id} (${row.user_name}):`, err.message);
              if (err.code === 'messaging/registration-token-not-registered') {
                console.log(`   → Token expired for user. Clearing FCM token.`);
                try {
                  await db.query('UPDATE users SET fcm_token=NULL WHERE fcm_token=?', [row.fcm_token]);
                } catch {}
              }
            }
          } else {
            console.log(`⚠️ No FCM token for reminder ${row.reminder_id} (${row.user_name}) — cannot send push`);
          }
        }

        console.log(`🔔 [${nowDate} ${HH}:${MM}] ${ids.length} notification(s) processed`);
      }
    } catch (err) { console.error('Notify cron error:', err.message); }
  });

  // Every minute — auto close expired reminders
  cron.schedule('* * * * *', async () => {
    try {
      const [r] = await db.query(
        `UPDATE reminders SET closed=true
         WHERE reminder_type='ONCE'
           AND reminder_date IS NOT NULL
           AND CONCAT(reminder_date,' ',COALESCE(reminder_time,'07:00:00')) < NOW()
           AND closed=false AND deleted=false`
      );
      if (r.affectedRows) console.log(`⏳ Closed ${r.affectedRows} reminder(s)`);
    } catch (err) { console.error('Close cron:', err.message); }
  });

  // Sunday 6 PM — weekly digest
  cron.schedule('0 18 * * 0', async () => {
    try {
      const [users] = await db.query('SELECT id, name, fcm_token FROM users WHERE active=true');
      for (const user of users) {
        try {
          const now   = new Date();
          const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
          const past7 = new Date(now.getTime()-7*24*3600*1000);
          const next7 = new Date(now.getTime()+7*24*3600*1000);
          const p7    = `${past7.getFullYear()}-${String(past7.getMonth()+1).padStart(2,'0')}-${String(past7.getDate()).padStart(2,'0')}`;
          const n7    = `${next7.getFullYear()}-${String(next7.getMonth()+1).padStart(2,'0')}-${String(next7.getDate()).padStart(2,'0')}`;

          const [c] = await db.query(`SELECT message,COALESCE(category,'Personal') as category FROM reminders WHERE user_id=? AND closed=true AND updated_at>=?`,[user.id,p7]);
          const [m] = await db.query(`SELECT message FROM reminders WHERE user_id=? AND deleted=true AND updated_at>=?`,[user.id,p7]);
          const [u] = await db.query(`SELECT message,DATE_FORMAT(reminder_date,'%Y-%m-%d') as reminder_date FROM reminders WHERE user_id=? AND closed=false AND deleted=false AND reminder_date BETWEEN ? AND ? ORDER BY reminder_date LIMIT 10`,[user.id,today,n7]);

          const digest = await groq.generateWeeklyDigest(user.name, c, m, u);
          await db.query('INSERT INTO digest_logs (user_id,digest) VALUES (?,?)',[user.id,digest]);
          
          if (user.fcm_token && admin && admin.apps.length > 0) {
            await admin.messaging().send({
              token: user.fcm_token,
              notification: {
                title: '📅 Your Weekly Digest',
                body: digest
              },
              data: { type: 'WEEKLY_DIGEST' }
            });
          }
          console.log(`📊 Sent Digest to: ${user.name}`);
        } catch (err) { console.error(`Digest ${user.id}:`, err.message); }
      }
    } catch (err) { console.error('Digest cron:', err.message); }
  });

  console.log('✅ All cron jobs started');
};
