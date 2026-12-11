import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { db } from './index.js';

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(config.seedDir, name), 'utf8'));

// Idempotent: only fills empty tables, so it is safe on every boot.
export function seed() {
  if (db.prepare('SELECT COUNT(*) AS n FROM words').get().n === 0) {
    const words = readJson('words_en.json');
    const insert = db.prepare('INSERT OR IGNORE INTO words (lemma, cefr, pos, base_meaning_tr) VALUES (?, ?, ?, ?)');
    db.transaction(() => {
      for (const w of words) insert.run(w.lemma.toLowerCase(), w.cefr, w.pos || null, w.tr || null);
    })();
    console.log(`[seed] ${words.length} words`);
  }
  if (db.prepare('SELECT COUNT(*) AS n FROM daily_quote_pool').get().n === 0) {
    const quotes = readJson('quotes.json');
    const insert = db.prepare('INSERT OR IGNORE INTO daily_quote_pool (text, author) VALUES (?, ?)');
    db.transaction(() => {
      for (const q of quotes) insert.run(q.text, q.author || null);
    })();
    console.log(`[seed] ${quotes.length} quotes`);
  }
}
