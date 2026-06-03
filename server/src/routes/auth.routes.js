'use strict';
const express = require('express');
const db = require('../db/connection');
const { hashPassword, verifyPassword } = require('../lib/crypto');
const { signToken, authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const { logActivity } = require('../services/statsService');

const router = express.Router();

function publicUser(u) {
  if (!u) return null;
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

router.post(
  '/register',
  asyncH(async (req, res) => {
    const { username, email, password } = req.body || {};
    if (!username || !password || password.length < 4) {
      return res.status(400).json({ error: 'Kullanıcı adı ve en az 4 karakter şifre gerekli' });
    }
    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) return res.status(409).json({ error: 'Bu kullanıcı adı alınmış' });

    const info = db
      .prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)')
      .run(username, email || null, hashPassword(password));
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    logActivity(user.id, 'login');
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

router.post(
  '/login',
  asyncH(async (req, res) => {
    const { username, password } = req.body || {};
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username || '');
    if (!user || !verifyPassword(password || '', user.password_hash)) {
      return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı' });
    }
    db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);
    logActivity(user.id, 'login');
    res.json({ token: signToken(user), user: publicUser(user) });
  })
);

router.get(
  '/me',
  authRequired,
  asyncH(async (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: publicUser(user) });
  })
);

router.post('/logout', authRequired, (req, res) => res.json({ ok: true }));

module.exports = router;
module.exports.publicUser = publicUser;
