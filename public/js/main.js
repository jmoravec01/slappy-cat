// App shell: screens, input, accounts, leaderboards, results.
import { Game } from './game.js';
import { W, H, SKIN, renderPreview } from './render.js';
import { SKINS, SKIN_BY_ID, PATTERNS, DEFAULT } from '../shared/skins.js';
import { bonusItem } from '../shared/sim.js';
import { dailyMapId, DAILY_PAY } from '../shared/daily.js';
import { ACHIEVEMENTS } from '../shared/achievements.js';
const dailyMap = () => MAPS.find((m) => m.id === dailyMapId(MAPS.map((x) => x.id)));
import * as audio from './audio.js';
import { cardLayout, drawCard, measurer, toPng, shareOrDownload, replayUrl, parseReplayParams } from './share.js';
import { t as tr, STR } from './i18n.js';
import { store, api, OFFLINE } from './api.js';
import { solvePow } from './pow.js';
import { readMotion, writeMotion, sideAt } from './a11y.js';
import { setHD } from './pixel.js';
import { loadSettings, clampVol, shakeLevel, shakeScale, volumeGain } from './settings.js';
import { tutorialPending, tutorialDone, tutorialSteps, STEP_MS } from './tutorial.js';
import { bestInputs } from './ghost.js';
import { summarize } from './stats.js';

store.load();
if (!store.d.lang) store.d.lang = /^(cs|sk)/i.test(navigator.language || '') ? 'cs' : 'en';
let lang = store.d.lang;
setHD(store.d.hd !== false);
audio.setMuted(store.d.muted);
audio.setMusic(store.d.music !== false);
Object.assign(store.d, loadSettings(store.d));
function applyVolumes() { audio.setVolumes(volumeGain(store.d.musicVol), volumeGain(store.d.sfxVol)); }
applyVolumes();

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-US');
const T = (k, v) => tr(lang, k, v);

const canvas = $('#game');
const stage = $('#stage');
const ui = $('#ui');
let touchMode = false;
let MAPS = [], WORLDS = [];
let server = { scores: {}, total: null }; // from /api/me
let current = null; // current map
let screen = 'menu';
let boardReturn = 'menu';
let boardSel = 'total';

const game = new Game(canvas, {
  onFinish: (map, res) => showResults(map, res),
  onDeath: (info) => showGameOver({ ...info, res: game.lastDeathResult }),
  onBegin: () => { if (!curTicket && current) fetchTicket(current.id); runTutorial(); }, // the map-open fetch failed (offline blip): retry per attempt
  isTouch: () => touchMode,
  onEnd: () => $('#btn-pause').classList.add('hidden'), // nothing to pause in the end scene
  // repeat runs of a finished map hide a bonus salmon; its place comes from this run's ticket
  bonus: (pm) => (curTicket && current && store.d.user && server.scores[current.id] ? bonusItem(pm, curTicket.split('.')[2]) : -1),
  // only the server knows if this run has a goldfish; it answers once the run is 20 % in
  goldfish: async () => {
    if (!curTicket || !store.d.user) return -1;
    for (let i = 0; i < 5; i++) {
      try { return (await api.goldfish(curTicket)).idx; } catch (e) { if (e.code !== 'too_early') return -1; }
      await new Promise((r) => setTimeout(r, 1000));
    }
    return -1;
  },
  onSlow: () => {
    if (dprCap <= 1) return;
    if (performance.now() - raisedAt < 30000) capLocked = true; // sharper was too much: stay at this level
    dprCap -= 0.5; fit();
  },
  onFast: () => { if (!capLocked && dprCap < 2) { dprCap += 0.5; raisedAt = performance.now(); fit(); } },
});
game.setLang(lang);
window.__slappy = game; // debug handle

// reduced motion: an explicit toggle choice wins, otherwise the OS preference decides
let reduceMotion = readMotion(localStorage);
if (reduceMotion === null) reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function applyMotion() {
  document.documentElement.dataset.motion = reduceMotion ? 'reduced' : 'full';
  game.reduceMotion = reduceMotion;
  game.shakeScale = shakeScale(store.d.shake, reduceMotion);
}
applyMotion();

// high contrast and left-hand swap (settings screen); contrast follows the OS until chosen
if (store.d.contrast === undefined && matchMedia('(prefers-contrast: more)').matches) store.d.contrast = true;
function applyAccess() {
  document.documentElement.dataset.contrast = store.d.contrast ? 'high' : 'normal';
  game.v.swap = !!store.d.swap;
}
applyAccess();

// ---------------- layout ----------------
let uiZoom = 1;
let dprCap = 2, capLocked = false, raisedAt = -1e9; // resolution cap, moved by game.watchFrame
function fit() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const s = Math.min(vw / W, vh / H);
  const cw = Math.floor(W * s), ch = Math.floor(H * s);
  stage.style.width = cw + 'px'; stage.style.height = ch + 'px';
  const dpr = Math.min(window.devicePixelRatio || 1, dprCap);
  canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
  // zoom lays the menus out again at the real size, so text stays sharp; a scale() transform would stretch a
  // bitmap of them, which turns blurry while anything inside animates (hovered buttons, the wiggling logo)
  // a portrait phone gets no zoom: the 960 px UI scaled into a tall screen would render the menu text a few
  // real pixels tall, so the portrait media query in style.css moves the menus into the real viewport instead
  if (vh > vw && vw <= 768) { ui.style.zoom = ''; ui.style.transform = ''; uiZoom = 1; }
  else if (CSS.supports('zoom', '1')) { ui.style.zoom = cw / W; uiZoom = cw / W; }
  else { ui.style.transform = `scale(${cw / W}, ${ch / H})`; uiZoom = cw / W; }
  // tap targets must be 48 real pixels, but the UI is zoomed: give CSS the size in zoomed px
  document.documentElement.style.setProperty('--tap', Math.ceil(48 / uiZoom) + 'px');
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 200));
fit();

// ---------------- i18n ----------------
function applyLang() {
  document.documentElement.lang = lang;
  for (const el of $$('[data-t]')) el.textContent = T(el.dataset.t);
  for (const el of $$('[data-label]')) el.setAttribute('aria-label', T(el.dataset.label));
  $('#help-list').innerHTML = STR[lang].helpBody.map((l) => `<li>${l}</li>`).join('');
  game.setLang(lang);
  refreshMenu();
  renderSettings();
}

