-- ============================================================
-- 001_init.sql — Tüm veri modeli (data model). Her şey buna bağlı.
-- Görseller/dosyalar dosya sisteminde; DB'de yalnızca path tutulur.
-- ============================================================

-- ===== AUTH / PROFILE =====
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT NOT NULL UNIQUE,
  email         TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  avatar_path   TEXT,
  ui_language   TEXT NOT NULL DEFAULT 'tr',
  theme         TEXT NOT NULL DEFAULT 'system',
  tts_pref      TEXT NOT NULL DEFAULT 'edge',         -- edge | webspeech
  tts_voice     TEXT DEFAULT 'en-US-AriaNeural',
  translate_pref TEXT NOT NULL DEFAULT 'mymemory',    -- mymemory | google | dictionary
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS user_api_keys (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider       TEXT NOT NULL CHECK (provider IN ('openai','claude','gemini')),
  key_ciphertext TEXT NOT NULL,
  model          TEXT,
  label          TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, provider)
);

-- ===== VOCAB CORE =====
-- Master CEFR sözlüğü (seed, salt-okunur)
CREATE TABLE IF NOT EXISTS words (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  lemma           TEXT NOT NULL,
  cefr            TEXT CHECK (cefr IN ('a1','a2','b1','b2','c1','c2')),
  pos             TEXT,
  base_meaning_tr TEXT,
  UNIQUE (lemma, cefr)
);
CREATE INDEX IF NOT EXISTS idx_words_lemma ON words(lemma);
CREATE INDEX IF NOT EXISTS idx_words_cefr ON words(cefr);

-- Kullanıcı başına kelime durumu (renklendirmeyi besler)
CREATE TABLE IF NOT EXISTS user_words (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  word_id    INTEGER REFERENCES words(id) ON DELETE SET NULL,
  lemma      TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'unseen' CHECK (status IN ('unseen','learning','known')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, lemma)
);
CREATE INDEX IF NOT EXISTS idx_user_words_user ON user_words(user_id, status);

-- Kaydedilenler sayfası: kelime/cümle kayıtları
CREATE TABLE IF NOT EXISTS saved_items (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id           INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lemma             TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'learning' CHECK (status IN ('learning','known')),
  quick_translation TEXT,
  dictionary_json   TEXT,
  ai_detail_json    TEXT,
  source_type       TEXT,
  source_ref        TEXT,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, lemma)
);
CREATE INDEX IF NOT EXISTS idx_saved_items_user ON saved_items(user_id);

CREATE TABLE IF NOT EXISTS saved_sentences (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sentence    TEXT NOT NULL,
  translation TEXT,
  source_type TEXT,
  source_ref  TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, sentence)
);

CREATE TABLE IF NOT EXISTS saved_item_sentences (
  saved_item_id INTEGER NOT NULL REFERENCES saved_items(id) ON DELETE CASCADE,
  sentence_id   INTEGER NOT NULL REFERENCES saved_sentences(id) ON DELETE CASCADE,
  PRIMARY KEY (saved_item_id, sentence_id)
);

-- ===== STORIES =====
CREATE TABLE IF NOT EXISTS stories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT,
  body       TEXT NOT NULL,
  cefr       TEXT CHECK (cefr IN ('a1','a2','b1','b2','c1','c2')),
  length     TEXT CHECK (length IN ('very_short','short','medium','long')),
  topic      TEXT,
  provider   TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_stories_user ON stories(user_id);

-- ===== ASSISTANT =====
CREATE TABLE IF NOT EXISTS assistant_sessions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  personality TEXT NOT NULL CHECK (personality IN ('easy','normal','strict')),
  source_text TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS assistant_attempts (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id       INTEGER NOT NULL REFERENCES assistant_sessions(id) ON DELETE CASCADE,
  selected_text    TEXT,
  user_translation TEXT,
  ai_feedback_json TEXT,
  score            INTEGER,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ===== MANGA =====
CREATE TABLE IF NOT EXISTS manga_series (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  cover_path      TEXT,
  last_page_index INTEGER NOT NULL DEFAULT 0,
  save_progress   REAL NOT NULL DEFAULT 0,
  split_ratio     REAL NOT NULL DEFAULT 0.5,
  split_direction TEXT NOT NULL DEFAULT 'left' CHECK (split_direction IN ('left','right','top','bottom')),
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_manga_series_user ON manga_series(user_id);

CREATE TABLE IF NOT EXISTS manga_pages (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  series_id         INTEGER NOT NULL REFERENCES manga_series(id) ON DELETE CASCADE,
  page_index        INTEGER NOT NULL,
  image_path        TEXT NOT NULL,
  ocr_done          INTEGER NOT NULL DEFAULT 0,
  translate_progress REAL NOT NULL DEFAULT 0,
  UNIQUE (series_id, page_index)
);

CREATE TABLE IF NOT EXISTS manga_blocks (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  page_id         INTEGER NOT NULL REFERENCES manga_pages(id) ON DELETE CASCADE,
  block_index     INTEGER NOT NULL,
  bbox_json       TEXT,
  source_text     TEXT,
  translated_text TEXT,
  edited          INTEGER NOT NULL DEFAULT 0,
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_manga_blocks_page ON manga_blocks(page_id);

-- ===== NOVEL =====
CREATE TABLE IF NOT EXISTS novels (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           TEXT,
  source_format   TEXT CHECK (source_format IN ('pdf','epub','txt','paste')),
  file_path       TEXT,
  full_text       TEXT,
  last_part_index INTEGER NOT NULL DEFAULT 0,
  part_size       INTEGER NOT NULL DEFAULT 3000,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_novels_user ON novels(user_id);

CREATE TABLE IF NOT EXISTS novel_parts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  novel_id   INTEGER NOT NULL REFERENCES novels(id) ON DELETE CASCADE,
  part_index INTEGER NOT NULL,
  text       TEXT,
  UNIQUE (novel_id, part_index)
);

CREATE TABLE IF NOT EXISTS novel_blocks (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  part_id         INTEGER NOT NULL REFERENCES novel_parts(id) ON DELETE CASCADE,
  block_index     INTEGER NOT NULL,
  source_text     TEXT,
  translated_text TEXT,
  edited          INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_novel_blocks_part ON novel_blocks(part_id);

-- ===== PRACTICE / PROGRESS =====
CREATE TABLE IF NOT EXISTS practice_progress (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  saved_item_id    INTEGER REFERENCES saved_items(id) ON DELETE CASCADE,
  exercise_type    TEXT CHECK (exercise_type IN ('flashcard','fillblank')),
  correct          INTEGER NOT NULL DEFAULT 0,
  attempts         INTEGER NOT NULL DEFAULT 0,
  ease             REAL NOT NULL DEFAULT 2.5,
  last_reviewed_at TEXT
);

-- ===== STATS / ACTIVITY =====
CREATE TABLE IF NOT EXISTS activity_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  amount     INTEGER NOT NULL DEFAULT 1,
  meta_json  TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log(user_id, kind, created_at);

CREATE TABLE IF NOT EXISTS daily_quote (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  quote_date TEXT NOT NULL UNIQUE,
  text       TEXT NOT NULL,
  author     TEXT
);
