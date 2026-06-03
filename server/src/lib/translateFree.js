'use strict';
// Free quick-translation + dictionary lookups. Proxied server-side to avoid CORS.

// MyMemory free translation API
async function myMemoryTranslate(text, from = 'en', to = 'tr') {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${from}|${to}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`MyMemory ${res.status}`);
  const data = await res.json();
  return {
    source: 'MyMemory',
    translation: data?.responseData?.translatedText || '',
    matches: (data?.matches || []).slice(0, 3).map((m) => ({ tr: m.translation, quality: m.quality })),
  };
}

// Google unofficial (best-effort, brittle)
async function googleTranslate(text, from = 'en', to = 'tr') {
  const url =
    `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=` +
    encodeURIComponent(text);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Google ${res.status}`);
  const data = await res.json();
  const translation = (data?.[0] || []).map((seg) => seg[0]).join('');
  return { source: 'Google', translation };
}

async function quickTranslate(text, { provider = 'mymemory', from = 'en', to = 'tr' } = {}) {
  try {
    if (provider === 'google') return await googleTranslate(text, from, to);
    return await myMemoryTranslate(text, from, to);
  } catch (e) {
    // fall back to the other provider
    try {
      return provider === 'google'
        ? await myMemoryTranslate(text, from, to)
        : await googleTranslate(text, from, to);
    } catch (e2) {
      return { source: 'none', translation: '', error: e2.message };
    }
  }
}

// Dictionary (tureng-like meanings). Uses the free dictionaryapi.dev for EN definitions
// plus a quick TR gloss. Returns structured meanings.
async function dictionaryLookup(word) {
  const result = { word, meanings: [], translations: [] };
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
    if (res.ok) {
      const data = await res.json();
      const entry = Array.isArray(data) ? data[0] : null;
      if (entry) {
        result.phonetic = entry.phonetic || (entry.phonetics || []).find((p) => p.text)?.text || '';
        for (const m of entry.meanings || []) {
          result.meanings.push({
            pos: m.partOfSpeech,
            definitions: (m.definitions || []).slice(0, 3).map((d) => ({
              definition: d.definition,
              example: d.example || '',
            })),
            synonyms: (m.synonyms || []).slice(0, 5),
          });
        }
      }
    }
  } catch (e) {
    /* ignore — dictionary is best-effort */
  }
  // Add a TR gloss via MyMemory
  try {
    const q = await myMemoryTranslate(word, 'en', 'tr');
    result.translations.push(q.translation);
    for (const m of q.matches || []) if (m.tr && !result.translations.includes(m.tr)) result.translations.push(m.tr);
  } catch (e) {
    /* ignore */
  }
  return result;
}

module.exports = { quickTranslate, dictionaryLookup, myMemoryTranslate, googleTranslate };
