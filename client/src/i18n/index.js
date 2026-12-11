// Tiny i18n: Turkish ships in the main bundle, other locales load on demand.
// To add a language: drop `xx.json` next to this file and register it in LOADERS + LANGS.
import { ui } from '../lib/ui.js';
import { useStore } from '../lib/store.js';
import tr from './tr.json';

const dictionaries = { tr };
const LOADERS = { en: () => import('./en.json') };

export const LANGS = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
];

export async function setLang(lang) {
  if (!dictionaries[lang]) {
    if (!LOADERS[lang]) return;
    dictionaries[lang] = (await LOADERS[lang]()).default;
  }
  localStorage.setItem('lingua_lang', lang);
  document.documentElement.lang = lang;
  ui.set({ lang });
}

/** Call once before first render so a saved non-default language never flashes Turkish. */
export const initI18n = () => (ui.get().lang === 'tr' ? Promise.resolve() : setLang(ui.get().lang).catch(() => ui.set({ lang: 'tr' })));

const lookup = (dict, key) => key.split('.').reduce((node, part) => node?.[part], dict);

export function t(key, vars) {
  let text = lookup(dictionaries[ui.get().lang], key) ?? lookup(tr, key);
  if (typeof text !== 'string') return key;
  if (vars) for (const [name, value] of Object.entries(vars)) text = text.replaceAll(`{${name}}`, value);
  return text;
}

/** Subscribes the component to language changes and returns `t`. */
export function useT() {
  useStore(ui, (s) => s.lang);
  return t;
}
