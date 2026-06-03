'use strict';
// Edge (Microsoft) neural TTS via the pure-Node msedge-tts package.
// Returns an audio Buffer (mp3). The client also has a Web Speech fallback.

let MsEdgeTTS, OUTPUT_FORMAT;
try {
  ({ MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts'));
} catch (e) {
  // package not installed yet — synth() will throw a clear error
}

async function synth(text, voice = 'en-US-AriaNeural') {
  if (!MsEdgeTTS) throw new Error('msedge-tts paketi yüklü değil');
  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
  const { audioStream } = await tts.toStream(text);
  const chunks = [];
  return new Promise((resolve, reject) => {
    audioStream.on('data', (c) => chunks.push(c));
    audioStream.on('end', () => resolve(Buffer.concat(chunks)));
    audioStream.on('error', reject);
  });
}

// A curated list of common English voices (no network call needed).
const VOICES = [
  { id: 'en-US-AriaNeural', label: 'Aria (US, female)' },
  { id: 'en-US-GuyNeural', label: 'Guy (US, male)' },
  { id: 'en-US-JennyNeural', label: 'Jenny (US, female)' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia (UK, female)' },
  { id: 'en-GB-RyanNeural', label: 'Ryan (UK, male)' },
  { id: 'en-AU-NatashaNeural', label: 'Natasha (AU, female)' },
  { id: 'tr-TR-EmelNeural', label: 'Emel (TR, female)' },
  { id: 'tr-TR-AhmetNeural', label: 'Ahmet (TR, male)' },
];

module.exports = { synth, VOICES, available: !!MsEdgeTTS };
