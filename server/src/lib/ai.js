// One entry point for the three AI providers, using the user's own (decrypted) key.
//   callAI({ provider, apiKey, model, system, prompt, json, image }) → Promise<string>
//   image = { mime, data (base64) } enables vision on all three providers.
// Claude goes through the official SDK (typed errors + built-in retries); OpenAI and
// Gemini are thin fetch adapters with the same retry policy.
import Anthropic from '@anthropic-ai/sdk';
import { fail } from '../http/errors.js';
import { translateBatchPrompt } from './prompts.js';

export const PROVIDERS = ['openai', 'claude', 'gemini'];

// Used when the user has not picked a model in Profile. Model line-ups change often:
// the profile page lists the models the user's key can actually use (see listModels).
export const AI_DEFAULTS = {
  openai: process.env.OPENAI_MODEL || 'gpt-5-mini',
  claude: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
  gemini: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
};

const TIMEOUT_MS = 180_000;
const RETRY_DELAYS = [1000, 3000];

async function fetchJson(label, url, init) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      if (attempt < RETRY_DELAYS.length) {
        await new Promise((r) => setTimeout(r, RETRY_DELAYS[attempt]));
        continue;
      }
      throw fail(502, `${label} servisine ulaşılamadı (${err.name === 'TimeoutError' ? 'zaman aşımı' : 'ağ hatası'}).`);
    }
    if (res.ok) return res.json();
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < RETRY_DELAYS.length) {
      await new Promise((r) => setTimeout(r, RETRY_DELAYS[attempt]));
      continue;
    }
    const body = await res.text().catch(() => '');
    let detail = body.slice(0, 240);
    try {
      detail = JSON.parse(body).error?.message?.slice(0, 240) || detail;
    } catch {
      /* not JSON */
    }
    if (res.status === 401 || res.status === 403 || (res.status === 400 && /api key/i.test(detail))) throw fail(400, `${label} API anahtarı geçersiz veya yetkisiz.`);
    if (res.status === 404) throw fail(400, `${label} modeli bulunamadı. Profil → AI anahtarları bölümünden bir model seç. (${detail})`);
    if (res.status === 429) throw fail(429, `${label} kota/hız sınırına takıldı. Biraz sonra tekrar dene.`);
    throw fail(502, `${label} ${res.status}: ${detail}`);
  }
}

