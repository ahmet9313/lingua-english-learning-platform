import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useT } from '../../i18n/index.js';
import { IconButton } from './Button.jsx';

/**
 * Modal on desktop, bottom sheet on phones. Built on the native <dialog>:
 * focus trapping, Esc, inert background and the top layer come from the browser.
 */
export function Dialog({ open, onClose, title, description, children, footer, width = '32rem' }) {
  const t = useT();
  const ref = useRef(null);
  const titleId = useId();
  const pressedBackdrop = useRef(false);
  // Keep the content mounted through the closing transition, then drop it (resets inner state).
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    const dialog = ref.current;
    if (open) {
      setMounted(true);
      if (!dialog.open) dialog.showModal();
    } else {
      if (dialog.open) dialog.close();
      const id = setTimeout(() => setMounted(false), 240);
      return () => clearTimeout(id);
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      style={{ '--dialog-w': width }}
      aria-labelledby={title ? titleId : undefined}
      onClose={() => open && onClose()}
      // Backdrop click closes — but only a click that also *started* on the backdrop, so the
      // click a browser synthesizes after the tap that opened the dialog can never close it.
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (e.target === ref.current && pressedBackdrop.current) onClose();
        pressedBackdrop.current = false;
      }}
    >
      {mounted && (
        <>
          <header className="flex items-start gap-3 px-5 pt-4 pb-3 sm:px-6 sm:pt-5">
            <div className="min-w-0 flex-1">
              {title && (
                <h2 id={titleId} className="font-serif text-xl font-semibold leading-snug tracking-tight break-words">
                  {title}
                </h2>
              )}
              {description && <p className="mt-1 text-sm text-muted">{description}</p>}
            </div>
            <IconButton label={t('common.close')} size="sm" onClick={onClose} className="-mr-1.5 -mt-0.5">
              <X />
            </IconButton>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 sm:px-6">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-line bg-bg/60 px-5 py-3 sm:px-6">{footer}</footer>}
        </>
      )}
    </dialog>
  );
}
