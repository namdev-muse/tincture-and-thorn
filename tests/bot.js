// Tincture & Thorn v0.1.0 — bot gates. The solver route wins at
// par on every order; random (500 seeded runs per order, bell
// included in its choices), greedy-match, greedy-lookahead,
// same-pour-repeat and no-input bots must fail every order.
// Run: node tests/bot.js
import {
  LEVELS, createState, applyAction, legalPours, allMatched,
  matchedCount, prefixLen, topOf, solveLevel,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function playBot(level, choose) {
  let st = createState(level);
  while (st.status === 'playing') {
    const action = choose(st);
    if (!action) break;
    const r = applyAction(st, action);
    if (!r.ok) break; // a bot that insists on an illegal move stalls and fails
    st = r.state;
  }
  return st;
}

function randomBot(level, seed) {
  const rand = rng(seed);
  return playBot(level, (st) => {
    const pours = legalPours(st);
    const pick = Math.floor(rand() * (pours.length + 1));
    return pick === pours.length ? { type: 'bell' } : pours[pick];
  });
}

// Greedy-match: pour any top measure that is the next recipe layer
// of an order flask (lowest indices first); otherwise the first
// legal pour. Rings the bell the moment everything matches.
function greedyMatchBot(level) {
  return playBot(level, (st) => {
    if (allMatched(st)) return { type: 'bell' };
    const pours = legalPours(st);
    for (const p of pours) {
      const f = level.flasks[p.to];
      if (f.kind !== 'order') continue;
      const pre = prefixLen(st, p.to);
      if (st.flasks[p.to].length === pre && topOf(st.flasks[p.from]) === f.target[pre]) return p;
    }
    return pours[0] || { type: 'bell' };
  });
}

// Greedy-lookahead: one-move lookahead maximising matched flasks,
// then total correct prefix layers; ties break to lowest indices.
function greedyLookaheadBot(level) {
  return playBot(level, (st) => {
    if (allMatched(st)) return { type: 'bell' };
    let best = null, bestScore = -1;
    for (const p of legalPours(st)) {
      const ns = applyAction(st, p).state;
      let score = matchedCount(ns) * 10;
      level.flasks.forEach((f, i) => { if (f.kind === 'order') score += prefixLen(ns, i); });
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best || { type: 'bell' };
  });
}

for (const level of LEVELS) {
  const sol = solveLevel(level);
  let st = createState(level);
  for (const action of sol.route) st = applyAction(st, action).state;
  check(`order ${level.id}: solver wins at par ${level.par}`,
    st.status === 'won' && st.moves === level.par);

  let randomWins = 0;
  for (let t = 0; t < 500; t++) {
    if (randomBot(level, 12345 + t * 7919).status === 'won') randomWins++;
  }
  check(`order ${level.id}: random bot 0/500 (bell in its choices)`,
    randomWins === 0, `${randomWins} wins`);

  const gm = greedyMatchBot(level);
  check(`order ${level.id}: greedy-match bot fails`, gm.status !== 'won',
    `status ${gm.status} in ${gm.moves}`);
  const gl = greedyLookaheadBot(level);
  check(`order ${level.id}: greedy-lookahead bot fails`, gl.status !== 'won',
    `status ${gl.status} in ${gl.moves}`);

  // Same pour repeated forever (each opening pour, fixed pair):
  // when it becomes illegal the bot rings once and stops.
  let samePourWins = 0;
  for (const p of legalPours(createState(level))) {
    let s2 = createState(level);
    while (s2.status === 'playing') {
      const r = applyAction(s2, p);
      if (!r.ok) { s2 = applyAction(s2, { type: 'bell' }).state; break; }
      s2 = r.state;
    }
    if (s2.status === 'won') samePourWins++;
  }
  check(`order ${level.id}: same-pour-repeat bot fails`, samePourWins === 0);

  // No input at all: the shelf never serves itself.
  const idle = createState(level);
  check(`order ${level.id}: no-input bot fails`,
    idle.status === 'playing' && !allMatched(idle));

  // Bell-spam: ringing without pouring never wins.
  let spam = createState(level);
  while (spam.status === 'playing') spam = applyAction(spam, { type: 'bell' }).state;
  check(`order ${level.id}: bell-spam bot fails`, spam.status === 'lost');
}

console.log(`\nbot: ${passed}/${passed + failed} passed`);
if (failed) process.exitCode = 1;
