import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { db } from './index.js';

// Applies db/migrations/*.sql in filename order, once each (tracked in _migrations).
export function migrate() {
  db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const applied = new Set(db.prepare('SELECT name FROM _migrations').all().map((r) => r.name));
  const files = fs.readdirSync(config.migrationsDir).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    const text = fs.readFileSync(path.join(config.migrationsDir, file), 'utf8');
    db.transaction(() => {
      db.exec(text);
      db.prepare('INSERT INTO _migrations (name) VALUES (?)').run(file);
    })();
    console.log(`[db] migration applied: ${file}`);
  }
}