// ---- OpenAI (chat completions) ----
async function callOpenAI({ apiKey, model, system, prompt, json, image }) {
  const content = image
    ? [
        { type: 'text', text: prompt },
        { type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.data}` } },
      ]
    : prompt;
  const data = await fetchJson('OpenAI', 'https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: model || AI_DEFAULTS.openai,
      messages: [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content }],
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  });
  return data.choices?.[0]?.message?.content || '';
}

// ---- Anthropic Claude (official SDK) ----
// Models with safety classifiers that can decline a request: opt into the server-side
// fallback so a decline is retried on a fallback model inside the same call.
const CLAUDE_FALLBACK_MODELS = new Set([
  'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-2', 'claude-fable-5-1',
]);

async function callClaude({ apiKey, model, system, prompt, image }) {
  const client = new Anthropic({ apiKey, maxRetries: 2, timeout: TIMEOUT_MS });
  const id = model || AI_DEFAULTS.claude;
  const content = image
    ? [
        { type: 'image', source: { type: 'base64', media_type: image.mime, data: image.data } },
        { type: 'text', text: prompt },
      ]
    : prompt;
  // No temperature / thinking params: current Claude models reject sampling params and
  // run adaptive thinking on their own.
  const params = {
    model: id,
    max_tokens: 16000,
    ...(system ? { system } : {}),
    messages: [{ role: 'user', content }],
  };
  let res;
  try {
    res = CLAUDE_FALLBACK_MODELS.has(id)
      ? await client.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await client.messages.create(params);
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      throw fail(400, 'Claude API anahtarı geçersiz veya yetkisiz.');
    }
    if (err instanceof Anthropic.NotFoundError) {
      throw fail(400, `Claude modeli bulunamadı: ${id}. Profil → AI anahtarları bölümünden bir model seç.`);
    }
    if (err instanceof Anthropic.RateLimitError) throw fail(429, 'Claude kota/hız sınırına takıldı. Biraz sonra tekrar dene.');
    if (err instanceof Anthropic.APIConnectionError) throw fail(502, 'Claude servisine ulaşılamadı.');
    if (err instanceof Anthropic.APIError) throw fail(502, `Claude ${err.status ?? ''}: ${String(err.message).slice(0, 240)}`);
    throw err;
  }
  if (res.stop_reason === 'refusal') throw fail(422, 'Model bu isteği yanıtlamayı reddetti.');
  return res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
}

// ---- Google Gemini ----
async function callGemini({ apiKey, model, system, prompt, json, image }) {
  const id = model || AI_DEFAULTS.gemini;
  const parts = [{ text: prompt }];
  if (image) parts.push({ inlineData: { mimeType: image.mime, data: image.data } });
  const data = await fetchJson(
    'Gemini',
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(id)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, // key never in the URL
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: [{ role: 'user', parts }],
        ...(json ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
      }),
    }
  );
  return (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
}

export function callAI(options) {
  switch (options.provider) {
    case 'openai':
      return callOpenAI(options);
    case 'claude':
      return callClaude(options);
    case 'gemini':
      return callGemini(options);
    default:
      throw fail(400, `Bilinmeyen sağlayıcı: ${options.provider}`);
  }
}

/** Model ids the given key can use — powers the model picker in Profile. */
export async function listModels(provider, apiKey) {
  if (provider === 'openai') {
    const data = await fetchJson('OpenAI', 'https://api.openai.com/v1/models', {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    return (data.data || [])
      .map((m) => m.id)
      .filter((id) => /^(gpt|o\d|chatgpt)/.test(id) && !/(audio|realtime|tts|transcribe|image|embedding|search|moderation)/.test(id))
      .sort();
  }
  if (provider === 'claude') {
    const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 20_000 });
    const ids = [];
    try {
      for await (const m of client.models.list({ limit: 100 })) ids.push(m.id);
    } catch (err) {
      if (err instanceof Anthropic.AuthenticationError) throw fail(400, 'Claude API anahtarı geçersiz.');
      if (err instanceof Anthropic.APIError) throw fail(502, `Claude ${err.status ?? ''}: ${String(err.message).slice(0, 200)}`);
      throw err;
    }
    return ids;
  }
  if (provider === 'gemini') {
    const data = await fetchJson('Gemini', 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      headers: { 'x-goog-api-key': apiKey },
    });
    return (data.models || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => String(m.name).replace(/^models\//, ''))
      .filter((id) => id.startsWith('gemini') && !/(embedding|tts|image|audio|live)/.test(id))
      .sort();
  }
  throw fail(400, 'Geçersiz sağlayıcı');
}

/** Parse JSON out of model text (tolerates ```json fences and surrounding prose). */
export function parseJsonLoose(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/```(?:json)?\n?|```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/[[{][\s\S]*[\]}]/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

/** Pull a list out of {"key": [...]} or a bare array. */
export function listFrom(parsed, key) {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && Array.isArray(parsed[key])) return parsed[key];
  if (parsed && typeof parsed === 'object') {
    const first = Object.values(parsed).find(Array.isArray);
    if (first) return first;
  }
  return null;
}

/**
 * Translate several texts in ONE request (order preserved). If the model returns the
 * wrong number of items, fall back to one request per text for that batch.
 */
export async function translateTexts(cred, texts, context) {
  if (!texts.length) return [];
  const p = translateBatchPrompt(texts, context);
  const raw = await callAI({ ...cred, system: p.system, prompt: p.prompt, json: true });
  const list = listFrom(parseJsonLoose(raw), 'translations');
  if (list && list.length === texts.length) return list.map((t) => String(t ?? '').trim());
  if (texts.length === 1) return [String(list?.[0] ?? raw).trim()];
  const out = [];
  for (const text of texts) out.push((await translateTexts(cred, [text], context))[0]);
  return out;
}
