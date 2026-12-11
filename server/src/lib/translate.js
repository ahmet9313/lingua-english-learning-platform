// Free quick translation + dictionary lookups, proxied server-side (no CORS, no keys)
// and cached in SQLite so a repeated word never hits the network twice.
import { sql } from '../db/index.js';

const TIMEOUT_MS = 8000;
const CACHEABLE_MAX_CHARS = 200;

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function cached(kind, key, load) {
  if (key.length > CACHEABLE_MAX_CHARS) return load();
  const hit = sql('SELECT value_json FROM lookup_cache WHERE kind = ? AND key = ?').get(kind, key);
  if (hit) return Promise.resolve(JSON.parse(hit.value_json));
  return load().then((value) => {
    if (value && !value.error) {
      sql('INSERT OR REPLACE INTO lookup_cache (kind, key, value_json) VALUES (?, ?, ?)').run(kind, key, JSON.stringify(value));
    }
    return value;
  });
}

/** De-duplicate Turkish strings case-insensitively (İ/ı aware), dropping `exclude`. */
function uniqueTr(list, exclude) {
  const key = (t) => String(t).trim().toLocaleLowerCase('tr');
  const seen = new Set([key(exclude)]);
  return list.filter((t) => t && !seen.has(key(t)) && seen.add(key(t)));
}

async function myMemory(text) {
  const data = await getJson(
    `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|tr`
  );
  const translation = data?.responseData?.translatedText || '';
  if (!translation || /MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(translation)) throw new Error('MyMemory limit');
  return {
    source: 'MyMemory',
    translation,
    alternatives: uniqueTr((data?.matches || []).map((m) => m.translation), translation).slice(0, 3),
  };
}

// Unofficial endpoint: best-effort only.
async function google(text) {
  const data = await getJson(
    'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=' + encodeURIComponent(text)
  );
  const translation = (data?.[0] || []).map((seg) => seg[0]).join('');
  if (!translation) throw new Error('Google empty');
  return { source: 'Google', translation, alternatives: [] };
}

export function quickTranslate(rawText, provider = 'mymemory') {
  const text = String(rawText).trim();
  const order = provider === 'google' ? [google, myMemory] : [myMemory, google];
  return cached(`quick:${provider}`, text.toLowerCase(), async () => {
    for (const translate of order) {
      try {
        return await translate(text);
      } catch {
        /* try the other provider */
      }
    }
    return { source: 'none', translation: '', alternatives: [], error: 'unavailable' };
  });
}

async function englishDictionary(word) {
  try {
    const data = await getJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
    const entry = Array.isArray(data) ? data[0] : null;
    if (!entry) return {};
    return {
      phonetic: entry.phonetic || (entry.phonetics || []).find((p) => p.text)?.text || '',
      meanings: (entry.meanings || []).map((m) => ({
        pos: m.partOfSpeech,
        definitions: (m.definitions || []).slice(0, 3).map((d) => ({ definition: d.definition, example: d.example || '' })),
        synonyms: (m.synonyms || []).slice(0, 5),
      })),
    };
  } catch {
    return {};
  }
}

export function dictionaryLookup(rawWord) {
  const word = String(rawWord).trim();
  return cached('dict', word.toLowerCase(), async () => {
    // Both lookups in parallel: English definitions + Turkish glosses.
    const [dict, tr] = await Promise.all([englishDictionary(word), quickTranslate(word).catch(() => null)]);
    return {
      word,
      phonetic: dict.phonetic || '',
      meanings: dict.meanings || [],
      translations: tr?.translation ? [tr.translation, ...(tr.alternatives || [])] : [],
    };
  });
}
