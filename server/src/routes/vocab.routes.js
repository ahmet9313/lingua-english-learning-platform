'use strict';
const express = require('express');
const db = require('../db/connection');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const vocab = require('../services/vocabService');
const { requireAIKey } = require('../services/aiKeys');
const { callAI, parseJsonLoose } = require('../lib/aiClients');

const router = express.Router();
router.use(authRequired);

// Master word list by CEFR level
router.get(
  '/words',
  asyncH(async (req, res) => {
    const level = (req.query.level || 'a1').toLowerCase();
    res.json({ level, words: vocab.wordsByLevel(req.user.id, level) });
  })
);

// Status map for a set of lemmas (text coloring)
router.post(
  '/words/status-map',
  asyncH(async (req, res) => {
    const lemmas = Array.isArray(req.body.lemmas) ? req.body.lemmas : [];
    res.json({ statuses: vocab.statusForLemmas(req.user.id, lemmas) });
  })
);

router.put(
  '/words/status',
  asyncH(async (req, res) => {
    const { lemma, status } = req.body || {};
    res.json(vocab.setWordStatus(req.user.id, lemma, status));
  })
);

// Saved items
router.get(
  '/saved',
  asyncH(async (req, res) => {
    res.json({ items: vocab.listSaved(req.user.id) });
  })
);

router.post(
  '/saved',
  asyncH(async (req, res) => {
    res.json({ item: vocab.saveItem(req.user.id, req.body || {}) });
  })
);

router.patch(
  '/saved/:id',
  asyncH(async (req, res) => {
    const id = Number(req.params.id);
    const fields = [];
    const params = [];
    for (const key of ['status', 'quick_translation']) {
      if (req.body[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(req.body[key]);
      }
    }
    if (req.body.ai_detail !== undefined) {
      fields.push('ai_detail_json = ?');
      params.push(JSON.stringify(req.body.ai_detail));
    }
    if (fields.length) {
      params.push(id, req.user.id);
      db.prepare(`UPDATE saved_items SET ${fields.join(', ')}, updated_at = datetime('now') WHERE id = ? AND user_id = ?`).run(
        ...params
      );
    }
    res.json({ item: vocab.getSavedItem(req.user.id, id) });
  })
);

// AI-assisted edit of a saved entry
router.post(
  '/saved/:id/ai-edit',
  asyncH(async (req, res) => {
    const id = Number(req.params.id);
    const item = vocab.getSavedItem(req.user.id, id);
    if (!item) return res.status(404).json({ error: 'Bulunamadı' });
    const cred = requireAIKey(req.user.id);
    const instruction = req.body.instruction || 'Improve and enrich this vocabulary entry.';
    const text = await callAI({
      ...cred,
      json: true,
      system: 'You refine vocabulary study entries for Turkish learners. Output strict JSON only.',
      prompt:
        `Word: "${item.lemma}". Current detail: ${item.ai_detail_json || '{}'}.\n` +
        `Instruction: ${instruction}\n` +
        `Return JSON with keys: translation, meaning, usage_here, examples (array of {en,tr}).`,
    });
    const detail = parseJsonLoose(text) || {};
    db.prepare("UPDATE saved_items SET ai_detail_json = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").run(
      JSON.stringify(detail),
      id,
      req.user.id
    );
    res.json({ item: vocab.getSavedItem(req.user.id, id) });
  })
);

router.delete(
  '/saved/:id',
  asyncH(async (req, res) => {
    db.prepare('DELETE FROM saved_items WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user.id);
    res.json({ ok: true });
  })
);

module.exports = router;
