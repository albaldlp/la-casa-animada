DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE profile (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  head TEXT NOT NULL DEFAULT 'nada',
  neck TEXT NOT NULL DEFAULT 'nada',
  shirt TEXT NOT NULL DEFAULT 'nada',
  backpack TEXT NOT NULL DEFAULT 'nada',
  best_pingpong INTEGER NOT NULL DEFAULT 0,
  futbolin_wins INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
