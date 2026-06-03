'use strict';
const path = require('path');
const db = require('../db/connection');

// Idempotent: only seeds when tables are empty. Safe to call on every boot.
function seed() {
  const wordCount = db.prepare('SELECT COUNT(*) AS n FROM words').get().n;
  if (wordCount === 0) {
    const words = require('./words_en.json');
    const insert = db.prepare('INSERT OR IGNORE INTO words (lemma, cefr, pos, base_meaning_tr) VALUES (?, ?, ?, ?)');
    const tx = db.transaction(() => {
      for (const w of words) insert.run(w.lemma.toLowerCase(), w.cefr, w.pos || null, w.tr || null);
    });
    tx();
    console.log(`[seed] ${words.length} words`);
  }

  const quoteCount = db.prepare('SELECT COUNT(*) AS n FROM daily_quote_pool').get().n;
  if (quoteCount === 0) {
    const quotes = require('./quotes.json');
    const insert = db.prepare('INSERT OR IGNORE INTO daily_quote_pool (text, author) VALUES (?, ?)');
    const tx = db.transaction(() => {
      for (const q of quotes) insert.run(q.text, q.author || null);
    });
    tx();
    console.log(`[seed] ${quotes.length} quotes`);
  }
}

module.exports = seed;

if (require.main === module) {
  require('../db/migrate')();
  seed();
  console.log('[seed] done');
}
