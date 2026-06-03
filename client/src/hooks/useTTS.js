import { useState, useCallback, useRef } from 'react';
import { getToken } from '../api/http';
import { useAuth } from '../context/AuthContext';

// Unified TTS: edge-tts (server) with Web Speech fallback. Pref from user profile.
export function useTTS() {
  const { user } = useAuth();
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef(null);

  const stop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speakWebSpeech = useCallback((text, voice) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = (voice || 'en-US').slice(0, 5);
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  }, []);

  const speak = useCallback(
    async (text) => {
      if (!text || !text.trim()) return;
      stop();
      const voice = user?.tts_voice || 'en-US-AriaNeural';
      const pref = user?.tts_pref || 'edge';

      if (pref === 'webspeech') {
        speakWebSpeech(text, voice);
        return;
      }
      // edge-tts via backend
      try {
        const res = await fetch('/api/tts/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` },
          body: JSON.stringify({ text, voice }),
        });
        if (!res.ok) throw new Error('edge unavailable');
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        setSpeaking(true);
        audio.onended = () => {
          setSpeaking(false);
          URL.revokeObjectURL(url);
        };
        await audio.play();
      } catch (e) {
        // graceful fallback
        speakWebSpeech(text, voice);
      }
    },
    [user, stop, speakWebSpeech]
  );

  return { speak, stop, speaking };
}