function refreshMenu() {
  $('#btn-sound').textContent = `🔊 ${T('sound')}: ${audio.isMuted() ? T('off') : T('on')}`;
  $('#btn-lang').textContent = `🌐 ${T('lang')}`;
  $('#btn-music').textContent = `🎵 ${T('music')}: ${audio.musicOn() ? T('on') : T('off')}`;
  $('#btn-haptic').textContent = `📳 ${T('haptic')}: ${store.d.haptic !== false ? T('on') : T('off')}`;
  $('#btn-haptic').classList.toggle('hidden', !navigator.vibrate);
  $('#btn-hd').textContent = `✨ HD: ${store.d.hd !== false ? T('on') : T('off')}`;
  game.haptics = store.d.haptic !== false;
  const dm = dailyMap(); $('#btn-daily').textContent = dm ? `📅 ${T('dailyMap')}: ${dm.id}. ${dm.name[lang]}` : '';
  $('#btn-daily').classList.toggle('hidden', !dm || OFFLINE);
  const ghostLabel = `${T('ghostOn')}: ${store.d.ghostOff ? T('off') : T('on')}`;
  $('#btn-ghost').textContent = `👻 ${ghostLabel}`;
  $('#btn-ghost').setAttribute('aria-label', ghostLabel);
  $('#btn-ghost').setAttribute('aria-pressed', String(!store.d.ghostOff));
  $('#btn-motion').textContent = `🎐 ${T('motion')}: ${reduceMotion ? T('on') : T('off')}`;
  $('#btn-account').textContent = store.d.user ? `👤 ${store.d.user.name}` : T('login');
  $('#who').textContent = store.d.user
    ? T('hello', { name: store.d.user.name }) + (server.total && server.total.maps ? ` ${T('total')}: ${fmt(server.total.total)} (#${server.total.rank})` : '')
    : T(OFFLINE ? 'offline' : 'guest');
  for (const el of $$('[data-act=board], #btn-account')) el.classList.toggle('hidden', OFFLINE);
  const shopOk = !OFFLINE && !!store.d.user; // the market is for logged-in players
  $('#btn-shop').classList.toggle('hidden', !shopOk);
  $('#btn-achievements').classList.toggle('hidden', !shopOk); // kept on the server, so for logged-in players too
}

// ---------------- settings ----------------
function renderSettings() {
  for (const [id, key, label] of [['#set-music', 'musicVol', 'musicVol'], ['#set-sfx', 'sfxVol', 'sfxVol']]) {
    const el = $(id), pct = `${store.d[key]} %`;
    el.value = store.d[key];
    el.setAttribute('aria-label', T(label));
    el.setAttribute('aria-valuetext', pct);
    $(id + '-val').textContent = pct;
  }
  $('#set-shake').setAttribute('aria-label', T('shake'));
  for (const b of $$('#set-shake [data-shake]')) {
    const on = b.dataset.shake === store.d.shake;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  }
  $('#set-shake-note').classList.toggle('hidden', !reduceMotion);
  for (const b of $$('[data-toggle]')) {
    const on = !!store.d[b.dataset.toggle];
    b.textContent = on ? T('on') : T('off');
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  }
}
for (const b of $$('[data-toggle]')) b.addEventListener('click', () => {
  audio.initAudio(); audio.sfx('click');
  store.d[b.dataset.toggle] = !store.d[b.dataset.toggle]; store.save();
  applyAccess(); renderSettings();
});
for (const [id, key] of [['#set-music', 'musicVol'], ['#set-sfx', 'sfxVol']]) {
  $(id).addEventListener('input', (e) => {
    audio.initAudio();
    store.d[key] = clampVol(Number(e.target.value)); store.save();
    applyVolumes(); renderSettings();
  });
}
$('#set-sfx').addEventListener('change', () => audio.sfx('click')); // hear the new level
$('#set-shake').addEventListener('click', (e) => {
  const b = e.target.closest('[data-shake]');
  if (!b) return;
  audio.initAudio(); audio.sfx('click');
  store.d.shake = shakeLevel(b.dataset.shake); store.save();
  applyMotion(); renderSettings();
});

// ---------------- screens ----------------
function show(name) {
  screen = name;
  for (const s of $$('.screen')) s.classList.toggle('hidden', s.id !== 'scr-' + name);
  $('#btn-pause').classList.toggle('hidden', name !== 'play');
  // the map's tune while playing (also paused / after a crash), a calmer menu tune everywhere else
  if (name === 'play') { if (current) audio.music(current.id, current.speed); } else if (name !== 'pause' && name !== 'over') audio.music(0, 3);
  if (name === 'menu') { refreshMenu(); startDemo(); }
  if (name === 'maps') { renderMaps(); startDemo(); }
  if (name === 'board') loadBoard(boardSel);
  if (name === 'auth') renderAuth();
  if (name === 'help') startDemo();
  if (name === 'shop') openShop();
  if (name === 'stats') renderStats();
  if (name === 'achievements') openAchievements();
  if (name === 'settings') { renderSettings(); startDemo(); }
  const first = document.querySelector(`#scr-${name} .btn.primary:not(.hidden)`) || document.querySelector(`#scr-${name} .btn`);
  if (first && !touchMode && name !== 'auth') first.focus({ preventScroll: true });
}

function startDemo() {
  if (game.mode === 'demo' || !MAPS.length) return;
  game.load(MAPS[0], { demo: true });
}

// ---------------- maps ----------------
const isDone = (id) => store.completed(id) || !!server.scores[id];
const unlocked = (i) => i === 0 || isDone(MAPS[i - 1].id) || isDone(MAPS[i].id);
const bestOf = (id) => Math.max(store.best(id)?.score || 0, server.scores[id]?.score || 0);

