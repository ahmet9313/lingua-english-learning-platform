'use strict';
const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('../db/connection');
const config = require('../config');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const { novelUpload } = require('../middleware/upload');
const { extractText } = require('../lib/extractText');
const { paginate } = require('../lib/paginate');
const { requireAIKey } = require('../services/aiKeys');
const { callAI, parseJsonLoose } = require('../lib/aiClients');
const { novelSplitPrompt, pdfToFulltextPrompt, blockTranslatePrompt } = require('../lib/promptTemplates');
const { logActivity } = require('../services/statsService');

const router = express.Router();
router.use(authRequired);

function ownNovel(id, userId) {
  return db.prepare('SELECT * FROM novels WHERE id = ? AND user_id = ?').get(Number(id), userId);
}

// Build novel_parts from full_text + part_size
const repaginate = db.transaction((novel) => {
  const parts = paginate(novel.full_text || '', novel.part_size || 3000);
  db.prepare('DELETE FROM novel_parts WHERE novel_id = ?').run(novel.id);
  const insert = db.prepare('INSERT INTO novel_parts (novel_id, part_index, text) VALUES (?, ?, ?)');
  parts.forEach((t, i) => insert.run(novel.id, i, t));
  return parts.length;
});

router.get(
  '/',
  asyncH(async (req, res) => {
    const novels = db
      .prepare('SELECT id, title, source_format, last_part_index, part_size, created_at FROM novels WHERE user_id = ? ORDER BY updated_at DESC')
      .all(req.user.id);
    const withMeta = novels.map((n) => ({
      ...n,
      part_count: db.prepare('SELECT COUNT(*) AS n FROM novel_parts WHERE novel_id = ?').get(n.id).n,
    }));
    res.json({ novels: withMeta });
  })
);

// Create from file upload OR pasted text
router.post(
  '/',
  novelUpload.single('file'),
  asyncH(async (req, res) => {
    let format = req.body.format;
    let filePath = null;
    let fullText = '';
    let title = req.body.title || 'Adsız Roman';

    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase().replace('.', '');
      format = ext;
      filePath = '/uploads/' + path.relative(config.uploadsDir, req.file.path).split(path.sep).join('/');
      try {
        fullText = await extractText(req.file.path, ext);
      } catch (e) {
        fullText = '';
      }
      if (!req.body.title) title = path.basename(req.file.originalname, path.extname(req.file.originalname));
    } else if (req.body.text) {
      format = 'paste';
      fullText = req.body.text;
    } else {
      return res.status(400).json({ error: 'Dosya veya metin gerekli' });
    }

    const partSize = parseInt(req.body.part_size || '3000', 10);
    const info = db
      .prepare('INSERT INTO novels (user_id, title, source_format, file_path, full_text, part_size) VALUES (?, ?, ?, ?, ?, ?)')
      .run(req.user.id, title, format, filePath, fullText, partSize);
    const novel = db.prepare('SELECT * FROM novels WHERE id = ?').get(info.lastInsertRowid);
    if (fullText) repaginate(novel);
    res.json({ novel: { ...novel, part_count: db.prepare('SELECT COUNT(*) AS n FROM novel_parts WHERE novel_id = ?').get(novel.id).n } });
  })
);

router.get(
  '/:id',
  asyncH(async (req, res) => {
    const novel = ownNovel(req.params.id, req.user.id);
    if (!novel) return res.status(404).json({ error: 'Bulunamadı' });
    const parts = db.prepare('SELECT id, part_index, text FROM novel_parts WHERE novel_id = ? ORDER BY part_index').all(novel.id);
    logActivity(req.user.id, 'novel_read');
    res.json({ novel, parts });
  })
);

