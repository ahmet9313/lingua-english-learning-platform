import { Router } from 'express';
import { sql } from '../db/index.js';
import { fail } from '../http/errors.js';
import { callAI, parseJsonLoose } from '../lib/ai.js';
import { wordAnalysisPrompt } from '../lib/prompts.js';
import { dictionaryLookup, quickTranslate } from '../lib/translate.js';
import { requireAIKey } from '../services/aiKeys.js';
import { logActivity } from '../services/stats.js';

const router = Router();

const textFrom = (raw, max) => {
  const text = String(raw || '').trim();
  if (!text) throw fail(400, 'Metin gerekli');
  if (text.length > max) throw fail(413, 'Metin çok uzun');
  return text;
};

router.post('/quick', async (req, res) => {
  const text = textFrom(req.body.text, 500);
  const { translate_pref } = sql('SELECT translate_pref FROM users WHERE id = ?').get(req.user.id);
  res.json(await quickTranslate(text, translate_pref));
});

router.post('/dictionary', async (req, res) => {
  res.json(await dictionaryLookup(textFrom(req.body.word, 80)));
});

// Detailed AI analysis of a word/phrase in its sentence (uses the user's stored key).
router.post('/ai', async (req, res) => {
  const text = textFrom(req.body.text, 500);
  const sentence = String(req.body.sentence || '').slice(0, 1000);
  const cred = requireAIKey(req.user.id);
  const p = wordAnalysisPrompt({ selectedText: text, sentence });
  const raw = await callAI({ ...cred, system: p.system, prompt: p.prompt, json: true });
  const parsed = parseJsonLoose(raw);
  const analysis =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? {
          translation: String(parsed.translation || ''),
          meaning: String(parsed.meaning || ''),
          usage_here: String(parsed.usage_here || ''),
          examples: (Array.isArray(parsed.examples) ? parsed.examples : [])
            .slice(0, 5)
            .map((ex) => ({ en: String(ex?.en || ''), tr: String(ex?.tr || '') })),
        }
      : { translation: '', meaning: String(raw).trim(), usage_here: '', examples: [] };
  logActivity(req.user.id, 'translation_done');
  res.json({ analysis, provider: cred.provider });
});

export default router;
