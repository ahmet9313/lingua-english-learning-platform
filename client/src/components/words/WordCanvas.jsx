import { useState, useEffect, useCallback } from 'react';
import clsx from 'clsx';
import { useWordSelection } from '../../hooks/useWordSelection';
import { STATUS_BUBBLE, STATUS_TEXT, normalizeLemma } from '../../lib/wordStatus';
import { vocabApi } from '../../api/endpoints';

// Reusable drag-to-select word surface. mode: 'bubble' | 'text'. Always supports
// both — text view is preserved everywhere. Colors words by learning status.
// onSelect(text, indices) opens the analysis modal.
export default function WordCanvas({ text, mode = 'bubble', onSelect, statusMap: externalStatusMap }) {
  const [statusMap, setStatusMap] = useState(externalStatusMap || {});

  const handleSelect = useCallback(
    (selectedText, indices) => {
      if (onSelect) onSelect(selectedText, indices);
    },
    [onSelect]
  );

  const { words, activeIndices, onPointerDown, onPointerEnter, onTouchMove } = useWordSelection(text, handleSelect);

  // Load status colors for the words (unless provided by parent)
  useEffect(() => {
    if (externalStatusMap) {
      setStatusMap(externalStatusMap);
      return;
    }
    const lemmas = [...new Set(words.map(normalizeLemma).filter(Boolean))];
    if (!lemmas.length) return;
    let cancelled = false;
    vocabApi
      .statusMap(lemmas)
      .then((r) => !cancelled && setStatusMap(r.statuses || {}))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [text, words, externalStatusMap]);

  const statusOf = (word) => statusMap[normalizeLemma(word)] || 'unseen';

  if (mode === 'text') {
    return (
      <div className="leading-loose select-none touch-none text-base md:text-lg" onTouchMove={onTouchMove}>
        {words.map((word, i) => (
          <span
            key={i}
            data-index={i}
            onMouseDown={() => onPointerDown(i)}
            onMouseEnter={() => onPointerEnter(i)}
            onTouchStart={() => onPointerDown(i)}
            className={clsx(
              'cursor-pointer rounded px-0.5 transition-colors',
              activeIndices.includes(i) ? 'bg-indigo-600 text-white' : STATUS_TEXT[statusOf(word)],
              !activeIndices.includes(i) && 'hover:bg-indigo-100 dark:hover:bg-indigo-900/40'
            )}
          >
            {word}{' '}
          </span>
        ))}
      </div>
    );
  }

  // bubble mode
  return (
    <div className="flex flex-wrap gap-1 select-none touch-none" onTouchMove={onTouchMove}>
      {words.map((word, i) => (
        <span
          key={i}
          data-index={i}
          onMouseDown={() => onPointerDown(i)}
          onMouseEnter={() => onPointerEnter(i)}
          onTouchStart={() => onPointerDown(i)}
          className={clsx(
            'text-sm md:text-base font-medium cursor-pointer rounded-md px-1.5 py-0.5 transition-colors',
            activeIndices.includes(i) ? 'bg-indigo-600 text-white shadow-sm' : STATUS_BUBBLE[statusOf(word)]
          )}
        >
          {word}
        </span>
      ))}
    </div>
  );
}
