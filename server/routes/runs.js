// Run API: tickets, the mid-run goldfish reveal, and run submission (re-simulated on the server).
import { ACT, runReplay, bonusItem } from '../../shared/sim.js';
import { GOLDFISH_PAY, runTimeRatio, TICKET_MAX_AGE } from '../config.js';
import { PM, PREV_MAP } from '../maps.js';
import { auth } from '../auth/session.js';
import { signedOk } from '../auth/tokens.js';
import { q } from '../db/queries.js';
import { limited } from '../ratelimit.js';
import { clientIp } from '../net.js';
import { HttpError } from '../http.js';
import { rankInfoForMap, totalOf } from '../stats.js';
import { DAILY_PAY } from '../../shared/daily.js';
import { today } from '../daily.js';
import { thisWeek } from '../weekly.js';
import { unlock } from '../achievements.js';
import { issueTicket, ticketFor, checkTicket, secondsTo } from '../tickets.js';

export const runRoutes = {
  'GET /api/ticket': (req, body, url) => {
    if (limited('ticket:' + clientIp(req), 300, 600_000)) throw new HttpError(429, 'rate_limited');
    const mapId = Number(url.searchParams.get('map'));
    if (!PM.has(mapId)) throw new HttpError(404, 'no_map');
    const u = auth(req);
    return { ticket: u ? ticketFor(u, mapId) : issueTicket(mapId) };
  },

  // mid-run: is there a goldfish in this run? Answered only once an honest run could be 20 % in, so it can't be
  // learned before the run (and rerolling is throttled by ticketFor).
  'GET /api/goldfish': (req, body, url) => {
    const u = auth(req);
    if (!u) throw new HttpError(401, 'no_session');
    if (limited('gold:' + u.id, 120, 600_000)) throw new HttpError(429, 'rate_limited');
    const p = signedOk(url.searchParams.get('ticket') || '', 3);
    if (!p) throw new HttpError(400, 'bad_ticket');
    const row = q.roll.get(p[2], u.id), pm = row && PM.get(row.map_id);
    if (!pm) return { idx: -1 };
    if (Date.now() - row.issued < secondsTo(pm, pm.length * 0.2) * 1000 * runTimeRatio()) throw new HttpError(425, 'too_early');
    return { idx: row.gold_idx };
  },

  'POST /api/runs': async (req, body) => {
    const u = auth(req);
    if (!u) throw new HttpError(401, 'no_session');
    if (limited('run:' + u.id, 40, 600_000) || limited('runip:' + clientIp(req), 120, 600_000)) throw new HttpError(429, 'rate_limited');
    const mapId = Number(body.mapId);
    const pm = PM.get(mapId);
    if (!pm) throw new HttpError(404, 'no_map');
    const prevMap = PREV_MAP.get(mapId);
    if (prevMap && !q.getScore.get(u.id, prevMap) && !q.getScore.get(u.id, mapId)) throw new HttpError(403, 'locked');
    const tk = signedOk(body.ticket, 3); // checked before the replay: a forged or other-map ticket is never simulated
    if (!tk || Number(tk[0]) !== mapId) throw new HttpError(400, 'bad_ticket');
    // a ticket issued to a logged-in player works only for that player (guest tickets are open to anyone anyway)
    const owner = q.rollOwner.get(tk[2]);
    if (owner && owner.user_id !== u.id) throw new HttpError(400, 'bad_ticket');
    const prev = q.getScore.get(u.id, mapId);
    const seed = prev && tk[2]; // repeat run: the bonus salmon hides where the ticket says
    const r = runReplay(pm, body.inputs, seed ? bonusItem(pm, seed) : -1);
    if (!r.valid) throw new HttpError(400, 'bad_inputs');
    if (!r.finished) return { finished: false, score: 0 };
    const nonce = checkTicket(body.ticket, mapId, r.ticks);
    q.useTicket.run(nonce, Date.now() + TICKET_MAX_AGE + 864e5);
    const attempts = Math.max(0, Math.min(500, Number(body.attempts) | 0)); // moderation stat, only for verified runs
    if (attempts) q.bumpAttempts.run(u.id, mapId, attempts);
    // each of a map's 3 salmon pays once ever; a repeat run adds at most its bonus salmon (single-use ticket)
    let earned = r.bonus;
    for (const idx of r.salmonIdx) earned += q.paySalmon.run(u.id, mapId, idx).changes;
    const roll = q.roll.get(nonce, u.id);
    const goldfish = !!roll && roll.map_id === mapId && roll.gold_idx >= 0 && r.collectedIdx.includes(roll.gold_idx);
    if (goldfish) { earned += GOLDFISH_PAY; q.caughtGoldfish.run(u.id); }
    // the daily map: the first finished run of the UTC day pays DAILY_PAY salmon, and the day's best score goes on the daily board
    const { day, mapId: dm } = today(), isDaily = mapId === dm;
    let dailyPaid = 0;
    if (isDaily) {
      if (!q.dailyGet.get(day, mapId, u.id)) { dailyPaid = DAILY_PAY; earned += dailyPaid; }
      q.dailyUpsert.run(day, mapId, u.id, r.score, Date.now());
    }
    // the weekly board keeps the week's best score per player (any map), only a higher score replaces it
    q.weeklyUpsert.run(thisWeek(), mapId, u.id, r.score, Date.now());
    if (earned) q.earn.run(earned, u.id);
    const improved = !prev || r.score > prev.score;
    // store only the inputs the run actually consumed (no padding after the finish)
    if (improved) q.upsertScore.run(u.id, mapId, r.score, r.cheese, r.gold, r.salmon, r.close, r.ticks, JSON.stringify(body.inputs.slice(0, r.used)), Date.now());
    q.countRun.run(u.id, r.cheese);
    // only the inputs the run consumed count: a jump padded after the finish is not a jump
    const flap = body.inputs.slice(0, r.used).find(([, act]) => act === ACT.UP);
    const ach = unlock(u.id, { firstFlap: flap ? flap[0] : r.ticks, perfect: r.items === r.itemsTotal, close: r.close });
    return {
      ...ach,
      finished: true, score: r.score, cheese: r.cheese, gold: r.gold, salmon: r.salmon, close: r.close, improved,
      items: r.items, itemsTotal: r.itemsTotal, perfect: r.items === r.itemsTotal,
      best: improved ? r.score : prev.score, previous: prev ? prev.score : null,
      rank: rankInfoForMap(u.id, mapId), players: q.mapCount.get(mapId).n, total: totalOf(u.id),
      wallet: q.wallet.get(u.id).balance, earned, goldfish, daily: isDaily, dailyPaid,
    };
  },
};
