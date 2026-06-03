// Word learning status → colors used everywhere (bubble + text modes).
// unseen: hiç görülmemiş | learning: öğreniyor | known: biliyor
export const WORD_STATUS = ['unseen', 'learning', 'known'];

export const STATUS_BUBBLE = {
  unseen:
    'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700',
  learning:
    'bg-amber-100 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200',
  known:
    'bg-emerald-100 dark:bg-emerald-900/40 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200',
};

// Underline colors for text mode (keeps text readable, status as accent)
export const STATUS_TEXT = {
  unseen: '',
  learning: 'underline decoration-amber-400 decoration-2 underline-offset-2',
  known: 'underline decoration-emerald-400 decoration-2 underline-offset-2',
};

export function normalizeLemma(raw) {
  return String(raw || '')
    .toLowerCase()
    .trim()
    .replace(/^[^\w'’-]+|[^\w'’-]+$/g, '');
}
