const db                  = require('../config/db');
const notificationService = require('../services/notificationService');
const groqService         = require('../services/groqService');
const weatherService      = require('../services/weatherService');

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

// ── Check conflict ──────────────────────────────────────────
exports.checkConflict = async (req, res) => {
  try {
    const { user_id, date, time, exclude_id, language } = req.body;
    if (!user_id || !date) return res.json({ conflict: false });
    const cleanDate = safeDate(date);
    if (!cleanDate) return res.json({ conflict: false });

    const base = [
      user_id,
      cleanDate,                 // ONCE reminder_date
      cleanDate, cleanDate,      // DAILY reminder_date & end_date bounds
      cleanDate,                 // Existing reminder constructed datetime (use target date)
      cleanDate, time || '07:00:00' // Target constructed datetime
    ];
    if (exclude_id) base.push(exclude_id);

    const [rows] = await db.query(
      `SELECT id, message,
         DATE_FORMAT(reminder_date,'%Y-%m-%d') as reminder_date,
         reminder_time, location
       FROM reminders
       WHERE user_id=? AND deleted=false AND closed=false
         AND (
           (COALESCE(reminder_type, 'ONCE') = 'ONCE' AND reminder_date = ?)
           OR
           (reminder_type = 'DAILY' AND reminder_date <= ? AND (end_date IS NULL OR end_date >= ?))
         )
         AND ABS(TIMESTAMPDIFF(MINUTE,
               CONCAT(?, ' ', COALESCE(reminder_time,'07:00:00')),
               CONCAT(?, ' ', COALESCE(?,'07:00:00')))) <= 120
         ${exclude_id ? 'AND id!=?' : ''}`,
      base
    );

    if (!rows.length) return res.json({ conflict: false });
    const resolution = await groqService.suggestAlternativeTime(rows, time || '07:00:00', language || 'en');
    res.json({ conflict: true, conflicts: rows, suggested_resolution: resolution });
  } catch (err) {
    console.error('checkConflict error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Suggested time ──────────────────────────────────────────
exports.getSuggestedTime = async (req, res) => {
  try {
    const { user_id } = req.params;
    const [rows] = await db.query(
      `SELECT reminder_time, COUNT(*) as total, SUM(closed=true) as completed
       FROM reminders WHERE user_id=? AND deleted=false AND reminder_time IS NOT NULL
       GROUP BY reminder_time ORDER BY completed DESC, total DESC LIMIT 10`,
      [user_id]
    );
    if (!rows.length)
      return res.json({ suggested_time: '09:00:00', reason: 'Morning 9 AM is a great start.', peak_hours: ['09:00'] });

    const history  = rows.map(r => ({ time: r.reminder_time, completed: parseInt(r.completed)||0, total: parseInt(r.total) }));
    const result   = await groqService.suggestBestTime(history, req.query.language || 'en');
    res.json(result);
  } catch (err) { res.status(500).json({ message: 'Server error' }); }
};

// ── Weekly digest ───────────────────────────────────────────
exports.getWeeklyDigest = async (req, res) => {
  try {
    const { user_id } = req.params;
    const [[user]]    = await db.query('SELECT name FROM users WHERE id=?', [user_id]);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const now    = new Date();
    const today  = safeDate(now);
    const past7  = safeDate(new Date(now.getTime() - 7*24*3600*1000));
    const next7  = safeDate(new Date(now.getTime() + 7*24*3600*1000));

    const [completed] = await db.query(
      `SELECT message, COALESCE(category,'Personal') as category
       FROM reminders WHERE user_id=? AND closed=true AND updated_at>=?`,
      [user_id, past7]
    );
    const [missed] = await db.query(
      `SELECT message FROM reminders WHERE user_id=? AND deleted=true AND updated_at>=?`,
      [user_id, past7]
    );
    const [upcoming] = await db.query(
      `SELECT message, DATE_FORMAT(reminder_date,'%Y-%m-%d') as reminder_date
       FROM reminders WHERE user_id=? AND closed=false AND deleted=false
         AND reminder_date BETWEEN ? AND ?
       ORDER BY reminder_date ASC LIMIT 10`,
      [user_id, today, next7]
    );

    const digest = await groqService.generateWeeklyDigest(user.name, completed, missed, upcoming);
    await db.query('INSERT INTO digest_logs (user_id, digest) VALUES (?,?)', [user_id, digest]);
    res.json({ digest, stats: { completed: completed.length, missed: missed.length, upcoming: upcoming.length } });
  } catch (err) {
    console.error('getWeeklyDigest error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Create reminder ─────────────────────────────────────────
exports.createReminder = async (req, res) => {
  try {
    const { user_id, message, end_date, location, user_lat, user_lng, language, category } = req.body;
    const date = req.body.date || req.body.reminder_date;
    const time = req.body.time || req.body.reminder_time;
    const type = req.body.type || req.body.reminder_type;

    if (!user_id || !message || !type)
      return res.status(400).json({ message: 'user_id, message, type required' });
    if (!['ONCE','DAILY'].includes(type))
      return res.status(400).json({ message: 'type must be ONCE or DAILY' });
    if (type === 'ONCE' && !date)
      return res.status(400).json({ message: 'date required for ONCE type' });

    let finalDate = safeDate(date);
    let finalEndDate = safeDate(end_date) || null;
    
    // Server-side robust time normalization fallback
    let finalTime = (time && String(time).trim()) ? time.trim().toLowerCase() : '07:00:00';
    if (finalTime !== '07:00:00' && !/^\d{2}:\d{2}:00$/.test(finalTime)) {
        // Try to catch "at 10", "10:30", "10:15.p.m." etc.
        const match12 = finalTime.match(/\b(1[0-2]|[1-9])([:.)][0-5][0-9])?(\.)?\s*(am|pm|a\.m\.|p\.m\.)/);
        if (match12) {
            let h = parseInt(match12[1]);
            const m = (match12[2] || '00').replace(/[:.)]/g, '');
            const isPM = match12[4].includes('p');
            if (isPM && h < 12) h += 12;
            if (!isPM && h === 12) h = 0;
            finalTime = `${String(h).padStart(2, '0')}:${m}:00`;
        } else {
            const hhmmMatch = finalTime.match(/(\d{1,2})([:.](\d{2}))?/);
            if (hhmmMatch) {
                let h = parseInt(hhmmMatch[1]);
                const m = hhmmMatch[3] || '00';
                if (finalTime.includes('pm') && h < 12) h += 12;
                if (finalTime.includes('am') && h === 12) h = 0;
                finalTime = `${String(h).padStart(2, '0')}:${m}:00`;
            }
        }
    }
    const finalLocation = (location && location.trim()) ? location.trim() : 'Home';

    // ── Logic for DAILY defaults ─────────────────────────────────
    if (type === 'DAILY') {
      const now = new Date();
      if (!finalDate) {
        finalDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      }
      if (!finalEndDate) {
        const future = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        finalEndDate = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
      }
    }

    const dayOfWeek = finalDate ? groqService.getDayName(finalDate) : null;

    console.log(`📅 Creating: date=${finalDate} time=${finalTime} location=${finalLocation}`);

    // AI full analysis
    const analysis = await groqService.analyseReminderFull(
      message, finalDate, finalLocation, language || 'en'
    );

    // Weather check for outdoor reminders
    let weatherWarning = null;
    if (analysis.is_outdoor) {
      try {
        const loc      = analysis.location_name || finalLocation;
        const forecast = await weatherService.getWeatherForLocation(loc);
        if (forecast) {
          const wx = await groqService.analyseWeatherForReminder(message, loc, forecast, language || 'en');
          if (wx.affected && wx.severity !== 'none') {
            weatherWarning = wx;
          }
        }
      } catch (wxErr) { console.log('Weather check skipped:', wxErr.message); }
    }

    const [result] = await db.query(
      `INSERT INTO reminders
       (user_id, message, reminder_date, end_date, reminder_time, location, reminder_type,
        ai_insight, ai_comment, category, priority, location_name, day_of_week,
        user_lat, user_lng)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        user_id, message, finalDate, finalEndDate, finalTime, finalLocation, type,
        analysis.insight    || null,
        analysis.ai_comment || null,
        category            || analysis.category || 'Personal',
        analysis.priority   || 5,
        analysis.location_name || finalLocation,
        dayOfWeek,
        user_lat  || null,
        user_lng  || null,
      ]
    );

    const [[reminder]] = await db.query(
      `SELECT *, DATE_FORMAT(reminder_date,'%Y-%m-%d') as reminder_date, DATE_FORMAT(end_date,'%Y-%m-%d') as end_date FROM reminders WHERE id=?`,
      [result.insertId]
    );

    console.log(`✅ Saved: id=${reminder.id} date=${reminder.reminder_date}`);
    await notificationService.generateNotifications(reminder);

    res.status(201).json({
      message:         'Reminder created',
      reminder,
      ai_insight:      analysis.insight,
      ai_comment:      analysis.ai_comment,
      category:        analysis.category,
      priority:        analysis.priority,
      priority_reason: analysis.priority_reason,
      weather_warning: weatherWarning,
      day_of_week:     dayOfWeek,
    });
  } catch (err) {
    console.error('createReminder error:', err.message);
    res.status(500).json({ message: 'Internal server error', error: err.message });
  }
};

// ── List reminders ──────────────────────────────────────────
exports.listReminders = async (req, res) => {
  try {
    const { user_id } = req.params;
    const { filter, location, time, message, type, date_from, date_to, is_closed, is_deleted, category } = req.body;

    let conds  = ['r.user_id=?'];
    let params = [user_id];

    if (filter === 'upcoming')  { conds.push('r.deleted=false','r.closed=false','r.reminder_date>=CURDATE()'); }
    else if (filter==='today')  { conds.push('r.deleted=false','r.reminder_date=CURDATE()'); }
    else if (filter==='closed') { conds.push('r.closed=true','r.deleted=false'); }
    else if (filter==='deleted'){ conds.push('r.deleted=true'); }
    else {
      conds.push(is_deleted===true ? 'r.deleted=true' : 'r.deleted=false');
      if (is_closed===true)  conds.push('r.closed=true');
      if (is_closed===false) conds.push('r.closed=false');
    }

    if (location) { conds.push('r.location LIKE ?');     params.push(`%${location.trim()}%`); }
    if (time)     { conds.push('r.reminder_time=?');      params.push(time.trim()); }
    if (message)  { conds.push('r.message LIKE ?');       params.push(`%${message.trim()}%`); }
    if (category) { conds.push('r.category=?');           params.push(category); }
    if (type && ['ONCE','DAILY'].includes(type.toUpperCase())) {
      conds.push('r.reminder_type=?'); params.push(type.toUpperCase());
    }
    if (date_from){ conds.push('r.reminder_date>=?'); params.push(safeDate(date_from)||date_from); }
    if (date_to)  { conds.push('r.reminder_date<=?'); params.push(safeDate(date_to)  ||date_to); }

    const [rows] = await db.query(
      `SELECT r.*, DATE_FORMAT(r.reminder_date,'%Y-%m-%d') as reminder_date, DATE_FORMAT(r.end_date,'%Y-%m-%d') as end_date,
         CASE
           WHEN r.reminder_date IS NULL     THEN 'no-date'
           WHEN r.reminder_date=CURDATE()   THEN 'today'
           WHEN r.reminder_date>CURDATE()   THEN 'upcoming'
           ELSE 'past'
         END AS date_status
       FROM reminders r
       WHERE ${conds.join(' AND ')}
       ORDER BY COALESCE(r.priority,5) DESC,
         CASE WHEN r.reminder_date IS NULL THEN 1 ELSE 0 END,
         r.reminder_date ASC, r.reminder_time ASC`,
      params
    );
    res.json({ total: rows.length, reminders: rows });
  } catch (err) {
    console.error('listReminders error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Get all reminders ───────────────────────────────────────
exports.getAllReminders = async (req, res) => {
  try {
    const { user_id } = req.params;
    const [[user]]    = await db.query(
      'SELECT id,name,mobile_no FROM users WHERE id=? AND active=true', [user_id]
    );
    if (!user) return res.status(404).json({ message: 'User not found' });

    const [reminders] = await db.query(
      `SELECT r.*, DATE_FORMAT(r.reminder_date,'%Y-%m-%d') as reminder_date, DATE_FORMAT(r.end_date,'%Y-%m-%d') as end_date,
         CASE
           WHEN r.reminder_date IS NULL     THEN 'no-date'
           WHEN r.reminder_date=CURDATE()   THEN 'today'
           WHEN r.reminder_date>CURDATE()   THEN 'upcoming'
           ELSE 'past'
         END AS date_status
       FROM reminders r WHERE r.user_id=?
       ORDER BY COALESCE(r.priority,5) DESC,
         r.deleted ASC, r.closed ASC,
         CASE WHEN r.reminder_date IS NULL THEN 1 ELSE 0 END,
         r.reminder_date ASC, r.reminder_time ASC`,
      [user_id]
    );

    const grouped = {
      today:    reminders.filter(r => r.date_status==='today'    && !r.deleted && !r.closed),
      upcoming: reminders.filter(r => r.date_status==='upcoming' && !r.deleted && !r.closed),
      past:     reminders.filter(r => r.date_status==='past'     && !r.deleted && !r.closed),
      no_date:  reminders.filter(r => r.date_status==='no-date'  && !r.deleted && !r.closed),
      closed:   reminders.filter(r => r.closed && !r.deleted && r.date_status !== 'upcoming'),
      deleted:  reminders.filter(r => r.deleted),
    };

    res.json({
      user,
      summary: {
        total:    reminders.length,
        today:    grouped.today.length,
        upcoming: grouped.upcoming.length,
        past:     grouped.past.length,
        no_date:  grouped.no_date.length,
        closed:   grouped.closed.length,
        deleted:  grouped.deleted.length,
      },
      reminders: grouped,
    });
  } catch (err) {
    console.error('getAllReminders error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getReminder = async (req, res) => {
  try {
    const { id } = req.params;
    const [[r]]  = await db.query(
      `SELECT *, DATE_FORMAT(reminder_date,'%Y-%m-%d') as reminder_date, DATE_FORMAT(end_date,'%Y-%m-%d') as end_date
       FROM reminders WHERE id=? AND deleted=false`, [id]
    );
    if (!r) return res.status(404).json({ message: 'Not found' });
    res.json(r);
  } catch (err) { res.status(500).json({ message: 'Server error' }); }
};

exports.updateReminder = async (req, res) => {
  try {
    const { id } = req.params;
    const { message, end_date, location, user_lat, user_lng, language } = req.body;
    const date = req.body.date || req.body.reminder_date;
    const type = req.body.type || req.body.reminder_type;
    const time = req.body.time || req.body.reminder_time;

    if (!type || !['ONCE','DAILY'].includes(type))
      return res.status(400).json({ message: 'type must be ONCE or DAILY' });
    if (type === 'ONCE' && !date)
      return res.status(400).json({ message: 'date required for ONCE type' });

    let finalDate = safeDate(date);
    let finalEndDate = safeDate(end_date) || null;
    
    // Server-side robust time normalization fallback
    let finalTime = (time && String(time).trim()) ? time.trim().toLowerCase() : '07:00:00';
    if (finalTime !== '07:00:00' && !/^\d{2}:\d{2}:00$/.test(finalTime)) {
        // Try to catch "at 10", "10:30", "10:15.p.m." etc.
        const match12 = finalTime.match(/\b(1[0-2]|[1-9])([:.)][0-5][0-9])?(\.)?\s*(am|pm|a\.m\.|p\.m\.)/);
        if (match12) {
            let h = parseInt(match12[1]);
            const m = (match12[2] || '00').replace(/[:.)]/g, '');
            const isPM = match12[4].includes('p');
            if (isPM && h < 12) h += 12;
            if (!isPM && h === 12) h = 0;
            finalTime = `${String(h).padStart(2, '0')}:${m}:00`;
        } else {
            const hhmmMatch = finalTime.match(/(\d{1,2})([:.](\d{2}))?/);
            if (hhmmMatch) {
                let h = parseInt(hhmmMatch[1]);
                const m = hhmmMatch[3] || '00';
                if (finalTime.includes('pm') && h < 12) h += 12;
                if (finalTime.includes('am') && h === 12) h = 0;
                finalTime = `${String(h).padStart(2, '0')}:${m}:00`;
            }
        }
    }
    const finalLocation = (location && location.trim()) ? location.trim() : 'Home';

    // ── Logic for DAILY defaults ─────────────────────────────────
    if (type === 'DAILY') {
      const now = new Date();
      if (!finalDate) {
        finalDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      }
      if (!finalEndDate) {
        const future = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        finalEndDate = `${future.getFullYear()}-${String(future.getMonth() + 1).padStart(2, '0')}-${String(future.getDate()).padStart(2, '0')}`;
      }
    }

    const dayOfWeek = finalDate ? groqService.getDayName(finalDate) : null;

    console.log(`📅 Updating ${id}: date=${finalDate} time=${finalTime}`);

    const analysis = await groqService.analyseReminderFull(
      message, finalDate, finalLocation, language || 'en'
    );

    const [upd] = await db.query(
      `UPDATE reminders
       SET message=?, reminder_date=?, end_date=?, reminder_time=?, location=?,
           reminder_type=?, ai_insight=?, ai_comment=?, category=?,
           priority=?, location_name=?, day_of_week=?, user_lat=?, user_lng=?
       WHERE id=? AND deleted=false`,
      [
        message, finalDate, finalEndDate, finalTime, finalLocation, type,
        analysis.insight    || null,
        analysis.ai_comment || null,
        analysis.category   || 'Personal',
        analysis.priority   || 5,
        analysis.location_name || finalLocation,
        dayOfWeek,
        user_lat || null,
        user_lng || null,
        id,
      ]
    );
    if (!upd.affectedRows) return res.status(404).json({ message: 'Not found' });

    await db.query('DELETE FROM notifications WHERE message_id=? AND is_notified=false', [id]);
    const [[reminder]] = await db.query(
      `SELECT *, DATE_FORMAT(reminder_date,'%Y-%m-%d') as reminder_date, DATE_FORMAT(end_date,'%Y-%m-%d') as end_date FROM reminders WHERE id=?`, [id]
    );
    await notificationService.generateNotifications(reminder);

    console.log(`✅ Updated ${id}: date=${reminder.reminder_date}`);
    res.json({ message: 'Updated', reminder });
  } catch (err) {
    console.error('updateReminder error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.deleteReminder = async (req, res) => {
  try {
    const { id }   = req.params;
    const [result] = await db.query(
      'UPDATE reminders SET deleted=true WHERE id=? AND deleted=false', [id]
    );
    if (!result.affectedRows) return res.status(404).json({ message: 'Not found' });
    await db.query('DELETE FROM notifications WHERE message_id=? AND is_notified=false', [id]);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ message: 'Server error' }); }
};

// ── Location check ──────────────────────────────────────────
exports.checkLocationReminders = async (req, res) => {
  try {
    const { user_id, lat, lng } = req.body;
    if (!user_id || !lat || !lng)
      return res.status(400).json({ message: 'user_id, lat, lng required' });

    const [reminders] = await db.query(
      `SELECT id, message, location, location_name, ai_comment
       FROM reminders
       WHERE user_id=? AND deleted=false AND closed=false
         AND location_name IS NOT NULL`,
      [user_id]
    );

    const nearby = [];
    for (const r of reminders) {
      // Calculate approximate distance using simple lat/lng diff
      // In production use real geocoding API
      // For now alert if reminder has a location and user is near a major city
      const comment = await groqService.getLocationComment(
        r.message, r.location_name || r.location, lat, lng, 1.5
      );
      if (comment) {
        nearby.push({ ...r, location_alert: comment });
      }
    }

    res.json({ total: nearby.length, nearby });
  } catch (err) {
    console.error('checkLocationReminders error:', err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// ── Context info for NotifDetailScreen ─────────────────────
exports.getReminderContext = async (req, res) => {
  try {
    const { id } = req.params;
    const language = req.query.language || 'en';
    const [[r]] = await db.query(
      'SELECT message, location FROM reminders WHERE id=? AND deleted=false', [id]
    );
    if (!r) return res.status(404).json({ message: 'Not found' });

    const aiContext = await groqService.getGeneralContext(r.message, r.location, language);
    res.json({ context: aiContext });
  } catch (err) {
    console.error('getReminderContext error:', err.message);
    res.status(500).json({ message: 'Error fetching context' });
  }
};

// ── Semantic Search ──────────────────────────────────────────
exports.semanticSearch = async (req, res) => {
  try {
    const { user_id, search_query } = req.body;
    if (!user_id || !search_query) return res.status(400).json({ message: 'user_id, search_query required' });

    const [rows] = await db.query(
      `SELECT id, message, location, category, DATE_FORMAT(reminder_date,'%Y-%m-%d') as reminder_date, reminder_time
       FROM reminders 
       WHERE user_id=? AND deleted=false AND closed=false`,
       [user_id]
    );

    if (!rows.length) return res.json({ matching_ids: [] });

    const matchingIds = await groqService.semanticSearchReminders(search_query, rows);
    res.json({ matching_ids: matchingIds });
  } catch (err) {
    console.error('semanticSearch error:', err.message);
    res.status(500).json({ message: 'Semantic search failed' });
  }
};
