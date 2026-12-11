import { useQuery } from '@tanstack/react-query';
import { BookOpenText, ClipboardPaste, EllipsisVertical, FileUp, PenLine, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EmptyState, ErrorState, Page, Progress, SearchInput, Skeleton } from '../components/ui/bits.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { confirm, promptText, toast } from '../components/ui/feedback.jsx';
import { Menu, MenuItem } from '../components/ui/Menu.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { useDocumentTitle } from '../lib/hooks.js';
import { queryClient } from '../lib/queryClient.js';
import { hueOf } from '../lib/text.js';
import { preload } from './index.js';

const KEY = ['novels'];
const ACCEPT = /\.(pdf|epub|txt)$/i;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const refresh = () => {
  queryClient.invalidateQueries({ queryKey: KEY });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
};

/** A typographic cover generated from the title: no image needed, never two alike. */
export function NovelCover({ title, className }) {
  const hue = hueOf(title);
  return (
    <div
      className={`relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-r-xl rounded-l-[0.3rem] p-3.5 shadow-card ${className || ''}`}
      style={{ background: `linear-gradient(155deg, oklch(0.5 0.1 ${hue}), oklch(0.33 0.085 ${(hue + 28) % 360}))`, color: 'oklch(0.97 0.012 90)' }}
      aria-hidden
    >
      <span className="absolute inset-y-0 left-0 w-2 bg-black/20" />
      <span className="ml-1.5 h-px w-8 bg-current opacity-60" />
      <span className="ml-1.5 line-clamp-5 font-serif text-[1.0625rem] font-semibold leading-[1.2] tracking-tight [overflow-wrap:anywhere]">{title}</span>
      <span className="ml-1.5 font-serif text-3xl italic leading-none opacity-25">{[...title.trim()][0]?.toUpperCase()}</span>
    </div>
  );
}

function NovelCard({ novel }) {
  const t = useT();
  const read = novel.part_count ? Math.min(100, Math.round(((novel.last_part_index + 1) / novel.part_count) * 100)) : 0;

  async function rename() {
    const title = await promptText({ title: t('novels.rename'), label: t('novels.titleLabel'), initialValue: novel.title, maxLength: 200 });
    if (!title || title === novel.title) return;
    try {
      await api.patch(`/novels/${novel.id}`, { title });
      queryClient.invalidateQueries({ queryKey: ['novel', String(novel.id)] });
      refresh();
    } catch (err) {
      toast.error(err);
    }
  }
  async function remove() {
    if (!(await confirm({ title: t('novels.deleteTitle'), message: t('novels.deleteMessage', { title: novel.title }), confirmLabel: t('common.delete'), danger: true }))) return;
    try {
      await api.del(`/novels/${novel.id}`);
      refresh();
      toast(t('novels.deleted'));
    } catch (err) {
      toast.error(err);
    }
  }

  return (
    <li className="group relative">
      <Link to={`/novels/${novel.id}`} onPointerEnter={() => preload('novelReader')} className="block rounded-xl">
        <NovelCover title={novel.title} className="transition-[box-shadow,transform] duration-200 group-hover:-translate-y-0.5 group-hover:shadow-pop" />
        <h2 className="mt-2.5 truncate pr-8 text-[0.9375rem] font-semibold leading-snug">{novel.title}</h2>
        <p className="text-[0.8125rem] text-muted">
          {t('novels.parts', { n: novel.part_count })} · %{read}
        </p>
      </Link>
      <div className="absolute bottom-3.5 right-0">
        <Menu
          trigger={(props) => (
            <IconButton label={t('common.actions')} size="sm" {...props}>
              <EllipsisVertical />
            </IconButton>
          )}
        >
          <MenuItem icon={PenLine} onClick={rename}>
            {t('novels.rename')}
          </MenuItem>
          <MenuItem icon={Trash2} danger onClick={remove}>
            {t('common.delete')}
          </MenuItem>
        </Menu>
      </div>
    </li>
  );
}

