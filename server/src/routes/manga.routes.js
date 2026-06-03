'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('../db/connection');
const config = require('../config');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const { mangaUpload } = require('../middleware/upload');
const { requireAIKey } = require('../services/aiKeys');
const { callAI, parseJsonLoose } = require('../lib/aiClients');
const { MANGA_OCR_PROMPT, blockTranslatePrompt } = require('../lib/promptTemplates');
const { logActivity } = require('../services/statsService');

const router = express.Router();
router.use(authRequired);

function ownSeries(id, userId) {
  return db.prepare('SELECT * FROM manga_series WHERE id = ? AND user_id = ?').get(Number(id), userId);
}
function urlFor(absPath) {
  return '/uploads/' + path.relative(config.uploadsDir, absPath).split(path.sep).join('/');
}
// Recompute save_progress: % of pages that have at least one translated block.
function recomputeProgress(seriesId) {
  const pages = db.prepare('SELECT id FROM manga_pages WHERE series_id = ?').all(seriesId);
  if (!pages.length) {
    db.prepare('UPDATE manga_series SET save_progress = 0 WHERE id = ?').run(seriesId);
    return 0;
  }
  let translated = 0;
  for (const p of pages) {
    const n = db
      .prepare("SELECT COUNT(*) AS n FROM manga_blocks WHERE page_id = ? AND translated_text IS NOT NULL AND translated_text <> ''")
      .get(p.id).n;
    if (n > 0) translated++;
  }
  const pct = Math.round((translated / pages.length) * 100);
  db.prepare("UPDATE manga_series SET save_progress = ?, updated_at = datetime('now') WHERE id = ?").run(pct, seriesId);
  return pct;
}

// ---- Library: list + search ----
router.get(
  '/series',
  asyncH(async (req, res) => {
    const q = (req.query.q || '').trim();
    const rows = q
      ? db.prepare('SELECT * FROM manga_series WHERE user_id = ? AND name LIKE ? ORDER BY updated_at DESC').all(req.user.id, `%${q}%`)
      : db.prepare('SELECT * FROM manga_series WHERE user_id = ? ORDER BY updated_at DESC').all(req.user.id);
    const withMeta = rows.map((s) => ({
      ...s,
      page_count: db.prepare('SELECT COUNT(*) AS n FROM manga_pages WHERE series_id = ?').get(s.id).n,
    }));
    res.json({ series: withMeta });
  })
);

router.post(
  '/series',
  asyncH(async (req, res) => {
    const name = (req.body.name || 'Yeni Seri').trim();
    const info = db.prepare('INSERT INTO manga_series (user_id, name) VALUES (?, ?)').run(req.user.id, name);
    res.json({ series: db.prepare('SELECT * FROM manga_series WHERE id = ?').get(info.lastInsertRowid) });
  })
);

router.get(
  '/series/:id',
  asyncH(async (req, res) => {
    const series = ownSeries(req.params.id, req.user.id);
    if (!series) return res.status(404).json({ error: 'Bulunamadı' });
    const pages = db.prepare('SELECT * FROM manga_pages WHERE series_id = ? ORDER BY page_index').all(series.id);
    res.json({ series, pages });
  })
);

