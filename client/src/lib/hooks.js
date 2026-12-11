import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api } from './api.js';

export function useMediaQuery(query) {
  return useSyncExternalStore(
    (fn) => {
      const mq = matchMedia(query);
      mq.addEventListener('change', fn);
      return () => mq.removeEventListener('change', fn);
    },
    () => matchMedia(query).matches
  );
}

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Lingua` : 'Lingua';
  }, [title]);
}

const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/**
 * Global keyboard shortcuts: useHotkeys({ ArrowLeft: fn, ' ': fn, Escape: fn }).
 * Ignored while typing in a field or while a dialog is open (Escape in a field still blurs it).
 */
export function useHotkeys(map, enabled = true) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (isTyping(e.target) || document.querySelector('dialog[open]')) return;
      const handler = ref.current[e.key];
      if (handler) {
        e.preventDefault();
        handler(e);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/** Debounced saver: schedule(payload) coalesces calls; flush() runs now (also on unmount). */
export function useDebouncedSave(save, delay = 800) {
  const saveRef = useRef(save);
  saveRef.current = save;
  const timer = useRef(null);
  const pending = useRef(false);
  const api_ = useRef(null);
  if (!api_.current) {
    const flush = () => {
      clearTimeout(timer.current);
      timer.current = null;
      if (pending.current) {
        pending.current = false;
        saveRef.current();
      }
    };
    api_.current = {
      schedule() {
        pending.current = true;
        clearTimeout(timer.current);
        timer.current = setTimeout(flush, delay);
      },
      flush,
    };
  }
  useEffect(() => {
    const { flush } = api_.current;
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);
  return api_.current;
}

/** Counts minutes the app is actually visible and reports them in small batches. */
export function useStudyTimer(enabled) {
  useEffect(() => {
    if (!enabled) return;
    let minutes = 0;
    const send = () => {
      if (!minutes) return;
      const amount = minutes;
      minutes = 0;
      api.post('/stats/activity', { kind: 'study_time', amount }).catch(() => {});
    };
    const tick = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (++minutes >= 5) send();
    }, 60_000);
    const onHide = () => document.visibilityState === 'hidden' && send();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearInterval(tick);
      document.removeEventListener('visibilitychange', onHide);
      send();
    };
  }, [enabled]);
}

export function useDebouncedValue(value, delay = 200) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
