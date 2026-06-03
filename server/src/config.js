'use strict';
const path = require('path');
const dotenv = require('dotenv');

// Load .env from server/ or repo root
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });

const DATA_DIR = path.resolve(__dirname, '..', 'data');

const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  host: process.env.HOST || '0.0.0.0',
  jwtSecret: process.env.JWT_SECRET || 'dev-insecure-secret-change-me',
  // 32-byte hex key for AES-256-GCM. Falls back to a derived dev key.
  encryptionKey: process.env.ENCRYPTION_KEY || '',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  dataDir: DATA_DIR,
  dbPath: path.join(DATA_DIR, 'app.db'),
  uploadsDir: path.join(DATA_DIR, 'uploads'),
  avatarsDir: path.join(DATA_DIR, 'uploads', 'avatars'),
  mangaDir: path.join(DATA_DIR, 'uploads', 'manga'),
  novelsDir: path.join(DATA_DIR, 'uploads', 'novels'),
  isDev: process.env.NODE_ENV !== 'production',
};

module.exports = config;
