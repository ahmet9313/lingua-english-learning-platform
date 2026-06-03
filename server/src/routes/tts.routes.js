'use strict';
const express = require('express');
const { authRequired } = require('../middleware/auth');
const { asyncH } = require('../middleware/error');
const ttsEdge = require('../lib/ttsEdge');

const router = express.Router();
router.use(authRequired);

router.get('/voices', (req, res) => {
  res.json({ voices: ttsEdge.VOICES, available: ttsEdge.available });
});

router.post(
  '/speak',
  asyncH(async (req, res) => {
    const { text, voice } = req.body || {};
    if (!text) return res.status(400).json({ error: 'text gerekli' });
    try {
      const audio = await ttsEdge.synth(text.slice(0, 4000), voice || 'en-US-AriaNeural');
      res.set('Content-Type', 'audio/mpeg');
      res.send(audio);
    } catch (e) {
      // Signal the client to use its Web Speech fallback
      res.status(503).json({ error: 'edge-tts kullanılamıyor', fallback: 'webspeech' });
    }
  })
);

module.exports = router;
