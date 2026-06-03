'use strict';
const express = require('express');
const cors = require('cors');
const config = require('./config');
const migrate = require('./db/migrate');
const seed = require('./seed/run-seed');
const { notFound, errorHandler } = require('./middleware/error');

// 1) DB ready
migrate();
seed(); // idempotent: seeds words + quotes if empty

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static uploads (avatars, manga images, novel files)
app.use('/uploads', express.static(config.uploadsDir));

// Health
app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

// Routers
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/profile', require('./routes/profile.routes'));
app.use('/api/stats', require('./routes/stats.routes'));
app.use('/api/stories', require('./routes/stories.routes'));
app.use('/api/assistant', require('./routes/assistant.routes'));
app.use('/api/manga', require('./routes/manga.routes'));
app.use('/api/novels', require('./routes/novels.routes'));
app.use('/api/vocab', require('./routes/vocab.routes'));
app.use('/api/practice', require('./routes/practice.routes'));
app.use('/api/translate', require('./routes/translate.routes'));
app.use('/api/tts', require('./routes/tts.routes'));

app.use('/api', notFound);
app.use(errorHandler);

app.listen(config.port, config.host, () => {
  console.log(`[server] http://localhost:${config.port}  (LAN: http://<your-ip>:${config.port})`);
});
