import { Router } from 'express';
import { sql } from '../db/index.js';
import { fail } from '../http/errors.js';
import { avatarUpload, removeUpload, urlFor } from '../http/upload.js';
import { AI_DEFAULTS, PROVIDERS, listModels } from '../lib/ai.js';
import { decrypt, encrypt, maskKey } from '../lib/crypto.js';
import { isVoice } from '../lib/tts.js';
import { publicUser } from './auth.js';

const router = Router();

const getUser = (id) => sql('SELECT * FROM users WHERE id = ?').get(id);

// Field → validator. Anything not listed here cannot be changed through PATCH /profile.
const SETTINGS = {
  ui_language: (v) => ['tr', 'en'].includes(v),
  theme: (v) => ['light', 'dark', 'system'].includes(v),
  tts_pref: (v) => ['edge', 'webspeech'].includes(v),
  tts_voice: isVoice,
  translate_pref: (v) => ['mymemory', 'google'].includes(v),
  word_view: (v) => ['bubble', 'text'].includes(v),
  email: (v) => v === null || (typeof v === 'string' && v.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)),
};

router.get('/', (req, res) => res.json({ user: publicUser(getUser(req.user.id)) }));

router.patch('/', (req, res) => {
  const sets = [];
  const params = [];
  for (const [key, valid] of Object.entries(SETTINGS)) {
    let value = req.body[key];
    if (value === undefined) continue;
    if (key === 'email') value = String(value || '').trim().toLowerCase() || null;
    if (!valid(value)) throw fail(400, `Geçersiz değer: ${key}`);
    sets.push(`${key} = ?`);
    params.push(value);
  }
  if (sets.length) {
    try {
      sql(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...params, req.user.id);
    } catch (err) {
      if (String(err.code).startsWith('SQLITE_CONSTRAINT')) throw fail(409, 'Bu e-posta zaten kayıtlı');
      throw err;
    }
  }
  res.json({ user: publicUser(getUser(req.user.id)) });
});

router.post('/avatar', avatarUpload.single('avatar'), (req, res) => {
  if (!req.file) throw fail(400, 'Dosya yok');
  const previous = getUser(req.user.id).avatar_path;
  const avatarPath = urlFor(req.file.path);
  sql('UPDATE users SET avatar_path = ? WHERE id = ?').run(avatarPath, req.user.id);
  removeUpload(previous);
  res.json({ user: publicUser(getUser(req.user.id)) });
});

// ---- AI API keys (encrypted at rest; only a masked form ever leaves the server) ----
const checkProvider = (provider) => {
  if (!PROVIDERS.includes(provider)) throw fail(400, 'Geçersiz sağlayıcı');
  return provider;
};

router.get('/keys', (req, res) => {
  const rows = sql('SELECT provider, key_ciphertext, model FROM user_api_keys WHERE user_id = ?').all(req.user.id);
  res.json({
    defaults: AI_DEFAULTS,
    keys: rows.map((r) => ({ provider: r.provider, model: r.model, masked: maskKey(decrypt(r.key_ciphertext)) })),
  });
});

router.put('/keys/:provider', (req, res) => {
  const provider = checkProvider(req.params.provider);
  const apiKey = String(req.body.apiKey || '').trim();
  const model = String(req.body.model || '').trim().slice(0, 100) || null;
  const existing = sql('SELECT id FROM user_api_keys WHERE user_id = ? AND provider = ?').get(req.user.id, provider);
  if (apiKey) {
    if (apiKey.length > 500) throw fail(400, 'API anahtarı çok uzun');
    sql(
      `INSERT INTO user_api_keys (user_id, provider, key_ciphertext, model) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, provider) DO UPDATE SET key_ciphertext = excluded.key_ciphertext, model = excluded.model`
    ).run(req.user.id, provider, encrypt(apiKey), model);
  } else if (existing) {
    sql('UPDATE user_api_keys SET model = ? WHERE id = ?').run(model, existing.id); // model-only change
  } else {
    throw fail(400, 'API anahtarı gerekli');
  }
  res.json({ ok: true });
});

router.delete('/keys/:provider', (req, res) => {
  sql('DELETE FROM user_api_keys WHERE user_id = ? AND provider = ?').run(req.user.id, checkProvider(req.params.provider));
  res.json({ ok: true });
});

// Live model list for the saved key (doubles as a "does this key work?" check).
router.get('/keys/:provider/models', async (req, res) => {
  const provider = checkProvider(req.params.provider);
  const row = sql('SELECT key_ciphertext FROM user_api_keys WHERE user_id = ? AND provider = ?').get(req.user.id, provider);
  const apiKey = row && decrypt(row.key_ciphertext);
  if (!apiKey) throw fail(404, 'Bu sağlayıcı için kayıtlı anahtar yok');
  res.json({ models: await listModels(provider, apiKey), default: AI_DEFAULTS[provider] });
});

export default router;
