import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { sql, tx } from '../db/index.js';
import { fail, must, toId } from '../http/errors.js';
import { openSSE } from '../http/sse.js';
import { novelUpload, removeUpload, urlFor } from '../http/upload.js';
import { callAI, translateTexts } from '../lib/ai.js';
import { extractText } from '../lib/extractText.js';
import { clampPartSize, paginate } from '../lib/paginate.js';
import { cleanTextPrompt } from '../lib/prompts.js';
import { splitIntoBlocks } from '../lib/text.js';
import { requireAIKey } from '../services/aiKeys.js';
import { logActivity, logOncePerDay } from '../services/stats.js';

const router = Router();
const TRANSLATE_BATCH = 10;
const MAX_TEXT_CHARS = 20_000_000;

// full_text can be megabytes: never select it unless a route really needs it.
const NOVEL_COLUMNS = 'id, title, source_format, last_part_index, part_size, created_at, updated_at';

const novelOf = (id, userId) =>
  must(sql(`SELECT ${NOVEL_COLUMNS} FROM novels WHERE id = ? AND user_id = ?`).get(toId(id), userId));
const partOf = (id, userId) =>
  must(
    sql(
      `SELECT p.id, p.novel_id, p.part_index, p.text, n.title FROM novel_parts p
       JOIN novels n ON n.id = p.novel_id WHERE p.id = ? AND n.user_id = ?`
    ).get(toId(id), userId)
  );
const partIndex = (novelId) =>
  sql('SELECT id, part_index, LENGTH(text) AS chars FROM novel_parts WHERE novel_id = ? ORDER BY part_index').all(novelId);
const blocksOf = (partId) =>
  sql('SELECT id, block_index, source_text, translated_text FROM novel_blocks WHERE part_id = ? ORDER BY block_index, id').all(partId);

/** Rebuild novel_parts from full_text, keeping the reader near the same place in the book. */
const repaginate = tx((novelId) => {
  const novel = sql('SELECT full_text, part_size, last_part_index FROM novels WHERE id = ?').get(novelId);
  const offset = sql('SELECT COALESCE(SUM(LENGTH(text)), 0) AS n FROM novel_parts WHERE novel_id = ? AND part_index < ?').get(
    novelId, novel.last_part_index
  ).n;
  const parts = paginate(novel.full_text, novel.part_size);
  sql('DELETE FROM novel_parts WHERE novel_id = ?').run(novelId);
  let seen = 0;
  let resume = 0;
  parts.forEach((text, i) => {
    sql('INSERT INTO novel_parts (novel_id, part_index, text) VALUES (?, ?, ?)').run(novelId, i, text);
    if (seen <= offset) resume = i;
    seen += text.length;
  });
  sql("UPDATE novels SET last_part_index = ?, updated_at = datetime('now') WHERE id = ?").run(resume, novelId);
  return parts.length;
});

router.get('/', (req, res) => {
  res.json({
    novels: sql(
      `SELECT ${NOVEL_COLUMNS}, (SELECT COUNT(*) FROM novel_parts p WHERE p.novel_id = novels.id) AS part_count
       FROM novels WHERE user_id = ? ORDER BY updated_at DESC, id DESC`
    ).all(req.user.id),
  });
});

