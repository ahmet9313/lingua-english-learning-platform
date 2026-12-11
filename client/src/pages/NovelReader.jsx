import { useQuery } from '@tanstack/react-query';
import { AArrowDown, AArrowUp, ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Columns2, EllipsisVertical, Languages, Scan, Settings2, WandSparkles } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ErrorState, Progress, Segmented, Skeleton, SpeakButton, Spinner } from '../components/ui/bits.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { confirm, toast } from '../components/ui/feedback.jsx';
import { Menu, MenuItem } from '../components/ui/Menu.jsx';
import { WordCanvas } from '../components/words/WordCanvas.jsx';
import { AIKeyHint, StatusLegend, ViewToggle, useWordSheet, useWordView } from '../components/words/WordSheet.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { cn } from '../lib/cn.js';
import { useDebouncedSave, useDocumentTitle, useHotkeys } from '../lib/hooks.js';
import { queryClient } from '../lib/queryClient.js';
import { useStore } from '../lib/store.js';
import { READER_SIZES, setFocusMode, setReaderSize, ui } from '../lib/ui.js';

const novelKey = (id) => ['novel', String(id)];
const partKey = (id) => ['novel-part', id];
const fetchPart = (id) => api.get(`/novels/parts/${id}`);
const PART_SIZES = [1500, 3000, 5000, 8000, 12000];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/* One sentence pair in translate mode. The translation saves itself shortly after typing stops. */
const Pair = memo(function Pair({ block, view, onSelect, onEdit }) {
  const t = useT();
  const [value, setValue] = useState(block.translated_text || '');
  const [synced, setSynced] = useState(block.translated_text || '');
  const latest = useRef(value);
  const sent = useRef(null);
  latest.current = value;
  // Text arriving from the server (live translation) fills the field — but an echo of what
  // this field just saved must never overwrite what the user has typed since.
  if ((block.translated_text || '') !== synced) {
    setSynced(block.translated_text || '');
    if (block.translated_text !== sent.current) setValue(block.translated_text || '');
  }
  const saver = useDebouncedSave(() => {
    sent.current = latest.current;
    onEdit(block.id, latest.current);
  }, 800);
  return (
    <li className="cv-auto grid gap-x-8 gap-y-1.5 border-b border-line py-4 last:border-0 md:grid-cols-2">
      <div lang="en">
        <WordCanvas text={block.source_text} mode={view} onSelect={onSelect} />
      </div>
      <textarea
        className="w-full resize-none self-start rounded-lg bg-transparent font-serif leading-[1.72] text-muted outline-none placeholder:text-faint focus:text-fg md:-mx-2 md:px-2 md:focus:bg-raised"
        style={{ fontSize: 'calc(var(--reader-size) * 0.94)' }}
        rows={1}
        lang="tr"
        value={value}
        placeholder={t('novels.noTranslationYet')}
        aria-label={t('novels.translationOf', { text: block.source_text.slice(0, 60) })}
        maxLength={5000}
        onChange={(e) => {
          setValue(e.target.value);
          saver.schedule();
        }}
        onBlur={saver.flush}
      />
    </li>
  );
});

