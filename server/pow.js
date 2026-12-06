// Proof of work for registration: find n so that sha256(challenge + ':' + n) starts with POW_BITS zero bits.
import { createHash } from 'node:crypto';
import { signedOk } from './auth/tokens.js';
import { HttpError } from './http.js';

export const usedChallenges = new Map(); // challenge -> expiry; swept by janitor.js

function zeroBits(buf) {
  let n = 0;
  for (const b of buf) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; }
  return n;
}

export function checkPow(challenge, nonce) {
  const p = signedOk(challenge, 3);
  if (!p) throw new HttpError(400, 'bad_challenge');
  const age = Date.now() - Number(p[0]);
  if (!(age >= 0) || age > 15 * 60_000 || usedChallenges.has(challenge)) throw new HttpError(400, 'bad_challenge');
  if (!/^\d{1,12}$/.test(String(nonce))) throw new HttpError(400, 'bad_challenge');
  const bits = Number(p[1]);
  if (zeroBits(createHash('sha256').update(`${challenge}:${nonce}`).digest()) < bits) throw new HttpError(400, 'bad_challenge');
  usedChallenges.set(challenge, Date.now() + 16 * 60_000);
}
