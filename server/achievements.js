// Unlocks achievements (shared/achievements.js) and pays their salmon, each once per player.
import { ACHIEVEMENTS, metBy } from '../shared/achievements.js';
import { MAPS, ITEMS } from './maps.js';
import { q } from './db/queries.js';

// per house (world): its maps and how many salmon they hold together
const HOUSES = [...new Set(MAPS.map((m) => m.world))].map((world) => {
  const ids = MAPS.filter((m) => m.world === world).map((m) => m.id);
  return { ids, salmon: ids.reduce((n, id) => n + ITEMS.get(id).salmon, 0) };
});

function fullHouse(userId) {
  const got = new Map(q.salmonByMap.all(userId).map((r) => [r.map_id, r.n]));
  return HOUSES.some((h) => h.salmon > 0 && h.ids.reduce((n, id) => n + (got.get(id) || 0), 0) >= h.salmon);
}

// run: { firstFlap, perfect, close } of the run just verified, or null. Returns what is new and what it paid.
export function unlock(userId, run = null) {
  const st = q.stats.get(userId) || { runs: 0, cheese: 0 };
  const met = metBy({
    runs: st.runs, cheese: st.cheese, maps: q.totalMine.get(userId).maps, mapsTotal: MAPS.length,
    goldfish: q.goldfishOf.get(userId).goldfish, skins: q.ownedCount.get(userId).n, fullHouse: fullHouse(userId), run,
  });
  const fresh = met.filter((id) => q.addAchievement.run(userId, id, Date.now()).changes);
  const pay = ACHIEVEMENTS.reduce((n, x) => n + (fresh.includes(x.id) ? x.reward : 0), 0);
  if (pay) q.earn.run(pay, userId);
  return { achievements: fresh, achievementPay: pay };
}
