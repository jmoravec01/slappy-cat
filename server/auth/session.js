// Login sessions: a random bearer token; only its SHA-256 is stored.
import { createHash, randomBytes } from 'node:crypto';
import { SESSION_DAYS } from '../config.js';
import { q } from '../db/queries.js';

export const sha256 = (s) => createHash('sha256').update(s).digest('hex');

export function newSession(userId) {
  const token = randomBytes(32).toString('base64url');
  q.insertSession.run(sha256(token), userId, Date.now() + SESSION_DAYS * 864e5);
  return token;
}

// the logged-in player for this request, or null
export function auth(req) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return null;
  const row = q.session.get(sha256(h.slice(7)), Date.now());
  return row ? { id: row.id, name: row.name } : null;
}
