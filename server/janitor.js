// Periodic clean-up of expired sessions, tickets, rolls, rate-limit buckets and PoW challenges.
import { TICKET_MAX_AGE } from './config.js';
import { q } from './db/queries.js';
import { buckets } from './ratelimit.js';
import { usedChallenges } from './pow.js';

setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
  for (const [k, t] of usedChallenges) if (t <= now) usedChallenges.delete(k);
  q.purgeSessions.run(now);
  q.purgeTickets.run(now);
  q.purgeRolls.run(now - TICKET_MAX_AGE);
  q.dailyPurge.run(Math.floor(now / 86400000) - 30);
}, 60_000).unref();
