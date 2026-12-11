// The selectable text surface used for stories, manga bubbles and novels.
//
// Performance: one set of listeners on the container (no per-word handlers), and the drag
// highlight is applied straight to the DOM — dragging across words never re-renders React.
//
// Interaction
//   mouse  : click a word, or press-drag across several
//   touch  : tap a word · swipe sideways across words · long-press then drag for multi-line.
//            Vertical swipes still scroll the page (touch-action: pan-y).
//   keys   : focus the text, ←/→ move, Shift+←/→ extend, Enter opens, Esc clears
import { memo, useEffect, useMemo, useRef } from 'react';
import { useT } from '../../i18n/index.js';
import { cn } from '../../lib/cn.js';
import { normalizeLemma, sentenceAround, tokenize } from '../../lib/text.js';
import { useWordStatusVersion, wordStatus } from '../../lib/wordStatus.js';

const LONG_PRESS_MS = 260;
const MOVE_TOLERANCE = 9;

function WordCanvasImpl({ text, mode = 'text', onSelect, className }) {
  const t = useT();
  const root = useRef(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const { words, lines } = useMemo(() => tokenize(text), [text]);
  const lemmas = useMemo(() => words.map(normalizeLemma), [words]);

  useEffect(() => wordStatus.ensure(new Set(lemmas)), [lemmas]);
  useWordStatusVersion(); // repaint when a status changes anywhere

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let spans = [];
    let phase = 'idle'; // idle | pending (touch, undecided) | selecting
    let anchor = -1;
    let head = -1;
    let painted = [-1, -1];
    let cursor = -1;
    let timer = null;
    let startX = 0;
    let startY = 0;
    let handledTouch = false;

    const indexAt = (x, y) => {
      const node = document.elementFromPoint(x, y)?.closest?.('.w');
      return node && el.contains(node) ? Number(node.dataset.i) : -1;
    };
    const paint = (a, b) => {
      const [from, to] = a < 0 ? [-1, -1] : [Math.min(a, b), Math.max(a, b)];
      const [pf, pt] = painted;
      for (let i = Math.max(pf, 0); i <= pt; i++) if (i < from || i > to) spans[i]?.classList.remove('sel');
      for (let i = Math.max(from, 0); i <= to; i++) if (i < pf || i > pt) spans[i]?.classList.add('sel');
      painted = [from, to];
    };
    const setCursor = (i) => {
      spans[cursor]?.classList.remove('cur');
      cursor = i;
      spans[i]?.classList.add('cur');
      spans[i]?.scrollIntoView({ block: 'nearest' });
    };
    const reset = () => {
      clearTimeout(timer);
      phase = 'idle';
      anchor = head = -1;
      paint(-1, -1);
    };
    const commit = () => {
      const from = Math.min(anchor, head);
      const to = Math.max(anchor, head);
      reset();
      if (from < 0) return;
      // "lighthouse." → "lighthouse": punctuation around the selection is not part of it.
      const text = words.slice(from, to + 1).join(' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (text) onSelectRef.current?.(text, sentenceAround(words, from, to));
    };

    const onDown = (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      spans = el.querySelectorAll('.w');
      const i = indexAt(e.clientX, e.clientY);
      if (i < 0) return;
      anchor = head = i;
      startX = e.clientX;
      startY = e.clientY;
      el.setPointerCapture?.(e.pointerId);
      if (e.pointerType === 'touch') {
        phase = 'pending';
        timer = setTimeout(() => {
          phase = 'selecting'; // long-press: selection is armed, scrolling is now blocked
          navigator.vibrate?.(8);
          paint(anchor, head);
        }, LONG_PRESS_MS);
      } else {
        phase = 'selecting';
        paint(i, i);
      }
    };
    const onMove = (e) => {
      if (phase === 'idle') return;
      if (phase === 'pending') {
        const dx = Math.abs(e.clientX - startX);
        const dy = Math.abs(e.clientY - startY);
        if (dx < MOVE_TOLERANCE && dy < MOVE_TOLERANCE) return;
        if (dy > dx) return reset(); // a vertical swipe is a scroll
        clearTimeout(timer);
        phase = 'selecting';
      }
      const i = indexAt(e.clientX, e.clientY);
      if (i >= 0 && i !== head) {
        head = i;
        paint(anchor, head);
      }
    };
    const onUp = (e) => {
      if (phase === 'idle') return;
      clearTimeout(timer);
      handledTouch = e.pointerType === 'touch';
      commit(); // pending + release = tap on a single word
    };
    // The panel opens under the finger: swallow the click the browser would synthesize
    // after this touch, or it could land on a button inside the panel.
    const onTouchEnd = (e) => {
      if (handledTouch && e.cancelable) e.preventDefault();
      handledTouch = false;
    };
    // Once selection is armed, keep the browser from turning the drag into a scroll.
    const onTouchMove = (e) => phase === 'selecting' && e.cancelable && e.preventDefault();

    const onKey = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Enter', ' ', 'Escape'].includes(e.key)) return;
      spans = el.querySelectorAll('.w');
      if (!spans.length) return;
      e.preventDefault();
      if (e.key === 'Escape') {
        reset();
        return setCursor(-1);
      }
      if (e.key === 'Enter' || e.key === ' ') {
        if (cursor < 0) return setCursor(0);
        if (anchor < 0) anchor = head = cursor;
        return commit();
      }
      const next = Math.max(0, Math.min(spans.length - 1, (cursor < 0 ? -1 : cursor) + (e.key === 'ArrowRight' ? 1 : -1)));
      if (e.shiftKey) {
        if (anchor < 0) anchor = Math.max(cursor, 0);
        head = next;
        paint(anchor, head);
      } else if (anchor >= 0) reset();
      setCursor(next);
    };
    const onBlur = () => {
      reset();
      setCursor(-1);
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', reset);
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: false });
    el.addEventListener('keydown', onKey);
    el.addEventListener('blur', onBlur);
    return () => {
      clearTimeout(timer);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', reset);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('blur', onBlur);
    };
  }, [words, mode]);

  const bubble = mode === 'bubble';
  const Line = bubble ? 'div' : 'p';
  return (
    <div
      ref={root}
      tabIndex={0}
      role="group"
      aria-label={t('words.canvasHint')}
      className={cn('wc', bubble ? 'wc-bubble' : 'wc-text', className)}
    >
      {lines.map((line, li) => (
        <Line key={li} className={cn(bubble && 'line', lines.length > 12 && 'cv-auto')}>
          {line.map(({ word, index }) => {
            const status = wordStatus.get(lemmas[index]);
            return (
              <span key={index}>
                <span className="w" data-i={index} data-s={status === 'unseen' ? undefined : status}>
                  {word}
                </span>
                {!bubble && ' '}
              </span>
            );
          })}
        </Line>
      ))}
    </div>
  );
}

export const WordCanvas = memo(WordCanvasImpl);
