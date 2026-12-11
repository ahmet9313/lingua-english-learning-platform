// The panel that opens when a word or phrase is selected:
// instant translation → dictionary / AI analysis on demand → save as "learning" or "known".
import { useQuery } from '@tanstack/react-query';
import { BookA, Check, Eraser, GraduationCap, Rows3, Sparkles, WholeWord } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { useT } from '../../i18n/index.js';
import { api } from '../../lib/api.js';
import { updateProfile, useMe } from '../../lib/auth.js';
import { invalidateVocab } from '../../lib/queryClient.js';
import { normalizeLemma } from '../../lib/text.js';
import { setWordStatus, useWordStatusVersion, wordStatus } from '../../lib/wordStatus.js';
import { Segmented, Skeleton, SpeakButton, StatusBadge } from '../ui/bits.jsx';
import { Button } from '../ui/Button.jsx';
import { Dialog } from '../ui/Dialog.jsx';
import { toast } from '../ui/feedback.jsx';

const forever = { staleTime: Infinity, gcTime: 30 * 60_000, retry: false };

/**
 * const [onSelect, sheet] = useWordSheet('story', story.id)
 * <WordCanvas onSelect={onSelect} /> … {sheet}
 */
export function useWordSheet(sourceType, sourceRef) {
  const [state, setState] = useState({ open: false, text: '', sentence: '' });
  const onSelect = useCallback((text, sentence) => setState({ open: true, text, sentence }), []);
  const close = useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const sheet = (
    <Dialog open={state.open} onClose={close} title={state.text} width="34rem">
      <SheetBody key={`${state.text}|${state.sentence}`} text={state.text} sentence={state.sentence} sourceType={sourceType} sourceRef={sourceRef} onClose={close} />
    </Dialog>
  );
  return [onSelect, sheet];
}

function AIKeyHint({ error }) {
  const t = useT();
  // 428 = no API key stored yet
  return (
    <p className="rounded-xl bg-danger-soft px-3.5 py-3 text-sm text-danger-text" role="alert">
      {error.message}{' '}
      {error.status === 428 && (
        <Link to="/profile#ai" className="font-semibold underline">
          {t('ai.openSettings')}
        </Link>
      )}
    </p>
  );
}
export { AIKeyHint };

function Dictionary({ query }) {
  const t = useT();
  if (query.isPending) return <Skeleton className="h-24" />;
  const meanings = query.data?.meanings || [];
  if (query.isError || !meanings.length) return <p className="py-4 text-center text-sm text-muted">{t('sheet.noDictionary')}</p>;
  return (
    <div className="flex flex-col gap-4">
      {query.data.translations?.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {query.data.translations.slice(0, 10).map((tr) => (
            <span key={tr} className="rounded-lg bg-raised px-2 py-0.5 text-[0.8125rem] font-medium">
              {tr}
            </span>
          ))}
        </div>
      )}
      {meanings.slice(0, 4).map((m, i) => (
        <section key={i}>
          <h3 className="eyebrow mb-1.5">{m.pos}</h3>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm marker:text-faint">
            {m.definitions.slice(0, 3).map((d, j) => (
              <li key={j}>
                {d.definition}
                {d.example && <p className="mt-0.5 font-serif text-[0.9375rem] italic text-muted">“{d.example}”</p>}
              </li>
            ))}
          </ol>
          {m.synonyms?.length > 0 && (
            <p className="mt-2 text-[0.8125rem] text-muted">
              <span className="font-semibold">{t('sheet.synonyms')}:</span> {m.synonyms.slice(0, 6).join(', ')}
            </p>
          )}
        </section>
      ))}
    </div>
  );
}

