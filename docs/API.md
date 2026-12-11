# API

Base path `/api`. JSON in and out unless noted. Every route except `/auth/*` and `/health` needs `Authorization: Bearer <token>`.

Errors are `{ "error": "message" }` with a meaningful status: `400` invalid input, `401` not signed in, `404` not found **or not yours**, `409` conflict, `413` too large, `422` unusable file / model refusal, `428` no AI key stored yet, `429` rate limited, `502` the AI provider failed.

Streaming routes (marked **SSE**) answer a POST with `text/event-stream`; each `data:` line is one JSON event.

## Auth

| Method | Path | Body → Response |
| --- | --- | --- |
| POST | `/auth/register` | `{ username, password, email? }` → `201 { token, user }`. Username 3–32 chars, password ≥ 8. |
| POST | `/auth/login` | `{ username, password }` → `{ token, user }` |
| GET | `/auth/me` | → `{ user }` (also counts today's visit towards the streak) |

Login and register share a limit of 20 requests per 10 minutes per IP. Tokens last 30 days.

`user` = `{ id, username, email, avatar_path, ui_language, theme, tts_pref, tts_voice, translate_pref, word_view }`

## Profile

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/profile` | → `{ user }` |
| PATCH | `/profile` | Any of `email`, `ui_language` (`tr`\|`en`), `theme` (`light`\|`dark`\|`system`), `tts_pref` (`edge`\|`webspeech`), `tts_voice`, `translate_pref` (`mymemory`\|`google`), `word_view` (`text`\|`bubble`) → `{ user }` |
| POST | `/profile/avatar` | multipart field `avatar` (JPG/PNG/WebP/GIF, ≤ 5 MB) → `{ user }` |
| GET | `/profile/keys` | → `{ defaults: { openai, claude, gemini }, keys: [{ provider, model, masked }] }` |
| PUT | `/profile/keys/:provider` | `{ apiKey?, model? }`. Without `apiKey` only the model changes. |
| DELETE | `/profile/keys/:provider` | |
| GET | `/profile/keys/:provider/models` | Live model ids for the stored key → `{ models: [id], default }` |

`provider` is `openai`, `claude` or `gemini`.

## Dashboard

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/stats/dashboard` | → `{ words, activity, week, continue, quote }` (below) |
| POST | `/stats/activity` | `{ kind: "study_time", amount: minutes }` — the client's study-time heartbeat |

```jsonc
{
  "words":    { "known": 0, "learning": 0, "dictionaryTotal": 0, "savedTotal": 0, "due": 0, "addedThisWeek": 0, "learnedThisWeek": 0 },
  "activity": { "streak": 0, "studyMinutes": 0, "studyMinutesThisWeek": 0, "storiesGenerated": 0, "mangaPagesTranslated": 0, "novelsRead": 0, "translationsDone": 0, "practiceAnswers": 0 },
  "week":     [{ "date": "2026-12-11", "added": 0, "learned": 0, "minutes": 0, "active": false }],   // 7 entries, oldest first
  "continue": { "manga": { "id", "name", "cover_path", "last_page_index", "page_count" } , "novel": { "id", "title", "last_part_index", "part_count" }, "story": { "id", "title", "cefr" } },  // each may be null
  "quote":    { "text": "", "author": "" }
}
```

## Stories and the teacher

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/stories` | → `{ stories: [{ id, title, cefr, length, created_at }] }` |
| GET | `/stories/:id` | → `{ story }` (with `body`) |
| POST | `/stories/generate` | `{ cefr: a1…c2, length: very_short\|short\|medium\|long }` → `201 { story }` · AI |
| DELETE | `/stories/:id` | |
| POST | `/assistant/evaluate` | `{ personality: easy\|normal\|strict, source_text, user_translation }` → `{ evaluation: { score, feedback, mistakes: [{ student, better, why }], correct_translation } }` · AI |

## Manga

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/manga/series` | → `{ series: [{ id, name, cover_path, save_progress, last_page_index, page_count, updated_at }] }` |
| POST | `/manga/series` | `{ name }` → `201 { series }` |
| GET | `/manga/series/:id` | → `{ series, pages: [{ id, page_index, image_path, ocr_done, block_count }] }` |
| PATCH | `/manga/series/:id` | Any of `name`, `split_ratio` (0.1–0.9), `split_direction` (`left`\|`right`\|`top`\|`bottom`), `last_page_index` |
| DELETE | `/manga/series/:id` | Removes pages, blocks and image files |
| POST | `/manga/series/:id/pages` | multipart `images` (≤ 200 files, ≤ 20 MB each); appended in natural filename order → `{ series, pages }` |
| DELETE | `/manga/pages/:pageId` | → `{ series, pages }` (remaining pages are renumbered) |
| GET | `/manga/pages/:pageId` | → `{ blocks: [{ id, page_id, block_index, source_text, translated_text }] }` |
| POST | `/manga/pages/:pageId/ocr` | Replaces the page's blocks with the text found on the image → `{ blocks }` · AI (vision) |
| POST | `/manga/pages/:pageId/translate` | `{ force? }` · **SSE** · AI. Events: `{ type: "progress", done, total }`, `{ type: "error", message }`, `{ type: "done", blocks, save_progress, failed }` |
| POST | `/manga/pages/:pageId/blocks` | `{ source_text?, translated_text? }` → `201 { block }` |
| POST | `/manga/blocks/:id/translate` | `{ source_text? }` → `{ translated_text, save_progress }` · AI |
| DELETE | `/manga/blocks/:id` | |
| POST | `/manga/series/:id/autosave` | `{ blocks?: [{ id, source_text?, translated_text? }], order?: [blockId], last_page_index?, split_ratio?, split_direction? }` → `{ ok, save_progress }`. Send only what changed. |
| GET | `/manga/series/:id/export` | → `{ text, filename }` |

`save_progress` is the percentage of pages that have at least one translated block.

## Novels

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/novels` | → `{ novels: [{ id, title, source_format, last_part_index, part_size, part_count, created_at, updated_at }] }` |
| POST | `/novels` | multipart `file` (PDF/EPUB/TXT, ≤ 50 MB) **or** JSON `{ title, text, part_size? }` → `201 { novel }` |
| GET | `/novels/:id` | → `{ novel, parts: [{ id, part_index, chars }] }` — no text |
| PATCH | `/novels/:id` | `{ title? , last_part_index? }` |
| POST | `/novels/:id/repaginate` | `{ part_size }` (500–20000 chars) → `{ novel, parts }`. Keeps the reading position, drops sentence translations. |
| DELETE | `/novels/:id` | |
| GET | `/novels/parts/:partId` | → `{ part: { id, part_index, text }, blocks: [{ id, block_index, source_text, translated_text }] }` |
| POST | `/novels/parts/:partId/clean` | Repairs messy extracted text for this part → `{ part, blocks: [] }` · AI |
| POST | `/novels/parts/:partId/translate` | **SSE** · AI. Splits the part into sentences if needed, then translates the untranslated ones. Events: `{ type: "blocks", blocks }`, `{ type: "translated", items: [{ id, translated_text }] }`, `{ type: "progress", done, total }`, `{ type: "error", message }`, `{ type: "done", blocks, failed }` |
| PATCH | `/novels/blocks/:id` | `{ translated_text }` |

## Vocabulary

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/vocab/levels` | → `{ levels: [{ cefr, total, known, learning }] }` |
| GET | `/vocab/words?level=a1` | → `{ level, words: [{ id, lemma, cefr, pos, base_meaning_tr, status }] }` |
| POST | `/vocab/words/status-map` | `{ lemmas: [..] }` → `{ statuses: { lemma: "learning"\|"known" } }` (unseen words are omitted) |
| PUT | `/vocab/words/status` | `{ lemma, status: unseen\|learning\|known }` |
| GET | `/vocab/saved` | → `{ items: [{ id, lemma, status, quick_translation, box, due_at, dictionary, ai_detail, sentences: [{ id, sentence, translation }] }] }` |
| POST | `/vocab/saved` | `{ lemma, status, quick_translation?, dictionary?, ai_detail?, sentence?, source_type?, source_ref? }` → `201 { item }`. Saving the same lemma again updates it. |
| PATCH | `/vocab/saved/:id` | `{ status? , quick_translation? }` → `{ item }` |
| POST | `/vocab/saved/:id/ai-edit` | Fills in meaning, usage and examples → `{ item }` · AI |
| DELETE | `/vocab/saved/:id` | |

## Practice

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/practice/deck?type=flashcard\|fillblank&limit=20` | → `{ type, cards: [{ id, lemma, translation, example, sentence, prompt, box, due }], dueCount }`. Due cards first. `prompt` is the sentence with the word blanked (null when no sentence contains it). |
| POST | `/practice/result` | `{ saved_item_id, exercise_type, correct }` → `{ ok, box }`. Correct: up one box, next review in 1/2/4/8/16/32 days. Wrong: back to box 0, due again in 10 minutes. |

## Translation and speech

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/translate/quick` | `{ text }` → `{ source, translation, alternatives }` (free, cached) |
| POST | `/translate/dictionary` | `{ word }` → `{ word, phonetic, meanings: [{ pos, definitions: [{ definition, example }], synonyms }], translations }` (free, cached) |
| POST | `/translate/ai` | `{ text, sentence }` → `{ analysis: { translation, meaning, usage_here, examples: [{ en, tr }] }, provider }` · AI |
| GET | `/tts/voices` | → `{ voices: [{ id, label }] }` |
| POST | `/tts/speak` | `{ text, voice }` → `audio/mpeg`. On failure `503 { fallback: "webspeech" }` and the client uses the browser's own speech engine. |

## Files

Uploaded avatars and manga pages are served from `/uploads/...` under unguessable names, without authentication (so `<img>` tags work), with `X-Content-Type-Options: nosniff` and a sandboxing CSP.
