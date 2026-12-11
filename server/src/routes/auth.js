import { Router } from 'express';
import { sql } from '../db/index.js';
import { authRequired, signToken } from '../http/auth.js';
import { fail, must } from '../http/errors.js';
import { rateLimit } from '../http/rateLimit.js';
import { hashPassword, verifyPassword } from '../lib/crypto.js';
import { logOncePerDay } from '../services/stats.js';

const router = Router();

export function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    avatar_path: u.avatar_path,
    ui_language: u.ui_language,
    theme: u.theme,
    tts_pref: u.tts_pref,
    tts_voice: u.tts_voice,
    translate_pref: u.translate_pref,
    word_view: u.word_view,
  };
}

const limiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 20 });
const USERNAME_RE = /^[\p{L}\p{N}_.-]{3,32}$/u;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/register', limiter, async (req, res) => {
  const username = String(req.body.username || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase() || null;
  const password = String(req.body.password || '');
  if (!USERNAME_RE.test(username)) throw fail(400, 'Kullanıcı adı 3–32 karakter olmalı (harf, rakam, . _ -)');
  if (password.length < 8) throw fail(400, 'Şifre en az 8 karakter olmalı');
  if (password.length > 200) throw fail(400, 'Şifre çok uzun');
  if (email && !EMAIL_RE.test(email)) throw fail(400, 'Geçersiz e-posta');
  if (sql('SELECT 1 FROM users WHERE username = ?').get(username)) throw fail(409, 'Bu kullanıcı adı alınmış');
  if (email && sql('SELECT 1 FROM users WHERE email = ?').get(email)) throw fail(409, 'Bu e-posta zaten kayıtlı');

  const info = sql('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)').run(
    username, email, await hashPassword(password)
  );
  const user = sql('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  logOncePerDay(user.id, 'login');
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
});

router.post('/login', limiter, async (req, res) => {
  const user = sql('SELECT * FROM users WHERE username = ?').get(String(req.body.username || '').trim());
  const ok = user && (await verifyPassword(String(req.body.password || ''), user.password_hash));
  if (!ok) throw fail(401, 'Kullanıcı adı veya şifre hatalı');
  sql("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);
  logOncePerDay(user.id, 'login');
  res.json({ token: signToken(user), user: publicUser(user) });
});

// Called on every app start: also counts as today's visit for the streak.
router.get('/me', authRequired, (req, res) => {
  const user = sql('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(401).json({ error: 'Oturum geçersiz' });
  logOncePerDay(user.id, 'login');
  res.json({ user: publicUser(must(user)) });
});

export default router;
