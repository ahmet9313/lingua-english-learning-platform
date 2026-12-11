import { useQuery } from '@tanstack/react-query';
import { Bookmark, ChevronDown, Dumbbell, EllipsisVertical, PenLine, Sparkles, Trash2 } from 'lucide-react';
import { memo, useDeferredValue, useMemo, useState } from 'react';
import { EmptyState, ErrorState, Page, SearchInput, Segmented, Skeleton, SpeakButton, Spinner } from '../components/ui/bits.jsx';
import { ButtonLink, IconButton } from '../components/ui/Button.jsx';
import { promptText, toast } from '../components/ui/feedback.jsx';
import { Menu, MenuItem } from '../components/ui/Menu.jsx';
import { AnalysisView } from '../components/words/WordSheet.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { cn } from '../lib/cn.js';
import { useDocumentTitle } from '../lib/hooks.js';
import { invalidateVocab, queryClient } from '../lib/queryClient.js';
import { wordStatus } from '../lib/wordStatus.js';

const KEY = ['saved'];
const patchItem = (id, update) =>
  queryClient.setQueryData(KEY, (old) => old && { items: old.items.map((it) => (it.id === id ? (typeof update === 'function' ? update(it) : update) : it)) });

/** Leitner box as five pips: how well the word has stuck. */
function Mastery({ box }) {
  const t = useT();
  return (
    <span className="flex gap-0.5" role="img" aria-label={t('saved.mastery', { n: box, max: 5 })} title={t('saved.mastery', { n: box, max: 5 })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={cn('h-1.5 w-1.5 rounded-full', n <= box ? 'bg-known' : 'bg-line-strong')} />
      ))}
    </span>
  );
}

