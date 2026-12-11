import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { config } from '../config.js';
import { sql, tx } from '../db/index.js';
import { fail, must, toId } from '../http/errors.js';
import { openSSE } from '../http/sse.js';
import { IMAGE_TYPES, diskPathFor, mangaUpload, removeUpload, urlFor } from '../http/upload.js';
import { callAI, listFrom, parseJsonLoose, translateTexts } from '../lib/ai.js';
import { MANGA_OCR_PROMPT } from '../lib/prompts.js';
import { requireAIKey } from '../services/aiKeys.js';
import { logActivity } from '../services/stats.js';

const router = Router();
const DIRECTIONS = ['left', 'right', 'top', 'bottom'];
const TRANSLATE_BATCH = 12;

// ---- ownership lookups: every id from the client is resolved through the user's series ----
const seriesOf = (id, userId) =>
  must(sql('SELECT * FROM manga_series WHERE id = ? AND user_id = ?').get(toId(id), userId));
const pageOf = (id, userId) =>
  must(
    sql(
      `SELECT p.* FROM manga_pages p JOIN manga_series s ON s.id = p.series_id
       WHERE p.id = ? AND s.user_id = ?`
    ).get(toId(id), userId)
  );
const blockOf = (id, userId) =>
  must(
    sql(
      `SELECT b.*, p.series_id FROM manga_blocks b
       JOIN manga_pages p ON p.id = b.page_id
       JOIN manga_series s ON s.id = p.series_id
       WHERE b.id = ? AND s.user_id = ?`
    ).get(toId(id), userId)
  );

const pagesOf = (seriesId) =>
  sql(
    `SELECT p.id, p.page_index, p.image_path, p.ocr_done,
            (SELECT COUNT(*) FROM manga_blocks b WHERE b.page_id = p.id) AS block_count
     FROM manga_pages p WHERE p.series_id = ? ORDER BY p.page_index`
  ).all(seriesId);
const blocksOf = (pageId) =>
  sql('SELECT id, page_id, block_index, source_text, translated_text FROM manga_blocks WHERE page_id = ? ORDER BY block_index, id').all(pageId);

/** save_progress = % of pages with at least one translated block (single statement). */
function recomputeProgress(seriesId) {
  sql(
    `UPDATE manga_series SET updated_at = datetime('now'), save_progress = COALESCE((
       SELECT ROUND(100.0 * COUNT(DISTINCT CASE WHEN b.translated_text <> '' THEN p.id END) / COUNT(DISTINCT p.id))
       FROM manga_pages p LEFT JOIN manga_blocks b ON b.page_id = p.id
       WHERE p.series_id = manga_series.id), 0)
     WHERE id = ?`
  ).run(seriesId);
  return sql('SELECT save_progress FROM manga_series WHERE id = ?').get(seriesId).save_progress;
}

function seriesPatch(body) {
  const sets = [];
  const params = [];
  if (body.name !== undefined) {
    const name = String(body.name).trim().slice(0, 120);
    if (!name) throw fail(400, 'İsim boş olamaz');
    sets.push('name = ?');
    params.push(name);
  }
  if (body.split_ratio !== undefined) {
    const ratio = Number(body.split_ratio);
    if (!(ratio >= 0.1 && ratio <= 0.9)) throw fail(400, 'Geçersiz oran');
    sets.push('split_ratio = ?');
    params.push(ratio);
  }
  if (body.split_direction !== undefined) {
    if (!DIRECTIONS.includes(body.split_direction)) throw fail(400, 'Geçersiz yön');
    sets.push('split_direction = ?');
    params.push(body.split_direction);
  }
  if (body.last_page_index !== undefined) {
    const index = Number(body.last_page_index);
    if (!Number.isInteger(index) || index < 0) throw fail(400, 'Geçersiz sayfa');
    sets.push('last_page_index = ?');
    params.push(index);
  }
  return { sets, params };
}

