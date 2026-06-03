'use strict';
// Split a long text into parts of ~partSize characters, breaking on paragraph/sentence
// boundaries where possible. Used for novel pagination (page 2, page 3, ...).

function paginate(text, partSize = 3000) {
  const clean = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  const size = Math.max(500, partSize | 0);
  const paragraphs = clean.split(/\n{2,}/);
  const parts = [];
  let buf = '';

  const flush = () => {
    if (buf.trim()) parts.push(buf.trim());
    buf = '';
  };

  for (const para of paragraphs) {
    if (para.length > size) {
      // paragraph itself too big → split by sentence
      const sentences = para.match(/[^.!?]+[.!?]*\s*/g) || [para];
      for (const s of sentences) {
        if ((buf + s).length > size) flush();
        buf += s;
      }
      continue;
    }
    if ((buf + '\n\n' + para).length > size) flush();
    buf += (buf ? '\n\n' : '') + para;
  }
  flush();
  return parts;
}

module.exports = { paginate };
