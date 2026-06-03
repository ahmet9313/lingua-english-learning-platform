import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, Type } from 'lucide-react';
import clsx from 'clsx';
import { vocabApi } from '../../api/endpoints';
import { CEFR_LEVELS } from '../../lib/cefr';
import { STATUS_BUBBLE } from '../../lib/wordStatus';
import WordStatusLegend from '../../components/words/WordStatusLegend';
import { CenterSpinner } from '../../components/common/misc';
import { useI18n } from '../../i18n';

export default function WordListBrowser() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [level, setLevel] = useState('a1');
  const [mode, setMode] = useState('bubble');
  const [selected, setSelected] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['words', level],
    queryFn: () => vocabApi.words(level),
  });

  const cycleStatus = async (word) => {
    const order = { unseen: 'learning', learning: 'known', known: 'unseen' };
    const next = order[word.status] || 'learning';
    await vocabApi.setStatus(word.lemma, next);
    qc.invalidateQueries({ queryKey: ['words', level] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const setStatus = async (word, status) => {
    await vocabApi.setStatus(word.lemma, status);
    qc.invalidateQueries({ queryKey: ['words', level] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    setSelected(null);
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">{t('words.title')}</h1>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CEFR_LEVELS.map((l) => (
            <button
              key={l}
              onClick={() => setLevel(l)}
              className={clsx(
                'px-3 py-1.5 rounded-lg text-sm font-bold uppercase',
                level === l ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
              )}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="flex bg-slate-100 dark:bg-slate-700 rounded-lg p-0.5">
          <button onClick={() => setMode('bubble')} className={clsx('p-1.5 rounded', mode === 'bubble' && 'bg-white dark:bg-slate-600')}>
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button onClick={() => setMode('text')} className={clsx('p-1.5 rounded', mode === 'text' && 'bg-white dark:bg-slate-600')}>
            <Type className="w-4 h-4" />
          </button>
        </div>
      </div>

      <WordStatusLegend />

      {isLoading ? (
        <CenterSpinner />
      ) : mode === 'bubble' ? (
        <div className="flex flex-wrap gap-2">
          {data?.words?.map((w) => (
            <button
              key={w.id}
              onClick={() => setSelected(w)}
              className={clsx('px-3 py-1.5 rounded-lg text-sm font-medium transition-colors', STATUS_BUBBLE[w.status])}
              title={w.base_meaning_tr}
            >
              {w.lemma}
            </button>
          ))}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700">
          {data?.words?.map((w) => (
            <button key={w.id} onClick={() => cycleStatus(w)} className="w-full flex items-center justify-between p-3 text-left hover:bg-slate-50 dark:hover:bg-slate-700/50">
              <div>
                <span className="font-semibold">{w.lemma}</span>
                <span className="text-sm text-slate-400 ml-2">{w.base_meaning_tr}</span>
              </div>
              <span className={clsx('text-xs px-2 py-0.5 rounded font-bold', STATUS_BUBBLE[w.status])}>{w.status}</span>
            </button>
          ))}
        </div>
      )}

      {/* status picker popover (bubble mode) */}
      {selected && (
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-4 bg-slate-900/50" onClick={() => setSelected(null)}>
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-5 w-full max-w-xs" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg mb-1">{selected.lemma}</h3>
            <p className="text-sm text-slate-400 mb-4">{selected.base_meaning_tr}</p>
            <div className="space-y-2">
              <button onClick={() => setStatus(selected, 'known')} className="w-full py-2 rounded-lg bg-emerald-100 text-emerald-700 font-bold text-sm dark:bg-emerald-900/40 dark:text-emerald-300">
                {t('words.iKnow')}
              </button>
              <button onClick={() => setStatus(selected, 'learning')} className="w-full py-2 rounded-lg bg-amber-100 text-amber-700 font-bold text-sm dark:bg-amber-900/40 dark:text-amber-300">
                {t('words.iLearn')}
              </button>
              <button onClick={() => setStatus(selected, 'unseen')} className="w-full py-2 rounded-lg bg-slate-100 text-slate-500 font-bold text-sm dark:bg-slate-700">
                {t('words.reset')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
