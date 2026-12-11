import { Router } from 'express';
import { sql } from '../db/index.js';
import { fail, must, toId } from '../http/errors.js';
import { callAI, parseJsonLoose } from '../lib/ai.js';
import { CEFR_LEVELS, enrichEntryPrompt } from '../lib/prompts.js';
import { requireAIKey } from '../services/aiKeys.js';
import * as vocab from '../services/vocab.js';

const router = Router();

router.get('/levels', (req, res) => res.json({ levels: vocab.levelSummary(req.user.id) }));

router.get('/words', (req, res) => {
  const level = String(req.query.level || 'a1').toLowerCase();
  if (!CEFR_LEVELS.includes(level)) throw fail(400, 'Geçersiz seviye');
  res.json({ level, words: vocab.wordsByLevel(req.user.id, level) });
});

// lemma → status for the words in a text (learning / known only; everything else is unseen)
router.post('/words/status-map', (req, res) => {
  const lemmas = Array.isArray(req.body.lemmas) ? req.body.lemmas.filter((l) => typeof l === 'string') : [];
  res.json({ statuses: vocab.statusForLemmas(req.user.id, lemmas) });
});

router.put('/words/status', (req, res) => {
  res.json(vocab.setWordStatus(req.user.id, req.body.lemma, req.body.status));
});

// ---- Saved items ----
router.get('/saved', (req, res) => res.json({ items: vocab.listSaved(req.user.id) }));

router.post('/saved', (req, res) => res.status(201).json({ item: vocab.saveItem(req.user.id, req.body) }));

router.patch('/saved/:id', (req, res) => {
  const id = toId(req.params.id);
  const item = must(vocab.getSavedItem(req.user.id, id));
  if (req.body.status !== undefined) {
    if (!['learning', 'known'].includes(req.body.status)) throw fail(400, 'Geçersiz durum');
    vocab.setWordStatus(req.user.id, item.lemma, req.body.status); // also updates the saved row
  }
  if (req.body.quick_translation !== undefined) {
    sql("UPDATE saved_items SET quick_translation = ?, updated_at = datetime('now') WHERE id = ?").run(
      String(req.body.quick_translation).slice(0, 500), id
    );
  }
  res.json({ item: vocab.getSavedItem(req.user.id, id) });
});

router.post('/saved/:id/ai-edit', async (req, res) => {
  const id = toId(req.params.id);
  const item = must(vocab.getSavedItem(req.user.id, id));
  const cred = requireAIKey(req.user.id);
  const p = enrichEntryPrompt({ lemma: item.lemma, currentDetail: item.ai_detail, sentence: item.sentences[0]?.sentence });
  const detail = parseJsonLoose(await callAI({ ...cred, system: p.system, prompt: p.prompt, json: true }));
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) throw fail(502, 'Model geçerli bir yanıt döndürmedi. Tekrar dene.');
  sql("UPDATE saved_items SET ai_detail_json = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(detail), id);
  res.json({ item: vocab.getSavedItem(req.user.id, id) });
});

router.delete('/saved/:id', (req, res) => {
  sql('DELETE FROM saved_items WHERE id = ? AND user_id = ?').run(toId(req.params.id), req.user.id);
  res.json({ ok: true });
});

export default router;