function renderMaps() {
  const g = $('#map-grid');
  g.innerHTML = MAPS.map((m, i) => {
    const open = unlocked(i), done = isDone(m.id), best = bestOf(m.id), rank = server.scores[m.id]?.rank;
    const fish = Math.max(store.best(m.id)?.salmon || 0, server.scores[m.id]?.salmon || 0);
    const meta = !open ? T('lockedHint') : best ? `${T('best')}: ${fmt(best)}${rank ? ` · #${rank}` : ''} · 🐟 ${fish}/3` : T('notPlayed');
    const head = WORLDS[m.world] && (i === 0 || MAPS[i - 1].world !== m.world) ? `<h3 class="world">${WORLDS[m.world].icon || ''} ${esc(WORLDS[m.world][lang])}</h3>` : '';
    return `${head}<button class="map c${i % 20}${open ? '' : ' locked'}" data-map="${m.id}" ${open ? '' : 'aria-disabled="true"'}>
      <span class="badge">${!open ? '🔒' : done ? '✅' : '🐭'}${m.id === dailyMap()?.id ? '📅' : ''}</span>
      <div class="num">${m.id}.</div><div class="name">${esc(m.name[lang])}</div><div class="meta">${esc(meta)}</div></button>`;
  }).join('');
  const doneN = MAPS.filter((m) => isDone(m.id)).length;
  const sum = MAPS.reduce((a, m) => a + bestOf(m.id), 0);
  $('#maps-sum').textContent = `${T('mapsDone')}: ${doneN}/${MAPS.length} · ${T('total')}: ${fmt(sum)}`;
  $('#maps-note').textContent = doneN === MAPS.length ? T('allDone') : (store.d.user ? '' : T(OFFLINE ? 'offline' : 'guest'));
}

// ---------------- stats ----------------
function renderStats() {
  const runs = store.getRuns();
  if (!runs.length) {
    $('#stats-grid').innerHTML = `<p class="note">${T('statsEmpty')}</p>`;
    $('#stats-sum').textContent = '';
    return;
  }
  const { byMap, total } = summarize(runs);
  // build grid grouped by world
  let html = '';
  let worldName = null;
  for (const m of MAPS) {
    if (WORLDS[m.world] && WORLDS[m.world][lang] !== worldName) {
      worldName = WORLDS[m.world][lang];
      html += `<h3 class="world">${WORLDS[m.world].icon || ''} ${esc(worldName)}</h3>`;
    }
    const s = byMap[m.id] || { runs: 0, deaths: 0, completed: 0, best: 0 };
    const rate = s.runs ? Math.round((s.completed / s.runs) * 100) : 0;
    html += `<div class="stat-card c${m.id % 20}">
      <div class="stat-head"><span class="num">${m.id}.</span><span class="name">${esc(m.name[lang])}</span></div>
      <div class="stat-body">
        <div><span>${T('statsRuns')}</span><span>${fmt(s.runs)}</span></div>
        <div><span>${T('statsBest')}</span><span>${s.best ? fmt(s.best) : '—'}</span></div>
        <div><span>${T('statsDeaths')}</span><span>${fmt(s.deaths)}</span></div>
        <div><span>${T('statsCompletion')}</span><span>${rate}%</span></div>
      </div>
    </div>`;
  }
  $('#stats-grid').innerHTML = html;
  $('#stats-sum').textContent = `${T('statsTotalRuns')}: ${fmt(total.runs)} · ${T('statsTotalDeaths')}: ${fmt(total.deaths)} · ${T('statsTotalCompleted')}: ${fmt(total.completed)}`;
}

// ---------------- achievements ----------------
function renderAchievements(unlocked) {
  $('#ach-sum').textContent = `${ACHIEVEMENTS.filter((a) => unlocked[a.id]).length}/${ACHIEVEMENTS.length}`;
  $('#ach-list').innerHTML = ACHIEVEMENTS.map((a) => `<li class="ach${unlocked[a.id] ? ' done' : ''}">
    <span class="badge">${unlocked[a.id] ? '🏆' : '🔒'}</span>
    <div><div class="name">${esc(a.name[lang])}</div><div class="how">${esc(a.how[lang])}</div></div>
    <span class="pay">${a.reward} 🐟</span></li>`).join('');
}
async function openAchievements() {
  $('#ach-sum').textContent = ''; $('#ach-err').textContent = ''; $('#ach-list').innerHTML = '';
  try {
    const r = await api.achievements();
    if (screen === 'achievements') renderAchievements(r.unlocked);
  } catch (e) { $('#ach-err').textContent = T('err_' + (e.code || 'network')); }
}

$('#map-grid').addEventListener('click', (e) => {
  const b = e.target.closest('.map');
  if (!b) return;
  const i = MAPS.findIndex((m) => m.id === Number(b.dataset.map));
  if (!unlocked(i)) { audio.sfx('click'); if (!game.reduceMotion) b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 200 }); return; }
  playMap(MAPS[i]);
});

// Run ticket: signed by the server when a map is opened. A finished run must be
// uploaded with it, and not sooner than the run could really have been played.
let curTicket = null;
async function fetchTicket(mapId) {
  curTicket = null;
  try { const r = await api.ticket(mapId); if (current && current.id === mapId) curTicket = r.ticket; } catch { /* offline */ }
}

let tutTimers = [];
function runTutorial() {
  if (!current || !tutorialPending(localStorage, current.id)) return;
  tutorialDone(localStorage);
  const id = current.id;
  tutorialSteps(lang, touchMode, store.d.swap).forEach(([a, b], i) => tutTimers.push(setTimeout(() => {
    if (current && current.id === id && screen === 'play' && game.mode === 'play') game.banner(a, b, STEP_MS - 200, 44);
  }, 600 + i * STEP_MS)));
}

function playMap(map) {
  tutTimers.forEach(clearTimeout); tutTimers = [];
  if (!current || current.id !== map.id || !curTicket) { current = map; fetchTicket(map.id); }
  current = map;
  const local = store.best(map.id), srv = server.scores[map.id];
  const ghost = store.d.ghostOff ? null : bestInputs(local, srv);
  game.load(map, { ghost, best: bestOf(map.id) });
  show('play');
  audio.sfx('go');
}

