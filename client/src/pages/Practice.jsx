import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, Dumbbell, Layers, RotateCcw, TextCursorInput, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { EmptyState, ErrorState, Page, Progress, Skeleton, SpeakButton } from '../components/ui/bits.jsx';
import { Button, ButtonLink } from '../components/ui/Button.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { cn } from '../lib/cn.js';
import { useDocumentTitle, useHotkeys } from '../lib/hooks.js';
import { invalidateVocab } from '../lib/queryClient.js';
import { normalizeLemma } from '../lib/text.js';

const Kbd = ({ children }) => <kbd className="hidden rounded border border-current/30 px-1 text-[0.6875rem] font-medium opacity-70 sm:inline">{children}</kbd>;

function report(card, type, correct) {
  api.post('/practice/result', { saved_item_id: card.id, exercise_type: type, correct }).catch(() => {});
}

function Flashcard({ card, onAnswer }) {
  const t = useT();
  const [flipped, setFlipped] = useState(false);
  useHotkeys({
    ' ': () => setFlipped((v) => !v),
    Enter: () => setFlipped((v) => !v),
    1: () => flipped && onAnswer(false),
    ArrowLeft: () => flipped && onAnswer(false),
    2: () => flipped && onAnswer(true),
    ArrowRight: () => flipped && onAnswer(true),
  });
  const face = 'absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-3xl border border-line bg-surface p-6 text-center shadow-pop';
  return (
    <>
      <div className="[perspective:1400px]">
        <div
          role="button"
          tabIndex={0}
          aria-label={flipped ? t('practice.hide') : t('practice.reveal')}
          onClick={() => setFlipped((v) => !v)}
          className={cn('flip relative h-72 w-full cursor-pointer rounded-3xl sm:h-80', flipped && 'is-flipped')}
        >
          <div className={face} aria-hidden={flipped}>
            <span className="eyebrow">{t('practice.front')}</span>
            <span className="font-serif text-4xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-5xl" lang="en">
              {card.lemma}
            </span>
            <span onClick={(e) => e.stopPropagation()}>
              <SpeakButton text={card.lemma} />
            </span>
            <span className="mt-2 text-[0.8125rem] text-faint">
              {t('practice.tapToFlip')} <Kbd>Space</Kbd>
            </span>
          </div>
          <div className={cn(face, 'back')} aria-hidden={!flipped}>
            <span className="eyebrow">{t('practice.back')}</span>
            <span className="font-serif text-3xl font-semibold tracking-tight [overflow-wrap:anywhere]">{card.translation || '—'}</span>
            {card.example?.en && (
              <span className="mt-2 max-w-md">
                <span className="block font-serif text-[1.0625rem] italic text-muted" lang="en">
                  {card.example.en}
                </span>
                {card.example.tr && <span className="mt-0.5 block text-[0.8125rem] text-faint">{card.example.tr}</span>}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3" aria-live="polite">
        {flipped ? (
          <>
            <Button variant="learn" size="lg" onClick={() => onAnswer(false)}>
              <X aria-hidden />
              {t('practice.again')} <Kbd>1</Kbd>
            </Button>
            <Button variant="known" size="lg" onClick={() => onAnswer(true)}>
              <Check aria-hidden />
              {t('practice.gotIt')} <Kbd>2</Kbd>
            </Button>
          </>
        ) : (
          <Button variant="secondary" size="lg" className="col-span-2" onClick={() => setFlipped(true)}>
            {t('practice.reveal')}
          </Button>
        )}
      </div>
    </>
  );
}

function FillBlank({ card, onAnswer }) {
  const t = useT();
  const [value, setValue] = useState('');
  const [result, setResult] = useState(null); // null | true | false
  const input = useRef(null);
  const next = useRef(null);
  useEffect(() => {
    if (result == null) input.current?.focus();
    else next.current?.focus();
  }, [result]);

  const [before, after] = card.prompt.split('_____');
  const check = (e) => {
    e.preventDefault();
    if (!value.trim()) return;
    setResult(normalizeLemma(value) === normalizeLemma(card.lemma));
  };

  return (
    <div className="rounded-3xl border border-line bg-surface p-6 shadow-pop sm:p-8">
      <span className="eyebrow">{t('practice.fillTitle')}</span>
      <p className="mt-3 font-serif text-2xl leading-relaxed" lang="en">
        {before}
        <span
          className={cn(
            'mx-1 inline-block min-w-20 border-b-2 px-1 text-center font-semibold',
            result == null ? 'border-line-strong text-faint' : result ? 'border-known text-known-text' : 'border-danger text-danger-text'
          )}
        >
          {result == null ? value || ' ' : card.lemma}
        </span>
        {after}
      </p>
      {card.translation && (
        <p className="mt-2 text-sm text-muted">
          {t('practice.hint')}: {card.translation}
        </p>
      )}

      {result == null ? (
        <form onSubmit={check} className="mt-6 flex gap-2">
          <input
            ref={input}
            className="field flex-1"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t('practice.typeWord')}
            aria-label={t('practice.typeWord')}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            lang="en"
          />
          <Button type="submit" disabled={!value.trim()}>
            {t('practice.check')}
          </Button>
        </form>
      ) : (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3" aria-live="polite">
          <p className={cn('flex items-center gap-2 font-semibold', result ? 'text-known-text' : 'text-danger-text')}>
            {result ? <Check className="size-5" aria-hidden /> : <X className="size-5" aria-hidden />}
            {result ? t('practice.correct') : t('practice.wrong', { answer: value.trim() })}
          </p>
          <Button ref={next} onClick={() => onAnswer(result)}>
            {t('practice.next')}
            <ArrowRight aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}

function Session({ type, cards, onExit, onRestart }) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState([]); // booleans, one per answered card
  const card = cards[index];

  const answer = (correct) => {
    report(card, type, correct);
    setAnswers((list) => [...list, correct]);
    setIndex((i) => i + 1);
  };
  // Leaving the session (finished or not) refreshes the due counts elsewhere.
  useEffect(() => invalidateVocab, []);

  if (!card) {
    const right = answers.filter(Boolean).length;
    const missed = cards.filter((_, i) => answers[i] === false);
    const pct = Math.round((right / cards.length) * 100);
    return (
      <div className="card animate-rise p-6 text-center sm:p-10">
        <span className="eyebrow">{t('practice.done')}</span>
        <p className="mt-3 font-serif text-6xl font-semibold tabular-nums tracking-tight">
          {right}
          <span className="text-faint">/{cards.length}</span>
        </p>
        <p className="mt-2 text-muted">{t(pct >= 80 ? 'practice.resultGreat' : pct >= 50 ? 'practice.resultGood' : 'practice.resultKeep')}</p>
        {missed.length > 0 && (
          <div className="mx-auto mt-6 max-w-md text-left">
            <h2 className="eyebrow mb-2">{t('practice.review')}</h2>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {missed.map((c) => (
                <li key={c.id} className="flex items-baseline justify-between gap-4 px-3.5 py-2">
                  <span className="font-serif font-semibold" lang="en">
                    {c.lemma}
                  </span>
                  <span className="truncate text-sm text-muted">{c.translation}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" onClick={onExit}>
            {t('practice.finish')}
          </Button>
          <Button onClick={onRestart}>
            <RotateCcw aria-hidden />
            {t('practice.another')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-5 flex items-center gap-4">
        <Progress className="flex-1" value={(index / cards.length) * 100} />
        <span className="text-[0.8125rem] font-medium tabular-nums text-muted">
          {index + 1} / {cards.length}
        </span>
        <Button variant="ghost" size="sm" onClick={onExit}>
          {t('practice.quit')}
        </Button>
      </div>
      {type === 'flashcard' ? <Flashcard key={card.id} card={card} onAnswer={answer} /> : <FillBlank key={card.id} card={card} onAnswer={answer} />}
    </div>
  );
}

function ModeCard({ icon: Icon, title, text, count, disabled, onStart }) {
  const t = useT();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onStart}
      className="card group flex items-start gap-4 p-5 text-left transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-pop disabled:opacity-55 disabled:hover:border-line disabled:hover:shadow-card"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-text">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-lg font-semibold">{title}</span>
        <span className="mt-0.5 block text-sm text-muted">{text}</span>
        <span className="mt-2 block text-xs font-medium text-faint">{disabled ? t('practice.noCards') : t('practice.cards', { n: count })}</span>
      </span>
      <ArrowRight className="mt-1 size-4 shrink-0 text-faint transition-transform group-enabled:group-hover:translate-x-0.5" aria-hidden />
    </button>
  );
}

export function Component() {
  const t = useT();
  const [session, setSession] = useState(null); // { type, cards, run }
  // One deck request serves both modes: fill-in-the-blank uses the cards that have a sentence.
  const deck = useQuery({ queryKey: ['deck'], queryFn: () => api.get('/practice/deck?type=flashcard&limit=40'), staleTime: 0, gcTime: 0 });
  useDocumentTitle(t('nav.practice'));

  const all = deck.data?.cards || [];
  const flash = all.slice(0, 20);
  const fill = all.filter((c) => c.prompt).slice(0, 20);
  const start = (type) => setSession({ type, cards: type === 'flashcard' ? flash : fill, run: Date.now() });

  if (session)
    return (
      <Page title={t(`practice.${session.type}`)} width="max-w-2xl">
        <Session
          key={session.run}
          type={session.type}
          cards={session.cards}
          onExit={() => {
            setSession(null);
            deck.refetch();
          }}
          onRestart={async () => {
            const { data } = await deck.refetch();
            const cards = data?.cards || [];
            setSession({ type: session.type, cards: (session.type === 'flashcard' ? cards : cards.filter((c) => c.prompt)).slice(0, 20), run: Date.now() });
          }}
        />
      </Page>
    );

  return (
    <Page title={t('practice.title')} subtitle={t('practice.subtitle')} width="max-w-3xl">
      {deck.isPending ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-32 rounded-2xl" />
          <Skeleton className="h-32 rounded-2xl" />
        </div>
      ) : deck.isError ? (
        <ErrorState error={deck.error} onRetry={deck.refetch} />
      ) : !all.length ? (
        <div className="card">
          <EmptyState icon={Dumbbell} title={t('practice.emptyTitle')} message={t('practice.emptyText')}>
            <ButtonLink to="/stories">{t('saved.emptyCta')}</ButtonLink>
          </EmptyState>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-muted">{deck.data.dueCount ? t('practice.dueNow', { n: deck.data.dueCount }) : t('practice.nothingDue')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <ModeCard icon={Layers} title={t('practice.flashcard')} text={t('practice.flashcardText')} count={flash.length} onStart={() => start('flashcard')} />
            <ModeCard icon={TextCursorInput} title={t('practice.fillblank')} text={t('practice.fillblankText')} count={fill.length} disabled={!fill.length} onStart={() => start('fillblank')} />
          </div>
          <p className="mt-6 text-[0.8125rem] leading-relaxed text-faint">{t('practice.srsNote')}</p>
        </>
      )}
    </Page>
  );
}
