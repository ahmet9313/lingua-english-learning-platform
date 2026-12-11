// Text helpers shared by vocab, novels and practice.

/** Lowercase + strip surrounding punctuation. Must match client/src/lib/text.js. */
export function normalizeLemma(raw) {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/^[^\p{L}\p{N}'’-]+|[^\p{L}\p{N}'’-]+$/gu, '');
}

export const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

/**
 * Split a passage into translation blocks: sentences, with very short neighbours merged
 * (so "Yes." / "No!" don't become one block each). Paragraph breaks always start a new block.
 * Deterministic and instant — no AI call needed.
 */
export function splitIntoBlocks(text, { minChars = 60, maxChars = 320 } = {}) {
  const blocks = [];
  for (const para of String(text || '').split(/\n{2,}/)) {
    const flat = para.replace(/\s*\n\s*/g, ' ').trim();
    if (!flat) continue;
    let buf = '';
    for (const { segment } of sentenceSegmenter.segment(flat)) {
      const s = segment.trim();
      if (!s) continue;
      if (buf && (buf.length >= minChars || buf.length + s.length > maxChars)) {
        blocks.push(buf);
        buf = s;
      } else {
        buf = buf ? `${buf} ${s}` : s;
      }
    }
    if (buf) blocks.push(buf);
  }
  return blocks;
}

/**
 * PDF extraction leaves a hard line break at the end of every visual line. Re-join lines into
 * paragraphs: a break survives only after a blank line, or after a line that ends a sentence
 * and is clearly shorter than the page's typical line (i.e. the last line of a paragraph).
 */
export function reflowPdfText(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim());
  const lengths = lines.filter((l) => l.length > 20).map((l) => l.length).sort((a, b) => a - b);
  if (!lengths.length) return lines.join('\n').trim();
  const typical = lengths[Math.floor(lengths.length * 0.75)];
  const out = [];
  let para = '';
  const flush = () => {
    if (para) out.push(para);
    para = '';
  };
  for (const line of lines) {
    if (!line) {
      flush();
      continue;
    }
    if (!para) para = line;
    else if (/[A-Za-z]-$/.test(para) && /^[a-z]/.test(line)) para = para.slice(0, -1) + line; // de-hyphenate
    else para += ' ' + line;
    if (/[.!?…"”’)\]]$/.test(line) && line.length < typical * 0.82) flush();
  }
  flush();
  return out.join('\n\n');
}

/** Minimal HTML → text for EPUB chapters. */
export function htmlToText(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
