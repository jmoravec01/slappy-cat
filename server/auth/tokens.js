// Signed tokens: run tickets and registration challenges. The secret lives in the database (meta table)
// unless TICKET_SECRET is set.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { metaGet, metaSet } from '../db/queries.js';

let SECRET = process.env.TICKET_SECRET || metaGet('secret');
if (!SECRET) { SECRET = randomBytes(32).toString('base64url'); metaSet('secret', SECRET); }

export const sign = (s) => createHmac('sha256', SECRET).update(s).digest('base64url').slice(0, 32);

// returns the first `parts` dot-separated parts when the signature checks out, else null
export function signedOk(token, parts) {
  if (typeof token !== 'string' || token.length > 200) return null;
  const p = token.split('.');
  if (p.length !== parts + 1) return null;
  const body = p.slice(0, parts).join('.'), sig = Buffer.from(p[parts]), want = Buffer.from(sign(body));
  if (sig.length !== want.length || !timingSafeEqual(sig, want)) return null;
  return p.slice(0, parts);
}