// ---------------- results ----------------
const CAUSES = {
  cs: { spike: 'Bodlina!', box: 'Bedna!', beam: 'Trám!', pipe: 'Trubka!', wall: 'Náraz do zdi!', fall: 'Spadla do díry!', timeout: 'Došel čas!', foil: 'Kulička alobalu!' },
  en: { spike: 'Spikes!', box: 'A crate!', beam: 'A beam!', pipe: 'A pipe!', wall: 'Hit the wall!', fall: 'Fell into a hole!', timeout: 'Out of time!', foil: 'A foil ball!' },
};
let overAt = 0;
function showGameOver(info) {
  const pct = (x) => Math.floor(Math.max(0, Math.min(1, x)) * 100) + ' %';
  $('#over-cause').textContent = CAUSES[lang][info.cause] || CAUSES[lang].wall;
  $('#over-body').innerHTML = `<div class="lines">
    <div><span>${esc(T('progress'))}</span><span>${pct(info.progress)}</span></div>
    <div><span>${esc(T('bestProgress'))}</span><span>${pct(info.best)}</span></div>
    <div><span>${esc(T('attempts'))}</span><span>${info.attempt}</span></div></div>`;
  overAt = performance.now();
  $('#over-hint').dataset.t = touchMode ? 'retryHintTouch' : 'retryHint';
  $('#over-hint').textContent = T($('#over-hint').dataset.t);
  rightHolders.clear();
  // save death run for stats
  if (info.res && !info.res.replay) store.addRun({ mapId: current.id, finished: false, score: info.res.score });
  show('over');
}
function retryAfterDeath() {
  if (screen !== 'over' || performance.now() - overAt < 350) return;
  show('play'); game.restart();
}

let lastRun = null; // what the share button needs: map, result, time, new-best flag, replay link (logged-in server best only)
async function showResults(map, res) {
  if (!res || res.replay) { game.stop(); show('board'); return; }
  res.ticket = curTicket;
  const noTicket = !curTicket;
  fetchTicket(map.id); // the next run needs a fresh one
  const improvedLocal = store.offer(map.id, res);
  // save successful run for stats
  if (!res.replay) store.addRun({ mapId: map.id, finished: true, score: res.score });
  const prevBest = server.scores[map.id]?.score || 0;
  lastRun = { map, res, ts: Date.now(), newBest: improvedLocal || res.score > prevBest, link: null };
  $('#btn-share-link').classList.add('hidden'); $('#share-msg').textContent = '';
  const tot = (k) => map.items.filter((i) => (i.kind || 'cheese') === k).length;
  const lines = [
    [T('cheese'), `${res.cheese}/${tot('cheese')} × 100`],
    tot('gold') ? [T('gold'), `${res.gold}/${tot('gold')} × 500`] : null,
    [T('salmon'), `${res.salmon}/${tot('salmon')} × 1000`],
    [T('close'), `${res.close} × 25`],
    [T('finishBonus'), '1000'],
  ].filter(Boolean);
  const perfect = res.items === res.itemsTotal;
  const idx = MAPS.findIndex((m) => m.id === map.id);
  $('#btn-next').classList.toggle('hidden', idx >= MAPS.length - 1);
  $('#result-body').innerHTML = `<div class="lines">${lines.map(([a, b]) => `<div><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join('')}
    <div class="tot"><span>${T('score')}</span><span>${fmt(res.score)}</span></div></div>
    <p class="perfect">${perfect ? esc(T('perfect')) : esc(T('missing', { n: res.itemsTotal - res.items }))}</p>
    <p class="flag" id="res-flag">${improvedLocal || res.score > prevBest ? T('newBest') : `${T('yourBest')}: ${fmt(Math.max(bestOf(map.id), res.score))}`}</p>
    <p class="note" id="res-status">${OFFLINE ? T('offline') : noTicket ? T('noTicket') : store.d.user ? T('saving') : T('loginToSave')}</p>
    <p class="note">${T('attempts')}: ${res.attempts}</p>`;
  show('results');
  if (improvedLocal) game.celebrate();
  if (!store.d.user || noTicket) return;
  try {
    const r = await api.submit(map.id, res.inputs, res.attempts, res.ticket);
    if (r.finished) {
      server.scores[map.id] = { ...(server.scores[map.id] || {}), score: r.best, rank: r.rank, inputs: r.improved ? res.inputs : server.scores[map.id]?.inputs };
      server.total = r.total;
      store.d.synced[map.id] = Math.max(store.d.synced[map.id] || 0, res.score); store.save();
      $('#res-status').textContent = `${T('saved')} · ${T('placed', { rank: r.rank, n: r.players })} · ${T('total')}: ${fmt(r.total.total)} (#${r.total.rank})` +
        (r.earned ? ` · ${T('walletGain', { n: r.earned, b: r.wallet })}` : '') + (r.dailyPaid ? ` · 📅 ${T('dailyBonus', { n: r.dailyPaid })}` : '') +
        ACHIEVEMENTS.filter((a) => r.achievements?.includes(a.id)).map((a) => ` · 🏆 ${a.name[lang]} +${a.reward} 🐟`).join('');
      if (store.d.shop && r.wallet != null) { store.d.shop.balance = r.wallet; store.save(); }
      if (r.improved) { $('#res-flag').textContent = T('newBest'); if (!improvedLocal) game.celebrate(); }
      // the server now stores this run as the player's best for the map, so the replay link shows this run
      if (r.improved && lastRun?.res === res) { lastRun.link = replayUrl(location.origin + location.pathname, map.id, store.d.user.name); $('#btn-share-link').classList.remove('hidden'); }
    }
  } catch (e) {
    $('#res-status').textContent = e.code === 'network' ? T('saveFailed') : T('err_' + e.code);
  }
}

// ---------------- leaderboard ----------------
// the active tab is only a colour for sighted users: say it too
function markTabs(sel) { for (const b of $$(sel)) b.setAttribute('aria-pressed', String(b.classList.contains('active'))); }
function renderTabs() {
  $('#board-tabs').setAttribute('role', 'group');
  $('#board-tabs').innerHTML = `<button class="tab${boardSel === 'total' ? ' active' : ''}" data-board="total">🏆 ${T('totalBoard')}</button>` + (OFFLINE ? '' : `<button class="tab${boardSel === 'daily' ? ' active' : ''}" data-board="daily" aria-label="${esc(T('dailyMap'))}">📅</button>` +
    `<button class="tab${boardSel === 'weekly' ? ' active' : ''}" data-board="weekly" title="${esc(T('weeklyBoard'))}" aria-label="${esc(T('weeklyBoard'))}">🗓</button>`) +
    MAPS.map((m) => `<button class="tab${String(boardSel) === String(m.id) ? ' active' : ''}" data-board="${m.id}" title="${esc(m.name[lang])}" aria-label="${m.id}. ${esc(m.name[lang])}">${m.id}</button>`).join('');
  markTabs('#board-tabs .tab');
}
$('#board-rows').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-watch]');
  if (!b || boardSel === 'total') return;
  audio.initAudio();
  const map = MAPS.find((m) => String(m.id) === String(boardSel));
  try {
    const r = await api.replay(map.id, b.dataset.watch);
    current = map;
    boardReturn = 'menu';
    game.load(map, { replay: r.inputs, replayName: `${r.name} · ${fmt(r.score)}` });
    show('play');
  } catch (ex) { $('#board-me').textContent = T('err_' + (ex.code || 'network')); }
});
$('#board-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-board]');
  if (b) loadBoard(b.dataset.board);
});

