// Ranks and totals across maps, as shown on the boards.
import { q } from './db/queries.js';

export function rankInfoForMap(userId, mapId) {
  const r = q.mapRank.get(userId, mapId, mapId);
  return r ? r.rank : null;
}

export function totalOf(userId) {
  const t = q.totalMine.get(userId);
  if (!t || !t.maps) return { total: 0, maps: 0, rank: null };
  const r = q.totalRank.get(t.total, t.total, t.maps, t.maps, t.last);
  return { total: t.total, maps: t.maps, rank: r.rank };
}
