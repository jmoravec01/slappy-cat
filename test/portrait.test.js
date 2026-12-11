// Portrait phones (width < height, max-width 768px): the game canvas keeps the rotate hint,
// but the menu, map grid, board, stats and result screens must be usable — the landscape
// 960 px UI scaled into a tall screen would render its labels a few real pixels tall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');

// the portrait block: from its @media header to the matching closing brace (not the rotate hint block)
const PORTRAIT_START = css.indexOf('@media (orientation: portrait) and (max-width: 768px)');
const blockEnd = (() => {
  const open = css.indexOf('{', PORTRAIT_START);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return i;
  }
  throw new Error('unbalanced braces in style.css');
})();
const portrait = css.slice(PORTRAIT_START, blockEnd + 1);
const rule = (selector) => {
  const m = portrait.match(new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}'));
  assert.ok(m, `${selector} has no rule inside the portrait media query`);
  return m[1];
};

test('style.css has a portrait media query for phone widths', () => {
  assert.match(css, /@media \(orientation: portrait\) and \(max-width: 768px\)/);
});

test('the portrait media query covers the menu and the map grid', () => {
  assert.match(portrait, /\.menu[\w-]*\s*,|\.menu[\w-]*\s*\{/, 'menu styles');
  assert.match(portrait, /\.map-grid\s*\{/, 'map grid styles');
  assert.match(portrait, /\.stats-grid\s*\{/, 'stats styles');
  assert.match(portrait, /table\.board\s*\{/, 'board styles');
  assert.match(portrait, /\.lines/, 'result screen styles');
});

test('in portrait the UI fills the real viewport instead of the zoomed landscape stage', () => {
  const ui = rule('#ui');
  assert.match(ui, /position:\s*fixed/, 'the UI escapes the letterboxed stage');
  assert.match(ui, /(inset:\s*0|width:\s*100%)/);
  const screen = rule('#ui .screen');
  assert.match(screen, /(inset:\s*0|width:\s*100%|left:\s*0)/, 'screens are full-bleed panels');
  assert.match(screen, /overflow:\s*auto/, 'a too-tall screen scrolls instead of overflowing');
});

test('the map grid and stats drop to two columns on a phone', () => {
  assert.match(rule('.map-grid'), /grid-template-columns:\s*1fr\s+1fr/);
  assert.match(rule('.stats-grid'), /grid-template-columns:\s*1fr\s+1fr/);
});

test('the board table shrinks instead of scrolling sideways', () => {
  assert.match(portrait, /table\.board td\.r,\s*table\.board td\.m,\s*table\.board td\.w\s*\{\s*width:\s*auto/,
    'fixed 110 px columns are released');
  assert.match(portrait, /\.lines[\s\S]*?width:\s*auto/, 'the result line blocks keep the phone width');
});

test('fit() drops the UI zoom in portrait so menu text renders at readable size', () => {
  assert.match(main, /vh > vw && vw <= 768/, 'the portrait condition');
  assert.match(main, /ui\.style\.zoom = ''; ui\.style\.transform = ''/, 'no leftover inline zoom');
  assert.match(main, /uiZoom = 1/, 'tap targets stay 48 real px');
});

test('the in-game rotate hint is kept for the landscape canvas', () => {
  assert.match(html, /<div id="rotate"/);
  assert.match(css, /@media \(orientation: portrait\) and \(pointer: coarse\) \{[\s\S]*?#rotate \{ display: block;/);
});