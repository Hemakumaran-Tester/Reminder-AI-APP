const router = require('express').Router();
const ctrl   = require('../controllers/reminderController');
const groq   = require('../services/groqService');
const auth   = require('../middleware/authMiddleware');

router.use(auth);

router.post('/create',                 ctrl.createReminder);
router.post('/list/:user_id',          ctrl.listReminders);
router.get('/all/:user_id',            ctrl.getAllReminders);
router.post('/check-conflict',         ctrl.checkConflict);
router.get('/suggested-time/:user_id', ctrl.getSuggestedTime);
router.get('/digest/:user_id',         ctrl.getWeeklyDigest);
router.post('/location-check',         ctrl.checkLocationReminders);

router.post('/parse', async (req, res) => {
  try {
    const { text, localDateStr, localTimeStr, language } = req.body;
    if (!text) return res.status(400).json({ message: 'text required' });
    const parsed = await groq.parseReminderText(text, localDateStr, localTimeStr, language || 'en');
    if (!parsed) return res.status(422).json({ message: 'Could not parse reminder' });
    res.json(parsed);
  } catch (err) {
    console.error('parse error:', err.message);
    res.status(500).json({ message: 'Parse failed' });
  }
});

router.post('/suggest', async (req, res) => {
  try {
    const { text, date, time, location, language } = req.body;
    if (!text) return res.status(400).json({ message: 'text required' });
    const suggestion = await groq.generateSuggestion(text, date, time, location, language || 'en');
    res.json({ suggestion });
  } catch (err) {
    console.error('suggest error:', err.message);
    res.status(500).json({ message: 'Suggestion failed' });
  }
});

router.post('/chat', async (req, res) => {
  try {
    const { user_id, message, localDateStr, localTimeStr, language } = req.body;
    if (!user_id || !message) return res.status(400).json({ message: 'user_id and message required' });
    
    const db = require('../config/db');
    const [[user]] = await db.query('SELECT name FROM users WHERE id=?', [user_id]);
    const [reminders] = await db.query(
      `SELECT *, DATE_FORMAT(reminder_date,'%Y-%m-%d') as reminder_date 
       FROM reminders WHERE user_id=? ORDER BY created_at DESC LIMIT 50`,
      [user_id]
    );
    
    const aiResult = await groq.chatWithContext(message, reminders, user?.name || 'User', localDateStr, localTimeStr, language || 'en');
    res.json(aiResult);
  } catch (err) {
    console.error('chat error:', err.message);
    res.status(500).json({ message: 'Chat failed' });
  }
});

router.post('/parse-filter', async (req, res) => {
  try {
    const { text, localDateStr } = req.body;
    if (!text) return res.status(400).json({ message: 'text required' });
    const parsed = await groq.parseFilterText(text, localDateStr);
    if (!parsed) return res.status(422).json({ message: 'Could not parse filter' });
    res.json(parsed);
  } catch (err) {
    console.error('parse-filter error:', err.message);
    res.status(500).json({ message: 'Parse failed' });
  }
});

router.post('/semantic-search', ctrl.semanticSearch);

router.get('/:id',         ctrl.getReminder);
router.get('/:id/context', ctrl.getReminderContext);
router.put('/:id',         ctrl.updateReminder);
router.delete('/:id',      ctrl.deleteReminder);

module.exports = router;
