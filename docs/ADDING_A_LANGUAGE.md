# Adding a language

There are two different things called "language" here.

## A. Interface language (menus, buttons, messages)

1. Copy `client/src/i18n/en.json` to `client/src/i18n/xx.json` and translate the values. Keep the keys and the `{placeholders}` exactly as they are.
2. Register it in `client/src/i18n/index.js`:

   ```js
   const LOADERS = { en: () => import('./en.json'), xx: () => import('./xx.json') };
   export const LANGS = [
     { id: 'tr', label: 'Türkçe' },
     { id: 'en', label: 'English' },
     { id: 'xx', label: 'Xxxxx' },
   ];
   ```

3. Allow the new code on the server: the `ui_language` check in `server/src/routes/profile.js`.

Turkish is bundled with the app; every other locale is downloaded only when selected. A key that is missing from a locale falls back to Turkish, so a partial translation never shows raw keys.

Error messages produced by the server are Turkish only.

## B. The language being learned, or the language it is explained in

The app teaches **English** to **Turkish** speakers, and that pair is assumed in a few places. Changing it means touching:

| What | Where |
| --- | --- |
| Word list and its meanings | `server/src/seed/words_en.json` (`lemma`, `cefr`, `pos`, `base_meaning_tr`) |
| Story, grading, analysis, OCR and translation prompts | `server/src/lib/prompts.js` |
| Quick translation direction (`en|tr`) and the dictionary source | `server/src/lib/translate.js` |
| Voices offered for text-to-speech | `server/src/lib/tts.js` (`VOICES`) |
| Sentence splitting locale | `server/src/lib/text.js` (`Intl.Segmenter('en', …)`) |
| `lang="en"` / `lang="tr"` attributes on reading text and inputs | pages and `components/words/` |

Word matching itself is language-neutral (`normalizeLemma` is Unicode-aware), so statuses and saved words work for any script that separates words with spaces.
