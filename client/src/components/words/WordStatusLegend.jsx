import { useI18n } from '../../i18n';

// Color legend for word statuses (used on word list + texts).
export default function WordStatusLegend() {
  const { t } = useI18n();
  const items = [
    { key: 'unseen', label: t('dashboard.wordsUnseen'), cls: 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600' },
    { key: 'learning', label: t('saved.learning'), cls: 'bg-amber-200 dark:bg-amber-800 border border-amber-400' },
    { key: 'known', label: t('saved.known'), cls: 'bg-emerald-200 dark:bg-emerald-800 border border-emerald-400' },
  ];
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
      <span className="font-semibold">{t('words.legend')}:</span>
      {items.map((it) => (
        <span key={it.key} className="flex items-center gap-1.5">
          <span className={`w-3 h-3 rounded ${it.cls}`} />
          {it.label}
        </span>
      ))}
    </div>
  );
}
