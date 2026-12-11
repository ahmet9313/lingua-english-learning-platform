import { Router } from 'express';
import { sql } from '../db/index.js';
import { fail, must, toId } from '../http/errors.js';
import { callAI } from '../lib/ai.js';
import { CEFR_LEVELS, PERSONALITY_IDS, STORY_LENGTHS, evaluatePrompt, storyPrompt } from '../lib/prompts.js';
import { parseJsonLoose } from '../lib/ai.js';
import { requireAIKey } from '../services/aiKeys.js';
import { logActivity } from '../services/stats.js';

const router = Router();

router.get('/', (req, res) => {
  res.json({
    stories: sql(
      'SELECT id, title, cefr, length, created_at FROM stories WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 200'
    ).all(req.user.id),
  });
});

router.get('/:id', (req, res) => {
  res.json({ story: must(sql('SELECT * FROM stories WHERE id = ? AND user_id = ?').get(toId(req.params.id), req.user.id)) });
});

/** The model writes "Title\n\nStory…": split that into a clean title + body. */
function splitStory(text) {
  const lines = text.trim().split('\n');
  const first = (lines[0] || '').replace(/^#+\s*/, '').replace(/[*_]/g, '').replace(/^title:\s*/i, '').trim();
  const rest = lines.slice(1).join('\n').trim();
  if (first && first.length <= 120 && rest) return { title: first, body: rest };
  return { title: 'Untitled', body: text.trim() };
}

router.post('/generate', async (req, res) => {
  const cefr = String(req.body.cefr || 'b1').toLowerCase();
  const length = String(req.body.length || 'short');
  if (!CEFR_LEVELS.includes(cefr) || !STORY_LENGTHS.includes(length)) throw fail(400, 'Geçersiz seviye veya uzunluk');
  const cred = requireAIKey(req.user.id);
  const p = storyPrompt({ cefr, length, seed: Math.floor(Math.random() * 1e9) });
  const text = await callAI({ ...cred, system: p.system, prompt: p.prompt });
  if (!text.trim()) throw fail(502, 'Model boş yanıt döndürdü. Tekrar dene.');
  const { title, body } = splitStory(text);
  const info = sql(
    'INSERT INTO stories (user_id, title, body, cefr, length, topic, provider) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(req.user.id, title, body, cefr, length, p.topic, cred.provider);
  logActivity(req.user.id, 'story_generated');
  res.status(201).json({ story: sql('SELECT * FROM stories WHERE id = ?').get(info.lastInsertRowid) });
});

router.delete('/:id', (req, res) => {
  sql('DELETE FROM stories WHERE id = ? AND user_id = ?').run(toId(req.params.id), req.user.id);
  res.json({ ok: true });
});

// ---- Language assistant: the teacher grades the learner's Turkish translation ----
export const assistantRouter = Router();

assistantRouter.post('/evaluate', async (req, res) => {
  const personality = PERSONALITY_IDS.includes(req.body.personality) ? req.body.personality : 'normal';
  const sourceText = String(req.body.source_text || '').trim().slice(0, 12000);
  const userTranslation = String(req.body.user_translation || '').trim().slice(0, 12000);
  if (!sourceText || !userTranslation) throw fail(400, 'Metin ve çeviri gerekli');
  const cred = requireAIKey(req.user.id);
  const p = evaluatePrompt({ personality, sourceText, userTranslation });
  const raw = await callAI({ ...cred, system: p.system, prompt: p.prompt, json: true });
  const parsed = parseJsonLoose(raw);
  const score = Number.parseInt(parsed?.score, 10);
  const evaluation =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? {
          correct_translation: String(parsed.correct_translation || ''),
          feedback: String(parsed.feedback || ''),
          mistakes: (Array.isArray(parsed.mistakes) ? parsed.mistakes : []).slice(0, 12).map((m) => ({
            student: String(m?.student || ''),
            better: String(m?.better || ''),
            why: String(m?.why || ''),
          })),
          score: Number.isFinite(score) ? Math.max(0, Math.min(100, score)) : null,
        }
      : { correct_translation: '', feedback: String(raw).trim(), mistakes: [], score: null };

  const session = sql('INSERT INTO assistant_sessions (user_id, personality, source_text) VALUES (?, ?, ?)').run(
    req.user.id, personality, sourceText
  );
  sql(
    'INSERT INTO assistant_attempts (session_id, selected_text, user_translation, ai_feedback_json, score) VALUES (?, ?, ?, ?, ?)'
  ).run(session.lastInsertRowid, sourceText, userTranslation, JSON.stringify(evaluation), evaluation.score);
  logActivity(req.user.id, 'translation_done');
  res.json({ evaluation });
});

export default router;