function PartView({ novel, part, mode, onModeChange }) {
  const t = useT();
  const view = useWordView();
  const key = partKey(part.id);
  const query = useQuery({ queryKey: key, queryFn: () => fetchPart(part.id), staleTime: Infinity });
  const [onSelect, sheet] = useWordSheet('novel', novel.id);
  const [job, setJob] = useState(null); // { done, total }
  const [error, setError] = useState(null);
  const abort = useRef(null);
  useEffect(() => () => abort.current?.abort(), []);

  const setBlocks = (update) => queryClient.setQueryData(key, (old) => old && { ...old, blocks: typeof update === 'function' ? update(old.blocks) : update });

  async function translate() {
    setError(null);
    setJob({ done: 0, total: 0 });
    abort.current = new AbortController();
    try {
      await api.stream(
        `/novels/parts/${part.id}/translate`,
        {},
        (event) => {
          if (event.type === 'blocks' || event.type === 'done') setBlocks(event.blocks);
          else if (event.type === 'translated') {
            const byId = new Map(event.items.map((it) => [it.id, it.translated_text]));
            setBlocks((list) => list.map((b) => (byId.has(b.id) ? { ...b, translated_text: byId.get(b.id) } : b)));
          } else if (event.type === 'progress') setJob({ done: event.done, total: event.total });
          else if (event.type === 'error') toast.error(event.message);
        },
        { signal: abort.current.signal }
      );
    } catch (err) {
      if (err.name !== 'AbortError') setError(err);
    } finally {
      setJob(null);
    }
  }

  const onEdit = (blockId, translated_text) => {
    setBlocks((list) => list.map((b) => (b.id === blockId ? { ...b, translated_text } : b)));
    api.patch(`/novels/blocks/${blockId}`, { translated_text }).catch(toast.error);
  };
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const stableEdit = useRef((id, text) => onEditRef.current(id, text)).current;

  if (query.isPending)
    return (
      <div className="flex flex-col gap-3 py-2">
        {[92, 100, 96, 88, 100, 70].map((w, i) => (
          <Skeleton key={i} className="h-5" style={{ width: `${w}%` }} />
        ))}
      </div>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;

  const { part: full, blocks } = query.data;
  const untranslated = blocks.filter((b) => !b.translated_text?.trim()).length;

  if (mode === 'read')
    return (
      <>
        <div lang="en">
          <WordCanvas text={full.text} mode={view} onSelect={onSelect} />
        </div>
        {sheet}
      </>
    );

  return (
    <>
      {(job || error || !blocks.length || untranslated > 0) && (
        <div className="mb-2 flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
          {error && <AIKeyHint error={error} />}
          {job ? (
            <Progress indeterminate={!job.total} value={job.total ? (job.done / job.total) * 100 : 0} label={job.total ? t('novels.translating', { done: job.done, total: job.total }) : t('novels.preparing')} />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted">{blocks.length ? t('novels.someUntranslated', { n: untranslated }) : t('novels.translateHint')}</p>
              <Button size="sm" onClick={translate}>
                <Languages aria-hidden />
                {blocks.length ? t('novels.translateRest') : t('novels.translatePart')}
              </Button>
            </div>
          )}
        </div>
      )}
      {blocks.length > 0 ? (
        <ul>
          {blocks.map((b) => (
            <Pair key={b.id} block={b} view={view} onSelect={onSelect} onEdit={stableEdit} />
          ))}
        </ul>
      ) : (
        !job && (
          <button type="button" className="mt-3 text-sm font-semibold text-accent-text hover:underline" onClick={() => onModeChange('read')}>
            {t('novels.backToReading')}
          </button>
        )
      )}
      {sheet}
    </>
  );
}

function SettingsDialog({ open, onClose, novel, part, onRepaginated }) {
  const t = useT();
  const [size, setSize] = useState(novel.part_size);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    if (open) setSize(novel.part_size);
  }, [open, novel.part_size]);

  async function repaginate() {
    if (!(await confirm({ title: t('novels.repaginateTitle'), message: t('novels.repaginateMessage'), confirmLabel: t('novels.repaginate'), danger: true }))) return;
    setBusy('size');
    try {
      const data = await api.post(`/novels/${novel.id}/repaginate`, { part_size: size });
      onRepaginated(data);
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  }

  async function clean() {
    if (!(await confirm({ title: t('novels.cleanTitle'), message: t('novels.cleanMessage'), confirmLabel: t('novels.clean') }))) return;
    setBusy('clean');
    try {
      const data = await api.post(`/novels/parts/${part.id}/clean`);
      queryClient.setQueryData(partKey(part.id), data);
      toast.success(t('novels.cleaned'));
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={t('novels.settings')}>
      <div className="flex flex-col gap-6">
        <section>
          <h3 className="text-sm font-semibold">{t('novels.partSize')}</h3>
          <p className="mb-3 mt-0.5 text-[0.8125rem] text-muted">{t('novels.partSizeText')}</p>
          <div className="flex flex-wrap items-center gap-2">
            <select className="field w-auto min-w-44" value={size} onChange={(e) => setSize(Number(e.target.value))} aria-label={t('novels.partSize')}>
              {[...new Set([...PART_SIZES, novel.part_size])].sort((a, b) => a - b).map((n) => (
                <option key={n} value={n}>
                  {t('novels.charsPerPart', { n: n.toLocaleString() })}
                </option>
              ))}
            </select>
            <Button variant="secondary" loading={busy === 'size'} disabled={size === novel.part_size || !!busy} onClick={repaginate}>
              {t('novels.repaginate')}
            </Button>
          </div>
        </section>
        <section className="border-t border-line pt-5">
          <h3 className="text-sm font-semibold">{t('novels.clean')}</h3>
          <p className="mb-3 mt-0.5 text-[0.8125rem] text-muted">{t('novels.cleanText')}</p>
          <Button variant="secondary" loading={busy === 'clean'} disabled={!!busy} onClick={clean}>
            {busy !== 'clean' && <WandSparkles aria-hidden />}
            {t('novels.cleanRun')}
          </Button>
        </section>
      </div>
    </Dialog>
  );
}

function Reader({ novel, parts }) {
  const t = useT();
  const focus = useStore(ui, (s) => s.focus);
  const readerSize = useStore(ui, (s) => s.readerSize);
  const [index, setIndex] = useState(() => clamp(novel.last_part_index || 0, 0, Math.max(0, parts.length - 1)));
  const [mode, setMode] = useState('read');
  const [settings, setSettings] = useState(false);
  const scroller = useRef(null);
  const part = parts[clamp(index, 0, parts.length - 1)];
  useDocumentTitle(novel.title);

  const latest = useRef(index);
  latest.current = index;
  const saver = useDebouncedSave(() => {
    api
      .patch(`/novels/${novel.id}`, { last_part_index: latest.current })
      .then(() => {
        queryClient.setQueryData(novelKey(novel.id), (old) => old && { ...old, novel: { ...old.novel, last_part_index: latest.current } });
        queryClient.invalidateQueries({ queryKey: ['novels'] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      })
      .catch(() => {});
  }, 700);

  const go = (next) => {
    const target = clamp(next, 0, parts.length - 1);
    if (target === index) return;
    setIndex(target);
    saver.schedule();
    scroller.current?.scrollTo(0, 0);
  };
  useHotkeys({ ArrowLeft: () => go(index - 1), ArrowRight: () => go(index + 1) }, parts.length > 1);

  // Have the next part ready before the reader gets there.
  useEffect(() => {
    const next = parts[index + 1];
    if (next) queryClient.prefetchQuery({ queryKey: partKey(next.id), queryFn: () => fetchPart(next.id), staleTime: Infinity });
  }, [index, parts]);

  const sizeIndex = READER_SIZES.indexOf(readerSize);
  const resize = (delta) => setReaderSize(READER_SIZES[clamp((sizeIndex < 0 ? 2 : sizeIndex) + delta, 0, READER_SIZES.length - 1)]);
  // Same cache entry PartView reads (one request); here it feeds the "listen" button.
  const partQuery = useQuery({ queryKey: partKey(part?.id), queryFn: () => fetchPart(part.id), staleTime: Infinity, enabled: !!part });
  const cached = partQuery.data?.part.text;

  const nav = (
    <nav className="flex items-center" aria-label={t('novels.partNav')}>
      <IconButton label={t('novels.prevPart')} disabled={index === 0} onClick={() => go(index - 1)}>
        <ChevronLeft />
      </IconButton>
      <label className="relative flex h-9 items-center rounded-lg px-2 text-sm font-semibold tabular-nums hover:bg-raised has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
        {index + 1}
        <span className="mx-1 font-normal text-faint">/</span>
        {parts.length}
        <select className="absolute inset-0 cursor-pointer opacity-0" value={index} aria-label={t('novels.jump')} onChange={(e) => go(Number(e.target.value))}>
          {parts.map((p, i) => (
            <option key={p.id} value={i}>
              {t('novels.partN', { n: i + 1 })}
            </option>
          ))}
        </select>
      </label>
      <IconButton label={t('novels.nextPart')} disabled={index >= parts.length - 1} onClick={() => go(index + 1)}>
        <ChevronRight />
      </IconButton>
    </nav>
  );

  return (
    <div className="flex h-full flex-col">
      <header className="relative flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-2 sm:gap-2 sm:px-3">
        <Link to="/novels" aria-label={t('novels.back')} title={t('novels.back')} className="grid size-10 shrink-0 place-items-center rounded-[0.625rem] text-muted hover:bg-raised hover:text-fg">
          <ArrowLeft className="size-[1.125rem]" />
        </Link>
        <h1 className="min-w-0 flex-1 truncate font-serif text-[1.0625rem] font-semibold tracking-tight">{novel.title}</h1>
        <div className="hidden sm:block">
        <Segmented
          size="sm"
          label={t('novels.mode')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'read', label: t('novels.read'), icon: BookOpen, showLabel: true },
            { value: 'translate', label: t('novels.parallel'), icon: Columns2, showLabel: true },
          ]}
        />
        </div>
        <div className="hidden items-center md:flex">
          <IconButton label={t('novels.smaller')} disabled={sizeIndex === 0} onClick={() => resize(-1)}>
            <AArrowDown />
          </IconButton>
          <IconButton label={t('novels.larger')} disabled={sizeIndex === READER_SIZES.length - 1} onClick={() => resize(1)}>
            <AArrowUp />
          </IconButton>
        </div>
        {nav}
        <Menu
          trigger={(props) => (
            <IconButton label={t('common.actions')} {...props}>
              <EllipsisVertical />
            </IconButton>
          )}
        >
          <MenuItem icon={AArrowUp} className="md:hidden" disabled={sizeIndex === READER_SIZES.length - 1} onClick={() => resize(1)}>
            {t('novels.larger')}
          </MenuItem>
          <MenuItem icon={AArrowDown} className="md:hidden" disabled={sizeIndex === 0} onClick={() => resize(-1)}>
            {t('novels.smaller')}
          </MenuItem>
          <MenuItem icon={Scan} onClick={() => setFocusMode(true)}>
            {t('nav.focus')}
          </MenuItem>
          <MenuItem icon={Settings2} onClick={() => setSettings(true)}>
            {t('novels.settings')}
          </MenuItem>
        </Menu>
        {/* reading progress */}
        <span className="absolute inset-x-0 -bottom-px h-0.5" role="progressbar" aria-label={t('novels.progress')} aria-valuemin={0} aria-valuemax={parts.length} aria-valuenow={index + 1}>
          <span className="block h-full bg-accent transition-[width] duration-300" style={{ width: `${((index + 1) / parts.length) * 100}%` }} />
        </span>
      </header>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className={cn('mx-auto w-full px-5 pb-16 pt-6 sm:px-8', mode === 'read' ? 'max-w-[44rem]' : 'max-w-6xl')}>
          <div className="mb-5 flex flex-wrap items-center gap-2">
            <div className="sm:hidden">
            <Segmented
              size="sm"
              label={t('novels.mode')}
              value={mode}
              onChange={setMode}
              options={[
                { value: 'read', label: t('novels.read'), icon: BookOpen, showLabel: true },
                { value: 'translate', label: t('novels.parallel'), icon: Columns2, showLabel: true },
              ]}
            />
            </div>
            <span className="eyebrow hidden sm:block">{t('novels.partN', { n: index + 1 })}</span>
            <div className="ml-auto flex items-center gap-2">
              <StatusLegend className="hidden md:flex" />
              <SpeakButton text={cached} size="sm" label={t('novels.listen')} />
              <ViewToggle />
            </div>
          </div>

          {part ? <PartView key={part.id} novel={novel} part={part} mode={mode} onModeChange={setMode} /> : <p className="text-muted">{t('novels.empty')}</p>}

          {!focus && parts.length > 1 && (
            <div className="mt-12 flex items-center justify-between gap-3 border-t border-line pt-5">
              <Button variant="secondary" disabled={index === 0} onClick={() => go(index - 1)}>
                <ChevronLeft aria-hidden />
                {t('novels.prevPart')}
              </Button>
              <Button disabled={index >= parts.length - 1} onClick={() => go(index + 1)}>
                {t('novels.nextPart')}
                <ChevronRight aria-hidden />
              </Button>
            </div>
          )}
        </div>
      </div>

      {part && (
        <SettingsDialog
          open={settings}
          onClose={() => setSettings(false)}
          novel={novel}
          part={part}
          onRepaginated={(data) => {
            queryClient.removeQueries({ queryKey: ['novel-part'] });
            queryClient.setQueryData(novelKey(novel.id), data);
            setIndex(clamp(data.novel.last_part_index || 0, 0, Math.max(0, data.parts.length - 1)));
            queryClient.invalidateQueries({ queryKey: ['novels'] });
            toast.success(t('novels.repaginated', { n: data.parts.length }));
          }}
        />
      )}
    </div>
  );
}

export function Component() {
  const { id } = useParams();
  const query = useQuery({ queryKey: novelKey(id), queryFn: () => api.get(`/novels/${id}`), staleTime: 0 });
  if (query.isPending)
    return (
      <div className="flex h-full flex-col">
        <div className="h-14 border-b border-line bg-surface" />
        <div className="grid flex-1 place-items-center text-faint">
          <Spinner className="size-6" />
        </div>
      </div>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  return <Reader key={id} novel={query.data.novel} parts={query.data.parts} />;
}
