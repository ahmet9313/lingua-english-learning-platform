import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, History, PenLine, Scan, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { CefrBadge, ErrorState, Page, Segmented, Skeleton, SpeakButton } from '../components/ui/bits.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { confirm, toast } from '../components/ui/feedback.jsx';
import { WordCanvas } from '../components/words/WordCanvas.jsx';
import { AIKeyHint, StatusLegend, ViewToggle, useWordSheet, useWordView } from '../components/words/WordSheet.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { CEFR_LEVELS, STORY_LENGTHS } from '../lib/cefr.js';
import { cn } from '../lib/cn.js';
import { useDocumentTitle, useMediaQuery } from '../lib/hooks.js';
import { queryClient } from '../lib/queryClient.js';
import { useStore } from '../lib/store.js';
import { setFocusMode, ui } from '../lib/ui.js';

const PERSONALITIES = ['easy', 'normal', 'strict'];
const pref = (key, fallback, allowed) => {
  const value = localStorage.getItem(key);
  return allowed.includes(value) ? value : fallback;
};

function Generator({ compact }) {
  const t = useT();
  const navigate = useNavigate();
  const [cefr, setCefr] = useState(() => pref('lingua_story_cefr', 'b1', CEFR_LEVELS));
  const [length, setLength] = useState(() => pref('lingua_story_length', 'short', STORY_LENGTHS));

  const generate = useMutation({
    mutationFn: () => api.post('/stories/generate', { cefr, length }),
    onSuccess: ({ story }) => {
      localStorage.setItem('lingua_story_cefr', cefr);
      localStorage.setItem('lingua_story_length', length);
      queryClient.setQueryData(['story', String(story.id)], story);
      queryClient.invalidateQueries({ queryKey: ['stories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      navigate(`/stories/${story.id}`);
    },
  });

  return (
    <div className={cn('flex flex-col gap-4', compact ? '' : 'card p-5 sm:p-6')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <div className="label">{t('stories.level')}</div>
          <Segmented className="w-full" label={t('stories.level')} value={cefr} onChange={setCefr} options={CEFR_LEVELS.map((l) => ({ value: l, label: l.toUpperCase() }))} />
        </div>
        <div>
          <div className="label">{t('stories.length')}</div>
          <Segmented
            className="w-full"
            label={t('stories.length')}
            value={length}
            onChange={setLength}
            options={STORY_LENGTHS.map((l) => ({ value: l, label: t(`stories.lengths.${l}`) }))}
          />
        </div>
      </div>
      {generate.isError && <AIKeyHint error={generate.error} />}
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" loading={generate.isPending} onClick={() => generate.mutate()}>
          {!generate.isPending && <Sparkles aria-hidden />}
          {generate.isPending ? t('stories.generating') : t('stories.generate')}
        </Button>
        <p className="text-[0.8125rem] text-muted">{t(`cefr.${cefr}`)}</p>
      </div>
    </div>
  );
}

function HistoryList({ stories, activeId, onNavigate }) {
  const t = useT();
  const navigate = useNavigate();
  const lang = useStore(ui, (s) => s.lang);

  async function remove(story) {
    if (!(await confirm({ title: t('stories.deleteTitle'), message: t('stories.deleteMessage', { title: story.title }), confirmLabel: t('common.delete'), danger: true }))) return;
    try {
      await api.del(`/stories/${story.id}`);
      queryClient.setQueryData(['stories'], (old) => old && { stories: old.stories.filter((s) => s.id !== story.id) });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      if (String(story.id) === activeId) navigate('/stories', { replace: true });
    } catch (err) {
      toast.error(err);
    }
  }

  if (!stories.length) return <p className="px-1 py-3 text-sm text-muted">{t('stories.historyEmpty')}</p>;
  return (
    <ul className="flex flex-col gap-0.5">
      {stories.map((story) => {
        const active = String(story.id) === activeId;
        return (
          <li key={story.id} className={cn('group flex items-center rounded-xl', active ? 'bg-accent-soft' : 'hover:bg-raised')}>
            <Link to={`/stories/${story.id}`} onClick={onNavigate} aria-current={active ? 'page' : undefined} className="min-w-0 flex-1 rounded-xl px-3 py-2">
              <span className={cn('block truncate text-sm font-medium', active && 'text-accent-text')}>{story.title}</span>
              <span className="mt-0.5 flex items-center gap-1.5 text-xs text-faint">
                <CefrBadge level={story.cefr} />
                {new Date(`${story.created_at.replace(' ', 'T')}Z`).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}
              </span>
            </Link>
            <IconButton label={t('common.delete')} size="sm" className="mr-1 opacity-60 hover:text-danger-text group-hover:opacity-100 md:opacity-0 md:focus-visible:opacity-100" onClick={() => remove(story)}>
              <Trash2 />
            </IconButton>
          </li>
        );
      })}
    </ul>
  );
}

function ScoreRing({ score }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const tone = score >= 80 ? 'text-known' : score >= 50 ? 'text-learn' : 'text-danger';
  return (
    <div className="relative grid size-[4.5rem] shrink-0 place-items-center">
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="5" className="stroke-raised" />
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="5" strokeLinecap="round" stroke="currentColor" className={tone} strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} />
      </svg>
      <span className="font-serif text-2xl font-semibold tabular-nums">{score}</span>
    </div>
  );
}

function Evaluation({ evaluation }) {
  const t = useT();
  return (
    <div className="flex animate-rise flex-col gap-5 border-t border-line pt-5" aria-live="polite">
      <div className="flex items-center gap-4">
        {evaluation.score != null && <ScoreRing score={evaluation.score} />}
        <div className="min-w-0">
          <h3 className="eyebrow mb-1">{t('stories.feedback')}</h3>
          {/* AI output is always rendered as plain text — never as HTML. */}
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{evaluation.feedback}</p>
        </div>
      </div>
      {evaluation.mistakes.length > 0 && (
        <section>
          <h3 className="eyebrow mb-2">{t('stories.mistakes')}</h3>
          <ul className="flex flex-col gap-2.5">
            {evaluation.mistakes.map((m, i) => (
              <li key={i} className="rounded-xl border border-line p-3 text-sm">
                <p className="text-danger-text line-through decoration-danger/50">{m.student}</p>
                <p className="mt-0.5 font-medium text-known-text">{m.better}</p>
                {m.why && <p className="mt-1.5 text-[0.8125rem] text-muted">{m.why}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {evaluation.correct_translation && (
        <section>
          <h3 className="eyebrow mb-1.5">{t('stories.modelTranslation')}</h3>
          <p className="whitespace-pre-wrap rounded-xl bg-raised p-4 font-serif text-[1.0313rem] leading-relaxed">{evaluation.correct_translation}</p>
        </section>
      )}
    </div>
  );
}

function TranslationPractice({ story }) {
  const t = useT();
  const [personality, setPersonality] = useState(() => pref('lingua_teacher', 'normal', PERSONALITIES));
  const [draft, setDraft] = useState('');
  const evaluate = useMutation({
    mutationFn: () => api.post('/assistant/evaluate', { personality, source_text: story.body, user_translation: draft }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
  });

  return (
    <section className="card mt-8 flex flex-col gap-4 p-5 sm:p-6" aria-labelledby="practice-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="practice-title" className="font-serif text-xl font-semibold tracking-tight">
            {t('stories.practiceTitle')}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{t('stories.practiceText')}</p>
        </div>
        <Segmented
          size="sm"
          label={t('stories.teacher')}
          value={personality}
          onChange={(value) => {
            setPersonality(value);
            localStorage.setItem('lingua_teacher', value);
          }}
          options={PERSONALITIES.map((p) => ({ value: p, label: t(`stories.teachers.${p}`) }))}
        />
      </div>
      <textarea
        className="field min-h-32 resize-none leading-relaxed"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={t('stories.practicePlaceholder')}
        aria-label={t('stories.practiceTitle')}
        maxLength={12000}
        lang="tr"
      />
      {evaluate.isError && <AIKeyHint error={evaluate.error} />}
      <div>
        <Button loading={evaluate.isPending} disabled={!draft.trim()} onClick={() => evaluate.mutate()}>
          {evaluate.isPending ? t('stories.evaluating') : t('stories.evaluate')}
        </Button>
      </div>
      {evaluate.data && !evaluate.isPending && <Evaluation evaluation={evaluate.data.evaluation} />}
    </section>
  );
}

function Reader({ id }) {
  const t = useT();
  const view = useWordView();
  const query = useQuery({ queryKey: ['story', id], queryFn: () => api.get(`/stories/${id}`).then((r) => r.story) });
  const [onSelect, sheet] = useWordSheet('story', id);
  const story = query.data;
  useDocumentTitle(story?.title || t('nav.stories'));

  if (query.isPending)
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-72" />
      </div>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;

  return (
    <article>
      <header className="mb-5">
        <div className="flex items-center gap-2 text-[0.8125rem] text-muted">
          <CefrBadge level={story.cefr} />
          <span>{t(`stories.lengths.${story.length}`)}</span>
        </div>
        <h1 className="mt-2 font-serif text-[1.9rem] font-semibold leading-tight tracking-tight md:text-[2.25rem]" lang="en">
          {story.title}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-line py-2">
          <SpeakButton text={`${story.title}. ${story.body}`} size="sm" label={t('stories.listen')} />
          <ViewToggle />
          <StatusLegend className="ml-1 hidden sm:flex" />
          <IconButton label={t('nav.focus')} size="sm" className="ml-auto" onClick={() => setFocusMode(true)}>
            <Scan />
          </IconButton>
        </div>
      </header>
      <div lang="en">
        <WordCanvas text={story.body} mode={view} onSelect={onSelect} />
      </div>
      <p className="mt-4 text-xs text-faint">{t('words.hint')}</p>
      <TranslationPractice key={story.id} story={story} />
      {sheet}
    </article>
  );
}

export function Component() {
  const t = useT();
  const { id } = useParams();
  const wide = useMediaQuery('(min-width: 1024px)');
  const focus = useStore(ui, (s) => s.focus);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const list = useQuery({ queryKey: ['stories'], queryFn: () => api.get('/stories') });
  const stories = list.data?.stories || [];
  useDocumentTitle(t('nav.stories'));
  // Arriving on another story (picked from history or freshly generated) closes the dialogs.
  useEffect(() => {
    setHistoryOpen(false);
    setNewOpen(false);
  }, [id]);

  const history = <HistoryList stories={stories} activeId={id} onNavigate={() => setHistoryOpen(false)} />;

  if (!id)
    return (
      <Page title={t('stories.title')} subtitle={t('stories.subtitle')} width="max-w-3xl">
        <Generator />
        <section className="mt-8">
          <h2 className="eyebrow mb-2 px-1">{t('stories.history')}</h2>
          {list.isPending ? <Skeleton className="h-28" /> : history}
        </section>
      </Page>
    );

  return (
    <div className="mx-auto flex w-full max-w-6xl gap-8 px-4 pb-12 pt-5 sm:px-6 md:pt-7">
      <div className="mx-auto min-w-0 max-w-[44rem] flex-1">
        {!focus && (
          <div className="mb-5 flex items-center justify-between gap-2">
            <Link to="/stories" className="-ml-2 flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-muted hover:text-fg">
              <ArrowLeft className="size-4" aria-hidden />
              {t('stories.title')}
            </Link>
            <div className="flex gap-2">
              {!wide && (
                <Button variant="secondary" size="sm" onClick={() => setHistoryOpen(true)}>
                  <History aria-hidden />
                  {t('stories.history')}
                </Button>
              )}
              <Button variant="soft" size="sm" onClick={() => setNewOpen(true)}>
                <PenLine aria-hidden />
                {t('stories.new')}
              </Button>
            </div>
          </div>
        )}
        <Reader key={id} id={id} />
      </div>

      {wide && !focus && (
        <aside className="sticky top-7 max-h-[calc(100dvh-3.5rem)] w-64 shrink-0 self-start overflow-y-auto" aria-label={t('stories.history')}>
          <h2 className="eyebrow mb-2 px-3">{t('stories.history')}</h2>
          {history}
        </aside>
      )}

      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} title={t('stories.history')}>
        <div className="-mx-2">{history}</div>
      </Dialog>
      <Dialog open={newOpen} onClose={() => setNewOpen(false)} title={t('stories.new')} description={t('stories.subtitle')} width="38rem">
        <Generator compact />
      </Dialog>
    </div>
  );
}
