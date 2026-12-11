// Client-only UI state (theme, language, layout). Persisted in localStorage.
import { createStore } from './store.js';

const read = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};

export const ui = createStore({
  theme: read('lingua_theme', 'system'), // light | dark | system
  lang: read('lingua_lang', 'tr'),
  navCollapsed: read('lingua_nav', 'open') === 'collapsed',
  focus: false, // distraction-free mode: hides all navigation
  readerSize: Number(read('lingua_reader_size', '19')),
});

const systemDark = matchMedia('(prefers-color-scheme: dark)');

function applyTheme(theme) {
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#161513' : '#faf9f6');
}
systemDark.addEventListener('change', () => applyTheme(ui.get().theme));

function applyReaderSize(px) {
  document.documentElement.style.setProperty('--reader-size', `${px / 16}rem`);
}
applyReaderSize(ui.get().readerSize);

export function setTheme(theme) {
  localStorage.setItem('lingua_theme', theme);
  // Cross-fade the whole page where the browser supports it.
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(() => applyTheme(theme));
  } else applyTheme(theme);
  ui.set({ theme });
}

export const isDark = () => document.documentElement.classList.contains('dark');

export function setNavCollapsed(navCollapsed) {
  localStorage.setItem('lingua_nav', navCollapsed ? 'collapsed' : 'open');
  ui.set({ navCollapsed });
}

export const setFocusMode = (focus) => ui.set({ focus });

export const READER_SIZES = [16, 17, 19, 21, 23];
export function setReaderSize(readerSize) {
  localStorage.setItem('lingua_reader_size', String(readerSize));
  applyReaderSize(readerSize);
  ui.set({ readerSize });
}