router.patch(
  '/:id',
  asyncH(async (req, res) => {
    const novel = ownNovel(req.params.id, req.user.id);
    if (!novel) return res.status(404).json({ error: 'Bulunamadı' });
    const fields = [];
    const params = [];
    for (const key of ['title', 'part_size', 'last_part_index']) {
      if (req.body[key] !== undefined) { fields.push(`${key} = ?`); params.push(req.body[key]); }
    }
    if (fields.length) {
      params.push(novel.id);
      db.prepare(`UPDATE novels SET ${fields.join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...params);
    }
    const updated = db.prepare('SELECT * FROM novels WHERE id = ?').get(novel.id);
    if (req.body.part_size !== undefined) repaginate(updated);
    res.json({ novel: updated });
  })
);

router.post(
  '/:id/repaginate',
  asyncH(async (req, res) => {
    const novel = ownNovel(req.params.id, req.user.id);
    if (!novel) return res.status(404).json({ error: 'Bulunamadı' });
    if (req.body.part_size) db.prepare('UPDATE novels SET part_size = ? WHERE id = ?').run(req.body.part_size, novel.id);
    const fresh = db.prepare('SELECT * FROM novels WHERE id = ?').get(novel.id);
    const count = repaginate(fresh);
    res.json({ part_count: count });
  })
);

// AI: clean messy PDF text into readable full text
router.post(
  '/:id/ai-fulltext',
  asyncH(async (req, res) => {
    const novel = ownNovel(req.params.id, req.user.id);
    if (!novel) return res.status(404).json({ error: 'Bulunamadı' });
    const cred = requireAIKey(req.user.id);
    const raw = (novel.full_text || '').slice(0, 12000);
    const p = pdfToFulltextPrompt(raw);
    const cleaned = await callAI({ ...cred, system: p.system, prompt: p.prompt, temperature: 0.2 });
    db.prepare("UPDATE novels SET full_text = ?, updated_at = datetime('now') WHERE id = ?").run(cleaned, novel.id);
    repaginate(db.prepare('SELECT * FROM novels WHERE id = ?').get(novel.id));
    res.json({ ok: true });
  })
);

router.delete(
  '/:id',
  asyncH(async (req, res) => {
    const novel = ownNovel(req.params.id, req.user.id);
    if (!novel) return res.status(404).json({ error: 'Bulunamadı' });
    if (novel.file_path) {
      const abs = path.join(config.uploadsDir, novel.file_path.replace('/uploads/', ''));
      fs.rm(abs, { force: true }, () => {});
    }
    db.prepare('DELETE FROM novels WHERE id = ?').run(novel.id);
    res.json({ ok: true });
  })
);

// Get translation blocks for a part (create from text on first request)
router.get(
  '/parts/:partId/blocks',
  asyncH(async (req, res) => {
    const blocks = db.prepare('SELECT * FROM novel_blocks WHERE part_id = ? ORDER BY block_index').all(Number(req.params.partId));
    res.json({ blocks });
  })
);

// Split a part into blocks + translate (SSE progress)
router.get(
  '/parts/:partId/translate',
  asyncH(async (req, res) => {
    const part = db
      .prepare('SELECT np.*, n.user_id FROM novel_parts np JOIN novels n ON n.id = np.novel_id WHERE np.id = ?')
      .get(Number(req.params.partId));
    if (!part || part.user_id !== req.user.id) return res.status(404).json({ error: 'Bulunamadı' });
    const cred = requireAIKey(req.user.id);

    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

    // 1) split into blocks (AI) if not already
    let blocks = db.prepare('SELECT * FROM novel_blocks WHERE part_id = ? ORDER BY block_index').all(part.id);
    if (!blocks.length) {
      send({ type: 'status', message: 'Metin bloklara ayrılıyor...' });
      const sp = novelSplitPrompt((part.text || '').slice(0, 8000));
      const raw = await callAI({ ...cred, system: sp.system, prompt: sp.prompt, json: true, temperature: 0.2 });
      const arr = parseJsonLoose(raw) || (part.text || '').split(/(?<=[.!?])\s+/);
      const insert = db.prepare('INSERT INTO novel_blocks (part_id, block_index, source_text) VALUES (?, ?, ?)');
      const tx = db.transaction(() => arr.forEach((t, i) => insert.run(part.id, i, String(t))));
      tx();
      blocks = db.prepare('SELECT * FROM novel_blocks WHERE part_id = ? ORDER BY block_index').all(part.id);
    }

    // 2) translate each block
    const update = db.prepare('UPDATE novel_blocks SET translated_text = ? WHERE id = ?');
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.translated_text) { send({ type: 'progress', percent: Math.round(((i + 1) / blocks.length) * 100) }); continue; }
      try {
        const tp = blockTranslatePrompt([b.source_text]);
        const raw = await callAI({ ...cred, system: tp.system, prompt: tp.prompt, json: true, temperature: 0.5 });
        const a = parseJsonLoose(raw);
        update.run(String(Array.isArray(a) ? a[0] : raw || ''), b.id);
      } catch (e) {
        send({ type: 'error', blockId: b.id, message: e.message });
      }
      send({ type: 'progress', percent: Math.round(((i + 1) / blocks.length) * 100), index: i + 1, total: blocks.length });
    }
    logActivity(req.user.id, 'translation_done');
    send({ type: 'done', blocks: db.prepare('SELECT * FROM novel_blocks WHERE part_id = ? ORDER BY block_index').all(part.id) });
    res.end();
  })
);

router.patch(
  '/blocks/:id',
  asyncH(async (req, res) => {
    const fields = [];
    const params = [];
    for (const key of ['source_text', 'translated_text']) {
      if (req.body[key] !== undefined) { fields.push(`${key} = ?`); params.push(req.body[key]); }
    }
    fields.push('edited = 1');
    params.push(Number(req.params.id));
    db.prepare(`UPDATE novel_blocks SET ${fields.join(', ')} WHERE id = ?`).run(...params);
    res.json({ ok: true });
  })
);

module.exports = router;