async function loadBoard(sel) {
  boardSel = sel;
  renderTabs();
  const rows = $('#board-rows');
  rows.innerHTML = '<tr><td>…</td></tr>';
  if (sel === 'daily' || sel === 'weekly') {
    try {
      const d = await (sel === 'daily' ? api.daily() : api.weekly()); if (boardSel !== sel) return;
      const me = store.d.user?.name, dm = MAPS.find((m) => m.id === d.mapId);
      $('#board-sum').textContent = sel === 'daily' ? `📅 ${T('dailyMap')}: ${d.mapId}. ${dm?.name[lang] || ''}` : `🗓 ${T('weeklyBoard')}`;
      rows.innerHTML = d.rows.length ? d.rows.map((r) => `<tr class="${r.name === me ? 'me' : ''}"><td class="r">${r.rank}.</td><td>${esc(r.name)}</td><td class="s">${fmt(r.score)}</td></tr>`).join('') : `<tr><td>${T('emptyBoard')}</td></tr>`;
      $('#board-me').textContent = d.me ? `${T('you')}: ${fmt(d.me.score)}` : (store.d.user ? (sel === 'daily' ? T('dailyHint', { n: DAILY_PAY }) : T('weeklyHint')) : T('loginToSave'));
    } catch (e) { rows.innerHTML = `<tr><td>${esc(T('err_' + (e.code || 'network')))}</td></tr>`; }
    return;
  }
  const mapName = sel === 'total' ? T('totalHint') : `${sel}. ${MAPS.find((m) => String(m.id) === String(sel))?.name[lang] || ''}`;
  $('#board-sum').textContent = mapName;
  try {
    const d = await api.board(sel, 100);
    if (boardSel !== sel) return;
    const me = store.d.user?.name;
    const head = sel === 'total' ? `<tr class="head"><td></td><td>${T('colPlayer')}</td><td class="m">🐟</td><td class="m" title="${esc(T('colEarnedHint'))}">${T('colEarned')}</td><td class="m" title="${esc(T('colGoldHint'))}">🐠</td><td class="m">${T('colMaps')}</td><td class="s">${T('colScore')}</td></tr>` : '';
    rows.innerHTML = d.rows.length ? head + d.rows.map((r) => `<tr class="${r.name === me ? 'me' : ''}"><td class="r">${r.rank}.</td><td>${esc(r.name)}</td>` +
      (sel === 'total' ? `<td class="m">🐟 ${r.salmon || 0}/${d.salmonTotal}</td><td class="m">${Number(r.earned) || 0}</td><td class="m">${Number(r.goldfish) || 0}</td><td class="m">${r.maps}/${d.mapCount} ${r.maps === d.mapCount ? '👑' : ''}</td><td class="s">${fmt(r.total)}</td>`
        : `<td class="m">🧀${r.cheese}${r.gold ? ` ⭐${r.gold}` : ''} 🐟${r.salmon}/${d.salmonTotal}${r.perfect ? ' ✨' : ''}</td><td class="s">${fmt(r.score)}</td><td class="w"><button class="tab" data-watch="${esc(r.name)}" title="${esc(T('watch'))}" aria-label="${esc(T('watch'))}"><svg viewBox="0 0 10 10" width="12" height="12"><path d="M2 1 L9 5 L2 9Z" fill="currentColor"/></svg></button></td>`) + '</tr>').join('')
      : `<tr><td>${T('emptyBoard')}</td></tr>`;
    $('#board-me').textContent = d.me ? `${T('you')}: #${d.me.rank} · ${fmt(sel === 'total' ? d.me.total : d.me.score)} · ${d.players} ${T('players')}` : (store.d.user ? `${d.players} ${T('players')}` : T('loginToSave'));
  } catch (e) {
    rows.innerHTML = `<tr><td>${esc(T('err_' + (e.code || 'network')))}</td></tr>`;
  }
}

// ---------------- auth ----------------
let authTab = 'login';
function renderAuth() {
  const inn = !!store.d.user;
  $('#auth-out').classList.toggle('hidden', inn);
  $('#auth-in').classList.toggle('hidden', !inn);
  if (inn) {
    $('#auth-hello').textContent = T('hello', { name: store.d.user.name });
    const done = MAPS.filter((m) => server.scores[m.id]).length;
    $('#auth-stats').textContent = `${T('mapsDone')}: ${done}/${MAPS.length}` + (server.total && server.total.maps ? ` · ${T('total')}: ${fmt(server.total.total)} · #${server.total.rank}` : '');
  } else {
    setAuthTab(authTab);
    setTimeout(() => !touchMode && $('#f-name').focus(), 30);
  }
}
function setAuthTab(tab) {
  authTab = tab;
  for (const b of $$('#auth-out .tab')) b.classList.toggle('active', b.dataset.tab === tab);
  $('#row-pass2').classList.toggle('hidden', tab !== 'register');
  $('#f-pass').autocomplete = tab === 'register' ? 'new-password' : 'current-password';
  $('#auth-submit').textContent = T(tab === 'register' ? 'register' : 'login');
  markTabs('#auth-out .tab');
  $('#auth-err').textContent = '';
  validateAuth();
}

