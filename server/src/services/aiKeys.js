'use strict';
const db = require('../db/connection');
const { decrypt } = require('../lib/crypto');

// Resolve an AI credential for a user. Optionally prefer a specific provider;
// otherwise pick the first available (openai > claude > gemini).
function resolveAIKey(userId, preferred) {
  const order = preferred ? [preferred] : ['openai', 'claude', 'gemini'];
  for (const provider of order) {
    const row = db
      .prepare('SELECT provider, key_ciphertext, model FROM user_api_keys WHERE user_id = ? AND provider = ?')
      .get(userId, provider);
    if (row) {
      const apiKey = decrypt(row.key_ciphertext);
      if (apiKey) return { provider: row.provider, apiKey, model: row.model || null };
    }
  }
  if (preferred) return resolveAIKey(userId, null); // fall back to any key
  return null;
}

function requireAIKey(userId, preferred) {
  const cred = resolveAIKey(userId, preferred);
  if (!cred) {
    const e = new Error('AI API anahtarı bulunamadı. Profil sayfasından bir anahtar ekleyin.');
    e.status = 400;
    throw e;
  }
  return cred;
}

module.exports = { resolveAIKey, requireAIKey };
