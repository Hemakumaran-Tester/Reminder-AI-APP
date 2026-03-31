require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const app     = express();

app.use(cors());
app.use(express.json());

const authRoutes         = require('./routes/authRoutes');
const reminderRoutes     = require('./routes/reminderRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

app.use('/api/auth',         authRoutes);
app.use('/api/reminder',     reminderRoutes);
app.use('/api/notification', notificationRoutes);

app.get('/', (req, res) => res.json({ status: '✅ AI Reminder Backend Running' }));

const { start: startCron } = require('./cron/cronJobs');
startCron();

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} is already in use. Please run 'fuser -k ${PORT}/tcp' and restart.`);
    process.exit(1);
  } else {
    throw err;
  }
});
