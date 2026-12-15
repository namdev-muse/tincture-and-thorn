// Tincture & Thorn v1.0.0 — candlelit apothecary pouring puzzle.
// Vanilla Canvas 2D, no build step. The sim lives in physics.js
// (pure, solver-certified); this file owns the shop: the dusk-lit
// shelf, authored glass flasks, pour arcs, the brass bell, Web
// Audio glugs and chimes, screens, input and persistence.
//
// One verb: pour. Tap a flask to lift it, tap another to pour one
// measure. Match every recipe card, then ring the bell (Space).
import {
  VERSION, LEVELS, INGREDIENTS, createState, applyAction,
  matchedCount, orderCount, allMatched, flaskMatches, movesLeft,
  scoreFor, rankFor, patienceFor, patienceLeft, tipFor,
  EXTRA_MEASURE_COST, VOLATILE,
} from './physics.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

// --- Persistence ---------------------------------------------------
const SAVE_KEY = 'tincture-and-thorn-save-v1';
const defaultSettings = {
  volume: 80, shake: 100, music: true, sfx: true,
  flash: true, textlarge: false, contrast: false,
};
let save = { best: {}, unlocked: 1, coins: 0, settings: { ...defaultSettings }, muted: false };
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    save = { ...save, ...parsed, settings: { ...defaultSettings, ...(parsed.settings || {}) } };
  }
} catch { /* fresh shelf */ }
const settings = save.settings;
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ }
}

// Deep links for playtests (not player-facing UI): ?level=N starts
// that order, ?unlock=1 opens the whole order book.
const params = new URLSearchParams(location.search);
const unlockAll = params.get('unlock') === '1';
const deepLevel = Math.min(LEVELS.length, Math.max(0, parseInt(params.get('level') || '0', 10) || 0));
function effectiveUnlocked() {
  return unlockAll ? LEVELS.length : Math.max(save.unlocked, deepLevel, 1);
}

// --- Game state ----------------------------------------------------
let screen = 'menu';
let levelIndex = 0;
let state = null;
let selected = -1;      // lifted flask index, -1 = none
let cursor = 0;         // keyboard cursor flask
let hover = -1;         // pointer-hover flask (glow + cursor)
let feedback = { text: '', kind: '', at: 0 };
let toastTimer = 0;
let trauma = 0;
let fps = 0;
let layout = null;

// Juice state.
const pourAnims = [];   // {from,to,measure,t0}
const particles = [];   // {x,y,vx,vy,life,maxLife,colour,size,grav}
const stamps = new Map(); // flask index -> t0 of ✓ stamp pop
const wiggles = new Map(); // flask index -> t0 of denial wiggle
let bellFlourishAt = -1e9;
let candleFlareAt = -1e9;  // bell makes the candle flare
let catStartleAt = -1e9;   // ...and the cat startle
const denialRings = new Map(); // flask index -> t0 of refusal ring
let slosh = new Map();  // flask index -> {t0, amp}

function now() { return performance.now(); }
function addTrauma(n) { trauma = Math.min(1, trauma + n * (settings.shake / 100)); }
function burst(x, y, colour, count, speed = 130, grav = 260) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.55,
      life: 0, maxLife: 0.55 + Math.random() * 0.6,
      colour, size: 2 + Math.random() * 3.4, grav,
    });
  }
}

// --- Audio ---------------------------------------------------------
let audio = null;
let musicNodes = null;
function ensureAudio() {
  if (audio) { if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = save.muted ? 0 : settings.volume / 100;
    master.connect(ac.destination);
    audio = { ctx: ac, master };
    if (settings.music) startMusic();
  } catch { audio = null; }
}
function tone(freq, dur, { type = 'sine', gain = 0.16, slideTo = null, delay = 0 } = {}) {
  if (!audio || !settings.sfx) return;
  const t = audio.ctx.currentTime + delay;
  const osc = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.master);
  osc.start(t); osc.stop(t + dur + 0.05);
}
function noiseBurst(dur, gain, filterFreq, delay = 0, filterType = 'lowpass') {
  if (!audio || !settings.sfx) return;
  const t = audio.ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
  const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audio.ctx.createBufferSource(); src.buffer = buf;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = filterType; filter.frequency.value = filterFreq;
  const g = audio.ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(audio.master);
  src.start(t);
}
const sfx = {
  lift() { tone(520, 0.09, { type: 'triangle', gain: 0.07, slideTo: 700 }); },
  setDown() { tone(420, 0.09, { type: 'triangle', gain: 0.06, slideTo: 300 }); },
  pour(measure) {
    // Each ingredient pours in its own voice: emberroot crackles,
    // frostmint rings glassy and rises, plum is low and round,
    // honey is slow, thick and reluctant.
    if (measure === 'ember') {
      tone(392, 0.3, { type: 'triangle', gain: 0.12, slideTo: 164 });
      noiseBurst(0.34, 0.07, 3200, 0, 'highpass');
      noiseBurst(0.2, 0.05, 5200, 0.09, 'highpass');
    } else if (measure === 'frost') {
      tone(880, 0.42, { gain: 0.1, slideTo: 1318 });
      tone(1760, 0.3, { gain: 0.04, slideTo: 2093, delay: 0.04 });
      noiseBurst(0.24, 0.03, 6000, 0, 'highpass');
    } else if (measure === 'plum') {
      tone(262, 0.4, { gain: 0.15, slideTo: 110 });
      tone(523, 0.24, { gain: 0.04, slideTo: 220, delay: 0.05 });
      noiseBurst(0.3, 0.045, 700);
    } else if (measure === 'jam') {
      tone(233, 0.5, { type: 'triangle', gain: 0.15, slideTo: 92 });
      noiseBurst(0.4, 0.05, 420);
    } else { // honey
      tone(330, 0.55, { gain: 0.13, slideTo: 98 });
      tone(660, 0.4, { gain: 0.035, slideTo: 196, delay: 0.1 });
      noiseBurst(0.48, 0.05, 480);
    }
  },
  unmatched() {
    // A match undone: the chime ladder, stepped back down.
    tone(783.99, 0.3, { gain: 0.08 });
    tone(659.25, 0.42, { gain: 0.08, delay: 0.11 });
  },
  denial() { tone(140, 0.16, { type: 'square', gain: 0.05, slideTo: 95 }); noiseBurst(0.08, 0.04, 500); },
  fizz() { noiseBurst(0.7, 0.12, 6500, 0, 'highpass'); tone(1180, 0.55, { gain: 0.05, slideTo: 240 }); },
  jamSet() { tone(196, 0.5, { type: 'triangle', gain: 0.16, slideTo: 131 }); tone(392, 0.35, { gain: 0.06, delay: 0.07 }); },
  spoil() { noiseBurst(0.45, 0.11, 2400, 0, 'highpass'); tone(311, 0.6, { type: 'triangle', gain: 0.12, slideTo: 98 }); },
  cap() { tone(165, 0.18, { type: 'triangle', gain: 0.16, slideTo: 110 }); noiseBurst(0.1, 0.05, 900); },
  coin() { tone(1318, 0.22, { gain: 0.1 }); tone(1760, 0.34, { gain: 0.09, delay: 0.09 }); },
  matched(n) {
    const scale = [659.25, 783.99, 987.77, 1174.66];
    tone(scale[Math.min(n - 1, 3)], 0.5, { gain: 0.13 });
    tone(scale[Math.min(n - 1, 3)] * 2, 0.34, { gain: 0.05, delay: 0.02 });
  },
  bell() {
    // Brass shop bell: inharmonic partials, long decay.
    for (const [f, g] of [[1567.98, 0.16], [2093, 0.1], [2637, 0.07], [3520, 0.04]]) {
      tone(f, 1.5, { gain: g });
    }
    tone(1567.98, 1.2, { gain: 0.1, delay: 0.16 });
  },
  wrongBell() { tone(622, 0.7, { gain: 0.1 }); tone(587, 0.8, { gain: 0.08, delay: 0.05 }); },
  win() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.65, { type: 'triangle', gain: 0.13, delay: i * 0.13 })); },
  lose() { [392, 329.63, 261.63].forEach((f, i) => tone(f, 0.6, { type: 'triangle', gain: 0.11, delay: i * 0.18 })); },
};
function startMusic() {
  if (!audio || musicNodes) return;
  const ac = audio.ctx;
  const gain = ac.createGain(); gain.gain.value = 0.028; gain.connect(audio.master);
  const oscs = [196, 246.94, 293.66].map((f) => {
    const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
    o.connect(gain); o.start(); return o;
  });
  // A harmony voice that only wakes as recipes match (music lift).
  const harmonyGain = ac.createGain(); harmonyGain.gain.value = 0;
  harmonyGain.connect(audio.master);
  const harmony = [392, 493.88].map((f) => {
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    o.connect(harmonyGain); o.start(); return o;
  });
  const lfo = ac.createOscillator(); lfo.frequency.value = 0.07;
  const lfoGain = ac.createGain(); lfoGain.gain.value = 0.012;
  lfo.connect(lfoGain).connect(gain.gain); lfo.start();
  musicNodes = { gain, oscs, lfo, harmony, harmonyGain };
}
function stopMusic() {
  if (!musicNodes) return;
  try {
    musicNodes.oscs.forEach((o) => o.stop());
    musicNodes.harmony.forEach((o) => o.stop());
    musicNodes.lfo.stop();
    musicNodes.gain.disconnect();
  } catch { /* already still */ }
  musicNodes = null;
}
function setMusicLift(matched, total) {
  if (!audio || !musicNodes) return;
  const frac = total ? matched / total : 0;
  const t = audio.ctx.currentTime;
  musicNodes.harmonyGain.gain.cancelScheduledValues(t);
  musicNodes.harmonyGain.gain.linearRampToValueAtTime(0.02 * frac, t + 0.8);
  musicNodes.gain.gain.cancelScheduledValues(t);
  musicNodes.gain.gain.linearRampToValueAtTime(0.028 + 0.014 * frac, t + 0.8);
}
function applyAudioSettings() {
  if (audio) audio.master.gain.value = save.muted ? 0 : settings.volume / 100;
  if (settings.music && audio) startMusic(); else stopMusic();
  $('btn-mute').textContent = save.muted ? 'Sound off' : 'Sound on';
}

// --- Screens -------------------------------------------------------
const SCREENS = ['menu', 'orders', 'howto', 'settings', 'pause', 'complete', 'gameover'];
function showScreen(name) {
  screen = name;
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== name);
  const inGame = name === 'playing' || name === 'pause' || name === 'complete' || name === 'gameover';
  $('hud').classList.toggle('hidden', !inGame);
  $('controls').classList.toggle('hidden', !inGame);
  $('hint').classList.toggle('hidden', name !== 'playing');
  if (name === 'menu') refreshMenu();
  if (name === 'orders') refreshOrders();
  if (name === 'settings') refreshSettings();
}
function takings() {
  return save.coins || 0; // tip coins in the till
}
function refreshMenu() {
  const t = takings();
  $('menu-takings').textContent = Object.keys(save.best).length
    ? `Tip coins in the till: ${t}c · ${Object.keys(save.best).length} of ${LEVELS.length} orders served`
    : 'No orders served yet tonight — the candles are lit.';
  $('btn-play').textContent = Object.keys(save.best).length ? 'Back to the shelf' : 'Open the shop';
}
function refreshOrders() {
  const grid = $('order-grid');
  grid.innerHTML = '';
  LEVELS.forEach((level, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'order-card act-' + (level.act.includes('III') ? '3' : level.act.includes('II') ? '2' : '1');
    const locked = i + 1 > effectiveUnlocked();
    const best = save.best[level.id];
    if (locked) {
      btn.classList.add('sealed');
      btn.disabled = true;
      btn.innerHTML = `<span class="oc-num">Order ${level.id} · sealed</span>
        <span class="oc-act">${level.act}</span>
        <span class="oc-name">? ? ?</span>
        <span class="oc-customer">Serve the order before this one and the page opens.</span>
        <span class="oc-meta">par — · budget —</span>`;
    } else {
      btn.innerHTML = `<span class="oc-num">Order ${level.id}</span>
        <span class="oc-act">${level.act}</span>
        <span class="oc-name">${level.name}</span>
        <span class="oc-customer">${level.customer}</span>
        <span class="oc-meta">par ${level.par} · budget ${level.budget}` +
        (level.volatility ? ' · volatility' : level.patience != null ? ' · patience & tips' : level.reactions ? ' · reactions' : '') +
        (best ? ` · <span class="oc-rank">rank ${best.rank}</span> · best ${best.score}` : ' · not yet served') +
        `</span>`;
      btn.addEventListener('click', () => { ensureAudio(); startLevel(i); });
    }
    grid.appendChild(btn);
  });
}
function refreshSettings() {
  $('set-volume').value = settings.volume;
  $('set-shake').value = settings.shake;
  $('set-music').checked = settings.music;
  $('set-sfx').checked = settings.sfx;
  $('set-flash').checked = settings.flash;
  $('set-textlarge').checked = settings.textlarge;
  $('set-contrast').checked = settings.contrast;
  $('perf-readout').textContent = fps ? `Rendering at ${Math.round(fps)} fps on this shelf.` : '';
}
function applySettings() {
  document.body.classList.toggle('large-text', settings.textlarge);
  document.body.classList.toggle('contrast', settings.contrast);
  applyAudioSettings();
  persist();
}

