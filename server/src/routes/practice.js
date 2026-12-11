import { Router } from 'express';
import { sql, tx } from '../db/index.js';
import { must, toId } from '../http/errors.js';
import { escapeRegExp } from '../lib/text.js';
import { logActivity } from '../services/stats.js';

const router = Router();

// Leitner boxes: a correct answer moves the word up a box and pushes the next review out.
const INTERVAL_DAYS = [1, 2, 4, 8, 16, 32];
const MAX_BOX = INTERVAL_DAYS.length - 1;

// Deck from the user's saved words: due ones first, then the rest in random order.
router.get('/deck', (req, res) => {
  const type = req.query.type === 'fillblank' ? 'fillblank' : 'flashcard';
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
  const items = sql(
    `SELECT id, lemma, quick_translation, ai_detail_json, status, box,
            (due_at IS NULL OR due_at <= datetime('now')) AS due
     FROM saved_items WHERE user_id = ?
     ORDER BY due DESC, RANDOM() LIMIT ?`
  ).all(req.user.id, limit);

  const sentences = new Map();
  for (const row of sql(
    `SELECT sis.saved_item_id AS id, s.sentence FROM saved_item_sentences sis
     JOIN saved_sentences s ON s.id = sis.sentence_id
     WHERE sis.saved_item_id IN (SELECT value FROM json_each(?))`
  ).all(JSON.stringify(items.map((it) => it.id)))) {
    if (!sentences.has(row.id)) sentences.set(row.id, []);
    sentences.get(row.id).push(row.sentence);
  }

  const cards = items.map((it) => {
    const detail = it.ai_detail_json ? JSON.parse(it.ai_detail_json) : null;
    const example = detail?.examples?.[0] || null;
    const wordRe = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(it.lemma)}(?![\\p{L}\\p{N}])`, 'iu');
    // A sentence that really contains the word, for fill-in-the-blank.
    const sentence = [...(sentences.get(it.id) || []), example?.en].find((s) => s && wordRe.test(s)) || null;
    return {
      id: it.id,
      lemma: it.lemma,
      translation: it.quick_translation || detail?.translation || '',
      example,
      sentence,
      prompt: sentence ? sentence.replace(wordRe, '_____') : null,
      box: it.box,
      due: !!it.due,
    };
  });
  res.json({ type, cards, dueCount: cards.filter((c) => c.due).length });
});

router.post('/result', (req, res) => {
  const item = must(
    sql('SELECT id, box FROM saved_items WHERE id = ? AND user_id = ?').get(toId(req.body.saved_item_id), req.user.id)
  );
  const type = req.body.exercise_type === 'fillblank' ? 'fillblank' : 'flashcard';
  const correct = req.body.correct === true;
  const box = correct ? Math.min(item.box + 1, MAX_BOX) : 0;
  tx(() => {
    sql(
      `INSERT INTO practice_progress (user_id, saved_item_id, exercise_type, correct, attempts, last_reviewed_at)
       VALUES (?, ?, ?, ?, 1, datetime('now'))`
    ).run(req.user.id, item.id, type, correct ? 1 : 0);
    sql('UPDATE saved_items SET box = ?, due_at = datetime(\'now\', ?) WHERE id = ?').run(
      box, correct ? `+${INTERVAL_DAYS[box]} days` : '+10 minutes', item.id
    );
  })();
  logActivity(req.user.id, 'practice_done');
  res.json({ ok: true, box });
});

export default router;
