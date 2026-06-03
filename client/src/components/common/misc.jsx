import { Loader2, Search, Inbox } from 'lucide-react';
import clsx from 'clsx';
import { CEFR_COLORS } from '../../lib/cefr';

export function Spinner({ className }) {
  return <Loader2 className={clsx('animate-spin', className || 'w-5 h-5')} />;
}

export function CenterSpinner({ label }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-400">
      <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-3" />
      {label && <p className="text-sm font-medium">{label}</p>}
    </div>
  );
}

export function EmptyState({ message, icon: Icon = Inbox }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center text-slate-400">
      <Icon className="w-12 h-12 mb-3 opacity-30" />
      <p className="text-sm max-w-xs">{message}</p>
    </div>
  );
}

export function SearchBar({ value, onChange, placeholder }) {
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full pl-9 pr-3 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
      />
    </div>
  );
}

export function CefrBadge({ level }) {
  if (!level) return null;
  return (
    <span className={clsx('px-1.5 py-0.5 rounded text-[10px] font-bold uppercase', CEFR_COLORS[level])}>
      {level}
    </span>
  );
}