// --- Feedback ------------------------------------------------------
function toast(text, kind = 'info') {
  feedback = { text, kind, at: now() };
  const el = $('hud-toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

// --- Level flow ----------------------------------------------------
function startLevel(index) {
  levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  state = createState(LEVELS[levelIndex]);
  selected = -1;
  cursor = 0;
  pourAnims.length = 0;
  particles.length = 0;
  stamps.clear(); wiggles.clear(); slosh.clear();
  $('hint').textContent = state.level.hint;
  $('buy-picker').classList.add('hidden');
  showScreen('playing');
  updateHud();
}
function restart() {
  if (!state) return;
  startLevel(levelIndex);
  toast('The shelf is restaged — fresh measures, full moves.');
}
function updateHud() {
  if (!state) return;
  const level = state.level;
  $('hud-order').textContent = `Order ${level.id} · ${level.name}`;
  $('hud-match').textContent = `Recipes matched ${matchedCount(state)}/${orderCount(level)}`;
  const left = movesLeft(state);
  const movesEl = $('hud-moves');
  movesEl.textContent = `Moves left ${left} · par ${level.par}`;
  movesEl.classList.toggle('low', left <= 3 && state.status === 'playing');
  $('hud-moves-fill').style.width = `${Math.max(0, (left / level.budget) * 100)}%`;
  // The moves candle: wax height is moves left, brass tick is par
  // (the wax that would remain on a par finish), flame sputters low.
  const waxH = 10 + Math.max(0, left / level.budget) * 36;
  $('hud-wax').style.height = `${waxH}px`;
  $('hud-flame').style.bottom = `${6 + waxH}px`;
  $('hud-par-tick').style.bottom = `${Math.max(0, (level.budget - level.par) / level.budget) * 36}px`;
  $('hud-candle').classList.toggle('low', left <= 3 && state.status === 'playing');
  $('hud-candle').classList.toggle('out', left <= 0 || state.status !== 'playing');
  setMusicLift(matchedCount(state), orderCount(level));
  $('hud-score').textContent = `Score ${scoreFor(state)}`;
  const patience = patienceFor(level);
  const patEl = $('hud-patience');
  if (patience != null) {
    const leftP = patienceLeft(level, state.moves);
    patEl.textContent = leftP > 0
      ? `Patience ${leftP} · tip 10c/move · till ${takings()}c`
      : `Patience spent · till ${takings()}c`;
    patEl.classList.remove('hidden');
    patEl.classList.toggle('low', leftP <= 2 && state.status === 'playing');
  } else {
    patEl.classList.add('hidden');
  }
  // Counter buttons for the open pages only.
  const capBtn = $('btn-cap');
  capBtn.classList.toggle('hidden', !level.volatility);
  if (level.volatility) {
    const target = capTarget();
    capBtn.innerHTML = state.sealed[target]
      ? `Break wax seal · ${level.flasks[target].name} <span class="key">C</span>`
      : `Wax-cap ${level.flasks[target].name} <span class="key">C</span>`;
  }
  const buyBtn = $('btn-buy');
  buyBtn.classList.toggle('hidden', patience == null);
  if (patience != null) {
    buyBtn.innerHTML = state.bought
      ? 'Measure bought ✓'
      : `Buy measure ${EXTRA_MEASURE_COST}c · till ${takings()}c <span class="key">B</span>`;
  }
  // The counter note gives way once the M4 buttons take the row.
  $('controls-note').classList.toggle('hidden', patience != null || !!level.volatility);
  $('btn-bell').classList.toggle('ready', state.status === 'playing' && allMatched(state));
}
function onWon() {
  const level = state.level;
  const score = scoreFor(state);
  const rank = rankFor(level, state.moves);
  const prev = save.best[level.id];
  const tip = tipFor(level, state.moves);
  // Tip coins land in the till once per improvement, so replaying
  // an order cannot farm the till.
  const tipAwarded = Math.max(0, tip - (prev && prev.tip ? prev.tip : 0));
  save.coins = (save.coins || 0) + tipAwarded;
  if (!prev || score > prev.score) {
    save.best[level.id] = { score, rank, moves: state.moves, tip: Math.max(tip, prev && prev.tip ? prev.tip : 0) };
  } else if (tipAwarded > 0) {
    prev.tip = tip;
  }
  if (tipAwarded > 0) sfx.coin();
  updateHud(); // till readout catches up with the tip just banked
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, level.id + 1));
  persist();
  $('complete-title').textContent = `${level.name} — served`;
  $('complete-rank').textContent = `RANK ${rank}`;
  $('complete-score').textContent = `Score ${score}`;
  $('complete-detail').textContent =
    `Served in ${state.moves} moves (par ${level.par}, ${movesLeft(state)} to spare). ` +
    (tip > 0 ? `Tip ${tip}c${tipAwarded > 0 ? ` into the till (now ${takings()}c)` : ' — already banked from a better serve'}. ` : '') +
    (levelIndex + 1 < LEVELS.length ? 'The next page of the order book is open.' : 'That was the last order on tonight’s shelf.');
  $('btn-next').textContent = levelIndex + 1 < LEVELS.length ? 'Next order' : 'Back to the shop sign';
  sfx.win();
  addTrauma(0.35);
  setTimeout(() => { if (state && state.status === 'won') showScreen('complete'); }, 900);
}
function onLost() {
  $('gameover-detail').textContent =
    `${state.failReason} ${matchedCount(state)} of ${orderCount(state.level)} recipes matched. Restage and plan the whole shelf first.`;
  sfx.lose();
  setTimeout(() => { if (state && state.status === 'lost') showScreen('gameover'); }, 700);
}

// --- Actions (public input path; tests drive these) ----------------
function act(action) {
  if (!state || screen !== 'playing') return { ok: false, denial: 'The shop is not open.' };
  ensureAudio();
  const before = matchedCount(state);
  const beforeMatched = state.level.flasks.map((f, i) => f.kind === 'order' && flaskMatches(state, i));
  const r = applyAction(state, action);
  if (!r.ok) {
    toast(r.denial, 'denial');
    sfx.denial();
    addTrauma(0.12);
    if (action.type === 'pour') {
      wiggles.set(action.to, now());
      denialRings.set(action.to, now());
      if (state.flasks[action.from] && state.flasks[action.from].length === 0) {
        wiggles.set(action.from, now());
      }
    }
    return r;
  }
  state = r.state;
  for (const e of r.events) {
    if (e.type === 'pour') {
      pourAnims.push({ from: e.from, to: e.to, measure: e.measure, t0: now() });
      slosh.set(e.to, { t0: now(), amp: 1 });
      slosh.set(e.from, { t0: now(), amp: 0.6 });
      sfx.pour(e.measure);
      const rect = layout && layout.flasks[e.to];
      if (rect) burst(rect.cx, rect.y + 14, INGREDIENTS[e.measure].pale, 10, 90, 320);
    } else if (e.type === 'flask-matched') {
      stamps.set(e.flask, now());
      sfx.matched(matchedCount(state));
      const rect = layout && layout.flasks[e.flask];
      if (rect) burst(rect.cx, rect.y + rect.h * 0.4, '#d9b45f', 22, 150, 200);
      toast(`${state.level.flasks[e.flask].name} matches its recipe ✓`, 'match');
    } else if (e.type === 'reaction') {
      const rect = layout && layout.flasks[e.flask];
      if (e.result === 'fizz') {
        sfx.fizz(); addTrauma(0.22);
        if (rect) burst(rect.cx, rect.y + 16, '#8fc4b8', 26, 170, 120);
        toast(`Fizz! Emberroot over frostmint — both measures lost in ${state.level.flasks[e.flask].name}.`, 'denial');
      } else {
        sfx.jamSet();
        if (rect) burst(rect.cx, rect.y + rect.h * 0.45, '#c47a86', 18, 110, 180);
        toast(`Plum over honey sets to plum jam in ${state.level.flasks[e.flask].name} ✓`, 'match');
      }
    } else if (e.type === 'spoiled') {
      sfx.spoil(); addTrauma(0.25);
      const rect = layout && layout.flasks[e.flask];
      if (rect) burst(rect.cx, rect.y + 10, '#e08a5f', 24, 150, 160);
      toast(`The emberroot on ${state.level.flasks[e.flask].name} spoiled and burned away!`, 'denial');
    } else if (e.type === 'cap') {
      sfx.cap();
      toast(`${state.level.flasks[e.flask].name} sealed with wax — its emberroot clock is paused.`);
    } else if (e.type === 'uncap') {
      sfx.cap();
      toast(`Wax seal broken on ${state.level.flasks[e.flask].name}.`);
    } else if (e.type === 'bought') {
      save.coins = Math.max(0, (save.coins || 0) - e.cost);
      persist(); sfx.coin();
      $('buy-picker').classList.add('hidden');
      toast(`One measure of ${INGREDIENTS[e.measure].name.toLowerCase()} into the spare flask — ${e.cost}c from the till.`, 'match');
    } else if (e.type === 'bell-wrong') {
      bellFlourishAt = now();
      candleFlareAt = now(); catStartleAt = now();
      ringBellButton();
      sfx.wrongBell();
      addTrauma(0.2);
      toast(`Not yet — ${e.off} flask${e.off === 1 ? '' : 's'} off. The bell is spent.`, 'denial');
    } else if (e.type === 'bell-right') {
      bellFlourishAt = now();
      candleFlareAt = now(); catStartleAt = now();
      ringBellButton();
      burst(layout ? layout.w / 2 : 640, layout ? layout.h - 90 : 600, '#d9b45f', 34, 210, 300);
      sfx.bell();
      toast('Every recipe exact — served with a flourish!', 'match');
    }
  }
  // A pour that undoes a match says so, plainly, in the toast.
  if (action.type === 'pour') {
    const lost = state.level.flasks.findIndex((f, i) =>
      beforeMatched[i] && !flaskMatches(state, i));
    if (lost >= 0) {
      sfx.unmatched();
      toast(`${state.level.flasks[lost].name} no longer matches its recipe.`, 'denial');
    }
  }
  if (action.type === 'pour' && !r.events.some((e) => e.type === 'reaction' || e.type === 'spoiled') &&
      matchedCount(state) === before &&
      !state.level.flasks.some((f, i) => beforeMatched[i] && !flaskMatches(state, i))) {
    $('hud-toast').classList.add('hidden');
    feedback = { text: '', kind: '', at: now() };
  }
  updateHud();
  if (state.status === 'won') onWon();
  else if (state.status === 'lost') onLost();
  return r;
}

