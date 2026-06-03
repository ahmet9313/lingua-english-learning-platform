import { useState, useEffect, useCallback, useRef } from 'react';

// Resizable split pane. direction: left|right|top|bottom (where the FIRST pane sits).
// Returns ratio (0-100) for the first pane + a splitter startDrag handler.
// onCommit(ratio) fires once on pointer release (good for autosave).
export function useSplitPane({ initialRatio = 50, direction = 'left', onCommit } = {}) {
  const [ratio, setRatio] = useState(initialRatio);
  const [dragging, setDragging] = useState(false);
  const ratioRef = useRef(initialRatio);
  const dirRef = useRef(direction);
  dirRef.current = direction;

  useEffect(() => {
    setRatio(initialRatio);
    ratioRef.current = initialRatio;
  }, [initialRatio]);

  useEffect(() => {
    if (!dragging) return;

    const move = (e) => {
      if (e.cancelable) e.preventDefault();
      const x = e.touches ? e.touches[0].clientX : e.clientX;
      const y = e.touches ? e.touches[0].clientY : e.clientY;
      const d = dirRef.current;
      let r;
      if (d === 'left') r = (x / window.innerWidth) * 100;
      else if (d === 'right') r = ((window.innerWidth - x) / window.innerWidth) * 100;
      else if (d === 'top') r = (y / window.innerHeight) * 100;
      else r = ((window.innerHeight - y) / window.innerHeight) * 100;
      r = Math.max(15, Math.min(r, 85));
      ratioRef.current = r;
      setRatio(r);
    };

    const up = () => {
      setDragging(false);
      document.body.style.userSelect = 'auto';
      if (onCommit) onCommit(Math.round(ratioRef.current));
    };

    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', move, { passive: false });
    window.addEventListener('mouseup', up);
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', up);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
      document.body.style.userSelect = 'auto';
    };
  }, [dragging, onCommit]);

  const startDrag = useCallback((e) => {
    if (e.cancelable) e.preventDefault();
    setDragging(true);
  }, []);

  return { ratio, setRatio, dragging, startDrag };
}
