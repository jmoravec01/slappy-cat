// Prepared statements, one place for every SQL query the server runs.
import { db } from './index.js';

export const metaGet = (k) => db.prepare('SELECT v FROM meta WHERE k = ?').get(k)?.v;
export const metaSet = (k, v) => db.prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v').run(k, v);

export const q = {
  userByName: db.prepare('SELECT id, name, pass, banned FROM users WHERE name_key = ?'),
  userByExactName: db.prepare('SELECT id, name, pass, banned FROM users WHERE name = ?'), // lookalikes from before name_key
  insertUser: db.prepare('INSERT INTO users (name, pass, created, name_key) VALUES (?, ?, ?, ?)'),
  insertSession: db.prepare('INSERT INTO sessions (token_hash, user_id, expires) VALUES (?, ?, ?)'),
  session: db.prepare('SELECT u.id, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ? AND u.banned = 0'),
  ticketUsed: db.prepare('SELECT 1 FROM used_tickets WHERE nonce = ?'),
  useTicket: db.prepare('INSERT OR IGNORE INTO used_tickets (nonce, expires) VALUES (?, ?)'),
  purgeTickets: db.prepare('DELETE FROM used_tickets WHERE expires <= ?'),
  deleteSession: db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
  purgeSessions: db.prepare('DELETE FROM sessions WHERE expires <= ?'),
  myScores: db.prepare('SELECT map_id, score, cheese, gold, salmon, close, ticks, inputs FROM scores WHERE user_id = ?'),
  getScore: db.prepare('SELECT score FROM scores WHERE user_id = ? AND map_id = ?'),
  upsertScore: db.prepare(`INSERT INTO scores (user_id, map_id, score, cheese, gold, salmon, close, ticks, inputs, achieved)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (user_id, map_id) DO UPDATE SET score = excluded.score, cheese = excluded.cheese, gold = excluded.gold, salmon = excluded.salmon,
      close = excluded.close, ticks = excluded.ticks, inputs = excluded.inputs, achieved = excluded.achieved`),
  bumpAttempts: db.prepare(`INSERT INTO attempts (user_id, map_id, runs) VALUES (?, ?, ?)
    ON CONFLICT (user_id, map_id) DO UPDATE SET runs = runs + excluded.runs`),
  mapBoard: db.prepare(`SELECT u.name, s.score, s.cheese, s.gold, s.salmon, s.close, s.achieved FROM scores s JOIN users u ON u.id = s.user_id
    WHERE s.map_id = ? AND u.banned = 0 ORDER BY s.score DESC, s.achieved ASC LIMIT ?`),
  mapRank: db.prepare(`SELECT COUNT(*) + 1 AS rank FROM scores s JOIN users u ON u.id = s.user_id, (SELECT score, achieved FROM scores WHERE user_id = ? AND map_id = ?) me
    WHERE s.map_id = ? AND u.banned = 0 AND (s.score > me.score OR (s.score = me.score AND s.achieved < me.achieved))`),
  mapCount: db.prepare('SELECT COUNT(*) AS n FROM scores s JOIN users u ON u.id = s.user_id WHERE s.map_id = ? AND u.banned = 0'),
  totalBoard: db.prepare(`SELECT u.name, SUM(s.score) AS total, COUNT(*) AS maps, SUM(s.salmon) AS salmon, MAX(s.achieved) AS last,
    MAX(u.salmon_earned) AS earned, MAX(u.goldfish) AS goldfish
    FROM scores s JOIN users u ON u.id = s.user_id WHERE u.banned = 0 GROUP BY s.user_id ORDER BY total DESC, maps DESC, last ASC LIMIT ?`),
  totalMine: db.prepare('SELECT SUM(score) AS total, COUNT(*) AS maps, MAX(achieved) AS last FROM scores WHERE user_id = ?'),
  totalRank: db.prepare(`SELECT COUNT(*) + 1 AS rank FROM (SELECT SUM(s.score) AS total, COUNT(*) AS maps, MAX(s.achieved) AS last FROM scores s JOIN users u ON u.id = s.user_id WHERE u.banned = 0 GROUP BY s.user_id) t
    WHERE t.total > ? OR (t.total = ? AND (t.maps > ? OR (t.maps = ? AND t.last < ?)))`),
  totalCount: db.prepare('SELECT COUNT(DISTINCT s.user_id) AS n FROM scores s JOIN users u ON u.id = s.user_id WHERE u.banned = 0'),
  wallet: db.prepare('SELECT salmon_earned - salmon_spent AS balance, salmon_earned AS earned, skin_cat, skin_mouse FROM users WHERE id = ?'),
  lastRoll: db.prepare('SELECT nonce, ticket, issued, gold_idx FROM rolls WHERE user_id = ? AND map_id = ? ORDER BY issued DESC LIMIT 1'),
  roll: db.prepare('SELECT gold_idx, issued, map_id FROM rolls WHERE nonce = ? AND user_id = ?'),
  rollOwner: db.prepare('SELECT user_id FROM rolls WHERE nonce = ?'), // who a logged-in player's ticket was issued to
  addRoll: db.prepare('INSERT INTO rolls (user_id, map_id, nonce, ticket, issued, gold_idx) VALUES (?, ?, ?, ?, ?, ?)'),
  purgeRolls: db.prepare('DELETE FROM rolls WHERE issued <= ?'),
  paySalmon: db.prepare('INSERT OR IGNORE INTO salmon_paid (user_id, map_id, idx) VALUES (?, ?, ?)'),
  caughtGoldfish: db.prepare('UPDATE users SET goldfish = goldfish + 1 WHERE id = ?'),
  earn: db.prepare('UPDATE users SET salmon_earned = salmon_earned + ? WHERE id = ?'),
  spend: db.prepare('UPDATE users SET salmon_spent = salmon_spent + ? WHERE id = ? AND salmon_earned - salmon_spent >= ?'),
  owned: db.prepare('SELECT item FROM owned WHERE user_id = ?'),
  owns: db.prepare('SELECT 1 FROM owned WHERE user_id = ? AND item = ?'),
  addOwned: db.prepare('INSERT INTO owned (user_id, item, bought) VALUES (?, ?, ?)'),
  setCat: db.prepare('UPDATE users SET skin_cat = ? WHERE id = ?'),
  setMouse: db.prepare('UPDATE users SET skin_mouse = ? WHERE id = ?'),
  stats: db.prepare('SELECT runs, cheese FROM run_stats WHERE user_id = ?'),
  countRun: db.prepare(`INSERT INTO run_stats (user_id, runs, cheese) VALUES (?, 1, ?)
    ON CONFLICT (user_id) DO UPDATE SET runs = runs + 1, cheese = cheese + excluded.cheese`),
  salmonByMap: db.prepare('SELECT map_id, COUNT(*) AS n FROM salmon_paid WHERE user_id = ? GROUP BY map_id'),
  goldfishOf: db.prepare('SELECT goldfish FROM users WHERE id = ?'),
  ownedCount: db.prepare('SELECT COUNT(*) AS n FROM owned WHERE user_id = ?'),
  achievements: db.prepare('SELECT id, unlocked FROM achievements WHERE user_id = ?'),
  addAchievement: db.prepare('INSERT OR IGNORE INTO achievements (user_id, id, unlocked) VALUES (?, ?, ?)'),
  dailyGet: db.prepare('SELECT score FROM daily_scores WHERE day = ? AND map_id = ? AND user_id = ?'),
  dailyUpsert: db.prepare(`INSERT INTO daily_scores (day, map_id, user_id, score, achieved) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (day, map_id, user_id) DO UPDATE SET score = excluded.score, achieved = excluded.achieved WHERE excluded.score > daily_scores.score`),
  dailyBoard: db.prepare(`SELECT u.name, d.score FROM daily_scores d JOIN users u ON u.id = d.user_id
    WHERE d.day = ? AND d.map_id = ? AND u.banned = 0 ORDER BY d.score DESC, d.achieved ASC LIMIT ?`),
  dailyPurge: db.prepare('DELETE FROM daily_scores WHERE day < ?'),
  weeklyUpsert: db.prepare(`INSERT INTO weekly_scores (week, map_id, user_id, score, achieved) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (week, map_id, user_id) DO UPDATE SET score = excluded.score, achieved = excluded.achieved WHERE excluded.score > weekly_scores.score`),
  weeklyBoard: db.prepare(`SELECT u.name, w.map_id, w.score FROM weekly_scores w JOIN users u ON u.id = w.user_id
    WHERE w.week = ? AND u.banned = 0 ORDER BY w.score DESC, w.achieved ASC LIMIT ?`),
  weeklyPurge: db.prepare('DELETE FROM weekly_scores WHERE week < ?'),
  weeklyMine: db.prepare('SELECT score FROM weekly_scores WHERE week = ? AND user_id = ? ORDER BY score DESC LIMIT 1'),
  replay: db.prepare('SELECT s.inputs, s.score, u.name FROM scores s JOIN users u ON u.id = s.user_id WHERE s.map_id = ? AND u.name = ? AND u.banned = 0'),
  topReplay: db.prepare('SELECT s.inputs, s.score, u.name FROM scores s JOIN users u ON u.id = s.user_id WHERE s.map_id = ? AND u.banned = 0 ORDER BY s.score DESC, s.achieved ASC LIMIT 1'),
};
