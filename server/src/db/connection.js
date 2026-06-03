'use strict';
const fs = require('fs');
const Database = require('better-sqlite3');
const config = require('../config');

// Ensure data + upload directories exist
for (const dir of [config.dataDir, config.uploadsDir, config.avatarsDir, config.mangaDir, config.novelsDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

const db = new Database(config.dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

module.exports = db;
