// A changed map invalidates every stored run on it (the server re-simulates runs).
import { createHash } from 'node:crypto';
import { db } from './index.js';
import { metaGet, metaSet } from './queries.js';

export function invalidateChangedMaps(maps) {
  for (const m of maps) {
    const { demo, difficulty, ...layout } = m;
    const h = createHash('sha256').update(JSON.stringify(layout)).digest('hex').slice(0, 16);
    const key = 'maphash:' + m.id, old = metaGet(key);
    if (old && old !== h) {
      const n = db.prepare('DELETE FROM scores WHERE map_id = ?').run(m.id).changes;
      db.prepare('DELETE FROM salmon_paid WHERE map_id = ?').run(m.id); // its salmon moved: they pay again
      console.log(`map ${m.id} changed: removed ${n} stored runs`);
    }
    if (old !== h) metaSet(key, h);
  }
}
