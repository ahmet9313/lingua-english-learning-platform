import { X } from 'lucide-react';
import clsx from 'clsx';

export default function Modal({ open, onClose, title, children, maxWidth = 'max-w-lg' }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 md:p-4 bg-slate-900/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className={clsx(
          'bg-white dark:bg-slate-800 rounded-2xl shadow-2xl w-full overflow-hidden relative border border-slate-100 dark:border-slate-700 flex flex-col max-h-[90vh]',
          maxWidth
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="px-5 md:px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
            <h2 className="font-bold text-slate-900 dark:text-white">{title}</h2>
            <button onClick={onClose} className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full">
              <X className="w-5 h-5 text-slate-400" />
            </button>
          </div>
        )}
        {!title && (
          <button onClick={onClose} className="absolute top-3 right-3 z-10 p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        )}
        <div className="overflow-y-auto custom-scrollbar p-5 md:p-6">{children}</div>
      </div>
    </div>
  );
}
