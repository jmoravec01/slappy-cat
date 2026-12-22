// Run share card: pure layout helpers (see test/share.test.js) plus canvas and share/download I/O.
export const CARD = 1080;
const INK = '#1d1a2b', PAPER = '#fffaf0', YELLOW = '#ffd23f', RED = '#c0392b', NOSE = '#ff8fb1';
const FONT = 'Pixelify Sans';

const WORDS = {
  cs: { title: 'Slappy Cat', best: 'Nejlepší', date: 'Datum', newBest: 'NOVÝ REKORD!' },
  en: { title: 'Slappy Cat', best: 'Best', date: 'Date', newBest: 'NEW BEST!' },
};

// thousands separator: a no-break space in Czech, a comma in English
export function formatNum(n, lang) {
  const s = String(Math.round(Number(n) || 0));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'cs' ? '\u00a0' : ',');
}

// cs: 22. 12. 2026, en: 2026-12-22 (local calendar date)
export function formatDate(ts, lang) {
  const d = new Date(ts);
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0');
  return lang === 'cs' ? `${day}. ${m}. ${y}` : `${y}-${m}-${day}`;
}

// shorten to fit maxW with an ellipsis; measure(text, size) returns the width in px
export function fitText(measure, text, size, maxW) {
  if (measure(text, size) <= maxW) return text;
  let t = text;
  while (t.length > 1 && measure(t + '…', size) > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

// Plain-data layout of the 1080x1080 card: background, flat shapes, text. No outlines anywhere.
export function cardLayout({ lang = 'en', mapId, mapName, score, best, ts, newBest, catHex = '#f39c34', measure = () => 0 }) {
  const w = WORDS[lang] || WORDS.en, C = CARD, cx = C / 2, cy = 500, r = 140;
  const ears = [
    [[cx - 125, cy - 60], [cx - 110, cy - 185], [cx - 30, cy - 120]],
    [[cx + 125, cy - 60], [cx + 110, cy - 185], [cx + 30, cy - 120]],
  ];
  const mapLine = fitText(measure, `${mapId}. ${mapName}`, 56, C - 120);
  const texts = [
    { text: w.title, x: 60, y: 110, size: 96, color: INK, align: 'left' },
    { text: mapLine, x: 60, y: 200, size: 56, color: INK, align: 'left' },
    { text: formatNum(score, lang), x: cx, y: 760, size: 150, color: INK, align: 'center' },
    { text: `${w.best}: ${formatNum(best, lang)}`, x: cx, y: 850, size: 60, color: INK, align: 'center' },
    { text: `${w.date}: ${formatDate(ts, lang)}`, x: cx, y: 925, size: 56, color: INK, align: 'center' },
  ];
  if (newBest) texts.push({ text: w.newBest, x: cx, y: 1010, size: 64, color: RED, align: 'center' });
  return {
    width: C, height: C,
    rects: [{ x: 0, y: 0, w: C, h: 260, color: YELLOW }],
    // the cat head: flat fills only, built from the skin colour
    shapes: [
      ...ears.map((pts) => ({ type: 'poly', pts, color: catHex })),
      { type: 'circle', x: cx, y: cy, r, color: catHex },
      { type: 'circle', x: cx - 55, y: cy - 15, r: 18, color: INK },
      { type: 'circle', x: cx + 55, y: cy - 15, r: 18, color: INK },
      { type: 'circle', x: cx, y: cy + 35, r: 16, color: NOSE },
    ],
    texts,
    background: PAPER,
  };
}

// Replay link: the existing public GET /api/replay is keyed by map + player name, so the link just carries those.
export function replayUrl(base, mapId, name) {
  return `${base}?replay=${encodeURIComponent(mapId)}&name=${encodeURIComponent(name)}`;
}

// null unless the query names a valid map id and a player name (1-40 chars)
export function parseReplayParams(search) {
  const p = new URLSearchParams(search || '');
  const mapId = Number(p.get('replay'));
  const name = p.get('name') || '';
  if (!Number.isInteger(mapId) || mapId < 1 || name.length < 1 || name.length > 40) return null;
  return { mapId, name };
}

// --- I/O (browser only; not called by the tests) ---

export function drawCard(canvas, layout) {
  canvas.width = layout.width; canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = layout.background; ctx.fillRect(0, 0, layout.width, layout.height);
  for (const r of layout.rects) { ctx.fillStyle = r.color; ctx.fillRect(r.x, r.y, r.w, r.h); }
  for (const s of layout.shapes) {
    ctx.fillStyle = s.color; ctx.beginPath();
    if (s.type === 'circle') ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    else { ctx.moveTo(s.pts[0][0], s.pts[0][1]); for (const [x, y] of s.pts.slice(1)) ctx.lineTo(x, y); ctx.closePath(); }
    ctx.fill();
  }
  for (const t of layout.texts) {
    ctx.font = `${t.size}px "${FONT}", monospace`; ctx.textAlign = t.align; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
  }
  return canvas;
}

export function measurer(canvas) {
  const ctx = canvas.getContext('2d');
  return (text, size) => { ctx.font = `${size}px "${FONT}", monospace`; return ctx.measureText(text).width; };
}

export const toPng = (canvas) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));

// Native share sheet with the PNG when files can be shared, otherwise a download.
// Returns 'shared' | 'downloaded' | 'cancelled'.
export async function shareOrDownload(blob, { title, text, nav = navigator, doc = document } = {}) {
  const file = new File([blob], 'slappy-cat.png', { type: 'image/png' });
  if (nav.share && nav.canShare && nav.canShare({ files: [file] })) {
    try { await nav.share({ files: [file], title, text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url; a.download = 'slappy-cat.png';
  doc.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
