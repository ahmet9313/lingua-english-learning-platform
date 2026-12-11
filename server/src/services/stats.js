import { sql } from '../db/index.js';

/** Activity events drive the dashboard counters. */
export function logActivity(userId, kind, amount = 1, meta = null) {
  sql('INSERT INTO activity_log (user_id, kind, amount, meta_json) VALUES (?, ?, ?, ?)').run(
    userId, kind, amount, meta ? JSON.stringify(meta) : null
  );
}

/** Log `kind` at most once per (local) day for the same meta — e.g. daily visit, novel opened. */
export function logOncePerDay(userId, kind, meta = null) {
  const metaJson = meta ? JSON.stringify(meta) : null;
  const seen = sql(
    `SELECT 1 FROM activity_log
     WHERE user_id = ? AND kind = ? AND meta_json IS ?
       AND date(created_at, 'localtime') = date('now', 'localtime') LIMIT 1`
  ).get(userId, kind, metaJson);
  if (!seen) sql('INSERT INTO activity_log (user_id, kind, amount, meta_json) VALUES (?, ?, 1, ?)').run(userId, kind, metaJson);
}

const localDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Consecutive days with a visit, counting back from today (or yesterday if today has none yet). */
function visitStreak(userId) {
  const days = new Set(
    sql(
      `SELECT DISTINCT date(created_at, 'localtime') AS d FROM activity_log
       WHERE user_id = ? AND kind = 'login' ORDER BY d DESC LIMIT 400`
    ).all(userId).map((r) => r.d)
  );
  const cursor = new Date();
  if (!days.has(localDay(cursor))) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(localDay(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function quoteOfTheDay() {
  const today = localDay(new Date());
  let row = sql('SELECT text, author FROM daily_quote WHERE quote_date = ?').get(today);
  if (!row) {
    const pool = sql('SELECT text, author FROM daily_quote_pool ORDER BY id').all();
    if (!pool.length) return { text: 'Practice makes progress.', author: null };
    row = pool[Number(today.replaceAll('-', '')) % pool.length];
    sql('INSERT OR IGNORE INTO daily_quote (quote_date, text, author) VALUES (?, ?, ?)').run(today, row.text, row.author);
  }
  return row;
}

/** Everything the home page needs, in one response. */
export function dashboard(userId) {
  const status = Object.fromEntries(
    sql('SELECT status, COUNT(*) AS n FROM user_words WHERE user_id = ? GROUP BY status').all(userId).map((r) => [r.status, r.n])
  );
  const saved = sql(
    `SELECT COUNT(*) AS total,
            COALESCE(SUM(due_at IS NULL OR due_at <= datetime('now')), 0) AS due
     FROM saved_items WHERE user_id = ?`
  ).get(userId);

  const totals = {};
  const lastWeek = {};
  for (const r of sql(
    `SELECT kind, SUM(amount) AS total,
            SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN amount ELSE 0 END) AS week
     FROM activity_log WHERE user_id = ? GROUP BY kind`
  ).all(userId)) {
    totals[r.kind] = r.total;
    lastWeek[r.kind] = r.week;
  }

  // Last 7 local days, oldest first.
  const byDay = Object.fromEntries(
    sql(
      `SELECT date(created_at, 'localtime') AS d,
              SUM(CASE WHEN kind = 'word_added' THEN amount ELSE 0 END) AS added,
              SUM(CASE WHEN kind = 'word_learned' THEN amount ELSE 0 END) AS learned,
              SUM(CASE WHEN kind = 'study_time' THEN amount ELSE 0 END) AS minutes,
              COUNT(*) AS events
       FROM activity_log
       WHERE user_id = ? AND created_at >= datetime('now', '-8 days')
       GROUP BY d`
    ).all(userId).map((r) => [r.d, r])
  );
  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = localDay(d);
    const row = byDay[key];
    week.push({ date: key, added: row?.added || 0, learned: row?.learned || 0, minutes: row?.minutes || 0, active: !!row });
  }

  const manga = sql(
    `SELECT s.id, s.name, s.cover_path, s.last_page_index, s.save_progress,
            (SELECT COUNT(*) FROM manga_pages p WHERE p.series_id = s.id) AS page_count
     FROM manga_series s WHERE s.user_id = ? ORDER BY s.updated_at DESC LIMIT 1`
  ).get(userId);
  const novel = sql(
    `SELECT n.id, n.title, n.last_part_index,
            (SELECT COUNT(*) FROM novel_parts p WHERE p.novel_id = n.id) AS part_count
     FROM novels n WHERE n.user_id = ? ORDER BY n.updated_at DESC LIMIT 1`
  ).get(userId);
  const story = sql('SELECT id, title, cefr FROM stories WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(userId);

  return {
    words: {
      known: status.known || 0,
      learning: status.learning || 0,
      dictionaryTotal: sql('SELECT COUNT(DISTINCT lemma) AS n FROM words').get().n,
      savedTotal: saved.total,
      due: saved.due,
      addedThisWeek: lastWeek.word_added || 0,
      learnedThisWeek: lastWeek.word_learned || 0,
    },
    activity: {
      streak: visitStreak(userId),
      studyMinutes: totals.study_time || 0,
      studyMinutesThisWeek: lastWeek.study_time || 0,
      storiesGenerated: totals.story_generated || 0,
      mangaPagesTranslated: totals.manga_translated || 0,
      novelsRead: sql('SELECT COUNT(*) AS n FROM novels WHERE user_id = ?').get(userId).n,
      translationsDone: totals.translation_done || 0,
      practiceAnswers: totals.practice_done || 0,
    },
    week,
    continue: { manga: manga || null, novel: novel || null, story: story || null },
    quote: quoteOfTheDay(),
  };
}
