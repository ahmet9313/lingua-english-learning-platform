import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Upload, ClipboardPaste, FileText } from 'lucide-react';
import Button from '../../components/common/Button';
import Modal from '../../components/common/Modal';
import LibraryCard from '../../components/common/LibraryCard';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import RenameDialog from '../../components/common/RenameDialog';
import ProgressBar from '../../components/progress/ProgressBar';
import { EmptyState, CenterSpinner } from '../../components/common/misc';
import { novelsApi } from '../../api/endpoints';
import { useI18n } from '../../i18n';

export default function NovelLibrary() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [toDelete, setToDelete] = useState(null);
  const [toRename, setToRename] = useState(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteTitle, setPasteTitle] = useState('');
  const [uploading, setUploading] = useState(false);

  const { data, isLoading } = useQuery({ queryKey: ['novels'], queryFn: novelsApi.list });

  const uploadFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const r = await novelsApi.create(fd);
      qc.invalidateQueries({ queryKey: ['novels'] });
      navigate(`/novels/${r.novel.id}`);
    } catch (err) {
      alert(err.message);
    } finally {
      setUploading(false);
      e.target.value = null;
    }
  };

  const createFromPaste = async () => {
    if (!pasteText.trim()) return;
    const fd = new FormData();
    fd.append('text', pasteText);
    fd.append('title', pasteTitle || 'Yapıştırılan Metin');
    const r = await novelsApi.create(fd);
    setPasteOpen(false);
    setPasteText('');
    qc.invalidateQueries({ queryKey: ['novels'] });
    navigate(`/novels/${r.novel.id}`);
  };

  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('novels.title')}</h1>
        <div className="flex gap-2">
          <label className="cursor-pointer">
            <input type="file" accept=".pdf,.epub,.txt" className="hidden" onChange={uploadFile} />
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700">
              <Upload className="w-4 h-4" /> {t('novels.import')}
            </span>
          </label>
          <Button variant="secondary" onClick={() => setPasteOpen(true)}>
            <ClipboardPaste className="w-4 h-4" /> {t('novels.paste')}
          </Button>
        </div>
      </div>

      {uploading && <ProgressBar indeterminate label={t('common.loading')} />}

      {isLoading ? (
        <CenterSpinner />
      ) : !data?.novels?.length ? (
        <EmptyState message={t('common.empty')} icon={FileText} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {data.novels.map((n) => (
            <LibraryCard
              key={n.id}
              kind="novel"
              title={n.title}
              meta={`${n.part_count} ${t('novels.part').toLowerCase()} · ${n.source_format}`}
              onOpen={() => navigate(`/novels/${n.id}`)}
              onRename={() => setToRename(n)}
              onDelete={() => setToDelete(n)}
            />
          ))}
        </div>
      )}

      <Modal open={pasteOpen} onClose={() => setPasteOpen(false)} title={t('novels.paste')}>
        <input
          value={pasteTitle}
          onChange={(e) => setPasteTitle(e.target.value)}
          placeholder="Başlık"
          className="w-full mb-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <textarea
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          rows={10}
          placeholder="Roman metnini buraya yapıştır..."
          className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
        />
        <Button className="w-full mt-3" onClick={createFromPaste} disabled={!pasteText.trim()}>
          {t('common.create')}
        </Button>
      </Modal>

      <RenameDialog
        open={!!toRename}
        initialValue={toRename?.title || ''}
        onClose={() => setToRename(null)}
        onSave={async (title) => {
          await novelsApi.update(toRename.id, { title });
          qc.invalidateQueries({ queryKey: ['novels'] });
        }}
      />

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          await novelsApi.remove(toDelete.id);
          qc.invalidateQueries({ queryKey: ['novels'] });
        }}
        title={toDelete?.title}
        message={t('common.areYouSure')}
      />
    </div>
  );
}