// ---- Library ----
router.get('/series', (req, res) => {
  res.json({
    series: sql(
      `SELECT s.id, s.name, s.cover_path, s.save_progress, s.last_page_index, s.updated_at,
              (SELECT COUNT(*) FROM manga_pages p WHERE p.series_id = s.id) AS page_count
       FROM manga_series s WHERE s.user_id = ? ORDER BY s.updated_at DESC, s.id DESC`
    ).all(req.user.id),
  });
});

router.post('/series', (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 120) || 'Yeni Seri';
  const info = sql('INSERT INTO manga_series (user_id, name) VALUES (?, ?)').run(req.user.id, name);
  res.status(201).json({ series: sql('SELECT * FROM manga_series WHERE id = ?').get(info.lastInsertRowid) });
});

router.get('/series/:id', (req, res) => {
  const series = seriesOf(req.params.id, req.user.id);
  res.json({ series, pages: pagesOf(series.id) });
});

router.patch('/series/:id', (req, res) => {
  const series = seriesOf(req.params.id, req.user.id);
  const { sets, params } = seriesPatch(req.body);
  if (sets.length) {
    sql(`UPDATE manga_series SET ${sets.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...params, series.id);
  }
  res.json({ series: sql('SELECT * FROM manga_series WHERE id = ?').get(series.id) });
});

router.delete('/series/:id', (req, res) => {
  const series = seriesOf(req.params.id, req.user.id);
  sql('DELETE FROM manga_series WHERE id = ?').run(series.id);
  fs.rm(path.join(config.mangaDir, String(req.user.id), String(series.id)), { recursive: true, force: true }, () => {});
  res.json({ ok: true });
});

// ---- Pages ----
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

router.post(
  '/series/:id/pages',
  (req, _res, next) => {
    seriesOf(req.params.id, req.user.id); // 404 before anything is written to disk
    next();
  },
  mangaUpload.array('images', 200),
  (req, res) => {
    const series = seriesOf(req.params.id, req.user.id);
    // Natural filename order: page_2 before page_10, whatever order the browser sent them in.
    const files = [...(req.files || [])].sort((a, b) => byName.compare(a.originalname, b.originalname));
    if (!files.length) throw fail(400, 'Görsel yok');
    tx(() => {
      const start = sql('SELECT COALESCE(MAX(page_index), -1) AS m FROM manga_pages WHERE series_id = ?').get(series.id).m;
      files.forEach((file, i) => {
        sql('INSERT INTO manga_pages (series_id, page_index, image_path) VALUES (?, ?, ?)').run(series.id, start + 1 + i, urlFor(file.path));
      });
      if (!series.cover_path) sql('UPDATE manga_series SET cover_path = ? WHERE id = ?').run(urlFor(files[0].path), series.id);
      sql("UPDATE manga_series SET updated_at = datetime('now') WHERE id = ?").run(series.id);
    })();
    recomputeProgress(series.id);
    res.status(201).json({ series: sql('SELECT * FROM manga_series WHERE id = ?').get(series.id), pages: pagesOf(series.id) });
  }
);

router.delete('/pages/:pageId', (req, res) => {
  const page = pageOf(req.params.pageId, req.user.id);
  tx(() => {
    sql('DELETE FROM manga_pages WHERE id = ?').run(page.id);
    // Close the gap in two steps so UNIQUE(series_id, page_index) is never violated mid-update.
    sql('UPDATE manga_pages SET page_index = -page_index WHERE series_id = ? AND page_index > ?').run(page.series_id, page.page_index);
    sql('UPDATE manga_pages SET page_index = -page_index - 1 WHERE series_id = ? AND page_index < 0').run(page.series_id);
    const first = sql('SELECT image_path FROM manga_pages WHERE series_id = ? ORDER BY page_index LIMIT 1').get(page.series_id);
    sql('UPDATE manga_series SET cover_path = ?, last_page_index = MIN(last_page_index, MAX(0, ? - 1)) WHERE id = ?').run(
      first?.image_path ?? null,
      sql('SELECT COUNT(*) AS n FROM manga_pages WHERE series_id = ?').get(page.series_id).n,
      page.series_id
    );
  })();
  removeUpload(page.image_path);
  recomputeProgress(page.series_id);
  res.json({ series: sql('SELECT * FROM manga_series WHERE id = ?').get(page.series_id), pages: pagesOf(page.series_id) });
});

router.get('/pages/:pageId', (req, res) => {
  res.json({ blocks: blocksOf(pageOf(req.params.pageId, req.user.id).id) });
});

// ---- OCR: bubble text from the page image (any provider with vision; Gemini preferred) ----
router.post('/pages/:pageId/ocr', async (req, res) => {
  const page = pageOf(req.params.pageId, req.user.id);
  const cred = requireAIKey(req.user.id, 'gemini');
  const abs = diskPathFor(page.image_path);
  const mime = IMAGE_TYPES[path.extname(abs || '').toLowerCase()];
  if (!abs || !mime) throw fail(415, 'Bu görsel biçimi desteklenmiyor');
  const data = (await fs.promises.readFile(abs)).toString('base64');
  const raw = await callAI({ ...cred, ...MANGA_OCR_PROMPT, image: { mime, data } });
  const items = (listFrom(parseJsonLoose(raw), 'items') || [])
    .map((it) => String(typeof it === 'string' ? it : it?.original ?? it?.text ?? '').trim())
    .filter(Boolean);
  tx(() => {
    sql('DELETE FROM manga_blocks WHERE page_id = ?').run(page.id);
    items.forEach((text, i) => {
      sql("INSERT INTO manga_blocks (page_id, block_index, source_text, translated_text) VALUES (?, ?, ?, '')").run(page.id, i, text);
    });
    sql('UPDATE manga_pages SET ocr_done = 1 WHERE id = ?').run(page.id);
  })();
  recomputeProgress(page.series_id);
  res.json({ blocks: blocksOf(page.id) });
});

// ---- Translate every untranslated block on a page: batched AI calls, SSE progress ----
router.post('/pages/:pageId/translate', async (req, res) => {
  const page = pageOf(req.params.pageId, req.user.id);
  const cred = requireAIKey(req.user.id);
  const force = req.body.force === true;
  const todo = blocksOf(page.id).filter((b) => b.source_text?.trim() && (force || !b.translated_text?.trim()));
  const series = sql('SELECT name FROM manga_series WHERE id = ?').get(page.series_id);

  const stream = openSSE(req, res);
  let done = 0;
  let failed = 0;
  for (let i = 0; i < todo.length && !stream.closed; i += TRANSLATE_BATCH) {
    const batch = todo.slice(i, i + TRANSLATE_BATCH);
    try {
      const translations = await translateTexts(cred, batch.map((b) => b.source_text), `Comic dialogue from "${series.name}"`);
      tx(() => {
        batch.forEach((b, j) => {
          sql("UPDATE manga_blocks SET translated_text = ?, updated_at = datetime('now') WHERE id = ?").run(translations[j], b.id);
        });
      })();
    } catch (err) {
      failed += batch.length;
      stream.send({ type: 'error', message: err.message });
    }
    done += batch.length;
    stream.send({ type: 'progress', done, total: todo.length });
  }
  if (done > failed) {
    sql('UPDATE manga_pages SET translate_progress = 100 WHERE id = ?').run(page.id);
    logActivity(req.user.id, 'manga_translated');
  }
  const progress = recomputeProgress(page.series_id);
  stream.send({ type: 'done', blocks: blocksOf(page.id), save_progress: progress, failed });
  stream.end();
});

// ---- Blocks ----
router.post('/pages/:pageId/blocks', (req, res) => {
  const page = pageOf(req.params.pageId, req.user.id);
  const index = sql('SELECT COALESCE(MAX(block_index), -1) + 1 AS n FROM manga_blocks WHERE page_id = ?').get(page.id).n;
  const info = sql('INSERT INTO manga_blocks (page_id, block_index, source_text, translated_text) VALUES (?, ?, ?, ?)').run(
    page.id, index, String(req.body.source_text || '').slice(0, 5000), String(req.body.translated_text || '').slice(0, 5000)
  );
  res.status(201).json({
    block: sql('SELECT id, page_id, block_index, source_text, translated_text FROM manga_blocks WHERE id = ?').get(info.lastInsertRowid),
  });
});

router.post('/blocks/:id/translate', async (req, res) => {
  const block = blockOf(req.params.id, req.user.id);
  // Translate what the user currently sees, even if autosave has not flushed it yet.
  const source = String(req.body.source_text ?? block.source_text ?? '').trim().slice(0, 5000);
  if (!source) throw fail(400, 'Boş metin');
  const cred = requireAIKey(req.user.id);
  const [translated] = await translateTexts(cred, [source], 'Comic dialogue');
  sql("UPDATE manga_blocks SET source_text = ?, translated_text = ?, updated_at = datetime('now') WHERE id = ?").run(source, translated, block.id);
  logActivity(req.user.id, 'translation_done');
  res.json({ translated_text: translated, save_progress: recomputeProgress(block.series_id) });
});

router.delete('/blocks/:id', (req, res) => {
  const block = blockOf(req.params.id, req.user.id);
  sql('DELETE FROM manga_blocks WHERE id = ?').run(block.id);
  res.json({ ok: true, save_progress: recomputeProgress(block.series_id) });
});

// ---- Autosave: only the blocks that changed + reading position + layout ----
router.post('/series/:id/autosave', (req, res) => {
  const series = seriesOf(req.params.id, req.user.id);
  const blocks = Array.isArray(req.body.blocks) ? req.body.blocks.slice(0, 500) : [];
  const order = Array.isArray(req.body.order) ? req.body.order.slice(0, 500) : [];
  const { sets, params } = seriesPatch(req.body);
  // The sub-select scopes every write to this series: a foreign block id simply matches nothing.
  const owned = 'page_id IN (SELECT id FROM manga_pages WHERE series_id = ?)';
  tx(() => {
    for (const b of blocks) {
      const id = Number(b?.id);
      if (!Number.isInteger(id)) continue;
      if (typeof b.source_text === 'string') {
        sql(`UPDATE manga_blocks SET source_text = ?, edited = 1, updated_at = datetime('now') WHERE id = ? AND ${owned}`).run(b.source_text.slice(0, 5000), id, series.id);
      }
      if (typeof b.translated_text === 'string') {
        sql(`UPDATE manga_blocks SET translated_text = ?, edited = 1, updated_at = datetime('now') WHERE id = ? AND ${owned}`).run(b.translated_text.slice(0, 5000), id, series.id);
      }
    }
    order.forEach((rawId, index) => {
      const id = Number(rawId);
      if (Number.isInteger(id)) sql(`UPDATE manga_blocks SET block_index = ? WHERE id = ? AND ${owned}`).run(index, id, series.id);
    });
    if (sets.length) sql(`UPDATE manga_series SET ${sets.join(', ')} WHERE id = ?`).run(...params, series.id);
  })();
  res.json({ ok: true, save_progress: blocks.length ? recomputeProgress(series.id) : series.save_progress });
});

// ---- Plain-text export (Orijinal / Çeviri) ----
router.get('/series/:id/export', (req, res) => {
  const series = seriesOf(req.params.id, req.user.id);
  const rows = sql(
    `SELECT p.page_index, b.source_text, b.translated_text
     FROM manga_pages p LEFT JOIN manga_blocks b ON b.page_id = p.id
     WHERE p.series_id = ? ORDER BY p.page_index, b.block_index, b.id`
  ).all(series.id);
  let text = '';
  let current = -1;
  for (const row of rows) {
    if (row.page_index !== current) {
      current = row.page_index;
      text += `---- ${current + 1}. Sayfa ----\n\n`;
    }
    if (row.source_text == null && row.translated_text == null) continue;
    if (row.source_text?.trim()) text += `Orijinal: ${row.source_text}\n`;
    text += `Çeviri: ${row.translated_text || ''}\n\n`;
  }
  res.json({ text, filename: `${series.name.replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'manga'}.txt` });
});

export default router;
