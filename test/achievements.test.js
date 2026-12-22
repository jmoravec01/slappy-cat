// Every achievement condition, and unlocking / paying / migration on the server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { ACHIEVEMENTS, NO_FLAP_TICKS, metBy } from '../shared/achievements.js';
import { solve } from '../shared/solver.js';
import { ACT } from '../shared/sim.js';

const none = { runs: 0, cheese: 0, maps: 0, mapsTotal: 20, goldfish: 0, skins: 0, fullHouse: false, run: null };
const run = { firstFlap: 0, perfect: false, close: 0 };
// id -> [state just short of it, state that reaches it]
const CASES = {
  first_run: [{}, { runs: 1 }],
  runs_10: [{ runs: 9 }, { runs: 10 }],
  runs_50: [{ runs: 49 }, { runs: 50 }],
  cheese_50: [{ cheese: 49 }, { cheese: 50 }],
  cheese_500: [{ cheese: 499 }, { cheese: 500 }],
  maps_5: [{ maps: 4 }, { maps: 5 }],
  maps_all: [{ maps: 19 }, { maps: 20 }],
  no_flap_start: [{ run: { ...run, firstFlap: NO_FLAP_TICKS - 1 } }, { run: { ...run, firstFlap: NO_FLAP_TICKS } }],
  perfect_run: [{ run }, { run: { ...run, perfect: true } }],
  close_5: [{ run: { ...run, close: 4 } }, { run: { ...run, close: 5 } }],
  house_salmon: [{}, { fullHouse: true }],
  goldfish_1: [{}, { goldfish: 1 }],
  goldfish_3: [{ goldfish: 2 }, { goldfish: 3 }],
  skin_1: [{}, { skins: 1 }],
  skin_5: [{ skins: 4 }, { skins: 5 }],
};

test('the list is complete and every entry has a case', () => {
  assert.deepEqual(ACHIEVEMENTS.map((a) => a.id).sort(), Object.keys(CASES).sort());
  for (const a of ACHIEVEMENTS) assert.ok(a.name.cs && a.name.en && a.how.cs && a.how.en && a.reward > 0, a.id);
  assert.deepEqual(metBy(none), []);
});
for (const [id, [short, reached]] of Object.entries(CASES)) {
  test(`condition ${id}`, () => {
    assert.ok(!metBy({ ...none, ...short }).includes(id), 'not yet');
    assert.ok(metBy({ ...none, ...reached }).includes(id), 'reached');
  });
}

const dir = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'slappy-ach-'));
Object.assign(process.env, { NODE_ENV: 'test', DATA_DIR: dir, POW_BITS: '10', RUN_TIME_RATIO: '0', GOLDFISH_ODDS: '1e9' });
delete process.env.DB_PATH;
const { maps } = JSON.parse(readFileSync(new URL('../shared/maps.json', import.meta.url)));

let server, db, base;
before(async () => {
  ({ server, db } = await import('../server/server.js'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

async function req(method, path, body, token) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json() };
}
async function register(name) {
  const c = (await req('GET', '/api/challenge')).data;
  let pow = 0;
  while (createHash('sha256').update(`${c.challenge}:${pow}`).digest().readUInt32BE(0) >>> (32 - c.bits)) pow++;
  return (await req('POST', '/api/register', { name, password: 'secret12', challenge: c.challenge, pow: String(pow) })).data.token;
}
const submit = async (mapId, inputs, token) => {
  const { ticket } = (await req('GET', `/api/ticket?map=${mapId}`)).data;
  return (await req('POST', '/api/runs', { mapId, inputs, ticket }, token)).data;
};
const mine = async (token) => Object.keys((await req('GET', '/api/achievements', null, token)).data.unlocked).sort();
const userId = (name) => db.prepare('SELECT id FROM users WHERE name = ?').get(name).id;
const pay = (ids) => ACHIEVEMENTS.filter((a) => ids.includes(a.id)).reduce((n, a) => n + a.reward, 0);

test('a finished run unlocks and pays once; a death unlocks nothing', async () => {
  assert.equal((await req('GET', '/api/achievements')).status, 401);
  const t = await register('achiever');
  assert.equal((await submit(1, [], t)).finished, false);
  assert.deepEqual(await mine(t), []);
  const inputs = solve(maps[0], { every: 4 }).inputs;
  const r = await submit(1, inputs, t);
  assert.ok(r.achievements.includes('first_run'));
  assert.equal(r.achievementPay, pay(r.achievements));
  assert.equal(r.wallet, r.earned + r.achievementPay);
  assert.deepEqual(await mine(t), [...r.achievements].sort());
  const again = await submit(1, inputs, t);
  assert.ok(!again.achievements.includes('first_run'));
  assert.equal(again.wallet, r.wallet + again.earned + again.achievementPay);
});

test('no_flap_start comes from the consumed inputs of the replay', async () => {
  const t = await register('calm');
  const early = solve(maps[0], { every: 4 }).inputs;
  assert.ok(early.find((i) => i[1] === ACT.UP)[0] < NO_FLAP_TICKS);
  assert.ok(!(await submit(1, early, t)).achievements.includes('no_flap_start'));
  const late = solve(maps[1], { every: 4 }).inputs;
  assert.ok(late.find((i) => i[1] === ACT.UP)[0] >= NO_FLAP_TICKS);
  assert.ok((await submit(maps[1].id, late, t)).achievements.includes('no_flap_start'));
});

test('house_salmon needs every salmon of one house, not the same number spread over two', async () => {
  const t = await register('fisher'), id = userId('fisher');
  const add = db.prepare('INSERT OR IGNORE INTO salmon_paid (user_id, map_id, idx) VALUES (?, ?, ?)');
  // 11 of house 1 (maps 1-4) and some of house 2
  for (const m of [2, 3, 4]) for (let i = 0; i < 3; i++) add.run(id, m, 1000 + i);
  for (let i = 0; i < 3; i++) add.run(id, 5, 1000 + i);
  const inputs = solve(maps[0], { every: 4 }).inputs;
  assert.ok(!(await submit(1, inputs, t)).achievements.includes('house_salmon'));
  for (let i = 0; i < 3; i++) add.run(id, 1, 1000 + i);
  assert.ok((await submit(1, inputs, t)).achievements.includes('house_salmon'));
});

test('buying a colour unlocks skin_1 and the balance already has the reward', async () => {
  const t = await register('buyer');
  db.prepare("UPDATE users SET salmon_earned = 10 WHERE name = 'buyer'").run();
  const r = await req('POST', '/api/shop/buy', { item: 'cat:cream' }, t);
  assert.equal(r.data.balance, 10 - 2 + pay(['skin_1']));
  assert.deepEqual(await mine(t), ['skin_1']);
});

test('an existing database gets the new tables, counters start from the stored runs', async () => {
  const { migrate } = await import('../server/db/migrations.js');
  const old = new DatabaseSync(':memory:');
  old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, pass TEXT, created INTEGER);
    CREATE TABLE scores (user_id INTEGER, map_id INTEGER, score INTEGER, cheese INTEGER);
    INSERT INTO users (id, name) VALUES (1, 'old');
    INSERT INTO scores VALUES (1, 1, 100, 20), (1, 2, 100, 31);`);
  migrate(old);
  migrate(old); // a second start changes nothing
  assert.deepEqual({ ...old.prepare('SELECT runs, cheese FROM run_stats WHERE user_id = 1').get() }, { runs: 2, cheese: 51 });
  assert.equal(old.prepare('SELECT COUNT(*) AS n FROM achievements').get().n, 0);
});
