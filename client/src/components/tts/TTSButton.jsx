import { Volume2, Square } from 'lucide-react';
import clsx from 'clsx';
import { useTTS } from '../../hooks/useTTS';

// Dumb button that reads `text` aloud via the unified useTTS hook.
export default function TTSButton({ text, className, size = 'md' }) {
  const { speak, stop, speaking } = useTTS();
  const dim = size === 'sm' ? 'p-1.5' : 'p-2';
  const icon = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';
  return (
    <button
      onClick={() => (speaking ? stop() : speak(text))}
      disabled={!text}
      className={clsx(
        'rounded-lg transition-colors disabled:opacity-40',
        speaking
          ? 'bg-indigo-600 text-white'
          : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600',
        dim,
        className
      )}
      title="Sesli oku"
    >
      {speaking ? <Square className={icon} /> : <Volume2 className={icon} />}
    </button>
  );
}
