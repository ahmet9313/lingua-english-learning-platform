-- v2: aralıklı tekrar (Leitner kutuları), çeviri/sözlük önbelleği, eksik indeksler.

-- Kaydedilen kelimeler için aralıklı tekrar durumu. due_at NULL = hemen tekrar edilebilir.
ALTER TABLE saved_items ADD COLUMN box INTEGER NOT NULL DEFAULT 0;
ALTER TABLE saved_items ADD COLUMN due_at TEXT;

-- Ücretsiz çeviri / sözlük yanıtları (aynı kelime ikinci kez ağa gitmez).
CREATE TABLE IF NOT EXISTS lookup_cache (
  kind       TEXT NOT NULL,
  key        TEXT NOT NULL,
  value_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (kind, key)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_saved_items_due ON saved_items(user_id, due_at);
CREATE INDEX IF NOT EXISTS idx_saved_item_sentences_sentence ON saved_item_sentences(sentence_id);
CREATE INDEX IF NOT EXISTS idx_assistant_sessions_user ON assistant_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_assistant_attempts_session ON assistant_attempts(session_id);
CREATE INDEX IF NOT EXISTS idx_practice_progress_user ON practice_progress(user_id, saved_item_id);
CREATE INDEX IF NOT EXISTS idx_activity_user_day ON activity_log(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_manga_series_recent ON manga_series(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_novels_recent ON novels(user_id, updated_at);
CREATE INDEX IF NOT EXISTS idx_stories_recent ON stories(user_id, created_at);
