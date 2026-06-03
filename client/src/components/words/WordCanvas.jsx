import { useState, useEffect, useMemo } from 'react';
import clsx from 'clsx';
import { useWordSelection } from '../../hooks/useWordSelection';
import { STATUS_BUBBLE, STATUS_TEXT, normalizeLemma } from '../../lib/wordStatus';
import { vocabApi } from '../../api/endpoints';

// Reusable drag-to-select word surface. mode: 'bubble' | 'text'.
// ORİJİNAL METİN GÖRÜNÜMÜ KORUNUR: satır sonları ve paragraflar olduğu gibi
// render edilir; her kelime ayrıca seçilebilir. Renkler öğrenme durumuna göre.
export default function WordCanvas({ text, mode = 'bubble', onSelect, statusMap: externalStatusMap }) {
  const [statusMap, setStatusMap] = useState(externalStatusMap || {});
  const { words, activeIndices, onPointerDown, onPointerEnter, onTouchMove } = useWordSelection(text, onSelect);

  // Status renklerini yükle (parent vermediyse)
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

  // Metni satırlara böl; her satırdaki kelimelere GLOBAL index ver.
  // Bu index sırası useWordSelection'ın `words` dizisiyle birebir aynıdır
  // (ikisi de boşluğa göre bölüp boşları atar) → seçim metni doğru eşleşir.
  const lines = useMemo(() => {
    const out = [];
    let idx = 0;
    for (const raw of String(text || '').split('\n')) {
      const lineWords = raw.split(/\s+/).filter(Boolean);
      out.push(lineWords.map((w) => ({ word: w, index: idx++ })));
    }
    return out;
  }, [text]);

  // Bir kelime kaydedilince/işaretlenince anında rengini güncelle (sayfa yenilemeden).
  useEffect(() => {
    const handler = (e) => {
      const { lemma, status } = e.detail || {};
      if (!lemma) return;
      setStatusMap((prev) => (prev[lemma] === status ? prev : { ...prev, [lemma]: status }));
    };
    window.addEventListener('lingua:wordStatus', handler);
    return () => window.removeEventListener('lingua:wordStatus', handler);
  }, []);

  const statusOf = (word) => statusMap[normalizeLemma(word)] || 'unseen';

  const wordSpan = (item) => {
    const i = item.index;
    const selected = activeIndices.includes(i);
    if (mode === 'text') {
      return (
        <span
          key={i}
          data-index={i}
          onMouseDown={() => onPointerDown(i)}
          onMouseEnter={() => onPointerEnter(i)}
          onTouchStart={() => onPointerDown(i)}
          className={clsx(
            'cursor-pointer rounded px-0.5 transition-colors',
            selected ? 'bg-indigo-600 text-white' : STATUS_TEXT[statusOf(item.word)],
            !selected && 'hover:bg-indigo-100 dark:hover:bg-indigo-900/40'
          )}
        >
          {item.word}{' '}
        </span>
      );
    }
    return (
      <span
        key={i}
        data-index={i}
        onMouseDown={() => onPointerDown(i)}
        onMouseEnter={() => onPointerEnter(i)}
        onTouchStart={() => onPointerDown(i)}
        className={clsx(
          'text-sm md:text-base font-medium cursor-pointer rounded-md px-1.5 py-0.5 transition-colors',
          selected ? 'bg-indigo-600 text-white shadow-sm' : STATUS_BUBBLE[statusOf(item.word)]
        )}
      >
        {item.word}
      </span>
    );
  };

  if (mode === 'text') {
    // Paragraf/satır yapısı korunur. Boş satır → paragraf boşluğu.
    return (
      <div className="select-none touch-none text-base md:text-lg leading-relaxed" onTouchMove={onTouchMove}>
        {lines.map((items, li) =>
          items.length === 0 ? (
            <div key={li} className="h-3" />
          ) : (
            <p key={li} className="mb-2 last:mb-0">
              {items.map(wordSpan)}
            </p>
          )
        )}
      </div>
    );
  }

  // bubble mode — her satır kendi satırında (flex-wrap); boş satır → boşluk
  return (
    <div className="select-none touch-none space-y-1.5" onTouchMove={onTouchMove}>
      {lines.map((items, li) =>
        items.length === 0 ? (
          <div key={li} className="h-2" />
        ) : (
          <div key={li} className="flex flex-wrap gap-1">
            {items.map(wordSpan)}
          </div>
        )
      )}
    </div>
  );
}
