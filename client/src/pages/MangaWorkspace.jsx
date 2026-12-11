import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Download,
  EllipsisVertical,
  ImagePlus,
  Languages,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  Pencil,
  Plus,
  Scan,
  ScanText,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { EmptyState, ErrorState, Progress, Skeleton, SpeakButton, Spinner } from '../components/ui/bits.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { confirm, toast } from '../components/ui/feedback.jsx';
import { Menu, MenuItem, MenuSeparator } from '../components/ui/Menu.jsx';
import { WordCanvas } from '../components/words/WordCanvas.jsx';
import { ViewToggle, useWordSheet, useWordView } from '../components/words/WordSheet.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { cn } from '../lib/cn.js';
import { useDebouncedSave, useDocumentTitle, useHotkeys, useMediaQuery } from '../lib/hooks.js';
import { queryClient } from '../lib/queryClient.js';
import { setFocusMode } from '../lib/ui.js';

const IMAGE_TYPES = /^image\/(jpeg|png|webp|gif)$/;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
// One request stays well under common reverse-proxy body limits (nginx here: 50 MB).
const MAX_BATCH_BYTES = 40 * 1024 * 1024;
const MAX_BATCH_FILES = 40;
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Natural filename order (page_2 before page_10), then split into upload-sized batches. */
function batchFiles(files) {
  const batches = [];
  let current = [];
  let bytes = 0;
  for (const file of [...files].sort((a, b) => byName.compare(a.name, b.name))) {
    if (current.length && (bytes + file.size > MAX_BATCH_BYTES || current.length >= MAX_BATCH_FILES)) {
      batches.push(current);
      current = [];
      bytes = 0;
    }
    current.push(file);
    bytes += file.size;
  }
  if (current.length) batches.push(current);
  return batches;
}
const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3];
const seriesKey = (id) => ['manga-series', String(id)];
const pageKey = (id) => ['manga-page', id];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function touchLibrary() {
  queryClient.invalidateQueries({ queryKey: ['manga'] });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
}

/* ─────────────────────────── Image pane ─────────────────────────── */

const ImagePane = memo(function ImagePane({ page, index }) {
  const t = useT();
  const [zoom, setZoom] = useState(1);
  const step = (delta) => setZoom((z) => ZOOMS[clamp(ZOOMS.indexOf(z) + delta, 0, ZOOMS.length - 1)]);
  return (
    <div className="relative size-full bg-raised">
      <div className="size-full overflow-auto overscroll-contain">
        <img
          key={page.id}
          src={page.image_path}
          alt={t('manga.pageAlt', { n: index + 1 })}
          decoding="async"
          draggable={false}
          className="mx-auto block max-w-none select-none"
          style={{ width: `${zoom * 100}%` }}
        />
      </div>
      <div className="absolute bottom-3 right-3 flex items-center rounded-xl border border-line bg-surface/90 p-0.5 shadow-pop backdrop-blur">
        <IconButton label={t('manga.zoomOut')} size="sm" disabled={zoom === ZOOMS[0]} onClick={() => step(-1)}>
          <ZoomOut />
        </IconButton>
        <button type="button" className="min-w-11 rounded-md text-center text-xs font-semibold tabular-nums text-muted hover:text-fg" onClick={() => setZoom(1)} title={t('manga.zoomReset')}>
          %{Math.round(zoom * 100)}
        </button>
        <IconButton label={t('manga.zoomIn')} size="sm" disabled={zoom === ZOOMS.at(-1)} onClick={() => step(1)}>
          <ZoomIn />
        </IconButton>
      </div>
    </div>
  );
});

/* ─────────────────────────── One text block ─────────────────────────── */