router.patch(
  '/series/:id',
  asyncH(async (req, res) => {
    const series = ownSeries(req.params.id, req.user.id);
    if (!series) return res.status(404).json({ error: 'Bulunamadı' });
    const fields = [];
    const params = [];
    for (const key of ['name', 'split_ratio', 'split_direction', 'last_page_index']) {
      if (req.body[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(req.body[key]);
      }
    }
    if (fields.length) {
      params.push(series.id);
      db.prepare(`UPDATE manga_series SET ${fields.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...params);
    }
    res.json({ series: db.prepare('SELECT * FROM manga_series WHERE id = ?').get(series.id) });
  })
);

router.delete(
  '/series/:id',
  asyncH(async (req, res) => {
    const series = ownSeries(req.params.id, req.user.id);
    if (!series) return res.status(404).json({ error: 'Bulunamadı' });
    db.prepare('DELETE FROM manga_series WHERE id = ?').run(series.id);
    // best-effort cleanup of files
    const dir = path.join(config.mangaDir, String(req.user.id), String(series.id));
    fs.rm(dir, { recursive: true, force: true }, () => {});
    res.json({ ok: true });
  })
);

// ---- Pages: upload images ----
router.post(
  '/series/:id/pages',
  asyncH(async (req, res, next) => {
    if (!ownSeries(req.params.id, req.user.id)) return res.status(404).json({ error: 'Bulunamadı' });
    next();
  }),
  mangaUpload.array('images', 200),
  asyncH(async (req, res) => {
    const seriesId = Number(req.params.id);
    const start = db.prepare('SELECT COALESCE(MAX(page_index), -1) AS m FROM manga_pages WHERE series_id = ?').get(seriesId).m;
    const insert = db.prepare('INSERT INTO manga_pages (series_id, page_index, image_path) VALUES (?, ?, ?)');
    const tx = db.transaction((files) => {
      files.forEach((f, i) => insert.run(seriesId, start + 1 + i, urlFor(f.path)));
    });
    tx(req.files || []);
    if (!db.prepare('SELECT cover_path FROM manga_series WHERE id = ?').get(seriesId).cover_path && req.files[0]) {
      db.prepare('UPDATE manga_series SET cover_path = ? WHERE id = ?').run(urlFor(req.files[0].path), seriesId);
    }
    const pages = db.prepare('SELECT * FROM manga_pages WHERE series_id = ? ORDER BY page_index').all(seriesId);
    res.json({ pages });
  })
);

router.get(
  '/pages/:pageId',
  asyncH(async (req, res) => {
    const blocks = db.prepare('SELECT * FROM manga_blocks WHERE page_id = ? ORDER BY block_index').all(Number(req.params.pageId));
    res.json({ blocks });
  })
);

// ---- OCR: extract bubble text from page image ----
router.post(
  '/pages/:pageId/ocr',
  asyncH(async (req, res) => {
    const page = db
      .prepare('SELECT mp.*, ms.user_id FROM manga_pages mp JOIN manga_series ms ON ms.id = mp.series_id WHERE mp.id = ?')
      .get(Number(req.params.pageId));
    if (!page || page.user_id !== req.user.id) return res.status(404).json({ error: 'Bulunamadı' });
    const cred = requireAIKey(req.user.id, 'gemini'); // vision: prefer gemini, but works if it's the key they have

    const absPath = path.join(config.uploadsDir, page.image_path.replace('/uploads/', ''));
    const base64 = fs.readFileSync(absPath).toString('base64');
    const mime = require('mime-types').lookup(absPath) || 'image/png';

    // Vision call (Gemini format). Only gemini supports this simple path here.
    if (cred.provider !== 'gemini') {
      return res.status(400).json({ error: 'Sayfa OCR için Gemini API anahtarı gerekli (görsel analiz).' });
    }
    const apiKey = cred.apiKey;
    const model = cred.model || 'gemini-2.0-flash';
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: MANGA_OCR_PROMPT }, { inlineData: { mimeType: mime, data: base64 } }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    if (!r.ok) return res.status(502).json({ error: 'OCR başarısız: ' + (await r.text()).slice(0, 200) });
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    const items = parseJsonLoose(text) || [];

    const tx = db.transaction(() => {
      db.prepare('DELETE FROM manga_blocks WHERE page_id = ?').run(page.id);
      const insert = db.prepare('INSERT INTO manga_blocks (page_id, block_index, source_text, translated_text) VALUES (?, ?, ?, ?)');
      items.forEach((it, i) => insert.run(page.id, i, String(it.original || ''), String(it.translated || '')));
      db.prepare('UPDATE manga_pages SET ocr_done = 1 WHERE id = ?').run(page.id);
    });
    tx();
    const blocks = db.prepare('SELECT * FROM manga_blocks WHERE page_id = ? ORDER BY block_index').all(page.id);
    res.json({ blocks });
  })
);

// ---- Translate all blocks on a page (SSE progress) ----
router.get(
  '/pages/:pageId/translate',
  asyncH(async (req, res) => {
    const page = db
      .prepare('SELECT mp.*, ms.user_id, ms.id AS series_id FROM manga_pages mp JOIN manga_series ms ON ms.id = mp.series_id WHERE mp.id = ?')
      .get(Number(req.params.pageId));
    if (!page || page.user_id !== req.user.id) return res.status(404).json({ error: 'Bulunamadı' });
    const cred = requireAIKey(req.user.id);
    const blocks = db
      .prepare("SELECT * FROM manga_blocks WHERE page_id = ? AND source_text <> '' ORDER BY block_index")
      .all(page.id);

    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

    const update = db.prepare("UPDATE manga_blocks SET translated_text = ?, updated_at = datetime('now') WHERE id = ?");
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      try {
        const p = blockTranslatePrompt([b.source_text]);
        const raw = await callAI({ ...cred, system: p.system, prompt: p.prompt, json: true, temperature: 0.5 });
        const arr = parseJsonLoose(raw);
        const tr = Array.isArray(arr) ? arr[0] : raw;
        update.run(String(tr || ''), b.id);
      } catch (e) {
        send({ type: 'error', blockId: b.id, message: e.message });
      }
      send({ type: 'progress', percent: Math.round(((i + 1) / blocks.length) * 100), index: i + 1, total: blocks.length });
    }
    db.prepare('UPDATE manga_pages SET translate_progress = 100 WHERE id = ?').run(page.id);
    recomputeProgress(page.series_id);
    logActivity(req.user.id, 'manga_translated');
    send({ type: 'done', blocks: db.prepare('SELECT * FROM manga_blocks WHERE page_id = ? ORDER BY block_index').all(page.id) });
    res.end();
  })
);

// ---- Tek blok AI çeviri (her kutu için ayrı buton) ----
router.post(
  '/blocks/:id/translate',
  asyncH(async (req, res) => {
    const block = db
      .prepare(
        `SELECT mb.*, ms.user_id, mp.series_id FROM manga_blocks mb
         JOIN manga_pages mp ON mp.id = mb.page_id
         JOIN manga_series ms ON ms.id = mp.series_id WHERE mb.id = ?`
      )
      .get(Number(req.params.id));
    if (!block || block.user_id !== req.user.id) return res.status(404).json({ error: 'Bulunamadı' });
    if (!block.source_text || !block.source_text.trim()) return res.status(400).json({ error: 'Boş metin' });

    const cred = requireAIKey(req.user.id);
    const p = blockTranslatePrompt([block.source_text]);
    const raw = await callAI({ ...cred, system: p.system, prompt: p.prompt, json: true, temperature: 0.5 });
    const arr = parseJsonLoose(raw);
    const translated = String(Array.isArray(arr) ? arr[0] : raw || '').trim();

    db.prepare("UPDATE manga_blocks SET translated_text = ?, updated_at = datetime('now') WHERE id = ?").run(
      translated,
      block.id
    );
    recomputeProgress(block.series_id);
    logActivity(req.user.id, 'translation_done');
    res.json({ translated_text: translated });
  })
);

// ---- TXT dışa aktarma (Orijinal / Çeviri formatı) ----
router.get(
  '/series/:id/export',
  asyncH(async (req, res) => {
    const series = ownSeries(req.params.id, req.user.id);
    if (!series) return res.status(404).json({ error: 'Bulunamadı' });
    const pages = db.prepare('SELECT * FROM manga_pages WHERE series_id = ? ORDER BY page_index').all(series.id);
    let out = '';
    pages.forEach((page, idx) => {
      out += `---- ${idx + 1}. Sayfa ----\n\n`;
      const blocks = db.prepare('SELECT * FROM manga_blocks WHERE page_id = ? ORDER BY block_index').all(page.id);
      blocks.forEach((b) => {
        if (b.source_text && b.source_text.trim()) out += `Orijinal: ${b.source_text}\n`;
        out += `Çeviri: ${b.translated_text || ''}\n\n`;
      });
    });
    res.json({ text: out, filename: `${series.name.replace(/[^\w\-]+/g, '_')}.txt` });
  })
);

// ---- Block CRUD / reorder ----
router.patch(
  '/blocks/:id',
  asyncH(async (req, res) => {
    const fields = [];
    const params = [];
    for (const key of ['source_text', 'translated_text', 'block_index']) {
      if (req.body[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(req.body[key]);
      }
    }
    fields.push('edited = 1');
    if (fields.length) {
      params.push(Number(req.params.id));
      db.prepare(`UPDATE manga_blocks SET ${fields.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...params);
    }
    res.json({ ok: true });
  })
);

router.post(
  '/pages/:pageId/blocks',
  asyncH(async (req, res) => {
    const pageId = Number(req.params.pageId);
    const idx = db.prepare('SELECT COALESCE(MAX(block_index), -1) AS m FROM manga_blocks WHERE page_id = ?').get(pageId).m + 1;
    const info = db
      .prepare('INSERT INTO manga_blocks (page_id, block_index, source_text, translated_text) VALUES (?, ?, ?, ?)')
      .run(pageId, idx, req.body.source_text || '', req.body.translated_text || '');
    res.json({ block: db.prepare('SELECT * FROM manga_blocks WHERE id = ?').get(info.lastInsertRowid) });
  })
);

router.delete(
  '/blocks/:id',
  asyncH(async (req, res) => {
    db.prepare('DELETE FROM manga_blocks WHERE id = ?').run(Number(req.params.id));
    res.json({ ok: true });
  })
);

// ---- Autosave (batched block edits + resume position) ----
router.post(
  '/series/:id/autosave',
  asyncH(async (req, res) => {
    const series = ownSeries(req.params.id, req.user.id);
    if (!series) return res.status(404).json({ error: 'Bulunamadı' });
    const { blocks = [], last_page_index, split_ratio, split_direction } = req.body || {};
    const upd = db.prepare("UPDATE manga_blocks SET source_text = ?, translated_text = ?, block_index = ?, edited = 1, updated_at = datetime('now') WHERE id = ?");
    const tx = db.transaction(() => {
      for (const b of blocks) upd.run(b.source_text || '', b.translated_text || '', b.block_index || 0, b.id);
      const f = [];
      const p = [];
      if (last_page_index !== undefined) { f.push('last_page_index = ?'); p.push(last_page_index); }
      if (split_ratio !== undefined) { f.push('split_ratio = ?'); p.push(split_ratio); }
      if (split_direction !== undefined) { f.push('split_direction = ?'); p.push(split_direction); }
      if (f.length) { p.push(series.id); db.prepare(`UPDATE manga_series SET ${f.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...p); }
    });
    tx();
    const pct = recomputeProgress(series.id);
    res.json({ ok: true, save_progress: pct });
  })
);

module.exports = router;
