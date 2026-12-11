// SQLite (node:sqlite): opens the database, creates the schema, then runs the schema migrations.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR } from '../config.js';
import { migrate } from './migrations.js';

mkdirSync(DATA_DIR, { recursive: true });
export const db = new DatabaseSync(process.env.DB_PATH || join(DATA_DIR, 'slappy.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
    pass TEXT NOT NULL,
    created INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS scores (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    map_id INTEGER NOT NULL,
    score INTEGER NOT NULL,
    cheese INTEGER NOT NULL,
    gold INTEGER NOT NULL,
    close INTEGER NOT NULL,
    ticks INTEGER NOT NULL,
    inputs TEXT NOT NULL,
    achieved INTEGER NOT NULL,
    PRIMARY KEY (user_id, map_id)
  );
  CREATE INDEX IF NOT EXISTS scores_map ON scores(map_id, score DESC, achieved);
  CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
  -- the daily map: each player's best score of the UTC day; paid is 1 once the day's salmon was given
  CREATE TABLE IF NOT EXISTS daily_scores (
    day INTEGER NOT NULL,
    map_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    score INTEGER NOT NULL,
    achieved INTEGER NOT NULL,
    PRIMARY KEY (day, map_id, user_id)
  );
  -- the weekly board: each player's best score of the ISO week (week = its Monday 00:00 UTC, as a day number)
  CREATE TABLE IF NOT EXISTS weekly_scores (
    week INTEGER NOT NULL,
    map_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    score INTEGER NOT NULL,
    achieved INTEGER NOT NULL,
    PRIMARY KEY (week, map_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS weekly_board ON weekly_scores(week, map_id, score DESC, achieved);
  CREATE TABLE IF NOT EXISTS used_tickets (nonce TEXT PRIMARY KEY, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS owned (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item TEXT NOT NULL,
    bought INTEGER NOT NULL,
    PRIMARY KEY (user_id, item)
  );
  CREATE TABLE IF NOT EXISTS salmon_paid (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    map_id INTEGER NOT NULL,
    idx INTEGER NOT NULL,
    PRIMARY KEY (user_id, map_id, idx)
  );
  -- run tickets issued to logged-in players, with their secret goldfish roll (idx -1 = no goldfish)
  CREATE TABLE IF NOT EXISTS rolls (
    nonce TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    map_id INTEGER NOT NULL,
    ticket TEXT NOT NULL,
    issued INTEGER NOT NULL,
    gold_idx INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS rolls_open ON rolls(user_id, map_id, issued);
  CREATE TABLE IF NOT EXISTS attempts (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    map_id INTEGER NOT NULL,
    runs INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, map_id)
  );
`);
migrate(db);
