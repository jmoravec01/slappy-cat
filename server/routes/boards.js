// Public boards (per map and total) and stored replays.
import { ITEMS, MAPS, PM, SALMON_TOTAL } from '../maps.js';
import { auth } from '../auth/session.js';
import { q } from '../db/queries.js';
import { HttpError } from '../http.js';
import { rankInfoForMap, totalOf } from '../stats.js';
import { today } from '../daily.js';
import { thisWeek } from '../weekly.js';

export const boardRoutes = {
  'GET /api/leaderboard': (req, body, url) => {
    const limit = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 50));
    const u = auth(req);
    const map = url.searchParams.get('map');
    if (map && map !== 'total') {
      const mapId = Number(map);
      if (!PM.has(mapId)) throw new HttpError(404, 'no_map');
      const it = ITEMS.get(mapId);
      const rows = q.mapBoard.all(mapId, limit).map((r, i) => ({
        rank: i + 1, name: r.name, score: r.score, cheese: r.cheese, gold: r.gold, salmon: r.salmon, close: r.close,
        perfect: r.cheese + r.gold + r.salmon === it.total,
      }));
      let me = null;
      if (u) { const s = q.getScore.get(u.id, mapId); if (s) me = { name: u.name, score: s.score, rank: rankInfoForMap(u.id, mapId) }; }
      return { map: mapId, rows, me, players: q.mapCount.get(mapId).n, salmonTotal: it.salmon, itemsTotal: it.total };
    }
    const rows = q.totalBoard.all(limit).map((r, i) => ({ rank: i + 1, name: r.name, total: r.total, maps: r.maps, salmon: r.salmon, earned: r.earned, goldfish: r.goldfish }));
    let me = null;
    if (u) { const t = totalOf(u.id); if (t.maps) me = { name: u.name, ...t }; }
    return { map: 'total', mapCount: MAPS.length, salmonTotal: SALMON_TOTAL, rows, me, players: q.totalCount.get().n };
  },

  // the map of the day and its board (best score of the UTC day per player)
  'GET /api/daily': (req, body, url) => {
    const { day, mapId } = today();
    const rows = q.dailyBoard.all(day, mapId, 20).map((r, i) => ({ rank: i + 1, name: r.name, score: r.score }));
    const u = auth(req), mine = u && q.dailyGet.get(day, mapId, u.id);
    return { day, mapId, rows, me: mine ? { name: u.name, score: mine.score } : null };
  },

  // the week's board: each player's best score of the ISO week (Monday 00:00 UTC), any map
  'GET /api/weekly': (req, body, url) => {
    const week = thisWeek();
    const rows = q.weeklyBoard.all(week, 100).map((r, i) => ({ rank: i + 1, name: r.name, score: r.score }));
    const u = auth(req), mine = u && q.weeklyMine.get(week, u.id);
    return { week, rows, me: mine ? { name: u.name, score: mine.score } : null };
  },

  'GET /api/replay': (req, body, url) => {
    const mapId = Number(url.searchParams.get('map'));
    const name = url.searchParams.get('name');
    const row = name ? q.replay.get(mapId, name) : q.topReplay.get(mapId);
    if (!row) throw new HttpError(404, 'no_replay');
    return { name: row.name, score: row.score, inputs: JSON.parse(row.inputs) };
  },
};
