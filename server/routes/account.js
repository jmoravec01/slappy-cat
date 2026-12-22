// Account API: proof-of-work challenge, register, login, logout, own profile.
import { randomBytes } from 'node:crypto';
import { POW_BITS } from '../config.js';
import { sign } from '../auth/tokens.js';
import { hashPassword, checkPassword, DUMMY_HASH } from '../auth/password.js';
import { newSession, auth, sha256 } from '../auth/session.js';
import { nameKey, NAME_RE } from '../names.js';
import { q } from '../db/queries.js';
import { limited, buckets } from '../ratelimit.js';
import { clientIp } from '../net.js';
import { HttpError } from '../http.js';
import { checkPow } from '../pow.js';
import { rankInfoForMap, totalOf } from '../stats.js';
import { shopOf } from '../shop.js';

const PASS_MIN = 8;

export const accountRoutes = {
  'GET /api/challenge': (req) => {
    if (limited('chal:' + clientIp(req), 30, 600_000)) throw new HttpError(429, 'rate_limited');
    const body = `${Date.now()}.${POW_BITS}.${randomBytes(9).toString('base64url')}`;
    return { challenge: `${body}.${sign(body)}`, bits: POW_BITS };
  },

  'POST /api/register': async (req, body) => {
    if (limited('reg:' + clientIp(req), Number(process.env.REG_LIMIT || 8), 3600_000)) throw new HttpError(429, 'rate_limited');
    const name = String(body.name || '').trim().normalize('NFC');
    const pw = String(body.password || '');
    if (!NAME_RE.test(name)) throw new HttpError(400, 'bad_name');
    if (pw.length < PASS_MIN || pw.length > 200) throw new HttpError(400, 'bad_password');
    if (q.userByName.get(nameKey(name))) throw new HttpError(409, 'name_taken');
    checkPow(body.challenge, body.pow);
    const hash = await hashPassword(pw);
    let id;
    try { id = Number(q.insertUser.run(name, hash, Date.now(), nameKey(name)).lastInsertRowid); }
    catch { throw new HttpError(409, 'name_taken'); }
    return { token: newSession(id), user: { name } };
  },

  'POST /api/login': async (req, body) => {
    if (limited('login:' + clientIp(req), 20, 600_000)) throw new HttpError(429, 'rate_limited');
    const name = String(body.name || '').trim().normalize('NFC');
    const pw = String(body.password || '');
    const key = 'fail:' + nameKey(name) + '@' + clientIp(req), fails = buckets.get(key); // per name and IP: a stranger can't lock the owner out
    if (fails && fails.reset > Date.now() && fails.n >= 10) throw new HttpError(429, 'rate_limited');
    const u = q.userByExactName.get(name) || q.userByName.get(nameKey(name));
    const ok = await checkPassword(pw, u ? u.pass : DUMMY_HASH);
    if (!u || !ok) { limited(key, 10, 900_000); throw new HttpError(401, 'bad_login'); }
    if (u.banned) throw new HttpError(403, 'banned');
    return { token: newSession(u.id), user: { name: u.name } };
  },

  'POST /api/logout': (req) => {
    const h = req.headers.authorization || '';
    if (h.startsWith('Bearer ')) q.deleteSession.run(sha256(h.slice(7)));
    return { ok: true };
  },

  'GET /api/achievements': (req) => {
    const u = auth(req);
    if (!u) throw new HttpError(401, 'no_session');
    return { unlocked: Object.fromEntries(q.achievements.all(u.id).map((r) => [r.id, r.unlocked])) };
  },

  'GET /api/me': (req) => {
    const u = auth(req);
    if (!u) throw new HttpError(401, 'no_session');
    const scores = {};
    for (const s of q.myScores.all(u.id)) {
      scores[s.map_id] = { score: s.score, cheese: s.cheese, gold: s.gold, salmon: s.salmon, close: s.close, ticks: s.ticks, inputs: JSON.parse(s.inputs), rank: rankInfoForMap(u.id, s.map_id) };
    }
    return { user: { name: u.name }, scores, total: totalOf(u.id), shop: shopOf(u.id) };
  },
};
