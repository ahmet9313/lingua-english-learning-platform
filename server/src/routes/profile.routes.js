'use strict';
const path = require('path');
const express = require('express');
const db = require('../db/connection');
const config = require('../config');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const { avatarUpload } = require('../middleware/upload');
const { encrypt, decrypt, maskKey } = require('../lib/crypto');
const { publicUser } = require('./auth.routes');

const router = express.Router();
router.use(authRequired);

router.get(
  '/',
  asyncH(async (req, res) => {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: publicUser(user) });
  })
);

const ALLOWED = ['ui_language', 'theme', 'tts_pref', 'tts_voice', 'translate_pref', 'word_view', 'email'];
router.patch(
  '/',
  asyncH(async (req, res) => {
    const updates = [];
    const params = [];
    for (const key of ALLOWED) {
      if (req.body[key] !== undefined) {
        updates.push(`${key} = ?`);
        params.push(req.body[key]);
      }
    }
    if (updates.length) {
      params.push(req.user.id);
      db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: publicUser(user) });
  })
);

router.post(
  '/avatar',
  avatarUpload.single('avatar'),
  asyncH(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Dosya yok' });
    const rel = path.relative(config.uploadsDir, req.file.path).split(path.sep).join('/');
    const urlPath = '/uploads/' + rel;
    db.prepare('UPDATE users SET avatar_path = ? WHERE id = ?').run(urlPath, req.user.id);
    res.json({ avatar_path: urlPath });
  })
);

// ---- API keys ----
router.get(
  '/keys',
  asyncH(async (req, res) => {
    const rows = db
      .prepare('SELECT provider, key_ciphertext, model, label FROM user_api_keys WHERE user_id = ?')
      .all(req.user.id);
    const keys = rows.map((r) => ({
      provider: r.provider,
      model: r.model,
      label: r.label,
      hasKey: true,
      masked: maskKey(decrypt(r.key_ciphertext) || ''),
    }));
    res.json({ keys });
  })
);

router.put(
  '/keys/:provider',
  asyncH(async (req, res) => {
    const { provider } = req.params;
    if (!['openai', 'claude', 'gemini'].includes(provider)) {
      return res.status(400).json({ error: 'Geçersiz sağlayıcı' });
    }
    const { apiKey, model, label } = req.body || {};
    if (!apiKey) return res.status(400).json({ error: 'API anahtarı gerekli' });
    db.prepare(
      `INSERT INTO user_api_keys (user_id, provider, key_ciphertext, model, label)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, provider) DO UPDATE SET
         key_ciphertext = excluded.key_ciphertext, model = excluded.model, label = excluded.label`
    ).run(req.user.id, provider, encrypt(apiKey), model || null, label || null);
    res.json({ ok: true, provider, masked: maskKey(apiKey) });
  })
);

router.delete(
  '/keys/:provider',
  asyncH(async (req, res) => {
    db.prepare('DELETE FROM user_api_keys WHERE user_id = ? AND provider = ?').run(
      req.user.id,
      req.params.provider
    );
    res.json({ ok: true });
  })
);

module.exports = router;