export function AnalysisView({ analysis }) {
  const t = useT();
  if (!analysis) return null;
  const rows = [
    ['sheet.meaning', analysis.meaning],
    ['sheet.usageHere', analysis.usage_here],
  ].filter(([, value]) => value);
  return (
    <div className="flex flex-col gap-3.5 text-sm">
      {analysis.translation && <p className="text-base font-semibold">{analysis.translation}</p>}
      {rows.map(([key, value]) => (
        <section key={key}>
          <h3 className="eyebrow mb-1">{t(key)}</h3>
          <p className="whitespace-pre-wrap leading-relaxed">{value}</p>
        </section>
      ))}
      {analysis.examples?.length > 0 && (
        <section>
          <h3 className="eyebrow mb-1.5">{t('sheet.examples')}</h3>
          <ul className="flex flex-col gap-2">
            {analysis.examples.map((ex, i) => (
              <li key={i} className="border-l-2 border-line-strong pl-3">
                <p className="font-serif text-[0.9688rem]">{ex.en}</p>
                {ex.tr && <p className="text-[0.8125rem] text-muted">{ex.tr}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function SheetBody({ text, sentence, sourceType, sourceRef, onClose }) {
  const t = useT();
  const lemma = normalizeLemma(text);
  const isWord = !/\s/.test(text.trim());
  const hasContext = sentence && sentence.trim() !== text.trim();
  const [tab, setTab] = useState(isWord ? 'dictionary' : 'ai');
  const [saving, setSaving] = useState(null);
  useWordStatusVersion();
  const status = wordStatus.get(lemma);

  const quick = useQuery({ queryKey: ['quick', text.toLowerCase()], queryFn: () => api.post('/translate/quick', { text }), ...forever });
  const dictionary = useQuery({
    queryKey: ['dictionary', lemma],
    queryFn: () => api.post('/translate/dictionary', { word: lemma }),
    enabled: isWord && tab === 'dictionary',
    ...forever,
  });
  // The AI call spends the user's own API quota, so it only runs when asked for.
  const ai = useQuery({
    queryKey: ['ai-analysis', text, sentence],
    queryFn: () => api.post('/translate/ai', { text, sentence }),
    enabled: false,
    ...forever,
  });

  async function save(next) {
    setSaving(next);
    try {
      await api.post('/vocab/saved', {
        lemma: text,
        status: next,
        quick_translation: quick.data?.translation || ai.data?.analysis?.translation || null,
        dictionary: dictionary.data?.meanings?.length ? dictionary.data : null,
        ai_detail: ai.data?.analysis || null,
        sentence: hasContext ? sentence : null,
        source_type: sourceType,
        source_ref: sourceRef != null ? String(sourceRef) : null,
      });
      wordStatus.setLocal(lemma, next);
      invalidateVocab();
      toast.success(t(next === 'known' ? 'sheet.savedKnown' : 'sheet.savedLearning', { word: text }));
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="-mt-1 flex items-center gap-2">
        <SpeakButton text={text} size="sm" className="-ml-1.5" />
        {dictionary.data?.phonetic && <span className="text-sm text-muted">{dictionary.data.phonetic}</span>}
        <StatusBadge status={status} />
        {status !== 'unseen' && (
          <button
            type="button"
            className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-faint hover:text-fg"
            onClick={() => setWordStatus(lemma, 'unseen').catch(toast.error)}
          >
            <Eraser className="size-3.5" aria-hidden />
            {t('sheet.clearStatus')}
          </button>
        )}
      </div>

      <section aria-live="polite" aria-busy={quick.isPending}>
        {quick.isPending ? (
          <Skeleton className="h-8 w-40" />
        ) : quick.isError ? (
          <p className="text-sm text-muted">{t('sheet.noTranslation')}</p>
        ) : (
          <>
            <p className="font-serif text-2xl font-semibold leading-snug tracking-tight">{quick.data.translation}</p>
            {quick.data.alternatives?.length > 0 && (
              <p className="mt-1 text-sm text-muted">{quick.data.alternatives.slice(0, 5).join(' · ')}</p>
            )}
          </>
        )}
      </section>

      {hasContext && (
        <div className="flex items-start gap-1 rounded-xl bg-raised py-2.5 pl-3.5 pr-1.5">
          <p className="min-w-0 flex-1 font-serif text-[0.9688rem] italic leading-relaxed text-muted">{sentence}</p>
          <SpeakButton text={sentence} size="sm" label={t('sheet.speakSentence')} />
        </div>
      )}

      <div>
        {isWord && (
          <Segmented
            className="mb-3 w-full"
            label={t('sheet.details')}
            value={tab}
            onChange={setTab}
            options={[
              { value: 'dictionary', label: t('sheet.dictionary'), icon: BookA, showLabel: true },
              { value: 'ai', label: t('sheet.ai'), icon: Sparkles, showLabel: true },
            ]}
          />
        )}
        {tab === 'dictionary' && isWord ? (
          <Dictionary query={dictionary} />
        ) : ai.data ? (
          <AnalysisView analysis={ai.data.analysis} />
        ) : (
          <div className="flex flex-col items-start gap-3">
            {ai.isError && <AIKeyHint error={ai.error} />}
            <p className="text-sm text-muted">{t('sheet.aiHint')}</p>
            <Button variant="soft" loading={ai.isFetching} onClick={() => ai.refetch()}>
              {!ai.isFetching && <Sparkles aria-hidden />}
              {t('sheet.aiRun')}
            </Button>
          </div>
        )}
      </div>

      {/* -bottom-5 cancels the scroll area's bottom padding, which sticky offsets are measured inside */}
      <div className="sticky -bottom-5 -mx-5 -mb-5 flex gap-2 border-t border-line bg-surface px-5 py-3 sm:-mx-6 sm:px-6">
        <Button variant="learn" className="flex-1" loading={saving === 'learning'} disabled={!!saving} onClick={() => save('learning')}>
          {saving !== 'learning' && <GraduationCap aria-hidden />}
          {t('sheet.learning')}
        </Button>
        <Button variant="known" className="flex-1" loading={saving === 'known'} disabled={!!saving} onClick={() => save('known')}>
          {saving !== 'known' && <Check aria-hidden />}
          {t('sheet.known')}
        </Button>
      </div>
    </div>
  );
}

/** Bubble ↔ plain text. The choice is a profile preference, shared by every reader. */
export function useWordView() {
  const { data: user } = useMe();
  return user?.word_view === 'bubble' ? 'bubble' : 'text';
}

export function ViewToggle({ size = 'sm' }) {
  const t = useT();
  const view = useWordView();
  return (
    <Segmented
      size={size}
      label={t('words.view')}
      value={view}
      onChange={(word_view) => updateProfile({ word_view }).catch(toast.error)}
      options={[
        { value: 'text', label: t('words.viewText'), icon: Rows3 },
        { value: 'bubble', label: t('words.viewBubble'), icon: WholeWord },
      ]}
    />
  );
}

export function StatusLegend({ className }) {
  const t = useT();
  return (
    <div className={`flex items-center gap-3 text-xs text-muted ${className || ''}`}>
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-learn" aria-hidden />
        {t('status.learning')}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-known" aria-hidden />
        {t('status.known')}
      </span>
    </div>
  );
}
