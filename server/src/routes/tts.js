import { Router } from 'express';
import { fail } from '../http/errors.js';
import { DEFAULT_VOICE, MAX_TTS_CHARS, VOICES, isVoice, speak } from '../lib/tts.js';

const router = Router();

router.get('/voices', (_req, res) => {
  res.set('Cache-Control', 'private, max-age=3600');
  res.json({ voices: VOICES });
});

router.post('/speak', async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) throw fail(400, 'Metin gerekli');
  const voice = isVoice(req.body.voice) ? req.body.voice : DEFAULT_VOICE;
  try {
    const audio = await speak(text.slice(0, MAX_TTS_CHARS), voice);
    res.type('audio/mpeg').send(audio);
  } catch (err) {
    console.warn('[tts] edge unavailable:', err.message);
    // Tells the client to use its Web Speech fallback.
    res.status(503).json({ error: 'Edge TTS kullanılamıyor', fallback: 'webspeech' });
  }
});

export default router;