// Tap semantics: lift a flask, tap another to pour, tap the lifted
// flask to set it down. Lifting and setting down are free.
function tapFlask(i) {
  if (!state || screen !== 'playing' || state.status !== 'playing') return;
  ensureAudio();
  cursor = i;
  if (selected === -1) {
    if (state.sealed[i]) {
      toast(`${state.level.flasks[i].name} is sealed with wax — press C to break the seal.`, 'denial');
      wiggles.set(i, now());
      denialRings.set(i, now());
      sfx.denial();
      updateHud();
      return;
    }
    if (state.flasks[i].length === 0) {
      toast(`${state.level.flasks[i].name} is empty — nothing to pour.`, 'denial');
      wiggles.set(i, now());
      denialRings.set(i, now());
      sfx.denial();
      return;
    }
    selected = i;
    sfx.lift();
    updateHud();
    toast(`${state.level.flasks[i].name} lifted — tap a flask to pour one measure of ${INGREDIENTS[state.flasks[i][state.flasks[i].length - 1]].name}.`);
    return;
  }
  if (selected === i) {
    selected = -1;
    sfx.setDown();
    updateHud();
    return;
  }
  const from = selected;
  selected = -1;
  act({ type: 'pour', from, to: i });
}
function ringBellButton() {
  const btn = $('btn-bell');
  btn.classList.remove('ringing');
  void btn.offsetWidth; // restart the swing
  btn.classList.add('ringing');
}
function ringBell() {
  if (!state || screen !== 'playing') return;
  selected = -1;
  act({ type: 'bell' });
}
function capTarget() {
  if (selected >= 0) return selected;
  // No flask lifted: aim the wax at the most exposed emberroot, so
  // a panicking player caps the flask that is actually spoiling.
  let best = -1, bestExp = 0;
  state.exposure.forEach((e, i) => { if (e > bestExp && !state.sealed[i]) { bestExp = e; best = i; } });
  return best >= 0 ? best : cursor;
}
function capOrUncap() {
  if (!state || screen !== 'playing') return;
  const target = capTarget();
  selected = -1;
  act({ type: state.sealed[target] ? 'uncap' : 'cap', flask: target });
}
function toggleBuyPicker() {
  if (!state || screen !== 'playing') return;
  if (patienceFor(state.level) == null) {
    toast('No tips change hands on this order — that page opens later.', 'denial');
    return;
  }
  $('buy-picker').classList.toggle('hidden');
  if (!$('buy-picker').classList.contains('hidden')) {
    toast(`Buy one measure into the spare flask for ${EXTRA_MEASURE_COST}c — choose: E emberroot · F frostmint · P plum · H honey.`);
  }
}
function buyMeasure(measure) {
  if (!state || screen !== 'playing') return;
  act({ type: 'buy', measure, coins: takings() });
}

