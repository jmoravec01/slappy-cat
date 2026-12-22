import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatNum, formatDate, fitText, cardLayout, replayUrl, parseReplayParams, CARD } from '../public/js/share.js';

test('thousands separator: nbsp in cs, comma in en', () => {
  assert.equal(formatNum(0, 'en'), '0');
  assert.equal(formatNum(999, 'en'), '999');
  assert.equal(formatNum(1234567, 'en'), '1,234,567');
  assert.equal(formatNum(1234567, 'cs'), '1\u00a0234\u00a0567');
  assert.equal(formatNum(undefined, 'en'), '0');
  assert.equal(formatNum(12.6, 'en'), '13');
});

test('date: cs day.month.year, en ISO (local calendar date)', () => {
  const ts = new Date(2026, 11, 22, 18, 30).getTime();
  assert.equal(formatDate(ts, 'cs'), '22. 12. 2026');
  assert.equal(formatDate(ts, 'en'), '2026-12-22');
  assert.equal(formatDate(new Date(2026, 0, 5).getTime(), 'cs'), '05. 01. 2026');
});

test('fitText keeps short text and ellipsizes long text to the width', () => {
  const measure = (t, size) => t.length * size * 0.5; // fake monospace metrics
  assert.equal(fitText(measure, 'abc', 10, 100), 'abc');
  const out = fitText(measure, 'a very long map name indeed', 10, 60);
  assert.ok(out.endsWith('…'));
  assert.ok(measure(out, 10) <= 60);
});

test('card layout: square, text inside the card, no outlines (flat shapes only)', () => {
  const measure = (t, size) => t.length * size * 0.5;
  const L = cardLayout({ lang: 'cs', mapId: 3, mapName: 'Kuchyň s kamny', score: 12345, best: 20000, ts: new Date(2026, 11, 22).getTime(), newBest: false, catHex: '#ff0000', measure });
  assert.equal(L.width, CARD); assert.equal(L.height, CARD);
  const texts = L.texts.map((t) => t.text);
  assert.ok(texts.includes('12\u00a0345'));
  assert.ok(texts.includes('Nejlepší: 20\u00a0000'));
  assert.ok(texts.includes('Datum: 22. 12. 2026'));
  assert.ok(texts[1].startsWith('3. Kuchyň'));
  assert.ok(!texts.some((t) => t.includes('NOVÝ')));
  for (const t of L.texts) assert.ok(t.x >= 0 && t.x <= CARD && t.y >= 0 && t.y <= CARD, `text in card: ${t.text}`);
  // shapes carry only fills (no stroke field) and use the skin colour for the head
  assert.ok(L.shapes.every((s) => !('stroke' in s) && !('lineWidth' in s)));
  assert.equal(L.shapes.filter((s) => s.color === '#ff0000').length, 3);
});

test('new best adds the badge line in en', () => {
  const L = cardLayout({ lang: 'en', mapId: 1, mapName: 'Cottage kitchen', score: 900, best: 900, ts: 0, newBest: true });
  const badge = L.texts.find((t) => t.text === 'NEW BEST!');
  assert.ok(badge);
  assert.equal(L.texts.find((t) => t.text.startsWith('1. ')).text, '1. Cottage kitchen');
});

test('replay link carries map id and encoded name', () => {
  assert.equal(replayUrl('https://x.example/', 7, 'Kuba M'), 'https://x.example/?replay=7&name=Kuba%20M');
  assert.deepEqual(parseReplayParams('?replay=7&name=Kuba%20M'), { mapId: 7, name: 'Kuba M' });
  assert.equal(parseReplayParams(''), null);
  assert.equal(parseReplayParams('?replay=abc&name=x'), null);
  assert.equal(parseReplayParams('?replay=0&name=x'), null);
  assert.equal(parseReplayParams('?replay=2'), null);
  assert.equal(parseReplayParams(`?replay=2&name=${'x'.repeat(41)}`), null);
});
