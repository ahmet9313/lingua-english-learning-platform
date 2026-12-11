# AGENTS.md

Guidance for coding agents (and humans in a hurry) working in this repository.

## What this is

Lingua is a self-hosted English-learning app for Turkish speakers: AI story generation, manga and novel translation workspaces, tap-a-word lookup, a saved-word list, and spaced-repetition practice. npm workspaces monorepo: `client/` (React SPA) and `server/` (Express + SQLite). No TypeScript, no test runner, no linter configured.

## Commands

```bash
npm install          # repo root; installs both workspaces
npm run dev          # API on :4000 (node --watch) + Vite on :5173 (proxies /api and /uploads)
npm run build        # client/dist
npm start            # production: the server also serves client/dist (needs a real JWT_SECRET)
npm run seed         # re-run seeding only (it also runs on every boot; idempotent)
```

Node 22+ is required (`process.loadEnvFile`, `node --watch`, top-level await).

To work against a throwaway database, start the server with `DATA_DIR=/some/tmp/dir PORT=4100` and Vite with `VITE_BACKEND=http://localhost:4100`. Never point experiments at `server/data/` — that is the user's real data.

## Layout

```
server/src/
  index.js        app wiring: security headers, /uploads, /api router, client/dist in production
  config.js       env + paths (the only place that reads process.env, except AI model defaults in lib/ai.js)
  db/             better-sqlite3 handle, sql() statement cache, tx(), migrations/NNN_*.sql, seed
  http/           auth (JWT), errors (fail/must/toId + error handler), rateLimit, sse, upload (multer)
  lib/            pure helpers: ai (3 providers), prompts, translate, tts, text, paginate, extractText, crypto
  services/       logic shared by several routers: vocab, stats, aiKeys
  routes/         one router per feature, mounted in index.js
client/src/
  main.jsx, router.jsx   entry + lazy route table (pages/index.js holds the dynamic imports)
  pages/                 one file per screen, each exports `Component`
  components/ui/         Button, Dialog, Menu, feedback (toast/confirm/promptText), bits (small pieces)
  components/layout/     AppShell (sidebar, mobile tab bar, focus mode)
  components/words/      WordCanvas (selectable text) + WordSheet (lookup panel)
  lib/                   api (fetch wrapper), auth, queryClient, wordStatus, tts, ui (theme…), hooks, text
  i18n/                  tr.json (bundled), en.json (lazy), index.js
  styles/app.css         design tokens + the few hand-written component classes
```

## Conventions that matter

**Server**
- Express 5: async handlers may simply `throw`. Use `throw fail(status, message)`; `must(row)` turns a missing row into 404; `toId(param)` validates ids.
- **Every id that comes from the client must be resolved through the signed-in user** (`seriesOf`, `pageOf`, `blockOf`, `novelOf`, `partOf`, or `... AND user_id = ?`). Do not look rows up by id alone.
- SQL goes through `sql('…').get/all/run(...)` (cached prepared statements, always parameterised) and `tx(() => { … })()` for multi-statement writes.
- Schema changes: add `server/src/db/migrations/NNN_name.sql`. Never edit an applied migration.
- AI: `requireAIKey(userId)` → `callAI({ ...cred, system, prompt, json?, image? })`. Prompts live in `lib/prompts.js`. Claude goes through the official `@anthropic-ai/sdk`; do not send `temperature` or `thinking` to it. Model output is untrusted text: parse with `parseJsonLoose`, validate shape, never trust lengths.
- Long AI jobs stream progress with `openSSE(req, res)`; stop work when `stream.closed`.
- User-facing error messages are written in Turkish.

**Client**
- Server state lives in TanStack Query; client-only state in the tiny stores under `lib/` (`createStore`/`useStore`). No Context providers, no Redux.
- Styling: semantic Tailwind tokens only (`bg-surface`, `text-muted`, `border-line`, `bg-accent`, `text-learn-text`, `bg-known-soft`…). They switch with the theme, so `dark:` variants are almost never needed. Do not introduce raw palette colours. Amber = "learning", green = "known" — reserved, do not reuse them for decoration.
- No `tailwind-merge`: when passing `className` to a kit component, do not pass a utility that conflicts with one it already sets (e.g. `hidden` onto something that is `inline-flex`); wrap it instead.
- Every user-visible string goes through `t('section.key')` and must exist in **both** `i18n/tr.json` and `i18n/en.json`.
- Never render model or user text as HTML (`dangerouslySetInnerHTML` is banned here).
- Use `toast`, `confirm`, `promptText` from `components/ui/feedback.jsx` — not `alert`/`confirm`/`prompt`.
- Icon-only controls use `IconButton` (its `label` is the accessible name). Modals use `Dialog` (native `<dialog>`), menus use `Menu` (Popover API).
- `WordCanvas` is performance-sensitive: one set of listeners per canvas, selection painted directly on the DOM, statuses read from the shared `wordStatus` store. Do not add per-word handlers or per-word React state.

## Verifying a change

There is no automated test suite. Build (`npm run build`), run the app against a scratch `DATA_DIR`, and exercise the screen you touched at desktop and phone widths, in both themes. For API changes, also try the request as a second user to confirm it cannot reach the first user's rows.
