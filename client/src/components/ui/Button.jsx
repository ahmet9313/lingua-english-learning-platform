import { LoaderCircle } from 'lucide-react';
import { Link } from 'react-router';
import { cn } from '../../lib/cn.js';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-[0.625rem] font-semibold whitespace-nowrap select-none ' +
  'transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] ' +
  'disabled:opacity-50 disabled:active:scale-100 [&_svg]:shrink-0';

const VARIANTS = {
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover shadow-card',
  secondary: 'bg-surface text-fg border border-line-strong hover:bg-raised',
  soft: 'bg-accent-soft text-accent-text hover:brightness-95 dark:hover:brightness-110',
  ghost: 'text-muted hover:text-fg hover:bg-raised',
  danger: 'bg-danger text-white hover:brightness-95',
  known: 'bg-known-soft text-known-text border border-known/40 hover:brightness-95 dark:hover:brightness-110',
  learn: 'bg-learn-soft text-learn-text border border-learn/40 hover:brightness-95 dark:hover:brightness-110',
};

const SIZES = {
  sm: 'h-8 px-3 text-[0.8125rem] [&_svg]:size-4',
  md: 'h-10 px-4 text-sm [&_svg]:size-[1.125rem]',
  lg: 'h-12 px-5 text-base [&_svg]:size-5',
};

export const buttonClass = ({ variant = 'primary', size = 'md', className } = {}) =>
  cn(BASE, VARIANTS[variant], SIZES[size], className);

export function Button({ variant, size, className, loading = false, disabled, children, type = 'button', ...props }) {
  return (
    <button type={type} className={buttonClass({ variant, size, className })} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <LoaderCircle className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className, ...props }) {
  return <Link className={buttonClass({ variant, size, className })} {...props} />;
}

const ICON_SIZES = { sm: 'size-8 [&_svg]:size-4', md: 'size-10 [&_svg]:size-[1.125rem]' };

/** Icon-only button. `label` is required: it is the accessible name and the tooltip. */
export function IconButton({ label, size = 'md', variant = 'ghost', active = false, className, children, type = 'button', ...props }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(BASE, ICON_SIZES[size], 'shrink-0 px-0', VARIANTS[variant], active && 'bg-accent-soft text-accent-text hover:text-accent-text', className)}
      {...props}
    >
      {children}
    </button>
  );
}
