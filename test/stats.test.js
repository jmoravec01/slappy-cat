import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { summarize } from '../public/js/stats.js';
import { STR } from '../public/js/i18n.js';

test('finished runs count as completed, with and without the finished flag', () => {
  const { byMap, total } = summarize([
    { mapId: 1, score: 900 }, // old record of a finished run
    { mapId: 1, score: 50, cause: 'spike' }, // old record of a death
    { mapId: 1, score: 1200, finished: true },
    { mapId: 2, score: 70, finished: false },
  ]);
  assert.deepEqual(byMap[1], { runs: 3, deaths: 1, completed: 2, best: 1200 });
  assert.deepEqual(total, { runs: 4, deaths: 2, completed: 2 });
});

test('the menu stats button has a label and opens the screen', () => {
  assert.ok(STR.cs.stats && STR.en.stats);
  assert.match(readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8'), /case 'stats': show\('stats'\)/);
});
