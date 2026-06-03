import { useState, useRef, useMemo, useCallback, useEffect } from 'react';

// Drag-to-select over tokenized words (mouse + touch). Extracted from the
// original manga/assistant components. onSelect(text, indices) fires on release.
export function useWordSelection(text, onSelect) {
  const [activeIndices, setActiveIndices] = useState([]);
  const drag = useRef({ active: false, start: null, current: null });

  const words = useMemo(() => String(text || '').split(/\s+/).filter(Boolean), [text]);

  const rangeIndices = (a, b) => {
    const s = Math.min(a, b);
    const e = Math.max(a, b);
    const out = [];
    for (let i = s; i <= e; i++) out.push(i);
    return out;
  };

  const updateHighlight = useCallback(() => {
    setActiveIndices(rangeIndices(drag.current.start, drag.current.current));
  }, []);

  const onPointerDown = useCallback(
    (index) => {
      drag.current = { active: true, start: index, current: index };
      updateHighlight();
    },
    [updateHighlight]
  );

  const onPointerEnter = useCallback(
    (index) => {
      if (drag.current.active) {
        drag.current.current = index;
        updateHighlight();
      }
    },
    [updateHighlight]
  );

  const onTouchMove = useCallback(
    (e) => {
      if (!drag.current.active) return;
      const touch = e.touches[0];
      const el = document.elementFromPoint(touch.clientX, touch.clientY);
      if (el && el.dataset && el.dataset.index !== undefined) {
        const index = parseInt(el.dataset.index, 10);
        if (drag.current.current !== index) {
          drag.current.current = index;
          updateHighlight();
        }
      }
    },
    [updateHighlight]
  );

  const finish = useCallback(() => {
    if (!drag.current.active) return;
    drag.current.active = false;
    const indices = rangeIndices(drag.current.start, drag.current.current);
    if (indices.length && onSelect) {
      onSelect(indices.map((i) => words[i]).join(' '), indices);
    }
    // Seçim tetiklendikten sonra mavi vurguyu temizle (modalda kelime zaten görünüyor).
    setActiveIndices([]);
  }, [words, onSelect]);

  useEffect(() => {
    const up = () => finish();
    window.addEventListener('mouseup', up);
    window.addEventListener('touchend', up);
    return () => {
      window.removeEventListener('mouseup', up);
      window.removeEventListener('touchend', up);
    };
  }, [finish]);

  const clear = useCallback(() => setActiveIndices([]), []);

  return { words, activeIndices, onPointerDown, onPointerEnter, onTouchMove, clear };
}