// live checks while typing (same rules as the server)
const NAME_RE = /^[\p{Script=Latin}0-9_.-]{3,16}$/u; // same rule as the server
function hint(id, txt, cls) { const el = $(id); el.textContent = txt; el.className = 'hint' + (cls ? ' ' + cls : ''); }
function validateAuth() {
  const name = $('#f-name').value.trim(), pw = $('#f-pass').value, pw2 = $('#f-pass2').value;
  const reg = authTab === 'register';
  const nameOk = NAME_RE.test(name), pwOk = pw.length >= 8 && pw.length <= 200, pw2Ok = pw === pw2;
  if (reg) {
    hint('#h-name', name && !nameOk ? T('nameHint') : (nameOk ? '✔' : T('nameHint')), name ? (nameOk ? 'ok' : 'bad') : '');
    hint('#h-pass', !pw ? T('passHint') : pwOk ? T('passOk') : `${T('passHint')} (${pw.length}/8)`, pw ? (pwOk ? 'ok' : 'bad') : '');
    hint('#h-pass2', pw2 && !pw2Ok ? T('pass2Hint') : (pw2 && pw2Ok ? '✔' : ''), pw2 ? (pw2Ok ? 'ok' : 'bad') : '');
  } else { hint('#h-name', ''); hint('#h-pass', ''); hint('#h-pass2', ''); }
  const valid = reg ? nameOk && pwOk && pw2Ok : name.length > 0 && pw.length > 0;
  $('#auth-submit').disabled = !valid || authBusy;
  return valid;
}
let authBusy = false;
for (const id of ['#f-name', '#f-pass', '#f-pass2']) $(id).addEventListener('input', validateAuth);
$('#auth-out .tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setAuthTab(b.dataset.tab); });

$('#auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#f-name').value.trim(), pw = $('#f-pass').value;
  const err = $('#auth-err');
  if (authTab === 'register' && pw !== $('#f-pass2').value) { err.textContent = T('err_mismatch'); return; }
  if (!validateAuth()) return;
  authBusy = true;
  $('#auth-submit').disabled = true;
  try {
    let r;
    if (authTab === 'register') {
      // proof of work: a second or so for a human, expensive for a script registering thousands of accounts
      err.className = 'err note'; err.textContent = T('robotWhy');
      const c = await api.challenge();
      let dots = 0;
      const pow = await solvePow(c.challenge, c.bits, () => { err.textContent = T('robotWhy') + ' ' + '●'.repeat(1 + (dots++ % 5)); });
      err.textContent = ''; err.className = 'err';
      r = await api.register(name, pw, c.challenge, pow);
    } else r = await api.login(name, pw);
    store.d.token = r.token; store.d.user = r.user; store.d.synced = {}; store.save();
    $('#f-pass').value = ''; $('#f-pass2').value = '';
    await syncWithServer();
    show('menu');
  } catch (ex) {
    err.textContent = T('err_' + (ex.code || 'network'));
  } finally { authBusy = false; err.className = 'err'; validateAuth(); }
});

// upload local bests the server doesn't have yet, then pull server bests
async function syncWithServer() {
  if (!store.d.token) return;
  try {
    let me = await api.me();
    let uploaded = false;
    for (const m of MAPS) {
      const local = store.best(m.id);
      const srv = me.scores[m.id];
      if (local && local.inputs && (!srv || local.score > srv.score)) {
        try { await api.submit(m.id, local.inputs, 0, local.ticket); uploaded = true; } catch { /* invalid/old run: ignore */ }
      }
    }
    if (uploaded) me = await api.me();
    server = { scores: me.scores, total: me.total };
    store.d.user = me.user; applyShop(me.shop);
  } catch { /* offline: keep local */ }
  refreshMenu();
}

// ---------------- market ----------------
let shopKind = 'cat', shopSel = null;
function applyShop(shop) { // what the player owns + wears; drawn everywhere through render.SKIN
  store.d.shop = shop || null; store.save();
  SKIN.cat = (shop && SKIN_BY_ID.get(shop.cat)) || null;
  SKIN.mouse = (shop && SKIN_BY_ID.get(shop.mouse)) || null;
}
if (store.d.user && store.d.shop) applyShop(store.d.shop);

function openShop() {
  if (!store.d.user) { show('auth'); return; }
  shopSel = null; $('#shop-err').textContent = '';
  renderShop();
  api.shop().then((s) => { applyShop(s); if (screen === 'shop') renderShop(); }).catch((e) => { $('#shop-err').textContent = T('err_' + (e.code || 'network')); });
  requestAnimationFrame(shopPreview);
}

function renderShop() {
  const sh = store.d.shop || { balance: 0, owned: [], cat: 'cat:ginger', mouse: 'mouse:mouse-grey' };
  $('#shop-sum').textContent = T('shopBalance', { n: sh.balance });
  for (const t of $$('#shop-tabs .tab')) t.classList.toggle('active', t.dataset.kind === shopKind);
  markTabs('#shop-tabs .tab');
  const worn = SKIN_BY_ID.has(sh[shopKind]) ? sh[shopKind] : DEFAULT[shopKind]; // cached shop may name a removed skin
  if (!shopSel || SKIN_BY_ID.get(shopSel)?.kind !== shopKind) shopSel = worn;
  const owns = (s) => s.price === 0 || sh.owned.includes(s.id);
  let group = null;
  $('#shop-grid').innerHTML = SKINS.filter((s) => s.kind === shopKind).map((s) => {
    const g = s.mix ? s.mix.pat : 'solid', head = g !== group ? `<h3 class="shop-group">${esc(g === 'solid' ? T('shopSolid') : `${T('shopMix')}: ${PATTERNS[g][lang]}`)}</h3>` : '';
    group = g;
    const bg = s.mix ? `linear-gradient(135deg, ${s.hex} 50%, ${s.mix.hex} 50%)` : s.hex; // a mix shows both colours
    return head + `<button class="sw${owns(s) ? ' own' : ''}${s.id === worn ? ' on' : ''}${s.id === shopSel ? ' sel' : ''}" data-skin="${s.id}" aria-pressed="${s.id === shopSel}" title="${esc(s.name[lang])}" aria-label="${esc(s.name[lang])}">` +
      `<i style="background:${bg}"></i>${s.id === worn ? '✔' : owns(s) ? '' : s.price + '🐟'}</button>`;
  }).join('');
  const s = SKIN_BY_ID.get(shopSel), btn = $('#shop-act');
  $('#shop-name').textContent = s.name[lang] + (s.price === 0 ? ` (${T('shopFree')})` : '');
  btn.disabled = false;
  if (s.id === worn) { btn.textContent = T('shopEquipped'); btn.disabled = true; }
  else if (owns(s)) btn.textContent = T('shopEquip');
  else if (sh.balance < s.price) { btn.textContent = T('shopShort', { n: s.price - sh.balance }); btn.disabled = true; }
  else btn.textContent = T('shopBuy', { n: s.price });
}

