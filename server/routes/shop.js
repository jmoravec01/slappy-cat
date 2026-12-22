// Market API: buy and wear skins with the salmon earned from finished runs.
import { SKIN_BY_ID } from '../../shared/skins.js';
import { auth } from '../auth/session.js';
import { q } from '../db/queries.js';
import { limited } from '../ratelimit.js';
import { HttpError } from '../http.js';
import { setWorn, shopOf } from '../shop.js';
import { unlock } from '../achievements.js';

export const shopRoutes = {
  'GET /api/shop': (req) => {
    const u = auth(req);
    if (!u) throw new HttpError(401, 'no_session');
    return shopOf(u.id);
  },

  'POST /api/shop/buy': (req, body) => {
    const u = auth(req);
    if (!u) throw new HttpError(401, 'no_session');
    if (limited('shop:' + u.id, 60, 600_000)) throw new HttpError(429, 'rate_limited');
    const item = SKIN_BY_ID.get(String(body.item));
    if (!item) throw new HttpError(404, 'no_item');
    if (item.price === 0 || q.owns.get(u.id, item.id)) throw new HttpError(409, 'owned');
    // the balance check and the debit are one statement, so two quick clicks cannot overspend
    if (!q.spend.run(item.price, u.id, item.price).changes) throw new HttpError(402, 'not_enough');
    q.addOwned.run(u.id, item.id, Date.now());
    setWorn(item, u.id); // put it on straight away
    unlock(u.id); // before shopOf, so the balance already holds the reward
    return shopOf(u.id);
  },

  'POST /api/shop/equip': (req, body) => {
    const u = auth(req);
    if (!u) throw new HttpError(401, 'no_session');
    const item = SKIN_BY_ID.get(String(body.item));
    if (!item) throw new HttpError(404, 'no_item');
    if (item.price !== 0 && !q.owns.get(u.id, item.id)) throw new HttpError(403, 'not_owned');
    setWorn(item, u.id);
    return shopOf(u.id);
  },
};
