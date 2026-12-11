// Small presentational pieces shared by every page.
import { Inbox, LoaderCircle, Search, Square, Volume2, X } from 'lucide-react';
import { useId } from 'react';
import { useT } from '../../i18n/index.js';
import { cn } from '../../lib/cn.js';
import { speak, stopSpeaking, useSpeech } from '../../lib/tts.js';
import { IconButton } from './Button.jsx';

export function Spinner({ className }) {
  return <LoaderCircle className={cn('animate-spin', className || 'size-5')} aria-hidden />;
}

export function Skeleton({ className, style }) {
  return <div className={cn('skeleton', className)} style={style} aria-hidden />;
}

/** Standard page frame: constrained width, serif title, optional actions. */
export function Page({ title, subtitle, actions, width = 'max-w-5xl', children }) {
  return (
    <div className={cn('mx-auto w-full px-4 pb-10 pt-6 sm:px-6 md:pt-9', width)}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-serif text-[1.75rem] font-semibold leading-tight tracking-tight md:text-[2rem]">{title}</h1>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, message, children }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-raised text-faint">
        <Icon className="size-6" aria-hidden />
      </span>
      {title && <h2 className="font-serif text-lg font-semibold">{title}</h2>}
      {message && <p className="mt-1 max-w-sm text-sm text-muted">{message}</p>}
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  const t = useT();
  return (
    <EmptyState title={t('common.loadFailed')} message={error?.message}>
      {onRetry && (
        <button className="text-sm font-semibold text-accent-text hover:underline" onClick={onRetry}>
          {t('common.retry')}
        </button>
      )}
    </EmptyState>
  );
}

/** Single-choice control (icons and/or labels). Arrow keys are handled natively by the radios. */
export function Segmented({ value, onChange, options, label, size = 'md', className }) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex rounded-[0.625rem] bg-raised p-0.5', className)}>
      {options.map((opt) => {
        const checked = opt.value === value;
        const Icon = opt.icon;
        return (
          <label
            key={opt.value}
            title={opt.title || (Icon && !opt.showLabel ? opt.label : undefined)}
            className={cn(
              'relative flex flex-auto cursor-pointer items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors',
              'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent',
              size === 'sm' ? 'h-7 min-w-7 px-2.5 text-xs' : 'h-9 min-w-9 px-3.5 text-[0.8125rem]',
              checked ? 'bg-surface text-fg shadow-card' : 'text-muted hover:text-fg'
            )}
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={checked}
              onChange={(e) => {
                onChange(opt.value);
                // Chosen with the mouse / a tap: give the arrow keys back to the page (page turning).
                // Keyboard users keep focus, so arrows keep moving through the options.
                if (!e.target.matches(':focus-visible')) e.target.blur();
              }}
            />
            {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
            {Icon && !opt.showLabel ? <span className="sr-only">{opt.label}</span> : <span className="whitespace-nowrap">{opt.label}</span>}
          </label>
        );
      })}
    </div>
  );
}

export function Progress({ value, label, indeterminate = false, tone = 'accent', className }) {
  const pct = Math.max(0, Math.min(100, Math.round(value || 0)));
  return (
    <div className={className}>
      {label && (
        <div className="mb-1.5 flex justify-between gap-3 text-xs font-medium text-muted">
          <span className="truncate">{label}</span>
          {!indeterminate && <span className="tabular-nums">%{pct}</span>}
        </div>
      )}
      <div
        className="h-1.5 overflow-hidden rounded-full bg-raised"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={indeterminate ? undefined : pct}
      >
        {indeterminate ? (
          <div className="h-full w-2/5 animate-slide rounded-full bg-accent" />
        ) : (
          <div className={cn('h-full rounded-full transition-[width] duration-300', tone === 'known' ? 'bg-known' : 'bg-accent')} style={{ width: `${pct}%` }} />
        )}
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder, className }) {
  const t = useT();
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
      <input
        type="search"
        className="field pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
        value={value}
        placeholder={placeholder || t('common.search')}
        aria-label={placeholder || t('common.search')}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-faint hover:text-fg" aria-label={t('common.clear')} onClick={() => onChange('')}>
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

const CEFR_TONE = {
  a1: 'bg-known-soft text-known-text',
  a2: 'bg-known-soft text-known-text',
  b1: 'bg-accent-soft text-accent-text',
  b2: 'bg-accent-soft text-accent-text',
  c1: 'bg-learn-soft text-learn-text',
  c2: 'bg-learn-soft text-learn-text',
};

export function CefrBadge({ level }) {
  if (!level) return null;
  return <span className={cn('rounded-md px-1.5 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide', CEFR_TONE[level])}>{level}</span>;
}

export function StatusBadge({ status }) {
  const t = useT();
  if (status !== 'learning' && status !== 'known') return null;
  return (
    <span className={cn('rounded-md px-1.5 py-0.5 text-[0.6875rem] font-semibold', status === 'known' ? 'bg-known-soft text-known-text' : 'bg-learn-soft text-learn-text')}>
      {t(`status.${status}`)}
    </span>
  );
}

export function Avatar({ user, className = 'size-9 text-sm' }) {
  return user?.avatar_path ? (
    <img src={user.avatar_path} alt="" className={cn('shrink-0 rounded-full object-cover', className)} />
  ) : (
    <span className={cn('grid shrink-0 place-items-center rounded-full bg-accent-soft font-bold text-accent-text', className)} aria-hidden>
      {(user?.username || '?')[0].toUpperCase()}
    </span>
  );
}

/** Reads `text` aloud; press again to stop. */
export function SpeakButton({ text, size = 'md', className, label }) {
  const t = useT();
  const id = useId();
  const { active, loading } = useSpeech(id);
  return (
    <IconButton
      label={active ? t('tts.stop') : label || t('tts.play')}
      size={size}
      active={active}
      disabled={!text?.trim()}
      className={className}
      onClick={() => (active || loading ? stopSpeaking() : speak(text, id))}
    >
      {loading ? <Spinner className="" /> : active ? <Square className="fill-current" /> : <Volume2 />}
    </IconButton>
  );
}
