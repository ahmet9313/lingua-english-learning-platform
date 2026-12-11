import { sql, tx } from '../db/index.js';
import { fail } from '../http/errors.js';
import { normalizeLemma } from '../lib/text.js';
import { logActivity } from './stats.js';

const STATUSES = ['unseen', 'learning', 'known'];

/** CEFR word list merged with this user's status. */
export function wordsByLevel(userId, level) {
  return sql(
    `SELECT w.id, w.lemma, w.cefr, w.pos, w.base_meaning_tr, COALESCE(uw.status, 'unseen') AS status
     FROM words w
     LEFT JOIN user_words uw ON uw.lemma = w.lemma AND uw.user_id = ?
     WHERE w.cefr = ? ORDER BY w.lemma`
  ).all(userId, level);
}

/** Per-level totals for the level tabs: [{ cefr, total, known, learning }] */
export function levelSummary(userId) {
  return sql(
    `SELECT w.cefr, COUNT(*) AS total,
            COALESCE(SUM(uw.status = 'known'), 0) AS known,
            COALESCE(SUM(uw.status = 'learning'), 0) AS learning
     FROM words w
     LEFT JOIN user_words uw ON uw.lemma = w.lemma AND uw.user_id = ?
     GROUP BY w.cefr ORDER BY w.cefr`
  ).all(userId);
}

/** lemma → status for arbitrary words (colors story / manga / novel text). */
export function statusForLemmas(userId, lemmas) {
  const unique = [...new Set(lemmas.map(normalizeLemma).filter(Boolean))].slice(0, 5000);
  const map = {};
  // json_each keeps this a single prepared statement regardless of list size.
  for (const row of sql(
    `SELECT lemma, status FROM user_words
     WHERE user_id = ? AND status <> 'unseen' AND lemma IN (SELECT value FROM json_each(?))`
  ).all(userId, JSON.stringify(unique))) {
    map[row.lemma] = row.status;
  }
  return map;
}

export function setWordStatus(userId, rawLemma, status) {
  const lemma = normalizeLemma(rawLemma);
  if (!lemma) throw fail(400, 'Geçersiz kelime');
  if (!STATUSES.includes(status)) throw fail(400, 'Geçersiz durum');
  const word = sql('SELECT id FROM words WHERE lemma = ? LIMIT 1').get(lemma);
  const prev = sql('SELECT status FROM user_words WHERE user_id = ? AND lemma = ?').get(userId, lemma);
  sql(
    `INSERT INTO user_words (user_id, word_id, lemma, status, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, lemma) DO UPDATE SET
       status = excluded.status, word_id = excluded.word_id, updated_at = datetime('now')`
  ).run(userId, word?.id ?? null, lemma, status);
  // Keep a saved entry (if any) in sync so "Kaydedilenler" never disagrees with the colors.
  if (status !== 'unseen') {
    sql("UPDATE saved_items SET status = ?, updated_at = datetime('now') WHERE user_id = ? AND lemma = ? AND status <> ?").run(
      status, userId, lemma, status
    );
  }
  const wasTracked = prev && prev.status !== 'unseen';
  if (status !== 'unseen' && !wasTracked) logActivity(userId, 'word_added');
  if (status === 'known' && prev?.status !== 'known') logActivity(userId, 'word_learned');
  return { lemma, status };
}

function hydrate(item, sentences) {
  const { dictionary_json, ai_detail_json, ...rest } = item;
  return {
    ...rest,
    dictionary: dictionary_json ? JSON.parse(dictionary_json) : null,
    ai_detail: ai_detail_json ? JSON.parse(ai_detail_json) : null,
    sentences,
  };
}

export function getSavedItem(userId, id) {
  const item = sql('SELECT * FROM saved_items WHERE id = ? AND user_id = ?').get(id, userId);
  if (!item) return null;
  const sentences = sql(
    `SELECT s.id, s.sentence, s.translation FROM saved_sentences s
     JOIN saved_item_sentences sis ON sis.sentence_id = s.id WHERE sis.saved_item_id = ?`
  ).all(id);
  return hydrate(item, sentences);
}

/** All saved items with their sentences in two queries (not one per item). */
export function listSaved(userId) {
  const items = sql('SELECT * FROM saved_items WHERE user_id = ? ORDER BY updated_at DESC, id DESC').all(userId);
  const bySaved = new Map();
  for (const row of sql(
    `SELECT sis.saved_item_id, s.id, s.sentence, s.translation
     FROM saved_item_sentences sis
     JOIN saved_sentences s ON s.id = sis.sentence_id
     WHERE s.user_id = ?`
  ).all(userId)) {
    const { saved_item_id, ...sentence } = row;
    if (!bySaved.has(saved_item_id)) bySaved.set(saved_item_id, []);
    bySaved.get(saved_item_id).push(sentence);
  }
  return items.map((it) => hydrate(it, bySaved.get(it.id) || []));
}

const clip = (value, max) => (value == null ? null : String(value).slice(0, max));

/** Upsert a saved word (+ the sentence it was found in). Saving the same lemma again overwrites. */
export const saveItem = tx((userId, payload) => {
  const lemma = normalizeLemma(payload.lemma);
  if (!lemma || lemma.length > 120) throw fail(400, 'Geçersiz kelime');
  const status = payload.status === 'known' ? 'known' : 'learning';

  sql(
    `INSERT INTO saved_items (user_id, lemma, status, quick_translation, dictionary_json, ai_detail_json, source_type, source_ref, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, lemma) DO UPDATE SET
       status = excluded.status,
       quick_translation = COALESCE(excluded.quick_translation, saved_items.quick_translation),
       dictionary_json = COALESCE(excluded.dictionary_json, saved_items.dictionary_json),
       ai_detail_json = COALESCE(excluded.ai_detail_json, saved_items.ai_detail_json),
       source_type = excluded.source_type, source_ref = excluded.source_ref,
       updated_at = datetime('now')`
  ).run(
    userId, lemma, status,
    clip(payload.quick_translation, 500),
    payload.dictionary ? JSON.stringify(payload.dictionary) : null,
    payload.ai_detail ? JSON.stringify(payload.ai_detail) : null,
    clip(payload.source_type, 20),
    clip(payload.source_ref, 40)
  );
  const item = sql('SELECT id FROM saved_items WHERE user_id = ? AND lemma = ?').get(userId, lemma);
  setWordStatus(userId, lemma, status);

  const sentence = clip(payload.sentence, 1000)?.trim();
  if (sentence) {
    sql(
      `INSERT INTO saved_sentences (user_id, sentence, translation, source_type, source_ref)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, sentence) DO UPDATE SET translation = COALESCE(excluded.translation, saved_sentences.translation)`
    ).run(userId, sentence, clip(payload.sentence_translation, 1000), clip(payload.source_type, 20), clip(payload.source_ref, 40));
    const row = sql('SELECT id FROM saved_sentences WHERE user_id = ? AND sentence = ?').get(userId, sentence);
    sql('INSERT OR IGNORE INTO saved_item_sentences (saved_item_id, sentence_id) VALUES (?, ?)').run(item.id, row.id);
  }
  return getSavedItem(userId, item.id);
});
