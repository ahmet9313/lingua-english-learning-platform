import { createContext, useContext, useState, useCallback, useMemo } from 'react';
import tr from './locales/tr.json';
import en from './locales/en.json';

// To add a language: drop a `xx.json` here and register it in LOCALES.
const LOCALES = { tr, en };
export const AVAILABLE_LANGS = [
  { id: 'tr', label: 'Türkçe' },
  { id: 'en', label: 'English' },
];

const I18nContext = createContext(null);
const STORAGE_KEY = 'lingua_lang';

function lookup(obj, path) {
  return path.split('.').reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
}

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem(STORAGE_KEY) || 'tr');

  const changeLang = useCallback((next) => {
    setLang(next);
    localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
  }, []);

  const t = useCallback(
    (key, vars) => {
      let str = lookup(LOCALES[lang], key);
      if (str === undefined) str = lookup(LOCALES.en, key);
      if (str === undefined) return key;
      if (vars) for (const [k, v] of Object.entries(vars)) str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
      return str;
    },
    [lang]
  );

  const value = useMemo(() => ({ lang, changeLang, t }), [lang, changeLang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within I18nProvider');
  return ctx;
}
