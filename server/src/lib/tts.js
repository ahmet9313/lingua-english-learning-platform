// Edge neural TTS (msedge-tts, pure Node). Short phrases are cached on disk, so repeating
// a word is instant and costs no network round-trip. The client falls back to Web Speech.
import fs from 'node:fs/promises';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { config } from '../config.js';
import { sha1 } from './crypto.js';

export const VOICES = [
  { id: 'en-US-AriaNeural', label: 'Aria (US, female)' },
  { id: 'en-US-GuyNeural', label: 'Guy (US, male)' },
  { id: 'en-US-JennyNeural', label: 'Jenny (US, female)' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia (UK, female)' },
  { id: 'en-GB-RyanNeural', label: 'Ryan (UK, male)' },
  { id: 'en-AU-NatashaNeural', label: 'Natasha (AU, female)' },
  { id: 'tr-TR-EmelNeural', label: 'Emel (TR, female)' },
  { id: 'tr-TR-AhmetNeural', label: 'Ahmet (TR, male)' },
];
export const DEFAULT_VOICE = VOICES[0].id;
const VOICE_IDS = new Set(VOICES.map((v) => v.id));
export const isVoice = (id) => VOICE_IDS.has(id);

export const MAX_TTS_CHARS = 4000;
const CACHE_MAX_CHARS = 400;
const SYNTH_TIMEOUT_MS = 20_000;

async function synthesize(text, voice) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks = [];
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('TTS timeout')), SYNTH_TIMEOUT_MS);
      audioStream.on('data', (c) => chunks.push(c));
      audioStream.on('end', () => (clearTimeout(timer), resolve()));
      audioStream.on('close', () => (clearTimeout(timer), resolve()));
      audioStream.on('error', (e) => (clearTimeout(timer), reject(e)));
    });
    const audio = Buffer.concat(chunks);
    if (!audio.length) throw new Error('TTS returned no audio');
    return audio;
  } finally {
    try {
      tts.close();
    } catch {
      /* already closed */
    }
  }
}

/** → mp3 Buffer */
export async function speak(rawText, voice = DEFAULT_VOICE) {
  const text = String(rawText).trim().slice(0, MAX_TTS_CHARS);
  if (text.length > CACHE_MAX_CHARS) return synthesize(text, voice);
  const file = path.join(config.ttsCacheDir, `${sha1(`${voice}\n${text}`)}.mp3`);
  try {
    return await fs.readFile(file);
  } catch {
    const audio = await synthesize(text, voice);
    fs.writeFile(file, audio).catch(() => {});
    return audio;
  }
}