const Block = memo(function Block({ block, index, count, view, busy, actions, onSelect }) {
  const t = useT();
  const [editing, setEditing] = useState(!block.source_text.trim());
  const hasSource = !!block.source_text.trim();
  return (
    <li className="card overflow-hidden">
      <div className="flex items-center gap-0.5 border-b border-line bg-bg/50 py-1 pl-3.5 pr-1.5">
        <span className="mr-auto text-xs font-semibold tabular-nums text-faint">{index + 1}</span>
        <SpeakButton text={block.source_text} size="sm" />
        <IconButton label={editing ? t('manga.doneEditing') : t('manga.editSource')} size="sm" active={editing && hasSource} disabled={!hasSource} onClick={() => setEditing((v) => !v)}>
          {editing && hasSource ? <Check /> : <Pencil />}
        </IconButton>
        <IconButton label={t('manga.translateBlock')} size="sm" disabled={!hasSource || busy} onClick={() => actions.translate(block.id)}>
          {busy ? <Spinner className="" /> : <Languages />}
        </IconButton>
        <IconButton label={t('manga.moveUp')} size="sm" disabled={index === 0} onClick={() => actions.move(block.id, -1)}>
          <ArrowUp />
        </IconButton>
        <IconButton label={t('manga.moveDown')} size="sm" disabled={index === count - 1} onClick={() => actions.move(block.id, 1)}>
          <ArrowDown />
        </IconButton>
        <IconButton label={t('manga.deleteBlock')} size="sm" className="hover:text-danger-text" onClick={() => actions.remove(block.id)}>
          <Trash2 />
        </IconButton>
      </div>
      <div className="px-3.5 py-3" lang="en">
        {editing || !hasSource ? (
          <textarea
            className="field min-h-0 resize-none font-serif text-[1.0625rem] leading-relaxed"
            rows={1}
            value={block.source_text}
            placeholder={t('manga.sourcePlaceholder')}
            aria-label={t('manga.sourceLabel', { n: index + 1 })}
            autoFocus={!hasSource && block.fresh}
            maxLength={5000}
            onChange={(e) => actions.edit(block.id, 'source_text', e.target.value)}
            onBlur={() => hasSource && setEditing(false)}
          />
        ) : (
          <WordCanvas text={block.source_text} mode={view} onSelect={onSelect} className={view === 'text' ? '[--reader-size:1.0625rem]' : undefined} />
        )}
      </div>
      <div className="border-t border-dashed border-line bg-bg/40">
        <textarea
          className="block w-full resize-none bg-transparent px-3.5 py-2.5 text-[0.9375rem] leading-relaxed outline-none placeholder:text-faint focus:bg-accent-soft/40 pointer-coarse:text-base"
          rows={1}
          lang="tr"
          value={block.translated_text || ''}
          placeholder={t('manga.translationPlaceholder')}
          aria-label={t('manga.translationLabel', { n: index + 1 })}
          maxLength={5000}
          onChange={(e) => actions.edit(block.id, 'translated_text', e.target.value)}
        />
      </div>
    </li>
  );
});

/* ─────────────────────────── Blocks of the current page ─────────────────────────── */

