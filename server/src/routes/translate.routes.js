'use strict';
const express = require('express');
const db = require('../db/connection');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const { quickTranslate, dictionaryLookup } = require('../lib/translateFree');
const { requireAIKey } = require('../services/aiKeys');
const { callAI, parseJsonLoose } = require('../lib/aiClients');
const { wordAnalysisPrompt } = require('../lib/promptTemplates');
const { logActivity } = require('../services/statsService');

const router = express.Router();
router.use(authRequired);

router.post(
  '/quick',
  asyncH(async (req, res) => {
    const { text } = req.body || {};
    if (!text) return res.status(400).json({ error: 'text gerekli' });
    const user = db.prepare('SELECT translate_pref FROM users WHERE id = ?').get(req.user.id);
    const result = await quickTranslate(text, { provider: user?.translate_pref || 'mymemory' });
    logActivity(req.user.id, 'translation_done');
    res.json(result);
  })
);

router.post(
  '/dictionary',
  asyncH(async (req, res) => {
    const { word } = req.body || {};
    if (!word) return res.status(400).json({ error: 'word gerekli' });
    res.json(await dictionaryLookup(word.trim()));
  })
);

// Detailed AI translation (word/phrase analysis). Uses the user's stored key.
router.post(
  '/ai',
  asyncH(async (req, res) => {
    const { text, sentence } = req.body || {};
    if (!text) return res.status(400).json({ error: 'text gerekli' });
    const cred = requireAIKey(req.user.id);
    const p = wordAnalysisPrompt({ selectedText: text, sentence });
    const raw = await callAI({ ...cred, system: p.system, prompt: p.prompt, json: true });
    const parsed = parseJsonLoose(raw) || { translation: '', meaning: raw, usage_here: '', examples: [] };
    logActivity(req.user.id, 'translation_done');
    res.json({ analysis: parsed, provider: cred.provider });
  })
);

module.exports = router;
