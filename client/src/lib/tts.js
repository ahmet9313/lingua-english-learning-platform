// Text-to-speech: Edge neural voices via the server, Web Speech as the fallback.
// One utterance plays at a time; recently spoken audio is kept in memory.
import { api } from './api.js';
import { currentUser } from './auth.js';
import { createStore, useStore } from './store.js';

const player = createStore({ activeId: null, loadingId: null });
const cache = new Map(); // "voice|text" → object URL (LRU)
const CACHE_SIZE = 40;
let audio = null;

export function stopSpeaking() {
  audio?.pause();
  audio = null;
  window.speechSynthesis?.cancel();
  player.set({ activeId: null, loadingId: null });
}

function webSpeech(text, voice, id) {
  if (!window.speechSynthesis) return player.set({ activeId: null, loadingId: null });
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = (voice || 'en-US').slice(0, 5);
  const done = () => player.get().activeId === id && player.set({ activeId: null });
  utterance.onend = done;
  utterance.onerror = done;
  player.set({ activeId: id, loadingId: null });
  window.speechSynthesis.speak(utterance);
}

export async function speak(text, id) {
  const clean = String(text || '').trim();
  stopSpeaking();
  if (!clean) return;
  const user = currentUser();
  const voice = user?.tts_voice || 'en-US-AriaNeural';
  if (user?.tts_pref === 'webspeech') return webSpeech(clean, voice, id);

  player.set({ loadingId: id });
  const key = `${voice}|${clean}`;
  try {
    let url = cache.get(key);
    if (url) cache.delete(key);
    else url = URL.createObjectURL(await api.blob('/tts/speak', { text: clean, voice }));
    cache.set(key, url);
    if (cache.size > CACHE_SIZE) {
      const [oldest, oldUrl] = cache.entries().next().value;
      cache.delete(oldest);
      URL.revokeObjectURL(oldUrl);
    }
    if (player.get().loadingId !== id) return; // superseded while loading
    audio = new Audio(url);
    audio.onended = () => player.get().activeId === id && player.set({ activeId: null });
    await audio.play();
    player.set({ activeId: id, loadingId: null });
  } catch {
    if (player.get().loadingId === id) webSpeech(clean, voice, id);
  }
}

export function useSpeech(id) {
  const active = useStore(player, (s) => s.activeId === id);
  const loading = useStore(player, (s) => s.loadingId === id);
  return { active, loading };
}
