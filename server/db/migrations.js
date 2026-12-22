// Schema migrations for databases created by older versions. Each step checks the current columns first,
// so running them on an up-to-date database does nothing.
import { nameKey } from '../names.js';

const hasColumn = (db, table, col) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);

// schema migrations run as one transaction: a failing ALTER rolls the whole upgrade back
export function migrate(db) {
  db.exec('BEGIN');
  try {
    if (!hasColumn(db, 'users', 'banned')) db.exec('ALTER TABLE users ADD COLUMN banned INTEGER NOT NULL DEFAULT 0');
    if (!hasColumn(db, 'scores', 'salmon')) db.exec('ALTER TABLE scores ADD COLUMN salmon INTEGER NOT NULL DEFAULT 0');
    if (!hasColumn(db, 'users', 'name_key')) {
      db.exec('ALTER TABLE users ADD COLUMN name_key TEXT');
      const set = db.prepare('UPDATE users SET name_key = ? WHERE id = ?'), seen = new Set();
      for (const u of db.prepare('SELECT id, name FROM users ORDER BY id').all()) {
        const k = nameKey(u.name); // an older lookalike keeps its login under name#id
        set.run(seen.has(k) ? `${k}#${u.id}` : k, u.id); seen.add(k);
      }
    }
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_name_key ON users (name_key)');
    if (!hasColumn(db, 'users', 'goldfish')) db.exec('ALTER TABLE users ADD COLUMN goldfish INTEGER NOT NULL DEFAULT 0');
    // market wallet: every salmon from a verified finished run is earned once; skins are paid from it
    if (!hasColumn(db, 'users', 'salmon_earned')) {
      db.exec(`ALTER TABLE users ADD COLUMN salmon_earned INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN salmon_spent INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE users ADD COLUMN skin_cat TEXT;
        ALTER TABLE users ADD COLUMN skin_mouse TEXT;
        UPDATE users SET salmon_earned = (SELECT COALESCE(SUM(salmon), 0) FROM scores WHERE user_id = users.id);`);
    }
    db.exec(`CREATE TABLE IF NOT EXISTS achievements (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      unlocked INTEGER NOT NULL,
      PRIMARY KEY (user_id, id)
    )`);
    // lifetime counters of finished runs; on first creation they start from the stored best runs
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'run_stats'").get()) {
      db.exec(`CREATE TABLE run_stats (
          user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
          runs INTEGER NOT NULL,
          cheese INTEGER NOT NULL
        );
        INSERT INTO run_stats (user_id, runs, cheese) SELECT user_id, COUNT(*), SUM(cheese) FROM scores GROUP BY user_id;`);
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
