// Ghost of your own best run: the stored input log is re-simulated once, before the run, into flat position
// tracks; playing it back is only an array lookup. It uses its own sim state, so it can never touch the run.
// The sim functions are passed in (the browser and node import sim.js from different paths).

export const DUCK = 1, AIR = 2;

// the inputs of the higher scoring of the local and the server best (either may be missing or lack a log)
export function bestInputs(local, server) {
  const l = local?.inputs?.length ? local : null, s = server?.inputs?.length ? server : null;
  return ((s && (!l || s.score > l.score) ? s : l) || {}).inputs || null;
}

// frame i = the mouse after i ticks; the ghost is gone from the tick its run dies or finishes on.
// Empty or invalid log: null (no ghost).
export function ghostTrack(sim, pm, inputs) {
  if (!inputs?.length || !sim.validateInputs(pm, inputs)) return null;
  const x = new Float64Array(pm.maxTicks), y = new Float64Array(pm.maxTicks), f = new Uint8Array(pm.maxTicks);
  const s = sim.createSim(pm);
  let n = 0, k = 0;
  while (!s.done) {
    x[n] = s.x; y[n] = s.by; f[n] = (s.duck ? DUCK : 0) | (s.onGround ? 0 : AIR); n++;
    let act = sim.ACT.NONE;
    if (k < inputs.length && inputs[k][0] === s.tick) { act = inputs[k][1]; k++; }
    sim.step(pm, s, act);
  }
  return { n, x: x.slice(0, n), y: y.slice(0, n), f: f.slice(0, n) };
}
