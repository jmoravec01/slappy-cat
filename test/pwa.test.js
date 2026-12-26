// The offline shell must list only files that exist, and the manifest icons must exist too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { posix } from 'node:path';

const pub = (p) => new URL('../public/' + p, import.meta.url);
// /shared/* is served from the repo root, not from public/
const served = (p) => (p.startsWith('shared/') ? new URL('../' + p, import.meta.url) : pub(p));
const sw = readFileSync(pub('sw.js'), 'utf8');
const shell = [...sw.match(/const SHELL = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('every precached file exists', () => {
  for (const f of shell) assert.ok(f === './' || existsSync(served(f)), f);
});
test('shell covers every js module', async () => {
  const { readdirSync } = await import('node:fs');
  for (const f of readdirSync(pub('js'))) assert.ok(shell.includes('js/' + f), f);
});
test('manifest icons exist and the worker is registered', () => {
  const m = JSON.parse(readFileSync(pub('manifest.webmanifest'), 'utf8'));
  for (const i of m.icons) assert.ok(existsSync(pub(i.src)), i.src);
  assert.match(readFileSync(pub('js/main.js'), 'utf8'), /serviceWorker\.register\('sw\.js'\)/);
});

// offline play needs everything the client imports or fetches, not only public/
test('shell precaches the shared modules, the maps and every sound', () => {
  // walk the whole import graph: one missing module (e.g. vendor/pixelfx) and the game does not boot offline
  const seen = new Set(), queue = ['js/main.js', 'js/pow-worker.js'];
  while (queue.length) {
    const f = queue.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    assert.ok(shell.includes(f), f);
    for (const m of readFileSync(served(f), 'utf8').matchAll(/(?:from\s+|import\s*\(?\s*)["'](\.[^"']+)["']/g)) queue.push(posix.join(posix.dirname(f), m[1]));
  }
  assert.ok(shell.includes('shared/maps.json'));
  for (const v of Object.values(JSON.parse(readFileSync(pub('sounds/sounds.json'), 'utf8'))).flat()) {
    if (v.endsWith('.mp3')) assert.ok(shell.includes('sounds/' + v), v);
  }
});
test('the manifest has a maskable icon', () => {
  const m = JSON.parse(readFileSync(pub('manifest.webmanifest'), 'utf8'));
  assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
});
