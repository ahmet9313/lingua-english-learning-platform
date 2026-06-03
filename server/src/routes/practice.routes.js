'use strict';
const express = require('express');
const db = require('../db/connection');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');

const router = express.Router();
router.use(authRequired);

// Build a practice deck from the user's saved items.
router.get(
  '/deck',
  asyncH(async (req, res) => {
    const type = req.query.type === 'fillblank' ? 'fillblank' : 'flashcard';
    const limit = Math.min(parseInt(req.query.limit || '20', 10), 100);
    const items = db
      .prepare('SELECT id, lemma, quick_translation, ai_detail_json, status FROM saved_items WHERE user_id = ? ORDER BY RANDOM() LIMIT ?')
      .all(req.user.id, limit);

    const cards = items.map((it) => {
      const detail = it.ai_detail_json ? JSON.parse(it.ai_detail_json) : null;
      const translation = it.quick_translation || detail?.translation || '';
      // a sentence containing the word, for fill-in-the-blank
      const sentenceRow = db
        .prepare(
          `SELECT s.sentence FROM saved_sentences s
           JOIN saved_item_sentences sis ON sis.sentence_id = s.id
           WHERE sis.saved_item_id = ? LIMIT 1`
        )
        .get(it.id);
      let prompt = null;
      if (type === 'fillblank' && sentenceRow) {
        const re = new RegExp(`\\b${it.lemma}\\b`, 'i');
        prompt = sentenceRow.sentence.replace(re, '_____');
      }
      return {
        id: it.id,
        lemma: it.lemma,
        translation,
        example: detail?.examples?.[0] || null,
        prompt,
        sentence: sentenceRow?.sentence || null,
      };
    });
    res.json({ type, cards });
  })
);

router.post(
  '/result',
  asyncH(async (req, res) => {
    const { saved_item_id, exercise_type, correct } = req.body || {};
    db.prepare(
      `INSERT INTO practice_progress (user_id, saved_item_id, exercise_type, correct, attempts, last_reviewed_at)
       VALUES (?, ?, ?, ?, 1, datetime('now'))`
    ).run(req.user.id, saved_item_id || null, exercise_type || 'flashcard', correct ? 1 : 0);
    res.json({ ok: true });
  })
);

module.exports = router;
