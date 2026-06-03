import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import Button from '../../components/common/Button';
import LibraryCard from '../../components/common/LibraryCard';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import RenameDialog from '../../components/common/RenameDialog';
import { SearchBar, EmptyState, CenterSpinner } from '../../components/common/misc';
import { mangaApi } from '../../api/endpoints';
import { useI18n } from '../../i18n';

export default function MangaLibrary() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [toRename, setToRename] = useState(null);

  const { data, isLoading } = useQuery({ queryKey: ['manga', q], queryFn: () => mangaApi.list(q) });

  const createSeries = async () => {
    const name = prompt(t('manga.newSeries'), 'Yeni Seri');
    if (!name) return;
    const r = await mangaApi.create({ name });
    navigate(`/manga/${r.series.id}`);
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('manga.title')}</h1>
        <Button onClick={createSeries}>
          <Plus className="w-4 h-4" /> {t('manga.newSeries')}
        </Button>
      </div>

      <div className="max-w-sm">
        <SearchBar value={q} onChange={setQ} placeholder={t('common.search')} />
      </div>

      {isLoading ? (
        <CenterSpinner />
      ) : !data?.series?.length ? (
        <EmptyState message={t('manga.noSeries')} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {data.series.map((s) => (
            <LibraryCard
              key={s.id}
              kind="manga"
              title={s.name}
              cover={s.cover_path}
              meta={`${s.page_count} ${t('manga.page').toLowerCase()}`}
              progress={s.save_progress}
              onOpen={() => navigate(`/manga/${s.id}`)}
              onRename={() => setToRename(s)}
              onDelete={() => setToDelete(s)}
            />
          ))}
        </div>
      )}

      <RenameDialog
        open={!!toRename}
        initialValue={toRename?.name || ''}
        onClose={() => setToRename(null)}
        onSave={async (name) => {
          await mangaApi.update(toRename.id, { name });
          qc.invalidateQueries({ queryKey: ['manga'] });
        }}
      />

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          await mangaApi.remove(toDelete.id);
          qc.invalidateQueries({ queryKey: ['manga'] });
        }}
        title={toDelete?.name}
        message={t('manga.deleteConfirm')}
      />
    </div>
  );
}
