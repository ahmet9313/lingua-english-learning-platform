// Imperative feedback: toast(), confirm(), promptText() — callable from anywhere.
// <FeedbackHost /> (mounted once in the app root) renders them.
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { t, useT } from '../../i18n/index.js';
import { cn } from '../../lib/cn.js';
import { createStore, useStore } from '../../lib/store.js';
import { Button } from './Button.jsx';
import { Dialog } from './Dialog.jsx';

const store = createStore({ toasts: [], modal: null });
let nextId = 1;

function dismiss(id) {
  store.set((s) => ({ ...s, toasts: s.toasts.filter((x) => x.id !== id) }));
}

/** toast('Saved') · toast.error(err) · toast('Deleted', { action: { label, onClick } }) */
export function toast(message, { type = 'info', action, duration = 4000 } = {}) {
  const id = nextId++;
  store.set((s) => ({ ...s, toasts: [...s.toasts.slice(-2), { id, message, type, action }] }));
  setTimeout(() => dismiss(id), action ? 7000 : duration);
  return id;
}
toast.success = (message, opts) => toast(message, { ...opts, type: 'success' });
toast.error = (error, opts) => {
  if (error?.name === 'AbortError') return;
  return toast(typeof error === 'string' ? error : error?.message || t('common.error'), { duration: 6000, ...opts, type: 'error' });
};

/** await confirm({ title, message, confirmLabel, danger }) → boolean */
export const confirm = (options) => new Promise((resolve) => store.set({ modal: { kind: 'confirm', resolve, ...options } }));

/** await promptText({ title, label, initialValue, placeholder, confirmLabel }) → string | null */
export const promptText = (options) => new Promise((resolve) => store.set({ modal: { kind: 'prompt', resolve, ...options } }));

const ICONS = { info: Info, success: CircleCheck, error: CircleAlert };
const TONES = { info: 'text-accent-text', success: 'text-known-text', error: 'text-danger-text' };

function Toasts() {
  const toasts = useStore(store, (s) => s.toasts);
  const tr = useT();
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 px-3 pb-[calc(env(safe-area-inset-bottom)+5rem)] md:pb-6"
      role="region"
      aria-live="polite"
      aria-label={tr('common.notifications')}
    >
      {toasts.map((item) => {
        const Icon = ICONS[item.type];
        return (
          <div
            key={item.id}
            role={item.type === 'error' ? 'alert' : 'status'}
            className="pointer-events-auto flex w-full max-w-md animate-rise items-start gap-3 rounded-xl border border-line bg-surface py-3 pl-4 pr-2 shadow-pop"
          >
            <Icon className={cn('mt-0.5 size-5 shrink-0', TONES[item.type])} aria-hidden />
            <p className="min-w-0 flex-1 text-sm leading-snug break-words">{item.message}</p>
            {item.action && (
              <button
                className="shrink-0 rounded-md px-2 py-0.5 text-sm font-semibold text-accent-text hover:bg-accent-soft"
                onClick={() => {
                  item.action.onClick();
                  dismiss(item.id);
                }}
              >
                {item.action.label}
              </button>
            )}
            <button className="shrink-0 rounded-md p-1 text-faint hover:text-fg" aria-label={tr('common.close')} onClick={() => dismiss(item.id)}>
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function Modal() {
  const modal = useStore(store, (s) => s.modal);
  const tr = useT();
  const [last, setLast] = useState(modal); // keeps content during the closing animation
  const [value, setValue] = useState('');
  useEffect(() => {
    if (modal) {
      setLast(modal);
      setValue(modal.initialValue || '');
    }
  }, [modal]);

  const m = modal || last;
  const close = (result) => {
    modal?.resolve(result);
    store.set({ modal: null });
  };
  if (!m) return null;
  const isPrompt = m.kind === 'prompt';
  const submit = () => (isPrompt ? value.trim() && close(value.trim()) : close(true));

  return (
    <Dialog
      open={!!modal}
      onClose={() => close(isPrompt ? null : false)}
      title={m.title || tr('common.areYouSure')}
      width="26rem"
      footer={
        <>
          <Button variant="secondary" onClick={() => close(isPrompt ? null : false)}>
            {tr('common.cancel')}
          </Button>
          <Button variant={m.danger ? 'danger' : 'primary'} onClick={submit} disabled={isPrompt && !value.trim()}>
            {m.confirmLabel || (isPrompt ? tr('common.save') : tr('common.confirm'))}
          </Button>
        </>
      }
    >
      {isPrompt ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="label" htmlFor="prompt-input">
            {m.label}
          </label>
          <input id="prompt-input" className="field" autoFocus value={value} maxLength={m.maxLength || 120} placeholder={m.placeholder} onChange={(e) => setValue(e.target.value)} />
        </form>
      ) : (
        <div className="flex gap-3">
          {m.danger && (
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger-soft text-danger-text">
              <TriangleAlert className="size-5" aria-hidden />
            </span>
          )}
          <p className="self-center text-sm text-muted">{m.message}</p>
        </div>
      )}
    </Dialog>
  );
}

export function FeedbackHost() {
  return (
    <>
      <Modal />
      <Toasts />
    </>
  );
}
