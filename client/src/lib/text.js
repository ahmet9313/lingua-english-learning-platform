/** Lowercase + strip surrounding punctuation. Must match server/src/lib/text.js. */
export function normalizeLemma(raw) {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/^[^\p{L}\p{N}'’-]+|[^\p{L}\p{N}'’-]+$/gu, '');
}

/**
 * Text → lines of words with a global index. Line breaks are kept (each non-empty
 * line is its own paragraph), so the original layout of the text survives.
 */
export function tokenize(text) {
  const words = [];
  const lines = [];
  for (const raw of String(text || '').split('\n')) {
    const parts = raw.split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    lines.push(parts.map((word) => ({ word, index: words.push(word) - 1 })));
  }
  return { words, lines };
}

const SENTENCE_END = /[.!?…]["'”’)\]]*$/;

/** The sentence that contains words[from..to] — context for translation + saving. */
export function sentenceAround(words, from, to, maxWords = 60) {
  let start = from;
  while (start > 0 && from - start < maxWords && !SENTENCE_END.test(words[start - 1])) start--;
  let end = to;
  while (end < words.length - 1 && end - to < maxWords && !SENTENCE_END.test(words[end])) end++;
  return words.slice(start, end + 1).join(' ');
}

/** Stable hue (0–359) from a string — typographic covers for novels. */
export function hueOf(text) {
  let h = 0;
  for (const ch of String(text)) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}
