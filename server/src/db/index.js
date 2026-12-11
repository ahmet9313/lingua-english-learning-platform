import Database from 'better-sqlite3';
import { config } from '../config.js';

export const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');
db.pragma('cache_size = -16000');
db.pragma('temp_store = MEMORY');

// Prepared statements are compiled once and reused: sql('SELECT ...').get(...)
const statements = new Map();
export function sql(text) {
  let stmt = statements.get(text);
  if (!stmt) {
    stmt = db.prepare(text);
    statements.set(text, stmt);
  }
  return stmt;
}

export const tx = (fn) => db.transaction(fn);
