'use strict';
// Unified AI client. callAI() dispatches to OpenAI / Claude / Gemini using the
// user's stored (decrypted) key. Includes exponential-backoff retry.
// Returns { text } for plain calls; pass opts.json=true to parse JSON output.

const DELAYS = [1000, 2000, 4000, 8000];

async function withRetry(fn) {
  let lastErr;
  for (let attempt = 0; attempt <= DELAYS.length; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      // Don't retry auth / bad-request style errors
      if (err.status && err.status >= 400 && err.status < 500 && err.status !== 429) throw err;
      if (attempt === DELAYS.length) break;
      await new Promise((r) => setTimeout(r, DELAYS[attempt]));
    }
  }
  throw lastErr;
}

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

// ---- OpenAI (chat completions) ----
async function callOpenAI({ apiKey, model, system, prompt, json, temperature }) {
  return withRetry(async () => {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        temperature: temperature ?? 0.8,
        messages: [
          ...(system ? [{ role: 'system', content: system }] : []),
          { role: 'user', content: prompt },
        ],
        ...(json ? { response_format: { type: 'json_object' } } : {}),
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw httpError(res.status, `OpenAI ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content || '';
  });
}

// ---- Anthropic Claude (messages) ----
async function callClaude({ apiKey, model, system, prompt, temperature }) {
  return withRetry(async () => {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: model || 'claude-sonnet-4-6',
        max_tokens: 4096,
        temperature: temperature ?? 0.8,
        ...(system ? { system } : {}),
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw httpError(res.status, `Claude ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = await res.json();
    return data.content?.map((p) => p.text).join('') || '';
  });
}

// ---- Google Gemini ----
async function callGemini({ apiKey, model, system, prompt, json, temperature }) {
  return withRetry(async () => {
    const m = model || 'gemini-2.0-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: temperature ?? 0.8,
            ...(json ? { responseMimeType: 'application/json' } : {}),
          },
        }),
      }
    );
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw httpError(res.status, `Gemini ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
  });
}

/**
 * callAI — dispatch by provider.
 * @param {object} o { provider, apiKey, model, system, prompt, json, temperature }
 * @returns {Promise<string>} raw text (JSON string if json:true)
 */
async function callAI(o) {
  switch (o.provider) {
    case 'openai':
      return callOpenAI(o);
    case 'claude':
      return callClaude(o);
    case 'gemini':
      return callGemini(o);
    default:
      throw httpError(400, `Bilinmeyen sağlayıcı: ${o.provider}`);
  }
}

// Parse a JSON object out of model text (handles ```json fences).
function parseJsonLoose(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/```json\n?|```/g, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    const match = cleaned.match(/[[{][\s\S]*[\]}]/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch (_) {
        return null;
      }
    }
    return null;
  }
}

module.exports = { callAI, callOpenAI, callClaude, callGemini, parseJsonLoose };
