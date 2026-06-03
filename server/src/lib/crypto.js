'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const config = require('../config');

// ---- Passwords (bcrypt) ----
function hashPassword(plain) {
  return bcrypt.hashSync(plain, 10);
}
function verifyPassword(plain, hash) {
  return bcrypt.compareSync(plain, hash);
}

// ---- API key encryption at rest (AES-256-GCM) ----
function getKey() {
  const hex = config.encryptionKey;
  if (hex && /^[0-9a-fA-F]{64}$/.test(hex)) {
    return Buffer.from(hex, 'hex');
  }
  // Dev fallback: derive a stable 32-byte key from the JWT secret.
  return crypto.createHash('sha256').update('keyenc:' + config.jwtSecret).digest();
}

function encrypt(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Store as iv:tag:cipher (base64)
  return [iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':');
}

function decrypt(payload) {
  try {
    const [ivB64, tagB64, dataB64] = String(payload).split(':');
    const iv = Buffer.from(ivB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const data = Buffer.from(dataB64, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch (e) {
    return null;
  }
}

// Mask a key for display: keep last 4 chars
function maskKey(plaintext) {
  if (!plaintext) return '';
  const s = String(plaintext);
  if (s.length <= 4) return '••••';
  return '••••••••' + s.slice(-4);
}

module.exports = { hashPassword, verifyPassword, encrypt, decrypt, maskKey };