// live preview of the selected colour: the cat's behind and the running mouse
function shopPreview(now) {
  if (screen !== 'shop') return;
  requestAnimationFrame(shopPreview);
  const cv = $('#shop-preview'), c = cv.getContext('2d'), sel = SKIN_BY_ID.get(shopSel);
  if (cv.width !== 260) { cv.width = 260; cv.height = 220; } // pixel art: one canvas pixel per art pixel, scaled up by CSS
  const cat = sel && sel.kind === 'cat' ? sel : SKIN.cat, mouse = sel && sel.kind === 'mouse' ? sel : SKIN.mouse;
  renderPreview(c, cat || { hex: '#f39c34', dark: '#c96f1c' }, mouse || { hex: '#b8b2c8' }, now, lang);
}

$('#shop-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (b) { shopKind = b.dataset.kind; shopSel = null; renderShop(); } });
$('#shop-grid').addEventListener('click', (e) => { const b = e.target.closest('[data-skin]'); if (b) { shopSel = b.dataset.skin; $('#shop-err').textContent = ''; renderShop(); } });
$('#shop-act').addEventListener('click', async () => {
  const s = SKIN_BY_ID.get(shopSel), sh = store.d.shop;
  if (!s || !sh) return;
  const buying = s.price > 0 && !sh.owned.includes(s.id);
  $('#shop-act').disabled = true;
  try {
    applyShop(await (buying ? api.buy(s.id) : api.equip(s.id)));
    if (buying) { audio.sfx('salmon'); game.celebrate(); }
    $('#shop-err').textContent = '';
  } catch (e) { $('#shop-err').textContent = T('err_' + (e.code || 'network')); }
  renderShop();
});

// ---------------- buttons ----------------
ui.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  audio.initAudio();
  audio.sfx('click');
  const a = b.dataset.act;
  switch (a) {
    case 'menu': show('menu'); break;
    case 'daily': { const dm = dailyMap(), i = MAPS.indexOf(dm); if (!dm) break; if (!unlocked(i)) { audio.sfx('click'); show('maps'); $('#maps-note').textContent = T('dailyLocked'); break; } rightHolders.clear(); game.stop(); audio.initAudio(); playMap(dm); show('play'); break; }
    case 'maps': rightHolders.clear(); game.stop(); show('maps'); break;
    case 'board': boardReturn = screen; boardSel = 'total'; show('board'); break;
    case 'mapboard': boardReturn = screen; boardSel = String(current?.id || 'total'); show('board'); break;
    case 'back': if (boardReturn === 'results') show('results'); else show(boardReturn === 'play' ? 'menu' : boardReturn || 'menu'); break;
    case 'auth': show('auth'); break;
    case 'help': show('help'); break;
    case 'settings': show('settings'); break;
    case 'shop': show('shop'); break;
    case 'achievements': show('achievements'); break;
    case 'stats': show('stats'); break;
    case 'sound': audio.setMuted(!audio.isMuted()); store.d.muted = audio.isMuted(); store.save(); refreshMenu(); break;
    case 'lang': lang = lang === 'cs' ? 'en' : 'cs'; store.d.lang = lang; store.save(); applyLang(); break;
    case 'music': audio.setMusic(!audio.musicOn()); store.d.music = audio.musicOn(); store.save(); refreshMenu(); break;
    case 'haptic': store.d.haptic = store.d.haptic === false; store.save(); refreshMenu(); break;
    case 'hd': store.d.hd = store.d.hd === false; store.save(); setHD(store.d.hd !== false); refreshMenu(); break;
    case 'ghost': store.d.ghostOff = !store.d.ghostOff; store.save(); refreshMenu(); break;
    case 'motion': reduceMotion = writeMotion(localStorage, !reduceMotion); applyMotion(); refreshMenu(); break;
    case 'logout':
      // local bests belong to the account that is logging out (they're on the server already)
      api.logout().catch(() => {}); applyShop(null); store.d.token = null; store.d.user = null; store.d.bests = {}; store.d.synced = {};
      server = { scores: {}, total: null }; store.save(); show('menu'); break;
    case 'share': shareRun(); break;
    case 'share-link': copyReplayLink(); break;
    case 'retry': if (screen === 'over') { show('play'); game.restart(); } else if (current) playMap(current); break;
    case 'next': {
      const i = MAPS.findIndex((m) => m.id === current?.id);
      if (i >= 0 && i < MAPS.length - 1) playMap(MAPS[i + 1]); else show('maps');
      break;
    }
    case 'resume': show('play'); game.resume(); break;
    case 'install': installApp(); break;
  }
});
$('#btn-pause').addEventListener('click', () => doPause());

function doPause() { rightHolders.clear(); if (game.pause()) show('pause'); }

// ---------------- input ----------------
const LEFT = new Set(['KeyA', 'ArrowLeft']), RIGHT = new Set(['KeyD', 'ArrowRight']);
const SLAP_SCREENS = new Set(['play', 'menu', 'results', 'help']);
// several sources can hold the right cheek (D, →, a finger, a gamepad button)
const rightHolders = new Set();
function pressSide(side, src) {
  if (screen === 'over') { retryAfterDeath(); return; }
  if (!SLAP_SCREENS.has(screen)) return;
  if (side === 'right') { const first = rightHolders.size === 0; rightHolders.add(src); if (!first) return; }
  game.press(side);
}
function releaseSide(side, src) {
  if (side !== 'right' || !rightHolders.has(src)) return;
  rightHolders.delete(src);
  if (rightHolders.size === 0) game.release('right');
}
function releaseAll() { for (const s of [...rightHolders]) releaseSide('right', s); }

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement && !(e.target.type === 'range' && e.code === 'Escape')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
  audio.initAudio();
  if (LEFT.has(e.code) || RIGHT.has(e.code)) {
    e.preventDefault();
    if (e.repeat) return;
    pressSide(LEFT.has(e.code) ? 'left' : 'right', 'key:' + e.code);
    return;
  }
  if (screen === 'over' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR')) { e.preventDefault(); retryAfterDeath(); return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (screen === 'play') doPause();
    else if (screen === 'pause') { show('play'); game.resume(); }
    else if (screen === 'board') document.querySelector('#scr-board [data-act=back]').click();
    else if (screen !== 'menu') show('menu');
  } else if (e.code === 'KeyR' && (screen === 'play' || screen === 'pause' || screen === 'results') && current) {
    releaseAll(); playMap(current);
  } else if (e.code === 'Enter' && screen === 'results' && document.activeElement === document.body) {
    $('#btn-next').classList.contains('hidden') ? playMap(current) : $('#btn-next').click();
  }
});

