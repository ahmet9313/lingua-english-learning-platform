import { useQuery } from '@tanstack/react-query';
import { BookImage, EllipsisVertical, PenLine, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EmptyState, ErrorState, Page, SearchInput, Skeleton } from '../components/ui/bits.jsx';
import { Button, IconButton } from '../components/ui/Button.jsx';
import { confirm, promptText, toast } from '../components/ui/feedback.jsx';
import { Menu, MenuItem } from '../components/ui/Menu.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { useDocumentTitle } from '../lib/hooks.js';
import { queryClient } from '../lib/queryClient.js';
import { preload } from './index.js';

const KEY = ['manga'];
const refresh = () => {
  queryClient.invalidateQueries({ queryKey: KEY });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
};

function SeriesCard({ series }) {
  const t = useT();
  const read = series.page_count ? Math.min(100, Math.round(((series.last_page_index + 1) / series.page_count) * 100)) : 0;

  async function rename() {
    const name = await promptText({ title: t('manga.rename'), label: t('manga.seriesName'), initialValue: series.name });
    if (!name || name === series.name) return;
    try {
      await api.patch(`/manga/series/${series.id}`, { name });
      refresh();
    } catch (err) {
      toast.error(err);
    }
  }
  async function remove() {
    if (!(await confirm({ title: t('manga.deleteTitle'), message: t('manga.deleteMessage', { name: series.name }), confirmLabel: t('common.delete'), danger: true }))) return;
    try {
      await api.del(`/manga/series/${series.id}`);
      refresh();
      toast(t('manga.deleted'));
    } catch (err) {
      toast.error(err);
    }
  }

  return (
    <li className="group relative">
      <Link to={`/manga/${series.id}`} onPointerEnter={() => preload('mangaWorkspace')} className="block rounded-2xl">
        <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-line bg-raised shadow-card transition-[box-shadow,transform] duration-200 group-hover:-translate-y-0.5 group-hover:shadow-pop">
          {series.cover_path ? (
            <img src={series.cover_path} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center text-faint">
              <BookImage className="size-8" aria-hidden />
            </span>
          )}
          {series.page_count > 0 && (
            <span className="absolute inset-x-0 bottom-0 h-1 bg-black/25">
              <span className="block h-full bg-accent" style={{ width: `${read}%` }} />
            </span>
          )}
        </div>
        <h2 className="mt-2.5 truncate pr-8 text-[0.9375rem] font-semibold leading-snug">{series.name}</h2>
        <p className="text-[0.8125rem] text-muted">
          {series.page_count ? t('manga.pages', { n: series.page_count }) : t('manga.noPages')}
          {series.save_progress > 0 && ` · ${t('manga.translated', { n: series.save_progress })}`}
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
            {t('manga.rename')}
          </MenuItem>
          <MenuItem icon={Trash2} danger onClick={remove}>
            {t('common.delete')}
          </MenuItem>
        </Menu>
      </div>
    </li>
  );
}

export function Component() {
  const t = useT();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const query = useQuery({ queryKey: KEY, queryFn: () => api.get('/manga/series') });
  useDocumentTitle(t('nav.manga'));

  async function create() {
    const name = await promptText({ title: t('manga.newTitle'), label: t('manga.seriesName'), placeholder: t('manga.namePlaceholder'), confirmLabel: t('common.create') });
    if (!name) return;
    try {
      const { series } = await api.post('/manga/series', { name });
      refresh();
      navigate(`/manga/${series.id}`);
    } catch (err) {
      toast.error(err);
    }
  }

  const all = query.data?.series || [];
  const needle = search.trim().toLocaleLowerCase('tr');
  const shown = needle ? all.filter((s) => s.name.toLocaleLowerCase('tr').includes(needle)) : all;
  const grid = 'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

  return (
    <Page
      title={t('manga.title')}
      subtitle={t('manga.subtitle')}
      width="max-w-6xl"
      actions={
        <Button onClick={create}>
          <Plus aria-hidden />
          {t('manga.new')}
        </Button>
      }
    >
      {query.isPending ? (
        <div className={grid}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={query.refetch} />
      ) : !all.length ? (
        <div className="card">
          <EmptyState icon={BookImage} title={t('manga.emptyTitle')} message={t('manga.emptyText')}>
            <Button onClick={create}>
              <Plus aria-hidden />
              {t('manga.new')}
            </Button>
          </EmptyState>
        </div>
      ) : (
        <>
          {all.length > 6 && <SearchInput value={search} onChange={setSearch} placeholder={t('manga.search')} className="mb-6 max-w-sm" />}
          {shown.length ? (
            <ul className={grid}>
              {shown.map((s) => (
                <SeriesCard key={s.id} series={s} />
              ))}
            </ul>
          ) : (
            <EmptyState title={t('common.noResults')} message={t('common.noResultsFor', { q: search })} />
          )}
        </>
      )}
    </Page>
  );
}
