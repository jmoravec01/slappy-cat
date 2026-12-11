// The offline shell must list only files that exist, and the manifest icons must exist too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const pub = (p) => new URL('../public/' + p, import.meta.url);
const sw = readFileSync(pub('sw.js'), 'utf8');
const shell = [...sw.match(/const SHELL = \[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('every precached file exists', () => {
  for (const f of shell) assert.ok(f === './' || existsSync(pub(f)), f);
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