const Row = memo(function Row({ item }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const known = item.status === 'known';
  const hasDetails = item.ai_detail || item.sentences.length > 0 || item.dictionary?.meanings?.length > 0;

  async function toggleStatus() {
    const status = known ? 'learning' : 'known';
    patchItem(item.id, { ...item, status });
    wordStatus.setLocal(item.lemma, status);
    try {
      await api.patch(`/vocab/saved/${item.id}`, { status });
      invalidateVocab();
    } catch (err) {
      patchItem(item.id, item);
      wordStatus.setLocal(item.lemma, item.status);
      toast.error(err);
    }
  }
  async function editTranslation() {
    const quick_translation = await promptText({ title: t('saved.editTranslation'), label: item.lemma, initialValue: item.quick_translation || '', maxLength: 500 });
    if (quick_translation == null) return;
    try {
      const res = await api.patch(`/vocab/saved/${item.id}`, { quick_translation });
      patchItem(item.id, res.item);
    } catch (err) {
      toast.error(err);
    }
  }
  async function enrich() {
    setBusy(true);
    try {
      const res = await api.post(`/vocab/saved/${item.id}/ai-edit`);
      patchItem(item.id, res.item);
      toast.success(t('saved.enriched', { word: item.lemma }));
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    const before = queryClient.getQueryData(KEY);
    queryClient.setQueryData(KEY, (old) => old && { items: old.items.filter((it) => it.id !== item.id) });
    try {
      await api.del(`/vocab/saved/${item.id}`);
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast(t('saved.removed', { word: item.lemma }));
    } catch (err) {
      queryClient.setQueryData(KEY, before);
      toast.error(err);
    }
  }

  const head = (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-serif text-[1.125rem] font-semibold leading-snug" lang="en">
            {item.lemma}
          </span>
          <Mastery box={item.box} />
        </div>
        <p className="truncate text-sm text-muted">{item.quick_translation || item.ai_detail?.translation || '—'}</p>
      </div>
    </div>
  );

  return (
    <li className="cv-auto border-b border-line last:border-0">
      <details className="group">
        <summary className={cn('flex list-none items-center gap-1 py-2.5 pl-4 pr-2 [&::-webkit-details-marker]:hidden', hasDetails ? 'cursor-pointer' : 'cursor-default')} onClick={(e) => !hasDetails && e.preventDefault()}>
          {head}
          {hasDetails && <ChevronDown className="size-4 shrink-0 text-faint transition-transform group-open:rotate-180" aria-hidden />}
          <span className="flex items-center" onClick={(e) => e.preventDefault()}>
            <button
              type="button"
              onClick={toggleStatus}
              aria-pressed={known}
              title={t('saved.toggleStatus')}
              className={cn(
                'mx-1 rounded-lg border px-2 py-1 text-xs font-semibold transition-colors',
                known ? 'border-known/40 bg-known-soft text-known-text' : 'border-learn/40 bg-learn-soft text-learn-text'
              )}
            >
              {t(`status.${item.status}`)}
            </button>
            <SpeakButton text={item.lemma} size="sm" />
            <Menu
              trigger={(props) => (
                <IconButton label={t('common.actions')} size="sm" {...props}>
                  {busy ? <Spinner className="" /> : <EllipsisVertical />}
                </IconButton>
              )}
            >
              <MenuItem icon={Sparkles} onClick={enrich} disabled={busy}>
                {item.ai_detail ? t('saved.enrichAgain') : t('saved.enrich')}
              </MenuItem>
              <MenuItem icon={PenLine} onClick={editTranslation}>
                {t('saved.editTranslation')}
              </MenuItem>
              <MenuItem icon={Trash2} danger onClick={remove}>
                {t('common.delete')}
              </MenuItem>
            </Menu>
          </span>
        </summary>
        {hasDetails && (
          <div className="flex flex-col gap-4 px-4 pb-5 pt-1">
            {item.sentences.length > 0 && (
              <section>
                <h3 className="eyebrow mb-1.5">{t('saved.seenIn')}</h3>
                <ul className="flex flex-col gap-1.5">
                  {item.sentences.map((s) => (
                    <li key={s.id} className="flex items-start gap-1 rounded-xl bg-raised py-2 pl-3.5 pr-1.5">
                      <p className="min-w-0 flex-1 font-serif text-[0.9688rem] italic leading-relaxed" lang="en">
                        {s.sentence}
                      </p>
                      <SpeakButton text={s.sentence} size="sm" />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <AnalysisView analysis={item.ai_detail} />
            {!item.ai_detail && item.dictionary?.meanings?.[0]?.definitions?.[0] && (
              <p className="text-sm">
                <span className="eyebrow mr-2">{item.dictionary.meanings[0].pos}</span>
                {item.dictionary.meanings[0].definitions[0].definition}
              </p>
            )}
          </div>
        )}
      </details>
    </li>
  );
});

export function Component() {
  const t = useT();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const query = useQuery({ queryKey: KEY, queryFn: () => api.get('/vocab/saved') });
  const needle = useDeferredValue(search).trim().toLocaleLowerCase('tr');
  useDocumentTitle(t('nav.saved'));

  const all = query.data?.items || [];
  const counts = useMemo(() => ({ all: all.length, learning: all.filter((i) => i.status === 'learning').length, known: all.filter((i) => i.status === 'known').length }), [all]);
  const shown = useMemo(
    () =>
      all.filter(
        (it) =>
          (filter === 'all' || it.status === filter) &&
          (!needle || it.lemma.includes(needle) || (it.quick_translation || '').toLocaleLowerCase('tr').includes(needle))
      ),
    [all, filter, needle]
  );

  return (
    <Page
      title={t('saved.title')}
      subtitle={t('saved.subtitle')}
      width="max-w-3xl"
      actions={
        all.length > 0 && (
          <ButtonLink to="/practice" variant="secondary">
            <Dumbbell aria-hidden />
            {t('nav.practice')}
          </ButtonLink>
        )
      }
    >
      {query.isPending ? (
        <Skeleton className="h-80 rounded-2xl" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={query.refetch} />
      ) : !all.length ? (
        <div className="card">
          <EmptyState icon={Bookmark} title={t('saved.emptyTitle')} message={t('saved.emptyText')}>
            <ButtonLink to="/stories">{t('saved.emptyCta')}</ButtonLink>
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <SearchInput value={search} onChange={setSearch} placeholder={t('saved.search')} className="min-w-48 flex-1" />
            <Segmented
              label={t('saved.filter')}
              value={filter}
              onChange={setFilter}
              options={['all', 'learning', 'known'].map((f) => ({ value: f, label: `${t(f === 'all' ? 'common.all' : `status.${f}`)} ${counts[f]}` }))}
            />
          </div>
          {shown.length ? (
            <ul className="card overflow-hidden">
              {shown.map((item) => (
                <Row key={item.id} item={item} />
              ))}
            </ul>
          ) : (
            <EmptyState title={t('common.noResults')} />
          )}
        </>
      )}
    </Page>
  );
}
