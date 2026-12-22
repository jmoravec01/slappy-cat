// The ghost track must be exactly what the replay sim does with the same log.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as sim from '../shared/sim.js';
import { solve } from '../shared/solver.js';
import { ghostTrack, bestInputs, DUCK, AIR } from '../public/js/ghost.js';

const { maps } = JSON.parse(readFileSync(new URL('../shared/maps.json', import.meta.url), 'utf8'));

// reference: the replay loop, sampled before every tick
function reference(pm, inputs) {
  const s = sim.createSim(pm), frames = [];
  let k = 0;
  while (!s.done) {
    frames.push([s.x, s.by, (s.duck ? DUCK : 0) | (s.onGround ? 0 : AIR)]);
    let act = sim.ACT.NONE;
    if (k < inputs.length && inputs[k][0] === s.tick) act = inputs[k++][1];
    sim.step(pm, s, act);
  }
  return frames;
}

test('track equals the replay positions on every map, to the tick it ends', () => {
  for (const map of maps) {
    const pm = sim.prepareMap(map);
    const log = map.demo?.length ? map.demo : [[5, sim.ACT.UP], [40, sim.ACT.DOWN], [60, sim.ACT.RELEASE]];
    const t = ghostTrack(sim, pm, log), ref = reference(pm, log);
    assert.equal(t.n, sim.runReplay(pm, log).ticks + (sim.runReplay(pm, log).dead ? 1 : 0), `map ${map.id}`);
    assert.deepEqual(Array.from({ length: t.n }, (_, i) => [t.x[i], t.y[i], t.f[i]]), ref, `map ${map.id}`);
  }
});
test('empty or invalid log gives no ghost', () => {
  const pm = sim.prepareMap(maps[0]);
  for (const bad of [null, undefined, [], 'x', [[1, 9]], [[5, sim.ACT.UP], [5, sim.ACT.UP]], [[3, sim.ACT.RELEASE]]]) {
    assert.equal(ghostTrack(sim, pm, bad), null, JSON.stringify(bad));
  }
});
test('the better run that has a log wins', () => {
  const a = { score: 100, inputs: [[1, 1]] }, b = { score: 200, inputs: [[2, 1]] };
  assert.equal(bestInputs(a, b), b.inputs);
  assert.equal(bestInputs(b, a), b.inputs);
  assert.equal(bestInputs(a, { score: 200 }), a.inputs);
  assert.equal(bestInputs(null, a), a.inputs);
  assert.equal(bestInputs(null, null), null);
});
test('a finished run: the track covers every tick up to the finish', () => {
  const pm = sim.prepareMap(maps[0]), log = solve(maps[0], { every: 4 }).inputs;
  const res = sim.runReplay(pm, log), t = ghostTrack(sim, pm, log);
  assert.equal(res.finished, true);
  assert.equal(t.n, res.ticks);
  assert.deepEqual(Array.from({ length: t.n }, (_, i) => [t.x[i], t.y[i], t.f[i]]), reference(pm, log));
});
