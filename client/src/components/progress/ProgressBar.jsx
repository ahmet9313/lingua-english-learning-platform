import clsx from 'clsx';

// Global % feedback component, reused on every page (manga/novel translate,
// library save, story generation). Pass indeterminate for unknown-duration jobs.
export default function ProgressBar({ value = 0, label, indeterminate = false, className }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={clsx('w-full', className)}>
      {(label || !indeterminate) && (
        <div className="flex justify-between items-center mb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <span>{label}</span>
          {!indeterminate && <span>%{pct}</span>}
        </div>
      )}
      <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
        {indeterminate ? (
          <div className="h-full w-1/3 bg-indigo-500 rounded-full animate-[indeterminate_1.2s_ease-in-out_infinite]" />
        ) : (
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
      <style>{`@keyframes indeterminate { 0% { transform: translateX(-100%);} 100% { transform: translateX(300%);} }`}</style>
    </div>
  );
}
