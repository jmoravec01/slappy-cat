// Stats screen numbers from the local run log: pure, no DOM.

// runs stored before the `finished` flag existed: only a death carries a cause
export const isFinished = (r) => r.finished ?? !r.cause;

export function summarize(runs) {
  const byMap = {}, total = { runs: 0, deaths: 0, completed: 0 };
  for (const r of runs) {
    const m = (byMap[r.mapId] ||= { runs: 0, deaths: 0, completed: 0, best: 0 });
    const k = isFinished(r) ? 'completed' : 'deaths';
    for (const s of [m, total]) { s.runs++; s[k]++; }
    if (k === 'completed' && r.score > m.best) m.best = r.score;
  }
  return { byMap, total };
}
