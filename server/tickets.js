// Run tickets. A ticket is fetched when a map is opened; the run submitted with it must have taken at least
// as long (in real time) as the simulation says it did. Logged-in players also get a secret goldfish roll.
import { randomBytes, randomInt } from 'node:crypto';
import { TICKET_MAX_AGE, runTimeRatio, goldfishOdds } from './config.js';
import { PM } from './maps.js';
import { q } from './db/queries.js';
import { sign, signedOk } from './auth/tokens.js';
import { HttpError } from './http.js';
import { bonusItem } from '../shared/sim.js';

// Seconds an honest run needs to reach x (at the fastest speed of the map).
export function secondsTo(pm, x) {
  let v = pm.speed;
  for (const z of pm.zones) if (z.speed > v) v = z.speed;
  return x / v / 60;
}

// Logged-in players get one open ticket per map. A new one (a new goldfish roll) only after the old one was used for a
// finished run or once a whole run could have been played: asking again and again can't fish for a goldfish faster
// than playing. The roll is secret: crypto randomness kept on the server, revealed only mid-run (GET /api/goldfish).
export function ticketFor(user, mapId) {
  const pm = PM.get(mapId), now = Date.now(), row = q.lastRoll.get(user.id, mapId);
  if (row && !q.ticketUsed.get(row.nonce) && now - row.issued < secondsTo(pm, pm.length) * 1000 * runTimeRatio()) return row.ticket;
  const ticket = issueTicket(mapId), nonce = ticket.split('.')[2];
  let idx = -1;
  if (randomInt(goldfishOdds()) === 0) {
    const skip = bonusItem(pm, nonce); // not where a bonus salmon may hide
    const spots = pm.items.filter((o) => o.kind === 'cheese' && o.idx !== skip && o.x > pm.length * 0.3 && o.x < pm.length * 0.92);
    if (spots.length) idx = spots[randomInt(spots.length)].idx;
  }
  q.addRoll.run(user.id, mapId, nonce, ticket, now, idx);
  return ticket;
}

export function issueTicket(mapId) {
  const body = `${mapId}.${Date.now()}.${randomBytes(9).toString('base64url')}`;
  return `${body}.${sign(body)}`;
}

// returns the nonce of a valid, unused ticket; throws the matching HttpError otherwise
export function checkTicket(ticket, mapId, ticks) {
  const p = signedOk(ticket, 3);
  if (!p || Number(p[0]) !== mapId) throw new HttpError(400, 'bad_ticket');
  const age = Date.now() - Number(p[1]);
  if (!(age >= 0) || age > TICKET_MAX_AGE) throw new HttpError(400, 'bad_ticket');
  if (q.ticketUsed.get(p[2])) throw new HttpError(409, 'ticket_used');
  if (age < (ticks * 1000 / 60) * runTimeRatio() - 2000) throw new HttpError(400, 'too_fast');
  return p[2];
}