// Create from an uploaded file (multipart "file") or pasted text (JSON { title, text }).
router.post('/', novelUpload.single('file'), async (req, res) => {
  let format = 'paste';
  let filePath = null;
  let fullText = '';
  let title = String(req.body.title || '').trim().slice(0, 200);

  if (req.file) {
    format = path.extname(req.file.originalname).toLowerCase().slice(1);
    filePath = urlFor(req.file.path);
    try {
      fullText = await extractText(req.file.path, format);
    } catch (err) {
      console.error('[novels] extract failed:', err.message);
    }
    if (!fullText.trim()) {
      fs.rm(req.file.path, { force: true }, () => {});
      throw fail(422, 'Dosyadan metin çıkarılamadı (taranmış/korumalı PDF olabilir).');
    }
    // Browsers send the filename as latin1 bytes; decode so Turkish titles survive.
    const original = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    title ||= path.basename(original, path.extname(original)).slice(0, 200);
  } else {
    fullText = String(req.body.text || '');
    if (!fullText.trim()) throw fail(400, 'Dosya veya metin gerekli');
  }
  if (fullText.length > MAX_TEXT_CHARS) throw fail(413, 'Metin çok uzun');

  const info = sql(
    'INSERT INTO novels (user_id, title, source_format, file_path, full_text, part_size) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(req.user.id, title || 'Adsız Roman', format, filePath, fullText.replace(/\r\n?/g, '\n'), clampPartSize(req.body.part_size));
  const part_count = repaginate(info.lastInsertRowid);
  res.status(201).json({ novel: { ...novelOf(info.lastInsertRowid, req.user.id), part_count } });
});

// Metadata + part index only. Part text is fetched on demand (GET /novels/parts/:partId).
router.get('/:id', (req, res) => {
  const novel = novelOf(req.params.id, req.user.id);
  logOncePerDay(req.user.id, 'novel_read', { id: novel.id });
  res.json({ novel, parts: partIndex(novel.id) });
});

router.patch('/:id', (req, res) => {
  const novel = novelOf(req.params.id, req.user.id);
  if (req.body.title !== undefined) {
    const title = String(req.body.title).trim().slice(0, 200);
    if (!title) throw fail(400, 'Başlık boş olamaz');
    sql("UPDATE novels SET title = ?, updated_at = datetime('now') WHERE id = ?").run(title, novel.id);
  }
  if (req.body.last_part_index !== undefined) {
    const index = Number(req.body.last_part_index);
    if (!Number.isInteger(index) || index < 0) throw fail(400, 'Geçersiz bölüm');
    sql("UPDATE novels SET last_part_index = ?, updated_at = datetime('now') WHERE id = ?").run(index, novel.id);
  }
  res.json({ novel: novelOf(novel.id, req.user.id) });
});

// Changing the part size rebuilds the parts (and drops their translation blocks).
router.post('/:id/repaginate', (req, res) => {
  const novel = novelOf(req.params.id, req.user.id);
  sql('UPDATE novels SET part_size = ? WHERE id = ?').run(clampPartSize(req.body.part_size), novel.id);
  repaginate(novel.id);
  res.json({ novel: novelOf(novel.id, req.user.id), parts: partIndex(novel.id) });
});

router.delete('/:id', (req, res) => {
  const novel = novelOf(req.params.id, req.user.id);
  const { file_path } = sql('SELECT file_path FROM novels WHERE id = ?').get(novel.id);
  sql('DELETE FROM novels WHERE id = ?').run(novel.id);
  removeUpload(file_path);
  res.json({ ok: true });
});

// ---- Parts ----
router.get('/parts/:partId', (req, res) => {
  const part = partOf(req.params.partId, req.user.id);
  res.json({ part: { id: part.id, part_index: part.part_index, text: part.text }, blocks: blocksOf(part.id) });
});

// AI clean-up of ONE part (messy PDF extraction). Scoped to the part, so nothing else is touched.
router.post('/parts/:partId/clean', async (req, res) => {
  const part = partOf(req.params.partId, req.user.id);
  const cred = requireAIKey(req.user.id);
  const p = cleanTextPrompt(part.text || '');
  const cleaned = (await callAI({ ...cred, system: p.system, prompt: p.prompt })).trim();
  // Guard against a model that summarized instead of cleaning.
  if (cleaned.length < (part.text || '').length * 0.6) throw fail(502, 'Model metni kısalttı; değişiklik uygulanmadı. Tekrar dene.');
  tx(() => {
    sql('UPDATE novel_parts SET text = ? WHERE id = ?').run(cleaned, part.id);
    sql('DELETE FROM novel_blocks WHERE part_id = ?').run(part.id);
    // Keep full_text consistent so a later repagination does not bring the mess back.
    const all = sql('SELECT text FROM novel_parts WHERE novel_id = ? ORDER BY part_index').all(part.novel_id);
    sql("UPDATE novels SET full_text = ?, updated_at = datetime('now') WHERE id = ?").run(all.map((r) => r.text).join('\n\n'), part.novel_id);
  })();
  res.json({ part: { id: part.id, part_index: part.part_index, text: cleaned }, blocks: [] });
});

// Split a part into sentence blocks (locally, instant) and translate them in batches. SSE progress.
router.post('/parts/:partId/translate', async (req, res) => {
  const part = partOf(req.params.partId, req.user.id);
  const cred = requireAIKey(req.user.id);

  let blocks = blocksOf(part.id);
  if (!blocks.length) {
    tx(() => {
      splitIntoBlocks(part.text).forEach((text, i) => {
        sql('INSERT INTO novel_blocks (part_id, block_index, source_text) VALUES (?, ?, ?)').run(part.id, i, text);
      });
    })();
    blocks = blocksOf(part.id);
  }
  const todo = blocks.filter((b) => b.source_text?.trim() && !b.translated_text?.trim());

  const stream = openSSE(req, res);
  stream.send({ type: 'blocks', blocks });
  let done = 0;
  let failed = 0;
  for (let i = 0; i < todo.length && !stream.closed; i += TRANSLATE_BATCH) {
    const batch = todo.slice(i, i + TRANSLATE_BATCH);
    try {
      const translations = await translateTexts(cred, batch.map((b) => b.source_text), `Passage from the novel "${part.title}"`);
      tx(() => {
        batch.forEach((b, j) => sql('UPDATE novel_blocks SET translated_text = ? WHERE id = ?').run(translations[j], b.id));
      })();
      stream.send({ type: 'translated', items: batch.map((b, j) => ({ id: b.id, translated_text: translations[j] })) });
    } catch (err) {
      failed += batch.length;
      stream.send({ type: 'error', message: err.message });
    }
    done += batch.length;
    stream.send({ type: 'progress', done, total: todo.length });
  }
  if (done > failed) logActivity(req.user.id, 'translation_done');
  stream.send({ type: 'done', blocks: blocksOf(part.id), failed });
  stream.end();
});

router.patch('/blocks/:id', (req, res) => {
  const block = must(
    sql(
      `SELECT b.id FROM novel_blocks b
       JOIN novel_parts p ON p.id = b.part_id
       JOIN novels n ON n.id = p.novel_id
       WHERE b.id = ? AND n.user_id = ?`
    ).get(toId(req.params.id), req.user.id)
  );
  if (typeof req.body.translated_text !== 'string') throw fail(400, 'translated_text gerekli');
  sql('UPDATE novel_blocks SET translated_text = ?, edited = 1 WHERE id = ?').run(req.body.translated_text.slice(0, 5000), block.id);
  res.json({ ok: true });
});

export default router;
