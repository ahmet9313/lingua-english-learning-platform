'use strict';
const express = require('express');
const db = require('../db/connection');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const { requireAIKey } = require('../services/aiKeys');
const { callAI } = require('../lib/aiClients');
const { assistantEvaluatePrompt, PERSONALITIES } = require('../lib/promptTemplates');

const router = express.Router();
router.use(authRequired);

router.get('/personalities', (req, res) => {
  res.json({
    personalities: Object.entries(PERSONALITIES).map(([id, p]) => ({ id, label: p.label })),
  });
});

router.post(
  '/session',
  asyncH(async (req, res) => {
    const personality = ['easy', 'normal', 'strict'].includes(req.body.personality) ? req.body.personality : 'normal';
    const info = db
      .prepare('INSERT INTO assistant_sessions (user_id, personality, source_text) VALUES (?, ?, ?)')
      .run(req.user.id, personality, req.body.source_text || null);
    res.json({ session: db.prepare('SELECT * FROM assistant_sessions WHERE id = ?').get(info.lastInsertRowid) });
  })
);

router.post(
  '/evaluate',
  asyncH(async (req, res) => {
    const { personality = 'normal', source_text, user_translation, session_id } = req.body || {};
    if (!source_text || !user_translation) return res.status(400).json({ error: 'Metin ve çeviri gerekli' });
    const cred = requireAIKey(req.user.id);
    const p = assistantEvaluatePrompt({ personality, sourceText: source_text, userTranslation: user_translation });
    const feedback = await callAI({ ...cred, system: p.system, prompt: p.prompt, temperature: 0.6 });

    if (session_id) {
      db.prepare(
        'INSERT INTO assistant_attempts (session_id, selected_text, user_translation, ai_feedback_json) VALUES (?, ?, ?, ?)'
      ).run(session_id, source_text, user_translation, JSON.stringify({ feedback }));
    }
    res.json({ feedback });
  })
);

module.exports = router;
