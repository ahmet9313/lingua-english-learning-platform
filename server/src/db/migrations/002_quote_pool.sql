-- Pool of quotes to draw the "quote of the day" from (seeded from quotes.json).
CREATE TABLE IF NOT EXISTS daily_quote_pool (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  text   TEXT NOT NULL UNIQUE,
  author TEXT
);
