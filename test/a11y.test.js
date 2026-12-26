import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readMotion, writeMotion, sideAt, mirrorSides, MOTION_KEY } from '../public/js/a11y.js';

// --- WCAG 2.x contrast maths (no dependencies) --------------------------------
const channel = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16 & 255) / 255) + 0.7152 * channel((n >> 8 & 255) / 255) + 0.0722 * channel((n & 255) / 255);
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../public/js/i18n.js', import.meta.url), 'utf8');
const gameSrc = readFileSync(new URL('../public/js/game.js', import.meta.url), 'utf8');

// the palette variables listed in the stylesheet, straight from the CSS
const palette = Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2].toLowerCase()]));

test('the stylesheet palette is parsed', () => {
  assert.deepEqual(Object.keys(palette).sort(),
    ['--blue', '--green', '--ink', '--paper', '--purple', '--red', '--yellow'].sort());
});

// every pair is a real text/background combination from the menus
test('menu text and buttons keep the WCAG AA 4.5:1 contrast', () => {
  const pairs = [
    ['--ink', '--paper', 'body text'],
    ['--blue', '--paper', 'links'],
    ['--red', '--paper', 'error lines'],
    ['--purple', '--paper', 'perfect-run note'],
    ['--ink', '--yellow', 'primary buttons / active tab'],
  ];
  for (const [fg, bg, what] of pairs) {
    const r = contrast(palette[fg], palette[bg]);
    assert.ok(r >= 4.5, `${fg} on ${bg} (${what}): ${r.toFixed(2)}:1`);
  }
});

test('the reduced-motion stylesheet hooks exist', () => {
  assert.match(css, /\[data-motion="reduced"\][\s\S]*?animation:\s*none\s*!important/);
  assert.match(css, /\[data-motion="reduced"\][\s\S]*?transition:\s*none\s*!important/);
  const mq = css.slice(css.indexOf('@media (max-width: 768px)'));
  assert.match(mq, /min-width:\s*var\(--tap, 48px\)/, 'touch targets >= 48 px wide');
  assert.match(mq, /min-height:\s*var\(--tap, 48px\)/, 'touch targets >= 48 px tall');
});

test('screen shake follows the toggle', () => {
  assert.match(gameSrc, /if \(!this\.reduceMotion\) this\.v\.shake = 12 \* this\.shakeScale;/, 'death shake');
  assert.match(gameSrc, /if \(!this\.reduceMotion\) v\.shake = 8 \* this\.shakeScale;/, 'snap shake');
});

test('the menu offers the toggle in both languages', () => {
  assert.match(html, /<button class="link" data-act="motion" id="btn-motion"><\/button>/);
  assert.match(i18n, /motion: 'Redukované animace'/);
  assert.match(i18n, /motion: 'Reduce motion'/);
});

test('the reduced-motion preference is read and written under its key', () => {
  const storage = {
    data: new Map(),
    getItem(k) { return this.data.has(k) ? this.data.get(k) : null; },
    setItem(k, v) { this.data.set(k, String(v)); },
  };
  assert.equal(readMotion(storage), null, 'nothing stored: the OS preference decides');
  assert.equal(writeMotion(storage, true), true, 'the toggle writes the key');
  assert.equal(storage.getItem(MOTION_KEY), '1');
  assert.equal(readMotion(storage), true, 'on survives a reload');
  assert.equal(writeMotion(storage, false), false);
  assert.equal(storage.getItem(MOTION_KEY), '0');
  assert.equal(readMotion(storage), false, 'an explicit off survives a reload');
});

test('left-hand swap mirrors the touch halves', () => {
  assert.equal(sideAt(10, 960, false), 'left');
  assert.equal(sideAt(900, 960, false), 'right');
  assert.equal(sideAt(10, 960, true), 'right');
  assert.equal(sideAt(900, 960, true), 'left');
});

test('a landscape touch screen gets the 48 px targets too', () => {
  assert.match(css, /@media \(max-width: 768px\), \(pointer: coarse\) \{\s*\.btn/);
});

test('every screen is named by its heading', () => {
  const sections = [...html.matchAll(/<section id="scr-\w+" aria-labelledby="([\w-]+)"/g)];
  assert.equal(sections.length, html.match(/<section /g).length);
  for (const [, ref] of sections) assert.ok(new RegExp(`<h[12] id="${ref}"`).test(html), ref);
});

test('left-hand swap also mirrors the sign wording on map 1', () => {
  assert.equal(mirrorSides('Drž pravou (drž prst vpravo) = PODLEZ'), 'Drž levou (drž prst vlevo) = PODLEZ');
  assert.equal(mirrorSides('Slap left (tap left) = JUMP'), 'Slap right (tap right) = JUMP');
});
