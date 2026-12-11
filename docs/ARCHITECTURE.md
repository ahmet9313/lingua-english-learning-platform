# Architecture

Lingua is two npm workspaces: a React single-page app (`client/`) and an Express API with a local SQLite database (`server/`). In development Vite serves the client and proxies `/api` and `/uploads` to the server; in production the server serves the built client itself, so everything is one origin and one process.

```
Browser ──▶ Vite :5173 (dev only) ──proxy /api, /uploads──▶ Express :4000 ──▶ SQLite (server/data/app.db)
                                                                 ├──▶ uploads on disk (server/data/uploads)
                                                                 └──▶ AI providers / MyMemory / dictionary / Edge TTS
```

## Server (`server/src`)

| Folder | Role |
| --- | --- |
| `index.js` | Wires the app: security headers (helmet + CSP), compression, JSON body, `/uploads` static files, the `/api` router, and `client/dist` + SPA fallback when a build exists. |
| `config.js` | Loads `.env`, exposes every path and setting. `DATA_DIR` moves the database and uploads out of the repo. |
| `db/` | `index.js` opens SQLite (WAL, foreign keys) and exports `sql(text)` (a cache of prepared statements) and `tx(fn)`. `migrate.js` applies `migrations/NNN_*.sql` once each, in order, on every boot. `seed.js` loads the CEFR word list and the quote pool if they are missing. |
| `http/` | Cross-cutting HTTP pieces: JWT auth, typed errors and the error handler, an in-memory rate limiter for login/register, server-sent events, upload handling. |
| `lib/` | Pure helpers with no knowledge of Express or the schema: the three AI providers behind one `callAI`, prompt builders, quick translation + dictionary (cached in SQLite), text-to-speech (cached on disk), text splitting and pagination, file text extraction, encryption. |
| `services/` | Logic used by more than one router: word statuses and saved words, activity log and dashboard numbers, resolving the user's AI key. |
| `routes/` | One router per feature. Everything except `/api/auth` and `/api/health` requires a bearer token. |

### Rules the server follows

- **Ownership on every lookup.** An id from the client is never trusted on its own: manga pages and blocks are found through the user's series, novel parts and blocks through the user's novel, saved words by `user_id`. A foreign id answers 404.
- **Errors are thrown, not threaded.** Express 5 forwards rejected promises, so handlers throw `fail(status, message)` and one error handler turns that into `{ error }`. Messages are user-facing Turkish.
- **Aggregates in SQL.** List endpoints return counts in the same statement (no query per row); the dashboard is a handful of statements regardless of how much data there is.
- **AI calls use the user's own key.** Keys are stored AES-256-GCM encrypted and only a masked form is ever returned. `callAI` hides the provider differences (OpenAI and Gemini over `fetch`, Claude through the official SDK). Model output is parsed defensively (`parseJsonLoose`) and shaped before it is stored or returned.
- **Long jobs stream.** Page and part translation send progress as server-sent events over the POST response and stop when the client disconnects. Texts are translated in batches, not one request per sentence.
- **Uploads are inert.** Only raster images (and PDF/EPUB/TXT for novels) are accepted, stored under random names, and served with `nosniff`, a sandboxing CSP and long cache lifetimes.

### Data model (SQLite)

- `users`, `user_api_keys`
- `words` (seeded CEFR list) · `user_words` (lemma → `learning` / `known` per user; this is what colours words in every text)
- `saved_items` (+ `box`, `due_at` for spaced repetition) · `saved_sentences` · `saved_item_sentences`
- `stories` · `assistant_sessions` · `assistant_attempts`
- `manga_series` → `manga_pages` → `manga_blocks`
- `novels` → `novel_parts` → `novel_blocks`
- `practice_progress` · `activity_log` (one row per counted event; streak, study time and weekly numbers are derived from it)
- `daily_quote`, `daily_quote_pool` · `lookup_cache` (quick translations and dictionary entries)

## Client (`client/src`)

| Folder | Role |
| --- | --- |
| `main.jsx`, `router.jsx` | Entry point and the route table. Every page is loaded lazily; `pages/index.js` holds the dynamic imports so navigation links can preload a page on hover. |
| `pages/` | One file per screen, exporting `Component`. Workspaces (`manga/:id`, `novels/:id`) are marked `immersive`: they fill the viewport and bring their own toolbar. |
| `components/ui/` | The component kit: `Button`/`IconButton`, `Dialog` (native `<dialog>`, a bottom sheet on phones), `Menu` (Popover API), `feedback` (`toast`, `confirm`, `promptText`), and small pieces in `bits.jsx`. |
| `components/layout/AppShell.jsx` | Sidebar (collapsible; automatically compact on narrow screens), phone tab bar, focus mode, auth gate, route error screen. |
| `components/words/` | `WordCanvas` renders any text as selectable words; `WordSheet` is the lookup panel that opens for a selection. |
| `lib/` | `api.js` (fetch wrapper: token, typed errors, upload progress, SSE), `auth.js`, `queryClient.js`, `wordStatus.js`, `tts.js`, `ui.js` (theme, language, focus mode, reader size), `hooks.js`, `text.js`. |
| `i18n/` | `tr.json` ships in the main bundle; `en.json` loads on demand. |
| `styles/app.css` | Design tokens and the few hand-written classes. |

### State

- **Server state** is TanStack Query. Screens that edit (manga blocks, novel translations) treat the query cache as their working copy: edits are written into it immediately and saved in the background, so there is no second copy to keep in sync.
- **Client state** is a handful of tiny external stores (`createStore` / `useStore`): UI preferences, the TTS player, toasts and dialogs. Components subscribe to the slice they read.
- **Word statuses** live in one shared map (`lib/wordStatus.js`). Every `WordCanvas` on screen registers its lemmas; unknown ones are fetched in a single batched request per tick, and marking a word repaints every canvas at once.

### How word selection works

`WordCanvas` attaches one set of pointer listeners to its container. While the pointer moves, the selection highlight is applied directly to the DOM, so dragging never re-renders React. A mouse click or a tap selects one word; a mouse drag, a sideways swipe or a long-press-then-drag selects a phrase; vertical swipes keep scrolling the page. With the keyboard, focus the text, move with the arrow keys, extend with Shift, open with Enter. The canvas reports `(text, sentence)` and `WordSheet` does the rest: quick translation immediately, dictionary and AI analysis on demand, save as learning or known.

### Design system

Colours are semantic CSS variables defined once for light and once for dark (`--bg`, `--surface`, `--fg`, `--muted`, `--accent`, `--learn`, `--known`, `--danger`, …) and exposed to Tailwind as utilities (`bg-surface`, `text-muted`, `bg-accent`, `text-learn-text`, …). Components use only those names, which is why there are almost no `dark:` variants in the markup. Amber always means "learning" and green always means "known". Type is Newsreader (serif) for headings and reading text and Inter for the interface, both self-hosted variable fonts limited to the Latin and Latin Extended ranges.

### Performance notes

- Each route is its own chunk; framework code and icons are separate long-cached chunks; hashed assets are served `immutable`.
- Long texts and long lists use `content-visibility: auto`, so off-screen paragraphs and rows cost nothing to lay out.
- Novel text is fetched one part at a time (the next part is prefetched); lists never carry full text.
- Quick translations, dictionary entries and short TTS clips are cached on the server; recent audio is also kept in memory in the browser.
