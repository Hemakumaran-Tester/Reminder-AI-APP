const db   = require('../config/db');
const groq = require('./groqService');

const safeDate = (d) => {
  if (!d) return null;
  if (typeof d === 'string') {
    const s = d.includes('T') ? d.split('T')[0] : d.split(' ')[0];
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  }
  if (d instanceof Date) {
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }
  return null;
};

const addMins = (dateStr, hh, mm, mins) => {
  const [y, mo, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, mo - 1, d, hh, mm, 0);
  dt.setMinutes(dt.getMinutes() + mins);
  return {
    date: `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`,
    time: `${String(dt.getHours()).padStart(2,'0')}:${String(dt.getMinutes()).padStart(2,'0')}:00`,
  };
};

// Check if a specific date/time is in the future
const isFuture = (dateStr, timeStr) => {
  if (!dateStr || !timeStr) return false;
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [hh, mm]   = timeStr.split(':').map(Number);
  const target     = new Date(y, mo - 1, d, hh, mm, 0);
  return target > new Date();
};

exports.generateNotifications = async (reminder) => {
  try {
    const type         = reminder.reminder_type;
    const message      = reminder.message;
    const reminderDate = safeDate(reminder.reminder_date);
    const endDateRaw   = reminder.end_date ? safeDate(reminder.end_date) : null;
    const timeStr      = reminder.reminder_time
      ? String(reminder.reminder_time).slice(0, 8)
      : '07:00:00';
    const [hStr, mStr] = timeStr.split(':');
    const h   = parseInt(hStr) || 7;
    const m   = parseInt(mStr) || 0;
    const onT = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00`;

    const now      = new Date();
    const todayISO = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;

    console.log(`Generating notifications for reminder ${reminder.id} [${type}]. Start: ${reminderDate}, End: ${endDateRaw}`);

    const notifications = [];

    // Optimize AI label generation: Generate a base label once
    let baseLabel = 'Reminder Alert';
    try {
      baseLabel = await groq.generateNotifyLabel(message, reminderDate);
    } catch (err) {
      console.warn('AI Label generation failed, using default:', err.message);
    }

    // ── ONCE ──
    if (type === 'ONCE') {
      if (!reminderDate) return;

      if (isFuture(reminderDate, onT)) {
        notifications.push({ date: reminderDate, time: onT, label: baseLabel });
      }

      // Add 60-min-before if it's in the future
      const before = addMins(reminderDate, h, m, -60);
      if (isFuture(before.date, before.time)) {
        notifications.push({ date: before.date, time: before.time, label: `⏰ 1 hr: ${baseLabel}` });
      }
    }

    // ── DAILY with end date ──
    if (type === 'DAILY' && reminderDate && endDateRaw) {
      const [sy, sm, sd] = reminderDate.split('-').map(Number);
      const [ey, em, ed] = endDateRaw.split('-').map(Number);
      
      let cur = new Date(sy, sm - 1, sd);
      const end = new Date(ey, em - 1, ed);

      while (cur <= end) {
        const cy  = cur.getFullYear();
        const cm  = String(cur.getMonth() + 1).padStart(2, '0');
        const cd  = String(cur.getDate()).padStart(2, '0');
        const iso = `${cy}-${cm}-${cd}`;
        
        if (isFuture(iso, onT)) {
          notifications.push({ date: iso, time: onT, label: baseLabel });
        }

        const before = addMins(iso, h, m, -60);
        if (isFuture(before.date, before.time)) {
          notifications.push({ date: before.date, time: before.time, label: `⏰ 1 hr: ${baseLabel}` });
        }
        cur.setDate(cur.getDate() + 1);
        if (notifications.length > 500) break; // Safety break
      }
    }

    // ── DAILY without end date — 30 days default (to avoid overflow) ──
    if (type === 'DAILY' && reminderDate && !endDateRaw) {
      const [sy, sm, sd] = reminderDate.split('-').map(Number);
      let cur = new Date(sy, sm - 1, sd);
      const end = new Date(cur.getTime() + 30 * 24 * 3600 * 1000); // 30 days instead of 365
      
      while (cur <= end) {
        const cy  = cur.getFullYear();
        const cm  = String(cur.getMonth() + 1).padStart(2, '0');
        const cd  = String(cur.getDate()).padStart(2, '0');
        const iso = `${cy}-${cm}-${cd}`;
        
        if (isFuture(iso, onT)) {
          notifications.push({ date: iso, time: onT, label: baseLabel });
        }
        
        const before = addMins(iso, h, m, -60);
        if (isFuture(before.date, before.time)) {
          notifications.push({ date: before.date, time: before.time, label: `⏰ 1 hr: ${baseLabel}` });
        }
        
        cur.setDate(cur.getDate() + 1);
      }
    }

    if (!notifications.length) return;

    const values = notifications.map(n => [
      reminder.id, reminder.user_id, n.date, n.time, false, n.label,
    ]);

    await db.query(
      `INSERT INTO notifications
       (message_id, user_id, notification_date, notification_time, is_notified, notify_label)
       VALUES ?`,
      [values]
    );
    console.log(`✅ ${notifications.length} notification(s) for reminder ${reminder.id} [${type}]`);
  } catch (err) {
    console.error('generateNotifications error:', err.message);
  }
};

