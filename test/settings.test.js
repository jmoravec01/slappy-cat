import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clampVol, shakeLevel, loadSettings, volumeGain, shakeScale } from '../public/js/settings.js';
import { STR } from '../public/js/i18n.js';

test('defaults keep the old behaviour', () => {
  for (const d of [undefined, null, {}]) assert.deepEqual(loadSettings(d), { musicVol: 100, sfxVol: 100, shake: 'normal' });
  assert.equal(volumeGain(100), 1);
});
test('volumes are clamped and snapped to the slider step', () => {
  assert.equal(clampVol(-5), 0);
  assert.equal(clampVol(250), 100);
  assert.equal(clampVol(44), 40);
  assert.equal(clampVol(0), 0);
});
test('bad stored values are rejected', () => {
  for (const v of ['50', '', NaN, Infinity, null, true, [], {}]) assert.equal(clampVol(v), 100, String(v));
  for (const v of ['OFF', 'max', 0, null, 'toString', '__proto__']) assert.equal(shakeLevel(v), 'normal', String(v));
  assert.deepEqual(loadSettings({ musicVol: 'x', sfxVol: 30, shake: 'low' }), { musicVol: 100, sfxVol: 30, shake: 'low' });
});
test('shake level scales, reduced motion forces it off', () => {
  assert.equal(shakeScale('off', false), 0);
  assert.ok(shakeScale('low', false) > 0 && shakeScale('low', false) < 1);
  assert.equal(shakeScale('normal', false), 1);
  for (const l of ['off', 'low', 'normal', 'junk']) assert.equal(shakeScale(l, true), 0);
});
test('every settings label exists in CZ and EN', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const scr = html.slice(html.indexOf('id="scr-settings"'), html.indexOf('id="scr-help"'));
  for (const [, k] of scr.matchAll(/data-t="(\w+)"/g)) for (const l of ['cs', 'en']) assert.ok(STR[l][k], `${l}.${k}`);
});
