import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2, Sparkles, GraduationCap, Check } from 'lucide-react';
import clsx from 'clsx';
import TTSButton from '../../components/tts/TTSButton';
import ConfirmDialog from '../../components/common/ConfirmDialog';
import { EmptyState, CenterSpinner } from '../../components/common/misc';
import { vocabApi } from '../../api/endpoints';
import { STATUS_BUBBLE } from '../../lib/wordStatus';
import { useI18n } from '../../i18n';

export default function SavedItems() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [toDelete, setToDelete] = useState(null);
  const [aiBusy, setAiBusy] = useState(null);

  const { data, isLoading } = useQuery({ queryKey: ['saved'], queryFn: vocabApi.saved });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['saved'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const setStatus = async (item, status) => {
    await vocabApi.updateSaved(item.id, { status });
    await vocabApi.setStatus(item.lemma, status);
    refresh();
  };

  const aiEdit = async (item) => {
    setAiBusy(item.id);
    try {
      await vocabApi.aiEdit(item.id, 'Zenginleştir: çeviri, anlam, cümledeki görev ve 2 örnek ekle.');
      refresh();
    } catch (e) {
      alert(e.message);
    } finally {
      setAiBusy(null);
    }
  };

  if (isLoading) return <CenterSpinner />;
  const items = data?.items || [];

  return (
    <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('saved.title')}</h1>

      {!items.length ? (
        <EmptyState message={t('saved.noItems')} />
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const detail = item.ai_detail;
            return (
              <div key={item.id} className="bg-white dark:bg-slate-800 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-lg">{item.lemma}</h3>
                      <span className={clsx('text-[10px] px-2 py-0.5 rounded font-bold uppercase', STATUS_BUBBLE[item.status])}>
                        {item.status === 'known' ? t('saved.known') : t('saved.learning')}
                      </span>
                    </div>
                    <p className="text-indigo-600 dark:text-indigo-400 font-medium">
                      {item.quick_translation || detail?.translation || '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <TTSButton text={item.lemma} size="sm" />
                    <button onClick={() => setToDelete(item)} className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {detail?.meaning && <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">{detail.meaning}</p>}

                {/* sentences this word appears in */}
                {item.sentences?.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {item.sentences.map((s) => (
                      <p key={s.id} className="text-xs text-slate-500 italic border-l-2 border-slate-200 dark:border-slate-600 pl-2">
                        {s.sentence}
                      </p>
                    ))}
                  </div>
                )}

                {detail?.examples?.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {detail.examples.map((ex, i) => (
                      <div key={i} className="text-xs bg-slate-50 dark:bg-slate-900/50 rounded p-2">
                        <span className="font-semibold">{ex.en}</span>
                        <span className="text-blue-500 ml-2">{ex.tr}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-700">
                  <button onClick={() => setStatus(item, 'learning')} className="text-xs font-bold text-amber-600 flex items-center gap-1">
                    <GraduationCap className="w-3.5 h-3.5" /> {t('saved.learning')}
                  </button>
                  <button onClick={() => setStatus(item, 'known')} className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> {t('saved.known')}
                  </button>
                  <button onClick={() => aiEdit(item)} disabled={aiBusy === item.id} className="text-xs font-bold text-indigo-600 flex items-center gap-1 ml-auto">
                    <Sparkles className={clsx('w-3.5 h-3.5', aiBusy === item.id && 'animate-spin')} /> {t('saved.aiEdit')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={async () => {
          await vocabApi.removeSaved(toDelete.id);
          refresh();
        }}
        message={`"${toDelete?.lemma}" ${t('common.delete').toLowerCase()}?`}
      />
    </div>
  );
}
