import { useId, useRef } from 'react';
import { cn } from '../../lib/cn.js';

/**
 * Dropdown menu on the Popover API: light-dismiss, Esc and top-layer stacking are native.
 * `trigger` is a render function receiving the props to spread on the trigger button.
 */
export function Menu({ trigger, children, align = 'end', className }) {
  const id = useId();
  const pop = useRef(null);
  const anchor = useRef(null);

  const place = (e) => {
    if (e.newState !== 'open') return;
    const el = pop.current;
    const r = anchor.current.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = align === 'end' ? r.right - w : r.left;
    const below = r.bottom + 6 + h <= innerHeight - 8;
    el.style.left = `${Math.max(8, Math.min(left, innerWidth - w - 8))}px`;
    el.style.top = `${below ? r.bottom + 6 : Math.max(8, r.top - h - 6)}px`;
  };

  return (
    <>
      {trigger({ ref: anchor, popoverTarget: id, 'aria-haspopup': 'menu' })}
      <div
        ref={pop}
        id={id}
        popover="auto"
        role="menu"
        onToggle={place}
        onClick={(e) => e.target.closest('[role="menuitem"]') && pop.current.hidePopover()}
        className={cn(
          'fixed inset-auto m-0 min-w-48 rounded-xl border border-line bg-surface p-1.5 text-fg shadow-pop',
          'opacity-0 transition-[opacity,display,overlay] duration-150 transition-discrete open:opacity-100 starting:open:opacity-0',
          className
        )}
      >
        {children}
      </div>
    </>
  );
}

export function MenuItem({ icon: Icon, danger = false, children, className, ...props }) {
  return (
    <button
      type="button"
      role="menuitem"
      className={cn(
        'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium disabled:opacity-50',
        danger ? 'text-danger-text hover:bg-danger-soft' : 'hover:bg-raised',
        className
      )}
      {...props}
    >
      {Icon && <Icon className="size-4 shrink-0 opacity-80" aria-hidden />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </button>
  );
}

export const MenuSeparator = () => <div className="my-1.5 h-px bg-line" role="separator" />;