function PasteDialog({ open, onClose, onCreated }) {
  const t = useT();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const { novel } = await api.post('/novels', { title: title.trim(), text });
      setTitle('');
      setText('');
      onCreated(novel);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('novels.pasteTitle')}
      description={t('novels.pasteText')}
      width="40rem"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="paste-form" loading={busy} disabled={!text.trim()}>
            {t('common.create')}
          </Button>
        </>
      }
    >
      <form id="paste-form" onSubmit={submit} className="flex flex-col gap-4">
        <div>
          <label className="label" htmlFor="paste-title">
            {t('novels.titleLabel')}
          </label>
          <input id="paste-title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={t('novels.titlePlaceholder')} />
        </div>
        <div>
          <label className="label" htmlFor="paste-text">
            {t('novels.textLabel')}
          </label>
          <textarea
            id="paste-text"
            className="field max-h-[45dvh] min-h-48 resize-none font-serif leading-relaxed"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('novels.textPlaceholder')}
            lang="en"
            required
          />
          <p className="mt-1.5 text-xs text-faint tabular-nums">{t('novels.chars', { n: text.length.toLocaleString() })}</p>
        </div>
      </form>
    </Dialog>
  );
}

export function Component() {
  const t = useT();
  const navigate = useNavigate();
  const fileInput = useRef(null);
  const [search, setSearch] = useState('');
  const [paste, setPaste] = useState(false);
  const [upload, setUpload] = useState(null);
  const [dragging, setDragging] = useState(false);
  const query = useQuery({ queryKey: KEY, queryFn: () => api.get('/novels') });
  useDocumentTitle(t('nav.novels'));

  const opened = (novel) => {
    refresh();
    navigate(`/novels/${novel.id}`);
  };

  async function uploadFile(file) {
    if (!file) return;
    if (!ACCEPT.test(file.name)) return toast.error(t('novels.badFormat'));
    if (file.size > MAX_FILE_BYTES) return toast.error(t('novels.tooLarge'));
    const body = new FormData();
    body.append('file', file);
    setUpload(0);
    try {
      const { novel } = await api.upload('/novels', body, setUpload);
      opened(novel);
    } catch (err) {
      toast.error(err);
    } finally {
      setUpload(null);
    }
  }

  const all = query.data?.novels || [];
  const needle = search.trim().toLocaleLowerCase('tr');
  const shown = needle ? all.filter((n) => n.title.toLocaleLowerCase('tr').includes(needle)) : all;
  const grid = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';
  const actions = (
    <>
      <Button variant="secondary" onClick={() => setPaste(true)}>
        <ClipboardPaste aria-hidden />
        {t('novels.paste')}
      </Button>
      <Button onClick={() => fileInput.current.click()} loading={upload != null}>
        {upload == null && <FileUp aria-hidden />}
        {t('novels.upload')}
      </Button>
    </>
  );

  return (
    <div
      className="relative min-h-full"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        uploadFile(e.dataTransfer.files[0]);
      }}
    >
      <input ref={fileInput} type="file" accept=".pdf,.epub,.txt" hidden onChange={(e) => (uploadFile(e.target.files[0]), (e.target.value = ''))} />
      <Page title={t('novels.title')} subtitle={t('novels.subtitle')} width="max-w-6xl" actions={actions}>
        {upload != null && <Progress className="mb-6" value={upload * 100} indeterminate={upload >= 1} label={upload >= 1 ? t('novels.processing') : t('novels.uploading')} />}
        {query.isPending ? (
          <div className={grid}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
            ))}
          </div>
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={query.refetch} />
        ) : !all.length ? (
          <div className="rounded-3xl border-2 border-dashed border-line-strong">
            <EmptyState icon={BookOpenText} title={t('novels.emptyTitle')} message={t('novels.emptyText')}>
              {actions}
            </EmptyState>
          </div>
        ) : (
          <>
            {all.length > 6 && <SearchInput value={search} onChange={setSearch} placeholder={t('novels.search')} className="mb-6 max-w-sm" />}
            {shown.length ? (
              <ul className={grid}>
                {shown.map((n) => (
                  <NovelCard key={n.id} novel={n} />
                ))}
              </ul>
            ) : (
              <EmptyState title={t('common.noResults')} message={t('common.noResultsFor', { q: search })} />
            )}
          </>
        )}
      </Page>
      <PasteDialog
        open={paste}
        onClose={() => setPaste(false)}
        onCreated={(novel) => {
          setPaste(false);
          opened(novel);
        }}
      />
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-accent bg-accent-soft/85 backdrop-blur-sm">
          <p className="flex items-center gap-2 font-serif text-xl font-semibold text-accent-text">
            <FileUp className="size-6" aria-hidden />
            {t('novels.dropHere')}
          </p>
        </div>
      )}
    </div>
  );
}
