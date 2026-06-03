'use strict';
const db = require('../db/connection');

// Log an activity event (drives the dashboard).
function logActivity(userId, kind, amount = 1, meta = null) {
  db.prepare('INSERT INTO activity_log (user_id, kind, amount, meta_json) VALUES (?, ?, ?, ?)').run(
    userId,
    kind,
    amount,
    meta ? JSON.stringify(meta) : null
  );
}

function countActivity(userId, kind, sinceDays) {
  let sql = 'SELECT COALESCE(SUM(amount),0) AS n FROM activity_log WHERE user_id = ? AND kind = ?';
  const params = [userId, kind];
  if (sinceDays) {
    sql += " AND created_at >= datetime('now', ?)";
    params.push(`-${sinceDays} days`);
  }
  return db.prepare(sql).get(...params).n;
}

// Login streak: count consecutive days (including today) with a 'login' event.
function loginStreak(userId) {
  const rows = db
    .prepare(
      "SELECT DISTINCT date(created_at) AS d FROM activity_log WHERE user_id = ? AND kind = 'login' ORDER BY d DESC LIMIT 365"
    )
    .all(userId);
  const days = new Set(rows.map((r) => r.d));
  let streak = 0;
  const cursor = new Date();
  // allow today OR yesterday to start the streak
  const todayStr = cursor.toISOString().slice(0, 10);
  if (!days.has(todayStr)) cursor.setDate(cursor.getDate() - 1);
  for (;;) {
    const ds = cursor.toISOString().slice(0, 10);
    if (days.has(ds)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else break;
  }
  return streak;
}

function dashboard(userId) {
  const wordCount = (status) =>
    db.prepare('SELECT COUNT(*) AS n FROM user_words WHERE user_id = ? AND status = ?').get(userId, status).n;

  const savedTotal = db.prepare('SELECT COUNT(*) AS n FROM saved_items WHERE user_id = ?').get(userId).n;

  return {
    words: {
      known: wordCount('known'),
      learning: wordCount('learning'),
      unseen: wordCount('unseen'),
      savedTotal,
      addedThisWeek: countActivity(userId, 'word_added', 7),
      learnedThisWeek: countActivity(userId, 'word_learned', 7),
    },
    activity: {
      mangaTranslated: countActivity(userId, 'manga_translated'),
      novelsRead: countActivity(userId, 'novel_read'),
      translationsDone: countActivity(userId, 'translation_done'),
      storiesGenerated: countActivity(userId, 'story_generated'),
      studyMinutes: countActivity(userId, 'study_time'),
      loginStreak: loginStreak(userId),
    },
  };
}

module.exports = { logActivity, countActivity, loginStreak, dashboard };