function PageBlocks({ seriesId, page, onSaveState, onSeriesPatch, onPagePatch }) {
  const t = useT();
  const view = useWordView();
  const key = pageKey(page.id);
  // The cache is the working copy: edits are written into it and autosaved in the background.
  const query = useQuery({ queryKey: key, queryFn: () => api.get(`/manga/pages/${page.id}`), staleTime: Infinity });
  const blocks = query.data?.blocks;
  const [onSelect, sheet] = useWordSheet('manga', seriesId);
  const [busyIds, setBusyIds] = useState(() => new Set());
  const [job, setJob] = useState(null); // { kind: 'ocr' | 'translate', done, total }
  const dirty = useRef(new Map()); // block id → changed fields
  const orderDirty = useRef(false);
  const abort = useRef(null);
  useEffect(() => () => abort.current?.abort(), []);

  const current = () => queryClient.getQueryData(key)?.blocks || [];
  const setBlocks = (update) => {
    const next = typeof update === 'function' ? update(current()) : update;
    queryClient.setQueryData(key, { blocks: next });
    onPagePatch(page.id, { block_count: next.length });
  };

  const saver = useDebouncedSave(async () => {
    if (!dirty.current.size && !orderDirty.current) return;
    const changed = dirty.current;
    const reorder = orderDirty.current;
    dirty.current = new Map();
    orderDirty.current = false;
    onSaveState('saving');
    try {
      const res = await api.post(`/manga/series/${seriesId}/autosave`, {
        blocks: [...changed].map(([id, fields]) => ({ id, ...fields })),
        order: reorder ? current().map((b) => b.id) : undefined,
      });
      onSeriesPatch({ save_progress: res.save_progress });
      onSaveState(dirty.current.size || orderDirty.current ? 'dirty' : 'saved');
    } catch (err) {
      // Put the unsent edits back (newer edits win) and try again with the next change.
      for (const [id, fields] of changed) dirty.current.set(id, { ...fields, ...dirty.current.get(id) });
      orderDirty.current ||= reorder;
      onSaveState('error');
      toast.error(err);
    }
  }, 900);
  const touch = () => {
    onSaveState('dirty');
    saver.schedule();
  };

  const actions = useMemo(
    () => ({
      edit(id, field, value) {
        setBlocks((list) => list.map((b) => (b.id === id ? { ...b, [field]: value } : b)));
        dirty.current.set(id, { ...dirty.current.get(id), [field]: value });
        touch();
      },
      move(id, delta) {
        setBlocks((list) => {
          const from = list.findIndex((b) => b.id === id);
          const to = from + delta;
          if (from < 0 || to < 0 || to >= list.length) return list;
          const next = [...list];
          [next[from], next[to]] = [next[to], next[from]];
          return next;
        });
        orderDirty.current = true;
        touch();
      },
      async remove(id) {
        const block = current().find((b) => b.id === id);
        if (!block) return;
        if ((block.source_text.trim() || block.translated_text?.trim()) && !(await confirm({ title: t('manga.deleteBlockTitle'), message: t('manga.deleteBlockMessage'), confirmLabel: t('common.delete'), danger: true }))) return;
        dirty.current.delete(id);
        setBlocks((list) => list.filter((b) => b.id !== id));
        try {
          const res = await api.del(`/manga/blocks/${id}`);
          onSeriesPatch({ save_progress: res.save_progress });
        } catch (err) {
          toast.error(err);
          queryClient.invalidateQueries({ queryKey: key });
        }
      },
      async translate(id) {
        const block = current().find((b) => b.id === id);
        if (!block) return;
        setBusyIds((s) => new Set(s).add(id));
        try {
          const res = await api.post(`/manga/blocks/${id}/translate`, { source_text: block.source_text });
          dirty.current.delete(id); // the server stored both fields
          setBlocks((list) => list.map((b) => (b.id === id ? { ...b, translated_text: res.translated_text } : b)));
          onSeriesPatch({ save_progress: res.save_progress });
        } catch (err) {
          toast.error(err);
        } finally {
          setBusyIds((s) => {
            const next = new Set(s);
            next.delete(id);
            return next;
          });
        }
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [page.id]
  );

  async function addBlock() {
    try {
      const { block } = await api.post(`/manga/pages/${page.id}/blocks`, {});
      setBlocks((list) => [...list, { ...block, fresh: true }]);
    } catch (err) {
      toast.error(err);
    }
  }

  async function runOcr() {
    if (current().length && !(await confirm({ title: t('manga.ocrAgainTitle'), message: t('manga.ocrAgainMessage'), confirmLabel: t('manga.ocr'), danger: true }))) return;
    saver.flush();
    setJob({ kind: 'ocr' });
    try {
      const res = await api.post(`/manga/pages/${page.id}/ocr`);
      dirty.current.clear();
      setBlocks(res.blocks);
      onPagePatch(page.id, { ocr_done: 1 });
      if (!res.blocks.length) toast(t('manga.ocrEmpty'));
    } catch (err) {
      toast.error(err);
    } finally {
      setJob(null);
    }
  }

  async function translateAll() {
    const list = current();
    const pending = list.filter((b) => b.source_text.trim() && !b.translated_text?.trim()).length;
    let force = false;
    if (!pending) {
      if (!(await confirm({ title: t('manga.retranslateTitle'), message: t('manga.retranslateMessage'), confirmLabel: t('manga.translateAll') }))) return;
      force = true;
    }
    saver.flush();
    abort.current = new AbortController();
    setJob({ kind: 'translate', done: 0, total: force ? list.length : pending });
    try {
      await api.stream(
        `/manga/pages/${page.id}/translate`,
        { force },
        (event) => {
          if (event.type === 'progress') setJob({ kind: 'translate', done: event.done, total: event.total });
          else if (event.type === 'error') toast.error(event.message);
          else if (event.type === 'done') {
            dirty.current.clear();
            setBlocks(event.blocks);
            onSeriesPatch({ save_progress: event.save_progress });
            if (!event.failed) toast.success(t('manga.translatedAll'));
          }
        },
        { signal: abort.current.signal }
      );
    } catch (err) {
      toast.error(err);
    } finally {
      setJob(null);
    }
  }

  if (query.isPending)
    return (
      <div className="flex flex-col gap-3 p-4">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
    );
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;

  const working = !!job;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 p-3 sm:p-4">
      <div className="sticky top-0 z-10 -mx-3 -mt-3 flex flex-wrap items-center gap-2 border-b border-line bg-bg/90 px-3 py-2 backdrop-blur sm:-mx-4 sm:-mt-4 sm:px-4">
        <Button variant="secondary" size="sm" loading={job?.kind === 'ocr'} disabled={working} onClick={runOcr}>
          {job?.kind !== 'ocr' && <ScanText aria-hidden />}
          {t('manga.ocr')}
        </Button>
        <Button size="sm" loading={job?.kind === 'translate'} disabled={working || !blocks.some((b) => b.source_text.trim())} onClick={translateAll}>
          {job?.kind !== 'translate' && <Languages aria-hidden />}
          {t('manga.translateAll')}
        </Button>
        <div className="ml-auto">
          <ViewToggle />
        </div>
        {job && (
          <Progress
            className="basis-full"
            indeterminate={job.kind === 'ocr' || !job.done}
            value={job.total ? (job.done / job.total) * 100 : 0}
            label={job.kind === 'ocr' ? t('manga.ocrRunning') : t('manga.translating', { done: job.done || 0, total: job.total })}
          />
        )}
      </div>

      {blocks.length ? (
        <ul className="flex flex-col gap-3">
          {blocks.map((block, i) => (
            <Block key={block.id} block={block} index={i} count={blocks.length} view={view} busy={busyIds.has(block.id)} actions={actions} onSelect={onSelect} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={ScanText} title={t('manga.noBlocksTitle')} message={t('manga.noBlocksText')}>
          <Button loading={job?.kind === 'ocr'} onClick={runOcr}>
            {job?.kind !== 'ocr' && <ScanText aria-hidden />}
            {t('manga.ocr')}
          </Button>
        </EmptyState>
      )}
      <Button variant="ghost" className="self-start" onClick={addBlock}>
        <Plus aria-hidden />
        {t('manga.addBlock')}
      </Button>
      {sheet}
    </div>
  );
}

/* ─────────────────────────── Resizable split ─────────────────────────── */

function SplitPane({ ratio, vertical, imageFirst, onRatio, image, children }) {
  const t = useT();
  const container = useRef(null);
  const pane = useRef(null);
  const live = useRef(ratio);

  const apply = (value) => {
    live.current = clamp(value, 0.15, 0.85);
    pane.current.style.flexBasis = `${live.current * 100}%`;
  };
  const onPointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    document.body.style.userSelect = 'none';
  };
  const onPointerMove = (e) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    // Relative to the split container itself, not the window (the sidebar may be open).
    const rect = container.current.getBoundingClientRect();
    const fraction = vertical ? (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width;
    apply(imageFirst ? fraction : 1 - fraction);
  };
  const onPointerUp = (e) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    document.body.style.userSelect = '';
    onRatio(live.current);
  };
  const onKeyDown = (e) => {
    const grow = vertical ? 'ArrowDown' : 'ArrowRight';
    const shrink = vertical ? 'ArrowUp' : 'ArrowLeft';
    if (e.key !== grow && e.key !== shrink) return;
    e.preventDefault();
    const delta = (e.key === grow ? 0.03 : -0.03) * (imageFirst ? 1 : -1);
    apply(live.current + delta);
    onRatio(live.current);
  };

  return (
    <div ref={container} className={cn('flex min-h-0 flex-1', vertical ? 'flex-col' : 'flex-row')}>
      <div ref={pane} className={cn('min-h-0 min-w-0 shrink-0 grow-0', !imageFirst && 'order-3')} style={{ flexBasis: `${ratio * 100}%` }}>
        {image}
      </div>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation={vertical ? 'horizontal' : 'vertical'}
        aria-valuemin={15}
        aria-valuemax={85}
        aria-valuenow={Math.round(ratio * 100)}
        aria-label={t('manga.resize')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className={cn(
          'group relative z-10 order-2 shrink-0 touch-none bg-line transition-colors hover:bg-accent focus-visible:bg-accent active:bg-accent',
          vertical ? 'h-px w-full cursor-row-resize' : 'h-full w-px cursor-col-resize'
        )}
      >
        {/* generous invisible hit area + visible grip */}
        <span className={cn('absolute', vertical ? '-inset-y-2.5 inset-x-0' : '-inset-x-2.5 inset-y-0')} />
        <span
          className={cn(
            'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line bg-surface shadow-card group-hover:border-accent',
            vertical ? 'h-1.5 w-10' : 'h-10 w-1.5'
          )}
        />
      </div>
      <div className={cn('min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain', !imageFirst && 'order-1')}>{children}</div>
    </div>
  );
}

/* ─────────────────────────── Workspace ─────────────────────────── */

const LAYOUTS = [
  { value: 'left', icon: PanelLeft },
  { value: 'right', icon: PanelRight },
  { value: 'top', icon: PanelTop },
  { value: 'bottom', icon: PanelBottom },
];

function SaveState({ state }) {
  const t = useT();
  if (state === 'idle') return null;
  const Icon = state === 'saving' ? Spinner : state === 'saved' ? Check : CircleAlert;
  return (
    <span className={cn('flex items-center gap-1.5 text-xs font-medium', state === 'error' ? 'text-danger-text' : 'text-faint')} role="status">
      <Icon className="size-3.5" aria-hidden />
      <span className="hidden sm:inline">{t(`manga.save.${state}`)}</span>
    </span>
  );
}

function Workspace({ seriesId, series, pages }) {
  const t = useT();
  const phone = useMediaQuery('(max-width: 767px)');
  const [index, setIndex] = useState(() => clamp(series.last_page_index || 0, 0, Math.max(0, pages.length - 1)));
  const [layout, setLayout] = useState({ ratio: clamp(series.split_ratio || 0.5, 0.15, 0.85), direction: series.split_direction || 'left' });
  const [saveState, setSaveState] = useState('idle');
  const [upload, setUpload] = useState(null); // 0..1 while uploading
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);
  const page = pages[clamp(index, 0, pages.length - 1)];
  useDocumentTitle(series.name);

  const patchCache = (fn) => queryClient.setQueryData(seriesKey(seriesId), (old) => old && fn(old));
  const onSeriesPatch = useCallback((patch) => patchCache((old) => ({ ...old, series: { ...old.series, ...patch } })), [seriesId]);
  const onPagePatch = useCallback(
    (pageId, patch) => patchCache((old) => ({ ...old, pages: old.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)) })),
    [seriesId]
  );

  // Reading position + layout are saved together, a moment after they stop changing.
  const meta = useRef({ index, layout });
  meta.current = { index, layout };
  const metaSaver = useDebouncedSave(() => {
    const { index: i, layout: l } = meta.current;
    api
      .post(`/manga/series/${seriesId}/autosave`, { last_page_index: i, split_ratio: l.ratio, split_direction: l.direction })
      .then(() => {
        onSeriesPatch({ last_page_index: i, split_ratio: l.ratio, split_direction: l.direction });
        touchLibrary();
      })
      .catch(() => {});
  }, 700);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else metaSaver.schedule();
  }, [index, layout, metaSaver]);

  const go = (next) => setIndex(clamp(next, 0, pages.length - 1));
  useHotkeys({ ArrowLeft: () => go(index - 1), ArrowRight: () => go(index + 1) }, pages.length > 1);

  // Warm the next page's image while the current one is being read.
  useEffect(() => {
    const next = pages[index + 1];
    if (next) new Image().src = next.image_path;
  }, [index, pages]);

  async function addFiles(fileList) {
    const files = [...fileList].filter((f) => IMAGE_TYPES.test(f.type) && f.size <= MAX_IMAGE_BYTES);
    const skipped = fileList.length - files.length;
    if (skipped) toast(t('manga.skipped', { n: skipped }));
    if (!files.length) return;
    const total = files.reduce((sum, file) => sum + file.size, 0) || 1;
    let sent = 0;
    let added = 0;
    setUpload(0);
    try {
      // Batches go up one after another, so pages keep their order and a failure loses only one batch.
      for (const batch of batchFiles(files)) {
        const size = batch.reduce((sum, file) => sum + file.size, 0);
        const body = new FormData();
        batch.forEach((file) => body.append('images', file));
        const data = await api.upload(`/manga/series/${seriesId}/pages`, body, (fraction) => setUpload((sent + fraction * size) / total));
        queryClient.setQueryData(seriesKey(seriesId), data);
        sent += size;
        added += batch.length;
      }
    } catch (err) {
      toast.error(err);
    } finally {
      setUpload(null);
      if (added) {
        setIndex(pages.length); // jump to the first new page
        touchLibrary();
        toast.success(t('manga.uploaded', { n: added }));
      }
    }
  }

  async function deletePage() {
    if (!(await confirm({ title: t('manga.deletePageTitle'), message: t('manga.deletePageMessage', { n: index + 1 }), confirmLabel: t('common.delete'), danger: true }))) return;
    try {
      const data = await api.del(`/manga/pages/${page.id}`);
      queryClient.removeQueries({ queryKey: pageKey(page.id) });
      queryClient.setQueryData(seriesKey(seriesId), data);
      setIndex((i) => clamp(i, 0, Math.max(0, data.pages.length - 1)));
      touchLibrary();
    } catch (err) {
      toast.error(err);
    }
  }

  async function exportText() {
    try {
      const { text, filename } = await api.get(`/manga/series/${seriesId}/export`);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      Object.assign(document.createElement('a'), { href: url, download: filename }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err);
    }
  }

  const direction = layout.direction;
  const vertical = phone || direction === 'top' || direction === 'bottom';
  const imageFirst = phone ? direction !== 'bottom' : direction === 'left' || direction === 'top';
  const picker = () => fileInput.current.click();

  return (
    <div
      className="relative flex h-full flex-col"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        addFiles(e.dataTransfer.files);
      }}
    >
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => (addFiles(e.target.files), (e.target.value = ''))} />

      <header className="flex h-14 shrink-0 items-center gap-1.5 border-b border-line bg-surface px-2 sm:gap-2 sm:px-3">
        <Link to="/manga" aria-label={t('manga.back')} title={t('manga.back')} className="grid size-10 shrink-0 place-items-center rounded-[0.625rem] text-muted hover:bg-raised hover:text-fg">
          <ArrowLeft className="size-[1.125rem]" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-serif text-[1.0625rem] font-semibold leading-tight tracking-tight">{series.name}</h1>
          {series.save_progress > 0 && <p className="truncate text-xs text-faint">{t('manga.translated', { n: series.save_progress })}</p>}
        </div>
        <SaveState state={saveState} />

        {pages.length > 0 && (
          <nav className="flex items-center" aria-label={t('manga.pageNav')}>
            <IconButton label={t('manga.prevPage')} disabled={index === 0} onClick={() => go(index - 1)}>
              <ChevronLeft />
            </IconButton>
            <label className="relative flex h-9 items-center rounded-lg px-2 text-sm font-semibold tabular-nums hover:bg-raised has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
              {index + 1}
              <span className="mx-1 font-normal text-faint">/</span>
              {pages.length}
              <select className="absolute inset-0 cursor-pointer opacity-0" value={index} aria-label={t('manga.jump')} onChange={(e) => go(Number(e.target.value))}>
                {pages.map((p, i) => (
                  <option key={p.id} value={i}>
                    {t('manga.pageN', { n: i + 1 })}
                    {p.block_count ? ' ·' : ''}
                  </option>
                ))}
              </select>
            </label>
            <IconButton label={t('manga.nextPage')} disabled={index >= pages.length - 1} onClick={() => go(index + 1)}>
              <ChevronRight />
            </IconButton>
          </nav>
        )}

        <Menu
          trigger={(props) => (
            <IconButton label={t('common.actions')} {...props}>
              <EllipsisVertical />
            </IconButton>
          )}
        >
          <MenuItem icon={ImagePlus} onClick={picker}>
            {t('manga.addPages')}
          </MenuItem>
          <MenuItem icon={Download} onClick={exportText} disabled={!pages.length}>
            {t('manga.export')}
          </MenuItem>
          <MenuItem icon={Scan} onClick={() => setFocusMode(true)}>
            {t('nav.focus')}
          </MenuItem>
          <MenuSeparator />
          <div className="eyebrow px-2.5 pb-1 pt-0.5">{t('manga.layout')}</div>
          <div className="flex gap-1 px-1.5 pb-1">
            {LAYOUTS.filter((l) => !phone || l.value === 'top' || l.value === 'bottom').map(({ value, icon: Icon }) => (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={direction === value}
                aria-label={t(`manga.layouts.${value}`)}
                title={t(`manga.layouts.${value}`)}
                onClick={() => setLayout((l) => ({ ...l, direction: value }))}
                className={cn('grid h-9 flex-1 place-items-center rounded-lg', direction === value ? 'bg-accent-soft text-accent-text' : 'text-muted hover:bg-raised')}
              >
                <Icon className="size-[1.125rem]" aria-hidden />
              </button>
            ))}
          </div>
          {page && (
            <>
              <MenuSeparator />
              <MenuItem icon={Trash2} danger onClick={deletePage}>
                {t('manga.deletePage')}
              </MenuItem>
            </>
          )}
        </Menu>
      </header>

      {upload != null && <Progress className="shrink-0 px-3 py-2" value={upload * 100} label={t('manga.uploading')} />}

      {page ? (
        <SplitPane
          key={`${vertical}-${imageFirst}`}
          ratio={layout.ratio}
          vertical={vertical}
          imageFirst={imageFirst}
          onRatio={(ratio) => setLayout((l) => ({ ...l, ratio }))}
          image={<ImagePane page={page} index={index} />}
        >
          <PageBlocks key={page.id} seriesId={seriesId} page={page} onSaveState={setSaveState} onSeriesPatch={onSeriesPatch} onPagePatch={onPagePatch} />
        </SplitPane>
      ) : (
        <div className="grid flex-1 place-items-center p-4">
          <div className="w-full max-w-lg rounded-3xl border-2 border-dashed border-line-strong">
            <EmptyState icon={ImagePlus} title={t('manga.dropTitle')} message={t('manga.dropText')}>
              <Button onClick={picker} loading={upload != null}>
                {upload == null && <ImagePlus aria-hidden />}
                {t('manga.addPages')}
              </Button>
            </EmptyState>
          </div>
        </div>
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-accent bg-accent-soft/85 backdrop-blur-sm">
          <p className="flex items-center gap-2 font-serif text-xl font-semibold text-accent-text">
            <ImagePlus className="size-6" aria-hidden />
            {t('manga.dropHere')}
          </p>
        </div>
      )}
    </div>
  );
}

export function Component() {
  const { id } = useParams();
  const query = useQuery({ queryKey: seriesKey(id), queryFn: () => api.get(`/manga/series/${id}`), staleTime: 0 });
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
  return <Workspace key={id} seriesId={id} series={query.data.series} pages={query.data.pages} />;
}