// --- Layout --------------------------------------------------------
function computeLayout(w, h) {
  const portrait = h > w * 1.05;
  const hudH = 64, controlsH = 74;
  const n = state ? state.level.flasks.length : 7;
  let flaskArea, card;
  if (portrait) {
    flaskArea = { x: 24, y: hudH + 70, w: w - 48, baseY: h * 0.435 };
    card = { x: 24, y: h * 0.475, w: w - 48, h: h - controlsH - 74 - h * 0.475 };
  } else {
    flaskArea = { x: 36, y: hudH + 84, w: w * 0.645, baseY: h - controlsH - 92 };
    const cardH = Math.min(h - hudH - controlsH - 44, 660);
    card = { x: w * 0.7, y: hudH + 22 + (h - hudH - controlsH - 44 - cardH) / 2, w: w - w * 0.7 - 26, h: cardH };
  }
  const slotW = flaskArea.w / n;
  const flaskW = Math.min(152, slotW * 0.74, (flaskArea.baseY - flaskArea.y) / 2.75);
  const flaskH = Math.min(flaskW * 2.75, flaskArea.baseY - flaskArea.y);
  const flasks = [];
  for (let i = 0; i < n; i++) {
    const cx = flaskArea.x + slotW * (i + 0.5);
    flasks.push({
      x: cx - flaskW / 2, y: flaskArea.baseY - flaskH,
      w: flaskW, h: flaskH, cx, baseY: flaskArea.baseY,
    });
  }
  return {
    w, h, portrait, hudH, controlsH, flasks, card,
    shelfY: flaskArea.baseY, flaskArea,
  };
}
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  layout = computeLayout(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', resize);

// --- Drawing helpers -----------------------------------------------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// Deterministic pseudo-random for set dressing (stable per index).
function seeded(i) {
  let s = (i * 2654435761) >>> 0;
  s ^= s >> 13; s = (s * 1274126177) >>> 0; s ^= s >> 16;
  return (s >>> 0) / 4294967296;
}

function drawShop(t) {
  const { w, h, portrait } = layout;
  // Wall: bottle-green plaster, darker at the skirting.
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#27493b');
  wall.addColorStop(0.55, '#1e3a30');
  wall.addColorStop(1, '#12241d');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  // Candlelight pools breathing on the plaster (warm right, cool
  // dusk spill from the window on the left).
  const pool = ctx.createRadialGradient(w * 0.66, h * 0.62, 40, w * 0.66, h * 0.62, w * 0.46);
  pool.addColorStop(0, 'rgba(238,194,122,0.16)');
  pool.addColorStop(1, 'rgba(238,194,122,0)');
  ctx.fillStyle = pool; ctx.fillRect(0, 0, w, h);
  const dusk = ctx.createRadialGradient(w * 0.13, h * 0.34, 30, w * 0.13, h * 0.34, w * 0.3);
  dusk.addColorStop(0, 'rgba(150,110,140,0.15)');
  dusk.addColorStop(1, 'rgba(150,110,140,0)');
  ctx.fillStyle = dusk; ctx.fillRect(0, 0, w, h);
  // Plaster: speckle, soft patches and hairline cracks.
  ctx.fillStyle = 'rgba(236,220,184,0.05)';
  for (let i = 0; i < 260; i++) {
    ctx.fillRect(seeded(i) * w, seeded(i + 500) * h * 0.8, 2.2, 2.2);
  }
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(236,220,184,0.035)' : 'rgba(0,0,0,0.07)';
    ctx.beginPath();
    ctx.ellipse(seeded(i + 700) * w, seeded(i + 760) * h * 0.72,
      40 + seeded(i + 720) * 90, 22 + seeded(i + 740) * 46, seeded(i) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1.1;
  for (let i = 0; i < 5; i++) {
    let cx0 = seeded(i + 810) * w, cy0 = layout.hudH + seeded(i + 830) * h * 0.3;
    ctx.beginPath(); ctx.moveTo(cx0, cy0);
    for (let k = 0; k < 4; k++) { cx0 += (seeded(i * 9 + k) - 0.5) * 26; cy0 += 16 + seeded(k + i) * 14; ctx.lineTo(cx0, cy0); }
    ctx.stroke();
  }
  const wainsY = layout.shelfY + 66;
  ctx.fillStyle = '#2e2013';
  ctx.fillRect(0, wainsY, w, h - wainsY);
  ctx.fillStyle = 'rgba(176,138,62,0.5)';
  ctx.fillRect(0, wainsY, w, 3);
  // Counter drawers under the shelf: bevelled fronts, brass pulls,
  // a label card on each — the shop's storage, not empty panelling.
  for (let x = 26; x < w - 60; x += 118) {
    const dw = 96, dy = wainsY + 13, dh = Math.max(24, h - wainsY - 30);
    const dg = ctx.createLinearGradient(0, dy, 0, dy + dh);
    dg.addColorStop(0, '#45301d'); dg.addColorStop(1, '#2a1c0f');
    ctx.fillStyle = dg; rr(x, dy, dw, dh, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(217,180,95,0.28)'; ctx.lineWidth = 1.4;
    rr(x + 5, dy + 5, dw - 10, dh - 10, 3); ctx.stroke();
    ctx.fillStyle = 'rgba(236,220,184,0.75)';
    rr(x + dw / 2 - 17, dy + 9, 34, 11, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(43,32,21,0.6)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + dw / 2 - 11, dy + 14.5); ctx.lineTo(x + dw / 2 + 11, dy + 14.5);
    ctx.stroke();
    const pull = ctx.createRadialGradient(x + dw / 2 - 2, dy + dh - 13, 1, x + dw / 2, dy + dh - 11, 8);
    pull.addColorStop(0, '#f0d488'); pull.addColorStop(1, '#7d5f27');
    ctx.fillStyle = pull;
    ctx.beginPath(); ctx.arc(x + dw / 2, dy + dh - 11, 5.5, 0, Math.PI * 2); ctx.fill();
  }

  drawWindow(t);
  drawBackShelves(t);
  if (layout.portrait) drawHerbChart(34, layout.hudH + 272, layout.w * 0.44, 302);
  else if (layout.w / layout.h > 2.05) drawHerbChart(layout.w * 0.315, layout.h * 0.375, 360, 302);
  drawHerbs(t);
  drawCandle(t);
  drawThornVine(t);
}

// The thorn the shop is named for: a vine creeping in from the top
// corner, thorns, leaves and rose hips, swaying almost imperceptibly.
function drawThornVine(t) {
  const { w, portrait } = layout;
  if (portrait) return;
  const sway = Math.sin(t / 2400) * 3;
  ctx.save();
  ctx.strokeStyle = '#2e4426'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w + 6, layout.hudH - 6);
  ctx.bezierCurveTo(w * 0.94, layout.hudH + 66, w * 0.985 + sway, layout.hudH + 150, w * 0.955 + sway, layout.hudH + 238);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.972, layout.hudH + 96);
  ctx.quadraticCurveTo(w * 0.925 + sway, layout.hudH + 128, w * 0.918 + sway, layout.hudH + 176);
  ctx.stroke();
  for (let i = 0; i < 11; i++) {
    const u = i / 10;
    const vx = w * (0.995 - 0.045 * u) + sway * u + Math.sin(u * 9) * 7;
    const vy = layout.hudH + 14 + u * 224;
    // Thorn.
    ctx.fillStyle = '#c9b083';
    ctx.beginPath();
    ctx.moveTo(vx, vy); ctx.lineTo(vx - 13, vy + 5); ctx.lineTo(vx - 2, vy + 9);
    ctx.closePath(); ctx.fill();
    // Leaf pair.
    for (const dir of [-1, 1]) {
      ctx.fillStyle = dir < 0 ? '#3f6b4a' : '#4d7a52';
      ctx.beginPath();
      ctx.ellipse(vx + dir * 13, vy + 14, 13, 6, dir * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,40,24,0.6)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(vx + dir * 3, vy + 10); ctx.lineTo(vx + dir * 23, vy + 19); ctx.stroke();
    }
    if (i % 3 === 1) { // rose hip
      ctx.fillStyle = '#b8452e';
      ctx.beginPath(); ctx.ellipse(vx - 8, vy + 26, 5.5, 7.5, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,190,0.75)';
      ctx.beginPath(); ctx.arc(vx - 10, vy + 23, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
  ctx.lineCap = 'butt';
}

function drawWindow(t) {
  const { w, portrait } = layout;
  const ww = portrait ? w * 0.34 : Math.min(400, w * 0.21);
  const wh = ww * 1.35;
  const x = portrait ? w - ww - 26 : w * 0.035;
  const y = layout.hudH + 26;
  // Frame.
  ctx.fillStyle = '#3a2a18';
  rr(x - 8, y - 8, ww + 16, wh + 16, 8); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, ww, wh); ctx.clip();
  // Dusk sky.
  const sky = ctx.createLinearGradient(0, y, 0, y + wh);
  sky.addColorStop(0, '#2c2a4a');
  sky.addColorStop(0.55, '#5a3d55');
  sky.addColorStop(1, '#c97a3d');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, ww, wh);
  // Stars + moon.
  ctx.fillStyle = 'rgba(244,232,200,0.85)';
  for (let i = 0; i < 26; i++) {
    const sx = x + seeded(i + 900) * ww;
    const sy = y + seeded(i + 1200) * wh * 0.5;
    const tw = 0.5 + 0.5 * Math.sin(t / 700 + i * 1.7);
    ctx.globalAlpha = 0.35 + 0.6 * tw;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  const mx = x + ww * 0.72, my = y + wh * 0.24, mr = ww * 0.11;
  ctx.fillStyle = '#f4e8c8';
  ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3a52';
  ctx.beginPath(); ctx.arc(mx + mr * 0.45, my - mr * 0.2, mr * 0.85, 0, Math.PI * 2); ctx.fill();
  // Rooftops silhouette.
  ctx.fillStyle = '#1c1a2e';
  ctx.beginPath();
  ctx.moveTo(x, y + wh);
  let rx = x;
  let ri = 0;
  while (rx < x + ww) {
    const rw = ww * (0.16 + seeded(ri + 40) * 0.14);
    const rh = wh * (0.14 + seeded(ri + 80) * 0.16);
    ctx.lineTo(rx, y + wh - rh);
    ctx.lineTo(rx + rw * 0.5, y + wh - rh - wh * 0.07);
    ctx.lineTo(rx + rw, y + wh - rh);
    rx += rw; ri++;
  }
  ctx.lineTo(x + ww, y + wh);
  ctx.closePath(); ctx.fill();
  // Chimneys with curling smoke against the dusk.
  ctx.fillStyle = '#1c1a2e';
  for (const fx of [0.18, 0.55, 0.86]) {
    const chx = x + ww * fx, chy = y + wh * (0.72 + seeded(fx * 100) * 0.06);
    ctx.fillRect(chx, chy, 11, wh * 0.16);
    ctx.fillRect(chx - 2, chy - 4, 15, 5);
    ctx.strokeStyle = 'rgba(220,210,225,0.4)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(chx + 5, chy - 8);
    ctx.bezierCurveTo(chx + 14 + Math.sin(t / 900 + fx * 9) * 4, chy - 30,
      chx - 4, chy - 48, chx + 8 + Math.sin(t / 700 + fx * 5) * 5, chy - 70);
    ctx.stroke(); ctx.lineCap = 'butt';
  }
  // Lit windows in the rooftops.
  ctx.fillStyle = 'rgba(238,194,122,0.9)';
  for (let i = 0; i < 9; i++) {
    ctx.fillRect(x + seeded(i + 300) * (ww - 12) + 4, y + wh * (0.8 + seeded(i + 340) * 0.14), 4, 6);
  }
  ctx.restore();
  // Mullions.
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x + ww / 2, y); ctx.lineTo(x + ww / 2, y + wh);
  ctx.moveTo(x, y + wh / 2); ctx.lineTo(x + ww, y + wh / 2);
  ctx.stroke();
  // Plum curtains, tied back, with fold shading.
  for (const side of [0, 1]) {
    const cx0 = side ? x + ww : x;
    const dir = side ? -1 : 1;
    const cg = ctx.createLinearGradient(cx0, 0, cx0 + dir * ww * 0.2, 0);
    cg.addColorStop(0, '#4a2239'); cg.addColorStop(0.6, '#6e3555'); cg.addColorStop(1, '#532842');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(cx0, y - 4);
    ctx.lineTo(cx0 + dir * ww * 0.19, y - 4);
    ctx.bezierCurveTo(cx0 + dir * ww * 0.1, y + wh * 0.34, cx0 + dir * ww * 0.055, y + wh * 0.52, cx0 + dir * ww * 0.075, y + wh * 0.66);
    ctx.bezierCurveTo(cx0 + dir * ww * 0.14, y + wh * 0.82, cx0 + dir * ww * 0.17, y + wh * 0.94, cx0 + dir * ww * 0.2, y + wh + 4);
    ctx.lineTo(cx0, y + wh + 4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = 2;
    for (let f = 1; f <= 3; f++) {
      ctx.beginPath();
      ctx.moveTo(cx0 + dir * ww * 0.045 * f, y + 6);
      ctx.quadraticCurveTo(cx0 + dir * ww * 0.03 * f, y + wh * 0.5, cx0 + dir * ww * 0.055 * f, y + wh - 6);
      ctx.stroke();
    }
    // Brass tie-back.
    ctx.fillStyle = '#b08a3e';
    ctx.beginPath(); ctx.arc(cx0 + dir * ww * 0.075, y + wh * 0.66, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Valance swag across the top.
  ctx.fillStyle = '#5a2c47';
  ctx.beginPath();
  ctx.moveTo(x - 4, y - 6); ctx.lineTo(x + ww + 4, y - 6); ctx.lineTo(x + ww + 4, y + wh * 0.05);
  ctx.quadraticCurveTo(x + ww * 0.75, y + wh * 0.13, x + ww * 0.5, y + wh * 0.055);
  ctx.quadraticCurveTo(x + ww * 0.25, y + wh * 0.13, x - 4, y + wh * 0.05);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(217,180,95,0.65)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 4, y + wh * 0.05);
  ctx.quadraticCurveTo(x + ww * 0.25, y + wh * 0.13, x + ww * 0.5, y + wh * 0.055);
  ctx.quadraticCurveTo(x + ww * 0.75, y + wh * 0.13, x + ww + 4, y + wh * 0.05);
  ctx.stroke();
  // Sill with a small potted thorn.
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(x - 14, y + wh + 8, ww + 28, 10);
  const px = x + ww * 0.2, py = y + wh + 8;
  ctx.fillStyle = '#9a5f43';
  ctx.beginPath();
  ctx.moveTo(px - 13, py); ctx.lineTo(px + 13, py); ctx.lineTo(px + 9, py - 20); ctx.lineTo(px - 9, py - 20);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3f6b4a'; ctx.lineWidth = 2.4;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(px, py - 20);
    ctx.quadraticCurveTo(px + i * 7, py - 38, px + i * 11, py - 50 - Math.abs(i) * -4);
    ctx.stroke();
  }
  ctx.fillStyle = '#b8452e';
  ctx.beginPath(); ctx.arc(px, py - 54, 5, 0, Math.PI * 2); ctx.fill();
}

function drawBackShelves(t) {
  const { w, h, portrait } = layout;
  const shelfW = portrait ? w * 0.52 : w * 0.34;
  const x0 = portrait ? 26 : w * 0.315;
  const rows = portrait
    ? [layout.hudH + 66, layout.hudH + 156]
    : [layout.hudH + h * 0.07, layout.hudH + h * 0.07 + 92];
  const jarColours = ['#6e3555', '#3f7d74', '#c98a2d', '#b8452e', '#4a5d8a', '#7a4a6e'];
  rows.forEach((sy, row) => {
    // Wall shadow, board with a lit top edge, iron brackets.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x0 + 4, sy + 56, shelfW, 12);
    const bg = ctx.createLinearGradient(0, sy + 44, 0, sy + 54);
    bg.addColorStop(0, '#6e4f33'); bg.addColorStop(1, '#3a2a18');
    ctx.fillStyle = bg;
    ctx.fillRect(x0, sy + 44, shelfW, 9);
    ctx.fillStyle = 'rgba(238,194,122,0.35)';
    ctx.fillRect(x0, sy + 44, shelfW, 2);
    ctx.fillStyle = '#241a10';
    for (const fx of [0.06, 0.5, 0.94]) {
      const bx = x0 + shelfW * fx;
      ctx.beginPath();
      ctx.moveTo(bx - 4, sy + 53); ctx.lineTo(bx + 4, sy + 53); ctx.lineTo(bx, sy + 72);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x0, sy + 53, shelfW, 5);
    let x = x0 + 8;
    let i = row * 17;
    while (x < x0 + shelfW - 30) {
      const jw = 24 + seeded(i) * 20;
      const jh = 30 + seeded(i + 3) * 14;
      const colour = jarColours[Math.floor(seeded(i + 7) * jarColours.length)];
      // Jar body with contents, cork, parchment label.
      ctx.fillStyle = 'rgba(220,235,225,0.16)';
      rr(x, sy + 44 - jh, jw, jh, 5); ctx.fill();
      ctx.fillStyle = colour;
      ctx.globalAlpha = 0.82;
      rr(x + 2.5, sy + 44 - jh * (0.45 + seeded(i + 11) * 0.4), jw - 5, jh * 0.55, 4); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#8a6238';
      ctx.fillRect(x + jw * 0.28, sy + 44 - jh - 6, jw * 0.44, 7);
      // Glass highlight down the jar's left shoulder.
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      rr(x + 3, sy + 44 - jh + 4, 3.6, jh - 12, 2); ctx.fill();
      ctx.fillStyle = '#ecdcb8';
      ctx.fillRect(x + jw * 0.2, sy + 44 - jh * 0.52, jw * 0.6, jh * 0.3);
      ctx.strokeStyle = 'rgba(43,32,21,0.55)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + jw * 0.3, sy + 44 - jh * 0.42);
      ctx.lineTo(x + jw * 0.7, sy + 44 - jh * 0.42);
      ctx.moveTo(x + jw * 0.34, sy + 44 - jh * 0.33);
      ctx.lineTo(x + jw * 0.66, sy + 44 - jh * 0.33);
      ctx.stroke();
      x += jw + 9 + seeded(i + 13) * 12;
      i++;
      // Between jars: a leaning recipe book or the brass mortar.
      if (i % 6 === 3 && x < x0 + shelfW - 44) {
        if (row === 0) {
          ctx.save();
          ctx.translate(x + 9, sy + 44); ctx.rotate(-0.1);
          ctx.fillStyle = '#6e3555'; ctx.fillRect(-8, -40, 16, 40);
          ctx.fillStyle = '#ecdcb8'; ctx.fillRect(-5.5, -37, 11, 34);
          ctx.fillStyle = '#b08a3e'; ctx.fillRect(-8, -40, 16, 4); ctx.fillRect(-8, -8, 16, 3);
          ctx.restore();
        } else {
          ctx.fillStyle = '#8a6238';
          ctx.beginPath();
          ctx.moveTo(x - 2, sy + 30); ctx.lineTo(x + 26, sy + 30);
          ctx.quadraticCurveTo(x + 22, sy + 44, x + 12, sy + 44);
          ctx.quadraticCurveTo(x + 2, sy + 44, x - 2, sy + 30);
          ctx.closePath(); ctx.fill();
          ctx.strokeStyle = '#d9b45f'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(x + 14, sy + 32); ctx.lineTo(x + 28, sy + 14); ctx.stroke();
          ctx.lineCap = 'butt';
        }
        x += 38;
      }
    }
  });
}

function drawHerbChart(x, y, w, h) {
  ctx.fillStyle = '#3a2a18';
  rr(x - 7, y - 7, w + 14, h + 14, 6); ctx.fill();
  const pg = ctx.createLinearGradient(x, y, x, y + h);
  pg.addColorStop(0, '#ecdcb8'); pg.addColorStop(1, '#d9c08e');
  ctx.fillStyle = pg;
  rr(x, y, w, h, 4); ctx.fill();
  ctx.fillStyle = '#2b2015';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '600 25px Georgia, serif';
  ctx.fillText('Herb Chart', x + w / 2, y + 36);
  ctx.strokeStyle = 'rgba(107,84,58,0.55)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 24, y + 60); ctx.lineTo(x + w - 24, y + 60); ctx.stroke();
  const rows = [
    ['ember', 'for warmth'], ['frost', 'for fevers'],
    ['plum', 'for sleep'], ['honey', 'for throats'],
  ];
  rows.forEach(([key, note], i) => {
    const ing = INGREDIENTS[key];
    const ry = y + 96 + i * 50;
    ctx.fillStyle = ing.colour;
    rr(x + 30, ry - 17, 46, 34, 5); ctx.fill();
    ctx.fillStyle = '#f4e8c8';
    ctx.font = '700 19px Georgia, serif';
    ctx.fillText(ing.glyph, x + 53, ry + 1);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#2b2015';
    ctx.font = '600 21px Georgia, serif';
    ctx.fillText(ing.name, x + 94, ry - 8);
    ctx.font = 'italic 16px Georgia, serif';
    ctx.fillStyle = '#6b543a';
    ctx.fillText(note, x + 94, ry + 15);
    ctx.textAlign = 'center';
  });
}

function drawHerbs(t) {
  const { w, portrait } = layout;
  const spots = portrait ? [0.1, 0.3] : [0.27, 0.685];
  spots.forEach((fx, hi) => {
    const x = w * fx;
    const sway = Math.sin(t / 1600 + hi * 2.1) * 4;
    ctx.strokeStyle = '#c9b083'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, layout.hudH + 4); ctx.lineTo(x + sway, layout.hudH + 52); ctx.stroke();
    // Bundle of dried stems.
    for (let i = -3; i <= 3; i++) {
      const bx = x + sway + i * 5;
      ctx.strokeStyle = i % 2 ? '#6b7a3a' : '#8a7a3a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x + sway, layout.hudH + 52);
      ctx.quadraticCurveTo(bx, layout.hudH + 92, bx + i * 2.4, layout.hudH + 122 + Math.abs(i) * 3);
      ctx.stroke();
      ctx.fillStyle = i % 2 ? '#7d8f45' : '#a08a45';
      ctx.beginPath();
      ctx.ellipse(bx + i * 2.4, layout.hudH + 124 + Math.abs(i) * 3, 4.5, 8, i * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }
    // Dried berries threaded through the bundle.
    for (let b = 0; b < 5; b++) {
      ctx.fillStyle = b % 2 ? '#8a3a4a' : '#6e3555';
      ctx.beginPath();
      ctx.arc(x + sway + (seeded(hi * 20 + b) - 0.5) * 34, layout.hudH + 88 + seeded(b + hi) * 38, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#8a6238';
    ctx.fillRect(x + sway - 9, layout.hudH + 48, 18, 8);
    ctx.strokeStyle = 'rgba(43,32,21,0.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + sway - 9, layout.hudH + 52); ctx.lineTo(x + sway + 9, layout.hudH + 52);
    ctx.stroke();
  });
}

function drawCandle(t) {
  const { portrait, w } = layout;
  const x = portrait ? w * 0.56 : layout.card.x - 54;
  const baseY = portrait ? layout.hudH + 200 : layout.shelfY;
  const flicker = settings.flash ? Math.sin(t / 90) * 0.12 + Math.sin(t / 37) * 0.08 : 0;
  const flareAge = (t - candleFlareAt) / 1100;
  const flare = settings.flash && flareAge < 1 ? Math.sin(Math.min(1, flareAge) * Math.PI) : 0;
  // Glow.
  const glow = ctx.createRadialGradient(x, baseY - 74, 6, x, baseY - 74, 150 + flare * 130);
  glow.addColorStop(0, `rgba(238,194,122,${0.34 + flicker + flare * 0.3})`);
  glow.addColorStop(1, 'rgba(238,194,122,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - 300, baseY - 374, 600, 600);
  // Light pooled on the counter boards.
  const poolC = ctx.createRadialGradient(x, baseY + 4, 4, x, baseY + 4, 120);
  poolC.addColorStop(0, `rgba(238,194,122,${0.3 + flare * 0.25})`);
  poolC.addColorStop(1, 'rgba(238,194,122,0)');
  ctx.save();
  ctx.translate(x, baseY + 4); ctx.scale(1, 0.24); ctx.translate(-x, -(baseY + 4));
  ctx.fillStyle = poolC;
  ctx.beginPath(); ctx.arc(x, baseY + 4, 120, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // A burnt-down stub in a saucer beside the tall candle.
  ctx.fillStyle = '#8a6238';
  ctx.beginPath(); ctx.ellipse(x + 40, baseY - 3, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8d5a8';
  rr(x + 32, baseY - 24, 16, 21, 4); ctx.fill();
  const stubFlame = 9 + flicker * 14;
  ctx.fillStyle = 'rgba(238,194,122,0.92)';
  ctx.beginPath();
  ctx.moveTo(x + 36, baseY - 24);
  ctx.quadraticCurveTo(x + 35, baseY - 24 - stubFlame * 0.6, x + 40 + flicker * 5, baseY - 24 - stubFlame);
  ctx.quadraticCurveTo(x + 45, baseY - 24 - stubFlame * 0.6, x + 44, baseY - 24);
  ctx.closePath(); ctx.fill();
  // Brass holder + candle.
  ctx.fillStyle = '#8a6238';
  ctx.beginPath(); ctx.ellipse(x, baseY - 4, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(x - 4, baseY - 26, 8, 22);
  const wax = ctx.createLinearGradient(x - 11, 0, x + 11, 0);
  wax.addColorStop(0, '#d9c08e'); wax.addColorStop(0.45, '#f4e8c8'); wax.addColorStop(1, '#c9a86a');
  ctx.fillStyle = wax;
  rr(x - 11, baseY - 72, 22, 48, 5); ctx.fill();
  ctx.fillStyle = 'rgba(244,232,200,0.9)';
  ctx.beginPath(); ctx.ellipse(x - 8, baseY - 52, 3.4, 10, 0.15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 8, baseY - 46, 2.8, 7, -0.12, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x - 2, baseY - 66, 2.4, 5.5, 0.08, 0, Math.PI * 2); ctx.fill();
  // Melted rim around the wick.
  ctx.fillStyle = 'rgba(255,250,230,0.95)';
  ctx.beginPath(); ctx.ellipse(x, baseY - 72, 9, 3, 0, 0, Math.PI * 2); ctx.fill();
  // Flame.
  const fh = 20 + flicker * 26 + flare * 17;
  const flame = ctx.createRadialGradient(x, baseY - 82, 1, x, baseY - 82, 16);
  flame.addColorStop(0, '#fff3d6');
  flame.addColorStop(0.45, '#eec27a');
  flame.addColorStop(1, 'rgba(201,138,45,0)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(x - 6, baseY - 72);
  ctx.quadraticCurveTo(x - 7, baseY - 72 - fh * 0.6, x + flicker * 9, baseY - 72 - fh);
  ctx.quadraticCurveTo(x + 7, baseY - 72 - fh * 0.6, x + 6, baseY - 72);
  ctx.closePath(); ctx.fill();
}

function drawCat(t, onCard = false) {
  const { w, portrait } = layout;
  if (portrait && !onCard) return;
  const x = onCard ? layout.card.x + layout.card.w - 84 : w * 0.8;
  const baseY = onCard ? layout.card.y + 36 : layout.shelfY;
  if (onCard) {
    ctx.save();
    ctx.translate(x, baseY); ctx.scale(0.66, 0.66); ctx.translate(-x, -baseY);
  }
  if (!onCard) {
    // Plum cushion with brass tassels under the shop cat.
    ctx.fillStyle = '#532842';
    ctx.beginPath(); ctx.ellipse(x, baseY - 6, 58, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6e3555';
    ctx.beginPath(); ctx.ellipse(x, baseY - 9, 54, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(217,180,95,0.7)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(x, baseY - 8, 55, 9.5, 0, 0.15, Math.PI - 0.15); ctx.stroke();
    ctx.fillStyle = '#b08a3e';
    for (const dx of [-56, 56]) {
      ctx.beginPath(); ctx.arc(x + dx, baseY - 5, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  }
  const breathe = Math.sin(t / 1400) * 1.6;
  const startleAge = (t - catStartleAt) / 1300;
  const startle = startleAge < 1 ? Math.sin(Math.min(1, startleAge) * Math.PI) : 0;
  const headLift = startle * 13;
  ctx.fillStyle = '#17130f';
  // Curled body.
  ctx.beginPath();
  ctx.ellipse(x, baseY - 15 - breathe * 0.3, 46, 17 + breathe * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head resting on paws.
  ctx.beginPath(); ctx.arc(x - 38, baseY - 20 - headLift, 15, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 50, baseY - 30 - headLift); ctx.lineTo(x - 46, baseY - 43 - headLift - startle * 4); ctx.lineTo(x - 38, baseY - 33 - headLift);
  ctx.moveTo(x - 34, baseY - 33 - headLift); ctx.lineTo(x - 28, baseY - 44 - headLift - startle * 4); ctx.lineTo(x - 24, baseY - 31 - headLift);
  ctx.closePath(); ctx.fill();
  // Candle rim-light along the cat's back.
  ctx.strokeStyle = 'rgba(238,194,122,0.5)'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(x, baseY - 15 - breathe * 0.3, 45, 16.5 + breathe * 0.4, 0, Math.PI * 1.12, Math.PI * 1.72);
  ctx.stroke(); ctx.lineCap = 'butt';
  // Tail tip flicking in its sleep.
  const flick = Math.sin(t / (900 - startle * 620)) * (5 + startle * 9);
  ctx.strokeStyle = '#17130f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 42, baseY - 10);
  ctx.quadraticCurveTo(x + 62, baseY - 8, x + 66, baseY - 22 + flick);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // Closed eye + ear tint.
  ctx.strokeStyle = 'rgba(236,220,184,0.5)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x - 42, baseY - 20 - headLift, 4.5, 0.25, Math.PI - 0.25); ctx.stroke();
  if (startle > 0.25) { // one amber eye opens at the bell
    ctx.fillStyle = '#eec27a';
    ctx.beginPath(); ctx.arc(x - 42, baseY - 21 - headLift, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#17130f';
    ctx.beginPath(); ctx.ellipse(x - 42, baseY - 21 - headLift, 0.9, 2.2, 0, 0, Math.PI * 2); ctx.fill();
  }
  if (onCard) ctx.restore();
}

function drawShelf() {
  const { w } = layout;
  const y = layout.shelfY;
  // Counter board with grain.
  const board = ctx.createLinearGradient(0, y, 0, y + 30);
  board.addColorStop(0, '#6e4f33');
  board.addColorStop(0.25, '#5a4028');
  board.addColorStop(1, '#3a2a18');
  ctx.fillStyle = board;
  ctx.fillRect(0, y, w, 30);
  ctx.fillStyle = 'rgba(238,194,122,0.28)';
  ctx.fillRect(0, y, w, 3);
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 26; i++) {
    const gy = y + 6 + seeded(i + 60) * 20;
    ctx.beginPath();
    ctx.moveTo(seeded(i + 70) * w * 0.7, gy);
    ctx.bezierCurveTo(w * 0.35, gy + 2, w * 0.65, gy - 2, w * (0.75 + seeded(i + 80) * 0.25), gy);
    ctx.stroke();
  }
}

// Flask silhouette path centred at cx, base at baseY.
function flaskPath(cx, baseY, w, h) {
  const neckW = w * 0.34;
  const shoulderY = baseY - h * 0.72;
  const topY = baseY - h;
  ctx.beginPath();
  ctx.moveTo(cx - neckW / 2, topY);
  ctx.lineTo(cx + neckW / 2, topY);
  ctx.lineTo(cx + neckW / 2, shoulderY);
  ctx.bezierCurveTo(cx + w * 0.52, shoulderY + h * 0.1, cx + w / 2, baseY - h * 0.3, cx + w / 2, baseY - 12);
  ctx.quadraticCurveTo(cx + w / 2, baseY, cx + w / 2 - 12, baseY);
  ctx.lineTo(cx - w / 2 + 12, baseY);
  ctx.quadraticCurveTo(cx - w / 2, baseY, cx - w / 2, baseY - 12);
  ctx.bezierCurveTo(cx - w / 2, baseY - h * 0.3, cx - w * 0.52, shoulderY + h * 0.1, cx - neckW / 2, shoulderY);
  ctx.closePath();
}

// While a pour animates, the source flask itself travels: it lifts,
// leans over the destination and tips, then settles back. Returns
// the pose {dx, dy, angle} or null at rest.
function pourPose(i, t) {
  const anim = pourAnims.find((a) => a.from === i);
  if (!anim || !layout) return null;
  const age = (t - anim.t0) / 640;
  if (age >= 1) return null;
  const from = layout.flasks[anim.from];
  const to = layout.flasks[anim.to];
  const dir = Math.sign(to.cx - from.cx) || 1;
  const travel = Math.sin(Math.min(1, age * 1.12) * Math.PI);
  const tipIn = Math.max(0, Math.min(1, (age - 0.14) / 0.3));
  const tipOut = Math.max(0, Math.min(1, (age - 0.74) / 0.26));
  const tip = (tipIn * tipIn * (3 - 2 * tipIn)) * (1 - tipOut * tipOut);
  return {
    dx: (to.cx - from.cx) * 0.4 * travel,
    dy: -from.h * 0.52 * travel,
    angle: dir * 1.02 * tip,
  };
}
function drawFlask(i, t) {
  const rect = layout.flasks[i];
  const level = state.level;
  const def = level.flasks[i];
  const stack = state.flasks[i];
  const isSelected = selected === i;
  const wiggleT = wiggles.get(i);
  const wiggle = wiggleT && t - wiggleT < 420
    ? Math.sin((t - wiggleT) / 34) * 5 * (1 - (t - wiggleT) / 420) : 0;
  const lift = isSelected ? 26 + Math.sin(t / 320) * 3
    : (hover === i && screen === 'playing' ? 5 : 0);
  const cx = rect.cx + wiggle;
  const baseY = rect.baseY - lift;
  const { w, h } = rect;

  // Shadow + selection ring / cursor bracket.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(rect.cx, rect.baseY + 7, w * (isSelected ? 0.42 : 0.5), 8, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isSelected) {
    ctx.strokeStyle = 'rgba(217,180,95,0.9)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(rect.cx, rect.baseY + 7, w * 0.58, 11, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (hover === i && screen === 'playing') {
    ctx.strokeStyle = 'rgba(217,180,95,0.55)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(rect.cx, rect.baseY + 7, w * 0.55, 10.5, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (cursor === i && screen === 'playing') {
    ctx.strokeStyle = 'rgba(236,220,184,0.55)'; ctx.lineWidth = 2.2;
    const bx = rect.cx - w * 0.56, bx2 = rect.cx + w * 0.56, by = rect.baseY + 13;
    ctx.beginPath();
    ctx.moveTo(bx, by - 9); ctx.lineTo(bx, by); ctx.lineTo(bx + 16, by);
    ctx.moveTo(bx2, by - 9); ctx.lineTo(bx2, by); ctx.lineTo(bx2 - 16, by);
    ctx.stroke();
  }

  // Pour pose: the whole flask tips over its destination.
  const pose = pourPose(i, t);
  ctx.save();
  if (pose) {
    ctx.translate(rect.cx + pose.dx, rect.baseY + pose.dy);
    ctx.rotate(pose.angle);
    ctx.translate(-rect.cx, -rect.baseY);
  }

  // Liquid layers, clipped to the glass.
  ctx.save();
  flaskPath(cx, baseY, w, h);
  ctx.clip();
  ctx.fillStyle = 'rgba(220,235,225,0.10)';
  ctx.fillRect(cx - w / 2, baseY - h, w, h);
  const bodyH = h * 0.68;
  const layerH = bodyH / Math.max(3, def.capacity);
  const sl = slosh.get(i);
  const sloshAmp = sl ? Math.max(0, 1 - (t - sl.t0) / 650) * sl.amp : 0;
  stack.forEach((key, li) => {
    const ing = INGREDIENTS[key];
    const ly = baseY - 4 - (li + 1) * layerH;
    const wave = Math.sin(t / 240 + li * 1.3 + i) * (1.6 + sloshAmp * 5);
    const grad = ctx.createLinearGradient(0, ly, 0, ly + layerH);
    grad.addColorStop(0, ing.pale);
    grad.addColorStop(0.35, ing.colour);
    grad.addColorStop(1, ing.deep);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, ly + layerH + 2);
    ctx.lineTo(cx - w / 2, ly + wave);
    ctx.quadraticCurveTo(cx, ly - wave * 1.6, cx + w / 2, ly + wave);
    ctx.lineTo(cx + w / 2, ly + layerH + 2);
    ctx.closePath(); ctx.fill();
    // Bubbles rising in the measure.
    ctx.fillStyle = 'rgba(255,250,230,0.5)';
    for (let b = 0; b < 3; b++) {
      const bx = cx + (seeded(i * 31 + li * 7 + b) - 0.5) * w * 0.62;
      const rise = ((t / (900 + b * 370) + seeded(i + li * 3 + b * 13)) % 1);
      const by = ly + layerH - 4 - rise * (layerH - 8);
      ctx.beginPath(); ctx.arc(bx, by, 1.6 + b * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    // Per-ingredient texture: ember sparks, frost crystals, plum
    // sheen, honey drips, jam seeds — roles readable in a still.
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - w / 2, ly, w, layerH); ctx.clip();
    for (let b = 0; b < 7; b++) {
      const tx = cx + (seeded(i * 57 + li * 19 + b * 3) - 0.5) * w * 0.8;
      const ty = ly + 5 + seeded(i * 31 + li * 7 + b * 11) * (layerH - 10);
      if (key === 'ember') {
        ctx.fillStyle = `rgba(255,196,110,${0.55 + 0.4 * Math.sin(t / 260 + b * 2.1 + i)})`;
        ctx.beginPath(); ctx.arc(tx, ty, 1.7, 0, Math.PI * 2); ctx.fill();
      } else if (key === 'frost') {
        ctx.strokeStyle = 'rgba(230,250,246,0.75)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(tx - 3.4, ty); ctx.lineTo(tx + 3.4, ty);
        ctx.moveTo(tx, ty - 3.4); ctx.lineTo(tx, ty + 3.4);
        ctx.moveTo(tx - 2.4, ty - 2.4); ctx.lineTo(tx + 2.4, ty + 2.4);
        ctx.stroke();
      } else if (key === 'plum') {
        ctx.fillStyle = 'rgba(230,190,215,0.35)';
        ctx.beginPath(); ctx.ellipse(tx, ty, 5.5, 2.6, -0.5, 0, Math.PI * 2); ctx.fill();
      } else if (key === 'honey') {
        ctx.fillStyle = 'rgba(255,226,150,0.4)';
        rr(tx - 1.6, ly + 2, 3.2, layerH * (0.4 + seeded(b + li) * 0.45), 1.6); ctx.fill();
      } else if (key === 'jam') {
        ctx.fillStyle = 'rgba(60,18,28,0.55)';
        ctx.beginPath(); ctx.ellipse(tx, ty, 2.1, 3.1, 0.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
    // Meniscus light on the top measure only.
    if (li === stack.length - 1) {
      ctx.strokeStyle = 'rgba(255,250,230,0.65)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - w * 0.4, ly + wave + 1);
      ctx.quadraticCurveTo(cx, ly - wave * 1.6 + 1, cx + w * 0.4, ly + wave + 1);
      ctx.stroke();
    }
    // Glyph stamped on the measure — never colour alone.
    ctx.fillStyle = 'rgba(20,12,6,0.45)';
    ctx.font = `700 ${Math.max(13, layerH * 0.52)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ing.glyph, cx + 1.4, ly + layerH / 2 + 2.4);
    ctx.fillStyle = 'rgba(244,232,200,0.92)';
    ctx.font = `700 ${Math.max(13, layerH * 0.52)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ing.glyph, cx, ly + layerH / 2 + 1);
  });
  // Glass highlight.
  const hl = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  hl.addColorStop(0, 'rgba(255,255,255,0.20)');
  hl.addColorStop(0.28, 'rgba(255,255,255,0.03)');
  hl.addColorStop(0.8, 'rgba(0,0,0,0.16)');
  hl.addColorStop(1, 'rgba(255,255,255,0.10)');
  ctx.fillStyle = hl;
  ctx.fillRect(cx - w / 2, baseY - h, w, h);
  ctx.restore();

  // Glass outline + lip.
  flaskPath(cx, baseY, w, h);
  ctx.strokeStyle = isSelected ? '#d9b45f' : 'rgba(220,235,225,0.75)';
  ctx.lineWidth = isSelected ? 3.2 : 2.4;
  ctx.stroke();
  // Etched measure ticks up the right of the body (capacity marks).
  ctx.strokeStyle = 'rgba(236,220,184,0.5)'; ctx.lineWidth = 1.6;
  for (let k = 1; k <= def.capacity; k++) {
    const ty = baseY - 4 - k * layerH;
    ctx.beginPath();
    ctx.moveTo(cx + w * 0.34, ty); ctx.lineTo(cx + w * (k % 2 ? 0.44 : 0.47), ty);
    ctx.stroke();
  }
  // Thick glass base (punt) catching the counter light.
  ctx.fillStyle = 'rgba(220,235,225,0.22)';
  ctx.beginPath(); ctx.ellipse(cx, baseY - 5, w * 0.4, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  // Neck rings + dark mouth opening.
  ctx.strokeStyle = 'rgba(220,235,225,0.55)'; ctx.lineWidth = 2;
  for (const fy of [0.955, 0.925]) {
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.175, baseY - h * fy);
    ctx.lineTo(cx + w * 0.175, baseY - h * fy);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(10,18,14,0.75)';
  ctx.beginPath(); ctx.ellipse(cx, baseY - h - 1, w * 0.155, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(220,235,225,0.35)';
  rr(cx - w * 0.21, baseY - h - 5, w * 0.42, 9, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(220,235,225,0.8)'; ctx.lineWidth = 1.6;
  rr(cx - w * 0.21, baseY - h - 5, w * 0.42, 9, 4); ctx.stroke();

  // Cork when the recipe matches; amber wax when sealed by hand.
  const matched = def.kind === 'order' && flaskMatches(state, i);
  if (matched) {
    ctx.fillStyle = '#8a6238';
    rr(cx - w * 0.15, baseY - h - 17, w * 0.3, 15, 4); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(cx - w * 0.15, baseY - h - 8, w * 0.3, 2.4);
    ctx.fillStyle = 'rgba(60,38,18,0.6)';
    for (let g = 0; g < 5; g++) {
      ctx.fillRect(cx - w * 0.13 + seeded(i * 13 + g) * w * 0.24, baseY - h - 15 + seeded(g + i) * 11, 3.4, 1.8);
    }
    ctx.fillStyle = 'rgba(244,232,200,0.5)';
    ctx.fillRect(cx - w * 0.15, baseY - h - 17, w * 0.3, 2.6);
  }
  if (state.sealed && state.sealed[i]) {
    const wax = ctx.createRadialGradient(cx - 4, baseY - h - 14, 2, cx, baseY - h - 8, w * 0.24);
    wax.addColorStop(0, '#eec27a'); wax.addColorStop(0.6, '#c98a2d'); wax.addColorStop(1, '#8f5f1a');
    ctx.fillStyle = wax;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - h - 8, w * 0.2, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wax drips down the neck.
    for (const dx of [-0.13, 0.02, 0.14]) {
      rr(cx + dx * w - 3, baseY - h - 6, 6, 16 + Math.abs(dx) * 40, 3); ctx.fill();
    }
    ctx.fillStyle = 'rgba(43,32,21,0.85)';
    ctx.font = '700 11px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('WAX', cx, baseY - h - 8);
  }
  // Volatility pips: emberroot on top, counting to spoil.
  const exposure = state.exposure ? state.exposure[i] : 0;
  if (state.level.volatility && exposure > 0 && !state.sealed[i] &&
      stack[stack.length - 1] === 'ember' && !matched) {
    const limit = VOLATILE.ember;
    const urgent = exposure >= limit - 1;
    const pulse = urgent && settings.flash ? 0.65 + 0.35 * Math.sin(t / 130) : 1;
    for (let k = 0; k < limit; k++) {
      const px = cx + (k - (limit - 1) / 2) * 17;
      const py = baseY - h - 42;
      ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = k < limit - exposure
        ? `rgba(224,90,50,${pulse})` : 'rgba(236,220,184,0.22)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,32,21,0.8)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.fillStyle = urgent ? `rgba(255,150,90,${pulse})` : 'rgba(236,220,184,0.92)';
    ctx.font = 'italic 700 12.5px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(urgent ? 'emberroot spoils next move!'
      : `emberroot spoils in ${limit - exposure} moves`,
      cx, baseY - h - 60);
  }

  // Lifted flask: a chip naming the top measure that will pour
  // (state, not an oracle — what IS on top, never where it goes).
  if (isSelected && stack.length && screen === 'playing') {
    const ing = INGREDIENTS[stack[stack.length - 1]];
    const chipX = cx + w * 0.47;
    const chipY = baseY - h * 0.87 + Math.sin(t / 320) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(chipX, chipY + 3, 17, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ing.colour;
    ctx.beginPath(); ctx.arc(chipX, chipY, 16, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d9b45f'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#f4e8c8';
    ctx.font = '700 16px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ing.glyph, chipX, chipY + 0.5);
  }

  // ✓ stamp pop on match.
  const stampT = stamps.get(i);
  if (matched) {
    const age = stampT ? Math.min(1, (t - stampT) / 380) : 1;
    const scale = 1 + (1 - age) * 1.6;
    ctx.save();
    ctx.translate(cx + w * 0.34, baseY - h * 0.8);
    ctx.rotate(-0.22);
    ctx.scale(scale, scale);
    ctx.globalAlpha = 0.55 + age * 0.45;
    ctx.strokeStyle = '#3f7d74'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#2e5d55'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, 0); ctx.lineTo(-2, 6); ctx.lineTo(8, -7);
    ctx.stroke();
    ctx.restore();
    ctx.lineCap = 'butt';
  }
  ctx.restore(); // pour pose
  // Counter plaque: a parchment name card in a walnut stand with
  // brass feet, sitting on the counter in front of the flask.
  const labelW = Math.min(w * 1.06, 104);
  const labelY = rect.baseY + 20;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(rect.cx, labelY + 33, labelW * 0.52, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(rect.cx, labelY + 15);
  ctx.rotate(Math.sin(i * 2.4) * 0.02);
  // Walnut stand + brass feet.
  ctx.fillStyle = '#3a2a18';
  rr(-labelW / 2 - 3, -18, labelW + 6, 36, 4); ctx.fill();
  ctx.fillStyle = '#b08a3e';
  ctx.fillRect(-labelW / 2 + 4, 16, 12, 4);
  ctx.fillRect(labelW / 2 - 16, 16, 12, 4);
  const lg = ctx.createLinearGradient(0, -15, 0, 15);
  lg.addColorStop(0, '#f0e0ba'); lg.addColorStop(1, '#d9c08e');
  ctx.fillStyle = lg;
  rr(-labelW / 2, -15, labelW, 30, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(107,84,58,0.7)'; ctx.lineWidth = 1.2;
  rr(-labelW / 2, -15, labelW, 30, 3); ctx.stroke();
  // Brass number rivet.
  const rivet = ctx.createRadialGradient(-labelW / 2 + 11, -2, 1, -labelW / 2 + 13, 0, 10);
  rivet.addColorStop(0, '#f0d488'); rivet.addColorStop(1, '#8a6238');
  ctx.fillStyle = rivet;
  ctx.beginPath(); ctx.arc(-labelW / 2 + 13, 0, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2e1f08';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 13px Georgia, serif';
  ctx.fillText(String(i + 1), -labelW / 2 + 13, 0.5);
  ctx.fillStyle = '#2b2015';
  ctx.font = 'italic 12.5px Georgia, serif';
  const label = def.kind === 'spare' ? 'Spare' : def.name;
  ctx.fillText(label, 8, 1, labelW - 32);
  ctx.restore();

}

function drawGroupCaptions() {
  if (!state) return;
  const groups = [
    { label: 'ORDER FLASKS', from: 0, to: 2 },
    { label: 'SHELF STOCK', from: 3, to: 5 },
    { label: 'SPARE', from: 6, to: 6 },
  ];
  ctx.font = '600 13px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const g of groups) {
    const a = layout.flasks[g.from], b = layout.flasks[g.to];
    if (!a || !b) continue;
    const cx = (a.cx + b.cx) / 2;
    const y = a.y - 34;
    const spaced = g.label.split('').join(' ');
    const pw = ctx.measureText(spaced).width + 30;
    const pg2 = ctx.createLinearGradient(0, y - 12, 0, y + 12);
    pg2.addColorStop(0, 'rgba(74,52,33,0.92)'); pg2.addColorStop(1, 'rgba(46,32,19,0.92)');
    ctx.fillStyle = pg2;
    rr(cx - pw / 2, y - 12, pw, 24, 5); ctx.fill();
    ctx.strokeStyle = 'rgba(176,138,62,0.75)'; ctx.lineWidth = 1.4;
    rr(cx - pw / 2, y - 12, pw, 24, 5); ctx.stroke();
    ctx.fillStyle = '#d9b45f';
    for (const dx of [-pw / 2 + 8, pw / 2 - 8]) {
      ctx.beginPath(); ctx.arc(cx + dx, y, 2.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(244,232,200,0.92)';
    ctx.fillText(spaced, cx, y + 0.5);
    ctx.strokeStyle = 'rgba(176,138,62,0.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(a.cx - a.w * 0.4, y + 13);
    ctx.lineTo(b.cx + b.w * 0.4, y + 13);
    ctx.stroke();
  }
}

function drawRecipeCard(t) {
  const card = layout.card;
  if (!state) return;
  const level = state.level;
  // Parchment with a deckled edge and pin.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 22; ctx.shadowOffsetY = 10;
  const pg = ctx.createLinearGradient(card.x, card.y, card.x, card.y + card.h);
  pg.addColorStop(0, '#f0e0ba');
  pg.addColorStop(0.7, '#ecdcb8');
  pg.addColorStop(1, '#dcc491');
  ctx.fillStyle = pg;
  rr(card.x, card.y, card.w, card.h, 6); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#b08a3e'; ctx.lineWidth = 2;
  rr(card.x, card.y, card.w, card.h, 6); ctx.stroke();
  ctx.strokeStyle = 'rgba(176,138,62,0.45)'; ctx.lineWidth = 1.2;
  rr(card.x + 7, card.y + 7, card.w - 14, card.h - 14, 4); ctx.stroke();
  // Parchment fibres + age stains.
  ctx.strokeStyle = 'rgba(150,118,74,0.16)'; ctx.lineWidth = 1;
  for (let i = 0; i < 46; i++) {
    const fx = card.x + 12 + seeded(i + 3100) * (card.w - 24);
    const fy = card.y + 12 + seeded(i + 3200) * (card.h - 24);
    ctx.beginPath(); ctx.moveTo(fx, fy);
    ctx.lineTo(fx + (seeded(i + 3300) - 0.5) * 22, fy + (seeded(i + 3400) - 0.5) * 7);
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = 'rgba(176,138,62,0.055)';
    ctx.beginPath();
    ctx.ellipse(card.x + seeded(i + 3500) * card.w, card.y + seeded(i + 3600) * card.h,
      26 + seeded(i) * 44, 16 + seeded(i + 9) * 26, seeded(i + 3) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Thorn doodle creeping up the card's left margin.
  ctx.strokeStyle = 'rgba(74,52,33,0.5)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(card.x + 11, card.y + card.h - 14);
  ctx.quadraticCurveTo(card.x + 7, card.y + card.h * 0.55, card.x + 13, card.y + 118);
  ctx.stroke(); ctx.lineCap = 'butt';
  ctx.fillStyle = 'rgba(63,107,74,0.7)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(card.x + 15, card.y + card.h - 60 - i * ((card.h - 220) / 4), 6.5, 3.2, -0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(184,69,46,0.85)';
  ctx.beginPath(); ctx.arc(card.x + 14, card.y + 112, 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6238';
  ctx.beginPath(); ctx.arc(card.x + card.w / 2, card.y + 13, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9b45f';
  ctx.beginPath(); ctx.arc(card.x + card.w / 2 - 2, card.y + 11, 2.2, 0, Math.PI * 2); ctx.fill();

  const ink = '#2b2015';
  const s = Math.max(1, Math.min(1.75, card.w / 370));
  ctx.fillStyle = ink;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const headerH = Math.round(92 * Math.min(s, 1.4));
  ctx.font = `600 ${21 * s}px Georgia, serif`;
  ctx.fillText('Recipe Card', card.x + card.w / 2 - 34, card.y + headerH * 0.4);
  ctx.font = `italic ${14.5 * s}px Georgia, serif`;
  ctx.fillStyle = '#6b543a';
  ctx.fillText(level.customer, card.x + card.w / 2, card.y + headerH * 0.72, card.w - 30);
  ctx.strokeStyle = 'rgba(107,84,58,0.5)';
  ctx.beginPath();
  ctx.moveTo(card.x + 22, card.y + headerH - 8);
  ctx.lineTo(card.x + card.w - 22, card.y + headerH - 8);
  ctx.stroke();

  const orders = level.flasks.map((f, i) => ({ f, i })).filter((o) => o.f.kind === 'order');
  const chipsH = 68;
  const rowH = (card.h - headerH - chipsH) / orders.length;
  orders.forEach(({ f, i }, row) => {
    const ry = card.y + headerH + row * rowH;
    const matched = flaskMatches(state, i);
    // Mini flask with the target stack (bottom layer at the bottom).
    const mw = 52 * s, mh = Math.min(rowH - 16, 132 * s);
    const mcx = card.x + 30 + mw / 2, mbase = ry + rowH / 2 + mh / 2;
    ctx.save();
    flaskPath(mcx, mbase, mw, mh);
    ctx.clip();
    ctx.fillStyle = 'rgba(255,250,230,0.5)';
    ctx.fillRect(mcx - mw / 2, mbase - mh, mw, mh);
    const layerH = (mh * 0.68) / Math.max(3, f.capacity);
    f.target.forEach((key, li) => {
      const ing = INGREDIENTS[key];
      const ly = mbase - 3 - (li + 1) * layerH;
      ctx.fillStyle = ing.colour;
      ctx.fillRect(mcx - mw / 2, ly, mw, layerH - 1.5);
      ctx.fillStyle = 'rgba(244,232,200,0.95)';
      ctx.font = `700 ${Math.max(11, layerH * 0.55)}px Georgia, serif`;
      ctx.fillText(ing.glyph, mcx, ly + layerH / 2);
    });
    ctx.restore();
    if (matched) { // cork on the mini flask too
      ctx.fillStyle = '#8a6238';
      rr(mcx - mw * 0.15, mbase - mh - 11, mw * 0.3, 12, 3); ctx.fill();
    }
    flaskPath(mcx, mbase, mw, mh);
    ctx.strokeStyle = matched ? '#3f7d74' : 'rgba(74,52,33,0.75)';
    ctx.lineWidth = matched ? 2.6 : 1.8;
    ctx.stroke();
    // Name + ingredient list, top layer named first as poured last.
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = `600 ${17 * s}px Georgia, serif`;
    ctx.fillText(`${i + 1} · ${f.name}`, card.x + 52 + mw, ry + rowH / 2 - 14 * s, card.w - 52 - mw - 64);
    ctx.font = `italic ${13.5 * s}px Georgia, serif`;
    ctx.fillStyle = '#54402a';
    const names = f.target.map((k) => INGREDIENTS[k].name.toLowerCase()).join(' · ');
    ctx.fillText(`bottom → top: ${names}`, card.x + 52 + mw, ry + rowH / 2 + 13 * s, card.w - 52 - mw - 64);
    if (matched) {
      ctx.save();
      ctx.translate(card.x + card.w - 38, ry + rowH / 2);
      ctx.fillStyle = 'rgba(240,224,186,0.9)';
      ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(-0.2);
      ctx.strokeStyle = '#3f7d74'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-2, 6); ctx.lineTo(8, -7); ctx.stroke();
      ctx.restore();
      ctx.lineCap = 'butt';
    }
    if (row < orders.length - 1) {
      ctx.strokeStyle = 'rgba(107,84,58,0.35)';
      ctx.beginPath();
      ctx.moveTo(card.x + 22, ry + rowH - 2);
      ctx.lineTo(card.x + card.w - 22, ry + rowH - 2);
      ctx.stroke();
    }
  });

  // The three pages: open systems named with their rule, sealed
  // ones still marked "?" until their order arrives.
  const chips = [
    level.reactions ? '✓ Reactions' : '? Reactions',
    level.patience != null ? '✓ Patience' : '? Patience',
    level.volatility ? '✓ Volatility' : '? Volatility',
  ];
  const chipY = card.y + card.h - chipsH + 8;
  ctx.font = `italic ${13 * s}px Georgia, serif`;
  let chipX = card.x + 18;
  for (const chip of chips) {
    const cw = ctx.measureText(chip).width + 22;
    if (chipX + cw > card.x + card.w - 12) break;
    ctx.fillStyle = 'rgba(74,52,33,0.12)';
    rr(chipX, chipY, cw, 28, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(107,84,58,0.6)'; ctx.lineWidth = 1.2;
    rr(chipX, chipY, cw, 28, 14); ctx.stroke();
    ctx.fillStyle = '#6b543a';
    ctx.textAlign = 'center';
    ctx.fillText(chip, chipX + cw / 2, chipY + 15);
    chipX += cw + 9;
  }
  ctx.textAlign = 'left';
  ctx.font = 'italic 12px Georgia, serif';
  ctx.fillStyle = 'rgba(107,84,58,0.85)';
  const pageLine = level.volatility
    ? 'emberroot on top spoils in 4 moves — cover, pour on, or wax-cap (C)'
    : level.patience != null
      ? `serve within patience ${level.patience} for a tip · 30c buys a measure (B)`
      : level.reactions
        ? 'plum over honey → jam (J) · emberroot over frostmint fizzes'
        : 'sealed pages — the shop is not ready for these yet';
  ctx.fillText(pageLine, card.x + 18, chipY + 44, card.w - 36);
}

function drawPourAnims(t) {
  for (let k = pourAnims.length - 1; k >= 0; k--) {
    const anim = pourAnims[k];
    const age = (t - anim.t0) / 640;
    if (age >= 1) { pourAnims.splice(k, 1); continue; }
    const from = layout.flasks[anim.from];
    const to = layout.flasks[anim.to];
    if (!from || !to) continue;
    const ing = INGREDIENTS[anim.measure];
    // Stream falls from the tipped flask's mouth (pose-aware) into
    // the destination mouth, only while the tip is poured.
    const pose = pourPose(anim.from, t) || { dx: 0, dy: 0, angle: 0 };
    const sx = from.cx + pose.dx + Math.sin(pose.angle) * from.h;
    const sy = from.baseY + pose.dy - Math.cos(pose.angle) * from.h - 4;
    const dx = to.cx, dy = to.y - 2;
    const mx = (sx + dx) / 2, my = Math.min(sy, dy) - 30;
    const streamAge = Math.max(0, Math.min(1, (age - 0.3) / 0.45));
    const head = Math.min(1, streamAge * 1.6);
    const tail = Math.max(0, streamAge * 1.6 - 0.6);
    ctx.strokeStyle = ing.colour;
    ctx.lineCap = 'round';
    for (let s = 0; s < 14; s++) {
      const u0 = tail + (head - tail) * (s / 14);
      const u1 = tail + (head - tail) * ((s + 1) / 14);
      const pt = (u) => ({
        x: (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * mx + u * u * dx,
        y: (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * my + u * u * dy,
      });
      const p0 = pt(u0), p1 = pt(u1);
      ctx.lineWidth = 3.2 + Math.sin(u0 * Math.PI) * 3.4;
      ctx.globalAlpha = 0.88;
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
    // Pale core inside the stream.
    ctx.strokeStyle = ing.pale; ctx.globalAlpha = 0.75; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let s2 = 0; s2 <= 10; s2++) {
      const u = tail + (head - tail) * (s2 / 10);
      const px2 = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * mx + u * u * dx;
      const py2 = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * my + u * u * dy;
      if (s2 === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineCap = 'butt';
    // Droplets at the landing point.
    if (age > 0.42 && age < 0.85 && Math.random() < 0.7) {
      particles.push({
        x: dx + (Math.random() - 0.5) * 16, y: dy + 8,
        vx: (Math.random() - 0.5) * 70, vy: -40 - Math.random() * 70,
        life: 0, maxLife: 0.4, colour: ing.pale, size: 2.2, grav: 420,
      });
    }
  }
}

function drawDenialRings(t) {
  for (const [i, t0] of denialRings) {
    const age = (t - t0) / 480;
    if (age >= 1) { denialRings.delete(i); continue; }
    const rect = layout.flasks[i];
    if (!rect) continue;
    ctx.strokeStyle = `rgba(224,138,95,${0.85 * (1 - age)})`;
    ctx.lineWidth = 3 - age * 1.6;
    ctx.beginPath();
    ctx.ellipse(rect.cx, rect.baseY + 7, rect.w * (0.52 + age * 0.3), 10 + age * 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}
function drawBellFlourish(t) {
  const age = t - bellFlourishAt;
  if (age >= 900 || !settings.flash) return;
  const x = layout.w / 2 - 190;
  const y = layout.h - layout.controlsH - 6;
  ctx.strokeStyle = `rgba(217,180,95,${0.55 * (1 - age / 900)})`;
  ctx.lineWidth = 2.6;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(x, y, 16 + (age / 900) * 52 * i, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
}

function drawDust(t) {
  ctx.fillStyle = 'rgba(238,220,184,0.5)';
  for (let i = 0; i < 42; i++) {
    const x = (seeded(i + 2000) * layout.w + Math.sin(t / 2600 + i) * 16 + layout.w) % layout.w;
    const y = (seeded(i + 2400) * layout.h + t / (60 + seeded(i) * 60)) % layout.h;
    ctx.globalAlpha = 0.1 + seeded(i + 2800) * 0.3;
    ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Menu backdrop: the same shop, flasks idling on the shelf.
const MENU_STACKS = [
  ['ember', 'plum'], ['frost', 'honey'], ['plum', 'ember', 'honey'],
  ['honey', 'frost'], ['plum', 'frost', 'ember'], ['frost', 'plum'], [],
];
function drawMenuFlasks(t) {
  const savedState = state;
  const savedSelected = selected;
  state = {
    level: {
      flasks: MENU_STACKS.map((s, i) => ({
        kind: i < 3 ? 'order' : i < 6 ? 'stock' : 'spare',
        name: ['Ember Plum', 'Mint Honey', 'Night Plum', 'Shelf A', 'Shelf B', 'Shelf C', 'Spare'][i],
        capacity: Math.max(2, s.length), target: null,
      })),
    },
    flasks: MENU_STACKS,
    sealed: MENU_STACKS.map(() => false),
    exposure: MENU_STACKS.map(() => 0),
  };
  selected = -1;
  for (let i = 0; i < 7; i++) drawFlask(i, t);
  state = savedState;
  selected = savedSelected;
}

let lastFrame = now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, (t - lastFrame) / 1000);
  lastFrame = t;
  if (dt > 0) fps = fps * 0.92 + (1 / Math.max(dt, 0.001)) * 0.08;
  trauma = Math.max(0, trauma - dt * 1.7);
  const shakeAmp = trauma * trauma * 13 * (settings.shake / 100);
  ctx.save();
  if (shakeAmp > 0.1) {
    ctx.translate((Math.random() - 0.5) * shakeAmp, (Math.random() - 0.5) * shakeAmp);
  }
  drawShop(t);
  drawShelf();
  const inGame = state && screen !== 'menu' && screen !== 'orders' &&
    screen !== 'howto' && screen !== 'settings';
  if (inGame) {
    drawGroupCaptions();
    for (let i = 0; i < state.level.flasks.length; i++) drawFlask(i, t);
    drawRecipeCard(t);
    drawCat(t, true);
    drawBellFlourish(t);
    drawDenialRings(t);
    drawPourAnims(t);
  } else {
    drawMenuFlasks(t);
    drawCat(t);
    drawBellFlourish(t);
  }
  // Particles.
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
    p.vy += p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    ctx.globalAlpha = 1 - p.life / p.maxLife;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  drawDust(t);
  // Vignette.
  const vg = ctx.createRadialGradient(
    layout.w / 2, layout.h / 2, Math.min(layout.w, layout.h) * 0.42,
    layout.w / 2, layout.h / 2, Math.max(layout.w, layout.h) * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(5,10,8,0.5)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, layout.w, layout.h);
  ctx.restore();
  requestAnimationFrame(frame);
}

// --- Input ---------------------------------------------------------
canvas.addEventListener('pointermove', (ev) => {
  if (screen !== 'playing' || !state) { hover = -1; canvas.style.cursor = ''; return; }
  hover = -1;
  for (let i = 0; i < layout.flasks.length; i++) {
    const r = layout.flasks[i];
    if (ev.clientX >= r.x - 14 && ev.clientX <= r.x + r.w + 14 &&
        ev.clientY >= r.y - 30 && ev.clientY <= r.baseY + 52) { hover = i; break; }
  }
  canvas.style.cursor = hover >= 0 ? 'pointer' : '';
});
canvas.addEventListener('pointerleave', () => { hover = -1; });
canvas.addEventListener('pointerdown', (ev) => {
  ensureAudio();
  if (screen !== 'playing' || !state) return;
  const x = ev.clientX, y = ev.clientY;
  for (let i = 0; i < layout.flasks.length; i++) {
    const r = layout.flasks[i];
    if (x >= r.x - 14 && x <= r.x + r.w + 14 && y >= r.y - 30 && y <= r.baseY + 52) {
      tapFlask(i);
      return;
    }
  }
});
document.addEventListener('keydown', (ev) => {
  ensureAudio();
  const key = ev.key;
  if (key === 'm' || key === 'M') {
    save.muted = !save.muted;
    applyAudioSettings(); persist();
    if (screen === 'playing') toast(save.muted ? 'Sound off.' : 'Sound on.');
    return;
  }
  if (screen === 'playing') {
    if (/^[1-9]$/.test(key)) {
      const i = parseInt(key, 10) - 1;
      if (state && i < state.level.flasks.length) tapFlask(i);
      else toast('No such flask on the shelf.', 'denial');
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const n = state.level.flasks.length;
      cursor = (cursor + (key === 'ArrowRight' ? 1 : n - 1)) % n;
      ev.preventDefault();
    } else if (key === 'Enter') {
      tapFlask(cursor);
    } else if (key === ' ') {
      ev.preventDefault();
      ringBell();
    } else if (key === 'c' || key === 'C') {
      capOrUncap();
    } else if (key === 'b' || key === 'B') {
      toggleBuyPicker();
    } else if (key === 'r' || key === 'R') {
      restart();
    } else if (key === 'p' || key === 'P' || key === 'Escape') {
      showScreen('pause');
    }
  } else if (screen === 'pause' && (key === 'p' || key === 'P' || key === 'Escape')) {
    showScreen('playing');
  } else if (key === 'Escape' && screen !== 'menu') {
    showScreen(state && screen !== 'complete' && screen !== 'gameover' ? 'menu' : 'menu');
  }
});

// Buttons.
$('btn-play').addEventListener('click', () => {
  ensureAudio();
  const next = LEVELS.findIndex((l) => !save.best[l.id]);
  startLevel(next === -1 ? 0 : Math.min(next, effectiveUnlocked() - 1));
});
$('btn-orders').addEventListener('click', () => { ensureAudio(); showScreen('orders'); });
$('btn-howto').addEventListener('click', () => { ensureAudio(); showScreen('howto'); });
$('btn-settings').addEventListener('click', () => { ensureAudio(); showScreen('settings'); });
$('btn-orders-back').addEventListener('click', () => showScreen('menu'));
$('btn-howto-back').addEventListener('click', () => showScreen('menu'));
$('btn-settings-back').addEventListener('click', () => showScreen('menu'));
$('btn-pause').addEventListener('click', () => { if (screen === 'playing') showScreen('pause'); });
$('btn-resume').addEventListener('click', () => showScreen('playing'));
$('btn-pause-restart').addEventListener('click', () => restart());
$('btn-quit').addEventListener('click', () => { selected = -1; showScreen('menu'); });
$('btn-bell').addEventListener('click', () => ringBell());
$('btn-cap').addEventListener('click', () => capOrUncap());
$('btn-buy').addEventListener('click', () => toggleBuyPicker());
document.querySelectorAll('.buy-chip').forEach((chip) => {
  chip.addEventListener('click', () => buyMeasure(chip.dataset.measure));
});
$('btn-restart').addEventListener('click', () => { if (screen === 'playing') restart(); });
$('btn-mute').addEventListener('click', () => {
  ensureAudio();
  save.muted = !save.muted;
  applyAudioSettings(); persist();
});
$('btn-next').addEventListener('click', () => {
  if (levelIndex + 1 < LEVELS.length) startLevel(levelIndex + 1);
  else showScreen('menu');
});
$('btn-complete-menu').addEventListener('click', () => showScreen('menu'));
$('btn-retry').addEventListener('click', () => restart());
$('btn-gameover-menu').addEventListener('click', () => showScreen('menu'));

// Settings wiring.
$('set-volume').addEventListener('input', (e) => { settings.volume = +e.target.value; applySettings(); });
$('set-shake').addEventListener('input', (e) => { settings.shake = +e.target.value; applySettings(); });
$('set-music').addEventListener('change', (e) => { settings.music = e.target.checked; ensureAudio(); applySettings(); });
$('set-sfx').addEventListener('change', (e) => { settings.sfx = e.target.checked; applySettings(); });
$('set-flash').addEventListener('change', (e) => { settings.flash = e.target.checked; applySettings(); });
$('set-textlarge').addEventListener('change', (e) => { settings.textlarge = e.target.checked; applySettings(); });
$('set-contrast').addEventListener('change', (e) => { settings.contrast = e.target.checked; applySettings(); });

// --- Boot ----------------------------------------------------------
resize();
applySettings();
if (deepLevel > 0) {
  startLevel(deepLevel - 1);
} else {
  showScreen('menu');
}
requestAnimationFrame(frame);

// Test / playtest hooks (public input path, same as taps and keys).
window.__tincture = {
  version: VERSION,
  info() {
    return {
      version: VERSION,
      screen,
      level: state ? state.level.id : null,
      levelIndex,
      moves: state ? state.moves : null,
      budget: state ? state.level.budget : null,
      par: state ? state.level.par : null,
      status: state ? state.status : null,
      flasks: state ? state.flasks.map((s) => s.slice()) : null,
      targets: state ? state.level.flasks.map((f) => (f.target ? f.target.slice() : null)) : null,
      matched: state ? matchedCount(state) : null,
      orders: state ? orderCount(state.level) : null,
      allMatched: state ? allMatched(state) : null,
      selected,
      hover,
      cursor,
      score: state ? scoreFor(state) : null,
      failReason: state ? state.failReason : null,
      unlocked: effectiveUnlocked(),
      best: JSON.parse(JSON.stringify(save.best)),
      takings: takings(),
      coins: takings(),
      patience: state ? patienceFor(state.level) : null,
      patienceLeft: state ? patienceLeft(state.level, state.moves) : null,
      tip: state ? tipFor(state.level, state.moves) : null,
      exposure: state ? state.exposure.slice() : null,
      sealed: state ? state.sealed.slice() : null,
      bought: state ? state.bought : null,
      systems: state ? {
        reactions: !!state.level.reactions,
        patience: state.level.patience != null,
        volatility: !!state.level.volatility,
      } : null,
      feedback: { ...feedback },
      settings: { ...settings },
      muted: save.muted,
      fps,
      juice: { pouring: pourAnims.length > 0, pours: pourAnims.length },
    };
  },
  act(action) { return act(action); },
  pour(from, to) { return act({ type: 'pour', from, to }); },
  cap(flask) { return act({ type: 'cap', flask }); },
  uncap(flask) { return act({ type: 'uncap', flask }); },
  buy(measure) { return act({ type: 'buy', measure, coins: takings() }); },
  bell() { return act({ type: 'bell' }); },
  tap(i) { tapFlask(i); },
  startLevel(id) { startLevel(id - 1); },
  restart() { restart(); },
  showScreen(name) { showScreen(name); },
  layout() { return JSON.parse(JSON.stringify(layout)); },
};
