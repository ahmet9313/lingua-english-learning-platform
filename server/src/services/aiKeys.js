import { sql } from '../db/index.js';
import { fail } from '../http/errors.js';
import { decrypt } from '../lib/crypto.js';
import { PROVIDERS } from '../lib/ai.js';

/** The user's AI credential: the preferred provider if they have it, else the first available. */
export function resolveAIKey(userId, preferred) {
  const rows = sql('SELECT provider, key_ciphertext, model FROM user_api_keys WHERE user_id = ?').all(userId);
  const order = preferred ? [preferred, ...PROVIDERS.filter((p) => p !== preferred)] : PROVIDERS;
  for (const provider of order) {
    const row = rows.find((r) => r.provider === provider);
    const apiKey = row && decrypt(row.key_ciphertext);
    if (apiKey) return { provider, apiKey, model: row.model || null };
  }
  return null;
}

export function requireAIKey(userId, preferred) {
  const cred = resolveAIKey(userId, preferred);
  if (!cred) throw fail(428, 'AI API anahtarı bulunamadı. Profil sayfasından bir anahtar ekle.');
  return cred;
}
