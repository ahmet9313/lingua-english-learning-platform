import { useQuery } from '@tanstack/react-query';
import { ArrowRight, BookImage, BookOpenText, Clock, Dumbbell, Flame, Languages, PenLine, Sparkles, SquareCheckBig } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ErrorState, Page, Skeleton } from '../components/ui/bits.jsx';
import { ButtonLink } from '../components/ui/Button.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { useMe } from '../lib/auth.js';
import { cn } from '../lib/cn.js';
import { useDocumentTitle } from '../lib/hooks.js';
import { useStore } from '../lib/store.js';
import { ui } from '../lib/ui.js';
import { preload } from './index.js';

const greetingKey = () => {
  const h = new Date().getHours();
  return h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : h < 22 ? 'evening' : 'night';
};

function duration(minutes, t) {
  if (minutes < 60) return t('dashboard.minutes', { n: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? t('dashboard.hoursMinutes', { h, m }) : t('dashboard.hours', { h });
}

function ContinueCard({ to, chunk, icon: Icon, kind, title, meta, progress, cover }) {
  return (
    <Link
      to={to}
      onPointerEnter={() => preload(chunk)}
      className="card group flex min-w-0 items-center gap-3.5 p-3.5 transition-[border-color,box-shadow] hover:border-line-strong hover:shadow-pop"
    >
      {cover ? (
        <img src={cover} alt="" className="h-16 w-12 shrink-0 rounded-lg object-cover" loading="lazy" />
      ) : (
        <span className="grid h-16 w-12 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-text">
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="eyebrow block">{kind}</span>
        <span className="block truncate font-serif text-[1.0625rem] font-semibold leading-snug">{title}</span>
        <span className="mt-0.5 block truncate text-[0.8125rem] text-muted">{meta}</span>
        {progress != null && (
          <span className="mt-2 block h-1 overflow-hidden rounded-full bg-raised">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round(progress * 100)}%` }} />
          </span>
        )}
      </span>
      <ArrowRight className="size-4 shrink-0 text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg" aria-hidden />
    </Link>
  );
}

/** Seven thin bars (study minutes per day) with a detail readout for the hovered / focused day. */
function WeekStrip({ week }) {
  const t = useT();
  const lang = useStore(ui, (s) => s.lang);
  const [active, setActive] = useState(week.length - 1);
  const max = Math.max(10, ...week.map((d) => d.minutes));
  const day = week[active];
  const fmt = (date, opts) => new Date(`${date}T12:00:00`).toLocaleDateString(lang, opts);
  return (
    <div>
      <div className="flex h-28 items-end gap-2" onPointerLeave={() => setActive(week.length - 1)}>
        {week.map((d, i) => (
          <button
            key={d.date}
            type="button"
            aria-label={`${fmt(d.date, { weekday: 'long', day: 'numeric', month: 'long' })}: ${duration(d.minutes, t)}, ${t('dashboard.wordsAdded', { n: d.added })}`}
            aria-pressed={i === active}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            className="group flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end gap-1.5 rounded-lg"
          >
            <span className="flex w-full flex-1 items-end justify-center">
              <span
                className={cn(
                  'w-full max-w-5 rounded-t-[4px] transition-[height,background-color] duration-300',
                  d.minutes ? (i === active ? 'bg-accent' : 'bg-accent/45') : 'bg-line'
                )}
                style={{ height: d.minutes ? `${Math.max(8, (d.minutes / max) * 100)}%` : '3px' }}
              />
            </span>
            <span className={cn('text-[0.6875rem] font-medium uppercase', i === active ? 'text-fg' : 'text-faint')}>{fmt(d.date, { weekday: 'short' })}</span>
            <span className={cn('size-1 rounded-full', d.active ? 'bg-known' : 'bg-transparent')} aria-hidden />
          </button>
        ))}
      </div>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-t border-line pt-3 text-[0.8125rem] text-muted" aria-live="polite">
        <span className="font-semibold text-fg">{fmt(day.date, { weekday: 'long', day: 'numeric', month: 'short' })}</span>
        <span>{duration(day.minutes, t)}</span>
        <span>{t('dashboard.wordsAdded', { n: day.added })}</span>
        <span>{t('dashboard.wordsLearned', { n: day.learned })}</span>
      </p>
    </div>
  );
}

function StatTile({ icon: Icon, label, value }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-raised text-muted">
        <Icon className="size-[1.125rem]" aria-hidden />
      </span>
      <div className="min-w-0">
        <div className="font-serif text-2xl font-semibold leading-none tabular-nums tracking-tight">{value}</div>
        <div className="mt-1 truncate text-xs text-muted">{label}</div>
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </div>
  );
}

export function Component() {
  const t = useT();
  const { data: user } = useMe();
  const query = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get('/stats/dashboard') });
  useDocumentTitle(t('nav.home'));
  const data = query.data;

  const streak = data?.activity.streak ?? 0;
  return (
    <Page
      title={t(`dashboard.greeting.${greetingKey()}`, { name: user.username })}
      subtitle={t('dashboard.subtitle')}
      actions={
        data && (
          <span
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.8125rem] font-semibold',
              streak ? 'border-learn/50 bg-learn-soft text-learn-text' : 'border-line text-muted'
            )}
          >
            <Flame className="size-4" aria-hidden />
            {streak ? t('dashboard.streak', { n: streak }) : t('dashboard.noStreak')}
          </span>
        )
      }
    >
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={query.refetch} />
      ) : (
        <Content data={data} />
      )}
    </Page>
  );
}

function Content({ data }) {
  const t = useT();
  const { words, activity, week, quote } = data;
  const c = data.continue;
  const tracked = words.known + words.learning;
  const knownPct = tracked ? (words.known / tracked) * 100 : 0;
  const hasContinue = c.manga || c.novel || c.story;

  return (
    <div className="flex flex-col gap-5">
      {/* Continue where you left off */}
      <section aria-labelledby="continue-title">
        <h2 id="continue-title" className="eyebrow mb-2.5">
          {hasContinue ? t('dashboard.continue') : t('dashboard.start')}
        </h2>
        {hasContinue ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {c.novel && (
              <ContinueCard
                to={`/novels/${c.novel.id}`}
                chunk="novelReader"
                icon={BookOpenText}
                kind={t('nav.novels')}
                title={c.novel.title}
                meta={t('dashboard.partOf', { n: c.novel.last_part_index + 1, total: c.novel.part_count })}
                progress={c.novel.part_count ? (c.novel.last_part_index + 1) / c.novel.part_count : 0}
              />
            )}
            {c.manga && (
              <ContinueCard
                to={`/manga/${c.manga.id}`}
                chunk="mangaWorkspace"
                icon={BookImage}
                kind={t('nav.manga')}
                title={c.manga.name}
                cover={c.manga.cover_path}
                meta={c.manga.page_count ? t('dashboard.pageOf', { n: c.manga.last_page_index + 1, total: c.manga.page_count }) : t('manga.noPages')}
                progress={c.manga.page_count ? (c.manga.last_page_index + 1) / c.manga.page_count : null}
              />
            )}
            {c.story && (
              <ContinueCard to={`/stories/${c.story.id}`} chunk="stories" icon={PenLine} kind={t('nav.stories')} title={c.story.title} meta={`${c.story.cefr.toUpperCase()} · ${t('dashboard.lastStory')}`} />
            )}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            <ContinueCard to="/stories" chunk="stories" icon={PenLine} kind={t('nav.stories')} title={t('dashboard.startStory')} meta={t('dashboard.startStoryText')} />
            <ContinueCard to="/manga" chunk="mangaLibrary" icon={BookImage} kind={t('nav.manga')} title={t('dashboard.startManga')} meta={t('dashboard.startMangaText')} />
            <ContinueCard to="/novels" chunk="novelLibrary" icon={BookOpenText} kind={t('nav.novels')} title={t('dashboard.startNovel')} meta={t('dashboard.startNovelText')} />
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Vocabulary */}
        <section className="card flex flex-col p-5 sm:p-6" aria-labelledby="vocab-title">
          <h2 id="vocab-title" className="eyebrow">
            {t('dashboard.vocabulary')}
          </h2>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="font-serif text-5xl font-semibold leading-none tabular-nums tracking-tight">{tracked}</span>
            <span className="text-muted">{t('dashboard.wordsTracked')}</span>
          </div>
          <p className="mt-2 text-[0.8125rem] text-muted">{t('dashboard.thisWeek', { added: words.addedThisWeek, learned: words.learnedThisWeek })}</p>

          {/* Two-segment meter: known vs. still learning */}
          <div className="mt-5">
            <div
              className="flex h-2.5 gap-0.5 overflow-hidden rounded-full"
              role="img"
              aria-label={`${t('status.known')}: ${words.known}, ${t('status.learning')}: ${words.learning}`}
            >
              {tracked ? (
                <>
                  {words.known > 0 && <span className="rounded-full bg-known" style={{ width: `${knownPct}%` }} />}
                  {words.learning > 0 && <span className="flex-1 rounded-full bg-learn" />}
                </>
              ) : (
                <span className="flex-1 rounded-full bg-raised" />
              )}
            </div>
            <dl className="mt-3 flex gap-6 text-sm">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-known" aria-hidden />
                <dt className="text-muted">{t('status.known')}</dt>
                <dd className="font-semibold tabular-nums">{words.known}</dd>
              </div>
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-learn" aria-hidden />
                <dt className="text-muted">{t('status.learning')}</dt>
                <dd className="font-semibold tabular-nums">{words.learning}</dd>
              </div>
            </dl>
          </div>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-6">
            <p className="text-sm">
              {words.due > 0 ? (
                <>
                  <span className="font-semibold">{t('dashboard.due', { n: words.due })}</span> <span className="text-muted">{t('dashboard.dueHint')}</span>
                </>
              ) : (
                <span className="text-muted">{words.savedTotal ? t('dashboard.noDue') : t('dashboard.noSaved')}</span>
              )}
            </p>
            {words.savedTotal > 0 && (
              <ButtonLink to="/practice" variant={words.due ? 'primary' : 'secondary'} size="sm" onPointerEnter={() => preload('practice')}>
                <Dumbbell aria-hidden />
                {t('dashboard.practice')}
              </ButtonLink>
            )}
          </div>
        </section>

        {/* This week */}
        <section className="card p-5 sm:p-6" aria-labelledby="week-title">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="week-title" className="eyebrow">
              {t('dashboard.week')}
            </h2>
            <span className="text-[0.8125rem] text-muted">{t('dashboard.weekTotal', { time: duration(activity.studyMinutesThisWeek, t) })}</span>
          </div>
          <div className="mt-4">
            <WeekStrip week={week} />
          </div>
          <table className="sr-only">
            <caption>{t('dashboard.week')}</caption>
            <thead>
              <tr>
                <th>{t('dashboard.day')}</th>
                <th>{t('dashboard.studyTime')}</th>
                <th>{t('dashboard.added')}</th>
                <th>{t('dashboard.learned')}</th>
              </tr>
            </thead>
            <tbody>
              {week.map((d) => (
                <tr key={d.date}>
                  <td>{d.date}</td>
                  <td>{d.minutes}</td>
                  <td>{d.added}</td>
                  <td>{d.learned}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* Totals */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label={t('dashboard.totals')}>
        <StatTile icon={Clock} label={t('dashboard.studyTime')} value={duration(activity.studyMinutes, t)} />
        <StatTile icon={Sparkles} label={t('dashboard.stories')} value={activity.storiesGenerated} />
        <StatTile icon={BookImage} label={t('dashboard.mangaPages')} value={activity.mangaPagesTranslated} />
        <StatTile icon={Languages} label={t('dashboard.translations')} value={activity.translationsDone} />
        <StatTile icon={SquareCheckBig} label={t('dashboard.answers')} value={activity.practiceAnswers} />
      </section>

      {quote?.text && (
        <figure className="mx-auto max-w-2xl px-4 py-6 text-center">
          <blockquote className="font-serif text-xl italic leading-relaxed text-muted" lang="en">
            “{quote.text}”
          </blockquote>
          {quote.author && <figcaption className="mt-2 text-[0.8125rem] font-medium text-faint">— {quote.author}</figcaption>}
        </figure>
      )}
    </div>
  );
}
