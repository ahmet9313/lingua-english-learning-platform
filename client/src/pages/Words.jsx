import { useQuery } from '@tanstack/react-query';
import { Check, GraduationCap, LayoutList, WholeWord } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { EmptyState, ErrorState, Page, SearchInput, Segmented, Skeleton, SpeakButton } from '../components/ui/bits.jsx';
import { toast } from '../components/ui/feedback.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { CEFR_LEVELS } from '../lib/cefr.js';
import { cn } from '../lib/cn.js';
import { useDocumentTitle } from '../lib/hooks.js';
import { queryClient } from '../lib/queryClient.js';
import { setWordStatus } from '../lib/wordStatus.js';

const wordsKey = (level) => ['words', level];

/** Optimistic: the row and the level counters change at once; the server follows. */
function changeStatus(word, status) {
  const bump = (level, key, by) => (key === 'unseen' ? level : { ...level, [key]: level[key] + by });
  // A refetch that started before this click must not paint over it.
  queryClient.cancelQueries({ queryKey: ['words'] });
  queryClient.cancelQueries({ queryKey: ['levels'] });
  queryClient.setQueryData(wordsKey(word.cefr), (old) => old && { ...old, words: old.words.map((w) => (w.id === word.id ? { ...w, status } : w)) });
  queryClient.setQueryData(['levels'], (old) => old && { levels: old.levels.map((l) => (l.cefr === word.cefr ? bump(bump(l, word.status, -1), status, 1) : l)) });
  setWordStatus(word.lemma, status).catch((err) => {
    queryClient.invalidateQueries({ queryKey: ['words'] });
    queryClient.invalidateQueries({ queryKey: ['levels'] });
    toast.error(err);
  });
}

const NEXT = { unseen: 'learning', learning: 'known', known: 'unseen' };

const WordRow = memo(function WordRow({ word }) {
  const t = useT();
  const toggle = (status) => changeStatus(word, word.status === status ? 'unseen' : status);
  const pill = 'grid size-8 place-items-center rounded-lg border transition-colors';
  return (
    <li className="cv-auto flex items-center gap-2 border-b border-line py-1.5 pl-4 pr-2 last:border-0">
      <div className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-4">
        <div className="shrink-0 sm:w-56">
          <span className="font-serif text-[1.0625rem] font-semibold" lang="en">
            {word.lemma}
          </span>
          {word.pos && <span className="ml-2 text-xs italic text-faint">{word.pos}</span>}
        </div>
        <p className="min-w-0 truncate text-sm text-muted">{word.base_meaning_tr || '—'}</p>
      </div>
      <SpeakButton text={word.lemma} size="sm" />
      <button
        type="button"
        aria-pressed={word.status === 'learning'}
        aria-label={t('status.learning')}
        title={t('status.learning')}
        onClick={() => toggle('learning')}
        className={cn(pill, word.status === 'learning' ? 'border-learn/50 bg-learn-soft text-learn-text' : 'border-line text-faint hover:border-line-strong hover:text-fg')}
      >
        <GraduationCap className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        aria-pressed={word.status === 'known'}
        aria-label={t('status.known')}
        title={t('status.known')}
        onClick={() => toggle('known')}
        className={cn(pill, word.status === 'known' ? 'border-known/50 bg-known-soft text-known-text' : 'border-line text-faint hover:border-line-strong hover:text-fg')}
      >
        <Check className="size-4" aria-hidden />
      </button>
    </li>
  );
});

const WordChip = memo(function WordChip({ word }) {
  const t = useT();
  return (
    <li>
      <button
        type="button"
        lang="en"
        title={`${word.base_meaning_tr || ''} — ${t(`status.${word.status}`)}`}
        aria-label={`${word.lemma}: ${t(`status.${word.status}`)}`}
        onClick={() => changeStatus(word, NEXT[word.status])}
        className={cn(
          'rounded-[0.6rem] border px-2.5 py-1 text-[0.9375rem] font-medium transition-colors',
          word.status === 'known'
            ? 'border-known/50 bg-known-soft text-known-text'
            : word.status === 'learning'
              ? 'border-learn/50 bg-learn-soft text-learn-text'
              : 'border-line-strong bg-surface hover:bg-raised'
        )}
      >
        {word.lemma}
      </button>
    </li>
  );
});

