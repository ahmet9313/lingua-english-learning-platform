// Split a long text into parts of ~partSize characters on paragraph (or, for huge
// paragraphs, sentence) boundaries. Used for novel pagination.
export const MIN_PART_SIZE = 500;
export const MAX_PART_SIZE = 20000;

export function clampPartSize(raw) {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return 3000;
  return Math.min(MAX_PART_SIZE, Math.max(MIN_PART_SIZE, n));
}

export function paginate(text, partSize = 3000) {
  const clean = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!clean) return [];
  const size = clampPartSize(partSize);
  const parts = [];
  let buf = '';
  const flush = () => {
    if (buf.trim()) parts.push(buf.trim());
    buf = '';
  };
  for (const para of clean.split(/\n{2,}/)) {
    if (para.length > size) {
      flush();
      for (const sentence of para.match(/[^.!?]+[.!?]*\s*/g) || [para]) {
        if (buf.length + sentence.length > size) flush();
        buf += sentence;
      }
      flush();
      continue;
    }
    if (buf.length + para.length + 2 > size) flush();
    buf += (buf ? '\n\n' : '') + para;
  }
  flush();
  return parts;
}
