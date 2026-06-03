'use strict';
const db = require('../db/connection');
const { logActivity } = require('./statsService');

function normalizeLemma(raw) {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/^[^\w'’-]+|[^\w'’-]+$/g, ''); // strip leading/trailing punctuation
}

// Word list for a CEFR level, merged with this user's status.
function wordsByLevel(userId, level) {
  const rows = db
    .prepare(
      `SELECT w.id, w.lemma, w.cefr, w.pos, w.base_meaning_tr,
              COALESCE(uw.status, 'unseen') AS status
       FROM words w
       LEFT JOIN user_words uw ON uw.word_id = w.id AND uw.user_id = ?
       WHERE w.cefr = ?
       ORDER BY w.lemma`
    )
    .all(userId, level);
  return rows;
}

// Status map for arbitrary lemmas (for coloring story/manga/novel text).
function statusForLemmas(userId, lemmas) {
  const norm = [...new Set(lemmas.map(normalizeLemma).filter(Boolean))];
  if (!norm.length) return {};
  const placeholders = norm.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT lemma, status FROM user_words WHERE user_id = ? AND lemma IN (${placeholders})`)
    .all(userId, ...norm);
  const map = {};
  for (const r of rows) map[r.lemma] = r.status;
  return map;
}

function setWordStatus(userId, lemmaRaw, status) {
  const lemma = normalizeLemma(lemmaRaw);
  if (!lemma) throw Object.assign(new Error('Geçersiz kelime'), { status: 400 });
  if (!['unseen', 'learning', 'known'].includes(status)) {
    throw Object.assign(new Error('Geçersiz durum'), { status: 400 });
  }
  const word = db.prepare('SELECT id FROM words WHERE lemma = ? LIMIT 1').get(lemma);
  const prev = db.prepare('SELECT status FROM user_words WHERE user_id = ? AND lemma = ?').get(userId, lemma);
  db.prepare(
    `INSERT INTO user_words (user_id, word_id, lemma, status, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id, lemma) DO UPDATE SET status = excluded.status, word_id = excluded.word_id, updated_at = datetime('now')`
  ).run(userId, word ? word.id : null, lemma, status);

  if (status === 'known' && (!prev || prev.status !== 'known')) logActivity(userId, 'word_learned');
  if (!prev) logActivity(userId, 'word_added');
  return { lemma, status };
}

// Upsert a saved item (word) + optional sentence + details. Overwrites on same lemma.
const saveItem = db.transaction((userId, payload) => {
  const lemma = normalizeLemma(payload.lemma);
  if (!lemma) throw Object.assign(new Error('Geçersiz kelime'), { status: 400 });
  const status = payload.status === 'known' ? 'known' : 'learning';

  const existing = db.prepare('SELECT id FROM saved_items WHERE user_id = ? AND lemma = ?').get(userId, lemma);
  db.prepare(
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
    userId,
    lemma,
    status,
    payload.quick_translation || null,
    payload.dictionary ? JSON.stringify(payload.dictionary) : null,
    payload.ai_detail ? JSON.stringify(payload.ai_detail) : null,
    payload.source_type || null,
    payload.source_ref || null
  );
  const item = db.prepare('SELECT id FROM saved_items WHERE user_id = ? AND lemma = ?').get(userId, lemma);

  // also reflect in user_words status
  setWordStatus(userId, lemma, status);

  // link sentence (many-to-many) so the word shows in every sentence it appears in
  if (payload.sentence && payload.sentence.trim()) {
    db.prepare(
      `INSERT INTO saved_sentences (user_id, sentence, translation, source_type, source_ref)
       VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, sentence) DO UPDATE SET translation = COALESCE(excluded.translation, saved_sentences.translation)`
    ).run(userId, payload.sentence.trim(), payload.sentence_translation || null, payload.source_type || null, payload.source_ref || null);
    const sent = db
      .prepare('SELECT id FROM saved_sentences WHERE user_id = ? AND sentence = ?')
      .get(userId, payload.sentence.trim());
    db.prepare('INSERT OR IGNORE INTO saved_item_sentences (saved_item_id, sentence_id) VALUES (?, ?)').run(
      item.id,
      sent.id
    );
  }

  if (!existing) logActivity(userId, 'word_added');
  return getSavedItem(userId, item.id);
});

function getSavedItem(userId, id) {
  const item = db.prepare('SELECT * FROM saved_items WHERE id = ? AND user_id = ?').get(id, userId);
  if (!item) return null;
  const sentences = db
    .prepare(
      `SELECT s.id, s.sentence, s.translation FROM saved_sentences s
       JOIN saved_item_sentences sis ON sis.sentence_id = s.id
       WHERE sis.saved_item_id = ?`
    )
    .all(id);
  return {
    ...item,
    dictionary: item.dictionary_json ? JSON.parse(item.dictionary_json) : null,
    ai_detail: item.ai_detail_json ? JSON.parse(item.ai_detail_json) : null,
    sentences,
  };
}

function listSaved(userId) {
  const items = db.prepare('SELECT * FROM saved_items WHERE user_id = ? ORDER BY updated_at DESC').all(userId);
  return items.map((it) => getSavedItem(userId, it.id));
}

module.exports = { normalizeLemma, wordsByLevel, statusForLemmas, setWordStatus, saveItem, getSavedItem, listSaved };