export function Component() {
  const t = useT();
  const [level, setLevel] = useState(() => (CEFR_LEVELS.includes(localStorage.getItem('lingua_words_level')) ? localStorage.getItem('lingua_words_level') : 'a1'));
  const [layout, setLayout] = useState(() => (localStorage.getItem('lingua_words_layout') === 'chips' ? 'chips' : 'list'));
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const needle = useDeferredValue(search).trim().toLocaleLowerCase('tr');
  const levels = useQuery({ queryKey: ['levels'], queryFn: () => api.get('/vocab/levels') });
  const query = useQuery({ queryKey: wordsKey(level), queryFn: () => api.get(`/vocab/words?level=${level}`), placeholderData: (prev) => prev });
  useDocumentTitle(t('nav.words'));

  const words = query.data?.words || [];
  const shown = useMemo(
    () =>
      words.filter(
        (w) => (filter === 'all' || w.status === filter) && (!needle || w.lemma.includes(needle) || (w.base_meaning_tr || '').toLocaleLowerCase('tr').includes(needle))
      ),
    [words, filter, needle]
  );
  const summary = levels.data?.levels.find((l) => l.cefr === level);
  const pick = (next) => {
    setLevel(next);
    localStorage.setItem('lingua_words_level', next);
  };

  return (
    <Page title={t('wordlist.title')} subtitle={t('wordlist.subtitle')} width="max-w-4xl">
      {/* Level tabs with progress */}
      <div role="tablist" aria-label={t('wordlist.levels')} className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {CEFR_LEVELS.map((id) => {
          const info = levels.data?.levels.find((l) => l.cefr === id);
          const pct = info?.total ? (info.known / info.total) * 100 : 0;
          const active = id === level;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => pick(id)}
              className={cn(
                'rounded-xl border px-3 pb-2.5 pt-2 text-left transition-colors',
                active ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-line-strong'
              )}
            >
              <span className="flex items-baseline justify-between gap-2">
                <span className={cn('font-serif text-lg font-semibold uppercase', active && 'text-accent-text')}>{id}</span>
                <span className="text-xs tabular-nums text-muted">{info ? `${info.known}/${info.total}` : '…'}</span>
              </span>
              <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-line">
                <span className="block h-full rounded-full bg-known transition-[width] duration-300" style={{ width: `${pct}%` }} />
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder={t('wordlist.search')} className="min-w-44 flex-1" />
        <Segmented
          label={t('saved.filter')}
          value={filter}
          onChange={setFilter}
          options={['all', 'unseen', 'learning', 'known'].map((f) => ({ value: f, label: t(f === 'all' ? 'common.all' : `status.${f}`) }))}
        />
        <Segmented
          label={t('words.view')}
          value={layout}
          onChange={(value) => {
            setLayout(value);
            localStorage.setItem('lingua_words_layout', value);
          }}
          options={[
            { value: 'list', label: t('wordlist.list'), icon: LayoutList },
            { value: 'chips', label: t('words.viewBubble'), icon: WholeWord },
          ]}
        />
      </div>

      {summary && (
        <p className="mb-3 text-[0.8125rem] text-muted">
          {t(`cefr.${level}`)} · {t('wordlist.summary', { total: summary.total, known: summary.known, learning: summary.learning })}
          {layout === 'chips' && ` · ${t('wordlist.chipHint')}`}
        </p>
      )}

      {query.isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={query.refetch} />
      ) : !shown.length ? (
        <EmptyState title={words.length ? t('common.noResults') : t('wordlist.empty')} />
      ) : layout === 'list' ? (
        <ul className={cn('card overflow-hidden transition-opacity', query.isPlaceholderData && 'opacity-60')}>
          {shown.map((w) => (
            <WordRow key={w.id} word={w} />
          ))}
        </ul>
      ) : (
        <ul className={cn('flex flex-wrap gap-2 transition-opacity', query.isPlaceholderData && 'opacity-60')}>
          {shown.map((w) => (
            <WordChip key={w.id} word={w} />
          ))}
        </ul>
      )}
    </Page>
  );
}
