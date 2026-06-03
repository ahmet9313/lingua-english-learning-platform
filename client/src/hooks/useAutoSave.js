import { useEffect, useRef, useCallback } from 'react';

// Debounced auto-save. Call trigger(payload) on changes; saveFn runs after `delay`
// of inactivity, and also on unmount (flush). Keeps the latest payload.
export function useAutoSave(saveFn, delay = 800) {
  const timer = useRef(null);
  const pending = useRef(null);
  const saveRef = useRef(saveFn);
  saveRef.current = saveFn;

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (pending.current != null) {
      const payload = pending.current;
      pending.current = null;
      saveRef.current(payload);
    }
  }, []);

  const trigger = useCallback(
    (payload) => {
      pending.current = payload;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const p = pending.current;
        pending.current = null;
        timer.current = null;
        if (p != null) saveRef.current(p);
      }, delay);
    },
    [delay]
  );

  useEffect(() => () => flush(), [flush]);

  return { trigger, flush };
}
