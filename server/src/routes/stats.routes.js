'use strict';
const express = require('express');
const db = require('../db/connection');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const { dashboard, logActivity } = require('../services/statsService');

const router = express.Router();

// Daily quote (public-ish, but keep behind auth for simplicity)
router.get(
  '/quote/today',
  asyncH(async (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    let row = db.prepare('SELECT * FROM daily_quote WHERE quote_date = ?').get(today);
    if (!row) {
      // pick a deterministic quote for the day from the pool
      const pool = db.prepare('SELECT text, author FROM daily_quote_pool').all();
      if (pool.length) {
        const idx = parseInt(today.replace(/-/g, ''), 10) % pool.length;
        const q = pool[idx];
        db.prepare('INSERT OR IGNORE INTO daily_quote (quote_date, text, author) VALUES (?, ?, ?)').run(
          today,
          q.text,
          q.author
        );
        row = db.prepare('SELECT * FROM daily_quote WHERE quote_date = ?').get(today);
      }
    }
    res.json({ quote: row || { text: 'Practice makes progress.', author: 'Unknown' } });
  })
);

router.use(authRequired);

router.get(
  '/dashboard',
  asyncH(async (req, res) => {
    res.json(dashboard(req.user.id));
  })
);

router.post(
  '/activity',
  asyncH(async (req, res) => {
    const { kind, amount, meta } = req.body || {};
    if (!kind) return res.status(400).json({ error: 'kind gerekli' });
    logActivity(req.user.id, kind, amount || 1, meta || null);
    res.json({ ok: true });
  })
);

module.exports = router;