window.addEventListener('keyup', (e) => { if (RIGHT.has(e.code)) releaseSide('right', 'key:' + e.code); });

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') touchMode = true;
  audio.initAudio();
  const r = canvas.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
  const side = sideAt(x, W, store.d.swap && e.pointerType === 'touch');
  // in game the whole half of the screen is the cheek; on menus only the butt itself
  if (screen === 'play' || (y > 380 && Math.abs(x - W / 2) < 120)) {
    e.preventDefault();
    if (side === 'right') try { canvas.setPointerCapture(e.pointerId); } catch { /* old Safari */ }
    pressSide(side, 'ptr:' + e.pointerId);
  }
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, (e) => releaseSide('right', 'ptr:' + e.pointerId));
// iOS/Safari unlock audio on the first real gesture end as well
for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => audio.initAudio(), { passive: true, capture: true });
if (matchMedia('(pointer: coarse)').matches) touchMode = true;
// iOS: no long-press magnifier / callout
canvas.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); });

// gamepads: LB / d-pad left / X = left cheek, RB / d-pad right / B = right cheek
const padPrev = new Map();
function pollPads() {
  requestAnimationFrame(pollPads);
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p) continue;
    const pressed = (i) => !!(p.buttons[i] && p.buttons[i].pressed);
    const left = pressed(4) || pressed(14) || pressed(2) || pressed(6), right = pressed(5) || pressed(15) || pressed(1) || pressed(7);
    const start = pressed(9);
    const prev = padPrev.get(p.index) || {};
    if (left && !prev.left) { audio.initAudio(); pressSide('left', 'pad'); }
    if (right && !prev.right) { audio.initAudio(); pressSide('right', 'pad' + p.index); }
    if (!right && prev.right) releaseSide('right', 'pad' + p.index);
    if (start && !prev.start) { if (screen === 'play') doPause(); else if (screen === 'pause') { show('play'); game.resume(); } }
    padPrev.set(p.index, { left, right, start });
  }
}
window.addEventListener('gamepadconnected', () => { if (!padPrev.size) pollPads(); padPrev.set(-1, {}); });

document.addEventListener('visibilitychange', () => { audio.setHidden(document.hidden); if (document.hidden) { releaseAll(); if (screen === 'play') doPause(); } });
window.addEventListener('blur', () => { releaseAll(); if (screen === 'play' && game.mode === 'play') doPause(); });

// ---------------- boot ----------------
(async function boot() {
  applyLang();
  try { await document.fonts.load('20px "Pixelify Sans"'); } catch { /* fine */ }
  for (let attempt = 0; attempt < 3 && !MAPS.length; attempt++) {
    try {
      const res = await fetch('shared/maps.json');
      if (res.ok) ({ maps: MAPS, worlds: WORLDS = [] } = await res.json());
    } catch { /* retry */ }
    if (!MAPS.length) await new Promise((r) => setTimeout(r, 1500));
  }
  if (!MAPS.length) { $('#who').textContent = T('bootFail'); $('[data-act=maps]').disabled = true; return; }
  show('menu');
  syncWithServer();
  const rp = parseReplayParams(location.search);
  if (rp) openSharedReplay(rp);
})();

// ---------------- share a run (image card + replay link) ----------------
async function shareRun() {
  const run = lastRun; if (!run) return;
  const msg = $('#share-msg'), btn = $('#btn-share');
  btn.disabled = true; msg.textContent = '';
  try {
    await document.fonts.load('96px "Pixelify Sans"').catch(() => {});
    const canvas = document.createElement('canvas');
    const layout = cardLayout({
      lang, mapId: run.map.id, mapName: run.map.name[lang], score: run.res.score,
      best: Math.max(bestOf(run.map.id), run.res.score), ts: run.ts, newBest: run.newBest,
      catHex: (SKIN.cat || SKIN_BY_ID.get(DEFAULT.cat)).hex, measure: measurer(canvas),
    });
    const blob = await toPng(drawCard(canvas, layout));
    const text = `${run.map.name[lang]}: ${fmt(run.res.score)}` + (run.link ? `\n${run.link}` : '');
    const how = await shareOrDownload(blob, { title: 'Slappy Cat', text });
    msg.textContent = how === 'downloaded' ? T('shareDownloaded') : how === 'shared' ? T('shareDone') : '';
  } catch { msg.textContent = T('shareFailed'); }
  finally { btn.disabled = false; }
}
async function copyReplayLink() {
  const link = lastRun?.link; if (!link) return;
  const msg = $('#share-msg');
  try { await navigator.clipboard.writeText(link); msg.textContent = T('shareCopied'); }
  catch { msg.textContent = `${T('shareManual')} ${link}`; }
}
// opens a shared link: the stored best replay of that player on that map, same path as the leaderboard watch button
async function openSharedReplay({ mapId, name }) {
  const map = MAPS.find((m) => m.id === mapId);
  if (!map) return;
  try {
    const r = await api.replay(map.id, name);
    current = map; boardReturn = 'menu';
    game.load(map, { replay: r.inputs, replayName: `${r.name} · ${fmt(r.score)}` });
    show('play');
  } catch (ex) { $('#who').textContent = T('err_' + (ex.code || 'network')); }
}

// install as an app: the browser offers it (https only); the menu link appears when it does
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; $('#btn-install').classList.remove('hidden'); });
window.addEventListener('appinstalled', () => { installPrompt = null; $('#btn-install').classList.add('hidden'); });
async function installApp() {
  const p = installPrompt; if (!p) return;
  installPrompt = null; $('#btn-install').classList.add('hidden'); // a prompt can only be used once
  try { await p.prompt(); } catch { /* dismissed */ }
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
