// Market: the wallet view and the skins a player wears.
import { SKIN_BY_ID, DEFAULT as DEFAULT_SKIN } from '../shared/skins.js';
import { q } from './db/queries.js';

export function setWorn(item, userId) {
  return (item.kind === 'cat' ? q.setCat : q.setMouse).run(item.id, userId);
}

export function shopOf(userId) {
  const w = q.wallet.get(userId);
  // a skin that no longer exists in shared/skins.js (list regenerated) falls back to the free default
  const worn = (id, kind) => (SKIN_BY_ID.has(id) ? id : DEFAULT_SKIN[kind]);
  return { balance: w.balance, earned: w.earned, owned: q.owned.all(userId).map((r) => r.item),
    cat: worn(w.skin_cat, 'cat'), mouse: worn(w.skin_mouse, 'mouse') };
}
