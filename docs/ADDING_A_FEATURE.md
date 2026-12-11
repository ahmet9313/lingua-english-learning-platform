# Adding a feature

A feature is usually one router on the server and one page on the client. The example below adds a "Notes" screen.

## 1. Database

Add a migration; it runs automatically on the next boot. Never edit a migration that has already been applied.

```sql
-- server/src/db/migrations/005_notes.sql
CREATE TABLE notes (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_notes_user ON notes(user_id, id DESC);
```

## 2. Router

```js
// server/src/routes/notes.js
import { Router } from 'express';
import { sql } from '../db/index.js';
import { fail, must, toId } from '../http/errors.js';

const router = Router();

router.get('/', (req, res) => {
  res.json({ notes: sql('SELECT id, body, created_at FROM notes WHERE user_id = ? ORDER BY id DESC').all(req.user.id) });
});

router.post('/', (req, res) => {
  const body = String(req.body.body || '').trim().slice(0, 5000);
  if (!body) throw fail(400, 'Not boş olamaz');
  const info = sql('INSERT INTO notes (user_id, body) VALUES (?, ?)').run(req.user.id, body);
  res.status(201).json({ note: sql('SELECT id, body, created_at FROM notes WHERE id = ?').get(info.lastInsertRowid) });
});

router.delete('/:id', (req, res) => {
  // Always scope by user: an id alone is never enough.
  must(sql('SELECT id FROM notes WHERE id = ? AND user_id = ?').get(toId(req.params.id), req.user.id));
  sql('DELETE FROM notes WHERE id = ?').run(toId(req.params.id));
  res.json({ ok: true });
});

export default router;
```

Mount it in `server/src/index.js` next to the other routers (after `authRequired`):

```js
api.use('/notes', notesRoutes);
```

Need AI? `const cred = requireAIKey(req.user.id)` then `callAI({ ...cred, system, prompt, json: true })`, with the prompt builder in `lib/prompts.js`. A job that takes more than a few seconds should stream progress with `openSSE` (see `routes/novels.js`).

## 3. Page

```jsx
// client/src/pages/Notes.jsx
import { useQuery } from '@tanstack/react-query';
import { ErrorState, Page, Skeleton } from '../components/ui/bits.jsx';
import { useT } from '../i18n/index.js';
import { api } from '../lib/api.js';
import { useDocumentTitle } from '../lib/hooks.js';

export function Component() {
  const t = useT();
  const query = useQuery({ queryKey: ['notes'], queryFn: () => api.get('/notes') });
  useDocumentTitle(t('notes.title'));
  return (
    <Page title={t('notes.title')}>
      {query.isPending ? <Skeleton className="h-40" /> : query.isError ? <ErrorState error={query.error} onRetry={query.refetch} /> : (
        <ul className="card divide-y divide-line">
          {query.data.notes.map((note) => <li key={note.id} className="p-4">{note.body}</li>)}
        </ul>
      )}
    </Page>
  );
}
```

Register it in three places:

1. `client/src/pages/index.js` — `notes: () => import('./Notes.jsx')`
2. `client/src/router.jsx` — `{ path: 'notes', lazy: pages.notes }`
3. `client/src/components/layout/AppShell.jsx` — an entry in `NAV` (`{ to: '/notes', key: 'notes', icon: …, chunk: 'notes' }`)

## 4. Strings

Add `nav.notes` and the `notes.*` keys to **both** `client/src/i18n/tr.json` and `en.json`.

## Checklist

- Every query is scoped to `req.user.id`.
- Inputs are trimmed, length-limited and validated; failures `throw fail(…)` with a Turkish message.
- Loading, empty and error states exist; destructive actions ask with `confirm({ danger: true })`.
- Works with the keyboard alone, at 390 px wide, and in both themes.
- No hard-coded text, no raw colours, no `dangerouslySetInnerHTML`.
