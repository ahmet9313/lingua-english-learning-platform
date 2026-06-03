'use strict';
const express = require('express');
const db = require('../db/connection');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const { requireAIKey } = require('../services/aiKeys');
const { callAI } = require('../lib/aiClients');
const { storyPrompt } = require('../lib/promptTemplates');
const { logActivity } = require('../services/statsService');

const router = express.Router();
router.use(authRequired);

router.get(
  '/',
  asyncH(async (req, res) => {
    const stories = db
      .prepare('SELECT id, title, cefr, length, topic, created_at FROM stories WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.user.id);
    res.json({ stories });
  })
);

router.get(
  '/:id',
  asyncH(async (req, res) => {
    const story = db.prepare('SELECT * FROM stories WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user.id);
    if (!story) return res.status(404).json({ error: 'Bulunamadı' });
    res.json({ story });
  })
);

router.post(
  '/generate',
  asyncH(async (req, res) => {
    const cefr = (req.body.cefr || 'b1').toLowerCase();
    const length = req.body.length || 'short';
    const cred = requireAIKey(req.user.id);
    const seed = Math.floor(Math.random() * 1e9);
    const p = storyPrompt({ cefr, length, seed });
    const text = await callAI({ ...cred, system: p.system, prompt: p.prompt, temperature: 1.0 });

    // first non-empty line as title
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const title = (lines[0] || 'Untitled').replace(/^#+\s*/, '').slice(0, 120);
    const body = text.trim();

    const info = db
      .prepare('INSERT INTO stories (user_id, title, body, cefr, length, topic, provider) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(req.user.id, title, body, cefr, length, p.topic, cred.provider);
    logActivity(req.user.id, 'story_generated');
    res.json({ story: db.prepare('SELECT * FROM stories WHERE id = ?').get(info.lastInsertRowid) });
  })
);

router.delete(
  '/:id',
  asyncH(async (req, res) => {
    db.prepare('DELETE FROM stories WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
    res.json({ ok: true });
  })
);

module.exports = router;
