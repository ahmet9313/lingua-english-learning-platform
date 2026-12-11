import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config } from '../config.js';

// ---- Passwords: async bcrypt so hashing never blocks the event loop ----
export const hashPassword = (plain) => bcrypt.hash(plain, 10);
export const verifyPassword = (plain, hash) => bcrypt.compare(plain, hash);

// ---- API keys at rest: AES-256-GCM, stored as iv:tag:ciphertext (base64) ----
const key = /^[0-9a-fA-F]{64}$/.test(config.encryptionKey)
  ? Buffer.from(config.encryptionKey, 'hex')
  : crypto.createHash('sha256').update('keyenc:' + config.jwtSecret).digest(); // dev fallback

export function encrypt(plaintext) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64')).join(':');
}

export function decrypt(payload) {
  try {
    const [iv, tag, data] = String(payload).split(':').map((p) => Buffer.from(p, 'base64'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

export function maskKey(plaintext) {
  const s = String(plaintext || '');
  return s.length <= 4 ? '••••' : '••••••••' + s.slice(-4);
}

export const sha1 = (text) => crypto.createHash('sha1').update(text).digest('hex');
