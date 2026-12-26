import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tutorialPending, tutorialDone, tutorialSteps, TUTORIAL_MAP } from '../public/js/tutorial.js';

const stub = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('shows once, on map 1 only', () => {
  const s = stub();
  assert.equal(tutorialPending(s, TUTORIAL_MAP), true);
  assert.equal(tutorialPending(s, 2), false);
  tutorialDone(s);
  assert.equal(tutorialPending(s, TUTORIAL_MAP), false);
});
test('broken storage never throws or shows', () => {
  const bad = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); } };
  assert.equal(tutorialPending(bad, 1), false);
  tutorialDone(bad);
});
test('three prompts in both languages, touch and keys', () => {
  for (const lang of ['cs', 'en']) for (const touch of [true, false]) {
    const st = tutorialSteps(lang, touch);
    assert.equal(st.length, 3);
    for (const [a, b] of st) assert.ok(a && b);
  }
});
test('the module is wired into main.js and the offline shell', () => {
  assert.match(readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8'), /tutorialPending/);
  assert.match(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), /js\/tutorial\.js/);
});

test('left-hand swap mirrors the touch wording only', () => {
  assert.match(tutorialSteps('en', true, true)[0].join(' '), /Right = jump tap right/);
  assert.match(tutorialSteps('en', false, true)[0][0], /Left = jump/);
});
