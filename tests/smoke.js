// Tincture & Thorn v0.2.0 — smoke tests for the pure sim:
// pour rules, named denials, the bell, budgets, scoring, solver-
// certified pars, and the three seeded depth systems (reactions,
// patience & tips, volatility) that M4 will bind.
// Run: node tests/smoke.js
import {
  VERSION, LEVELS, INGREDIENTS, createState, applyAction, legalPours,
  matchedCount, orderCount, allMatched, flaskMatches, prefixLen,
  movesLeft, scoreFor, rankFor, solveLevel, solverHeuristic,
  applyReactions, REACTIONS, patienceFor, patienceLeft, tipFor,
  canBuyExtraMeasure, EXTRA_MEASURE_COST, isVolatile, spoilAfter, spoiled,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

check('version is 0.2.0', VERSION === '0.2.0');
check('twelve orders on the shelf', LEVELS.length === 12);
check('three acts of four orders',
  ['Act I · First Lamplight', 'Act II · The Deep Shelves', 'Act III · The Thorn Cabinet']
    .every((act) => LEVELS.filter((l) => l.act === act).length === 4));
check('sawtooth pars with rest beats before spikes',
  LEVELS[3].par < LEVELS[2].par && LEVELS[6].par < LEVELS[5].par &&
  LEVELS[9].par < LEVELS[8].par && LEVELS[11].par === Math.max(...LEVELS.map((l) => l.par)),
  LEVELS.map((l) => l.par).join(','));
check('every order plants a named depth-system seed',
  LEVELS.every((l) => typeof l.seed === 'string' && l.seed.length > 10));
check('every ingredient has name, glyph and colours',
  Object.values(INGREDIENTS).every((i) => i.name && i.glyph && i.colour && i.deep && i.pale));

for (const level of LEVELS) {
  const orders = level.flasks.filter((f) => f.kind === 'order');
  const stocks = level.flasks.filter((f) => f.kind === 'stock');
  const spares = level.flasks.filter((f) => f.kind === 'spare');
  check(`order ${level.id} (${level.name}): 3 order flasks, 3 stock, 1 spare`,
    orders.length === 3 && stocks.length === 3 && spares.length === 1);
  check(`order ${level.id}: budget is par + 3`, level.budget === level.par + 3,
    `par ${level.par} budget ${level.budget}`);
  check(`order ${level.id}: order flasks start empty, capacity = recipe length`,
    orders.every((f) => f.start.length === 0 && f.capacity === f.target.length));
  const targetMeasures = orders.flatMap((f) => f.target).sort().join(',');
  const stockMeasures = stocks.flatMap((f) => f.start).sort().join(',');
  check(`order ${level.id}: stock holds exactly the measures the recipes need`,
    targetMeasures === stockMeasures, `${stockMeasures} vs ${targetMeasures}`);
  check(`order ${level.id}: hint teaches in one line`, level.hint.length > 20 && level.hint.length < 140);
  const sol = solveLevel(level);
  check(`order ${level.id}: solver certifies par ${level.par}`,
    sol !== null && sol.par === level.par, sol ? `solver par ${sol.par}` : 'unsolvable');
  check(`order ${level.id}: solver route ends with the bell`,
    sol.route[sol.route.length - 1].type === 'bell');
  // Replay the certified route through the public sim.
  let st = createState(level);
  let allOk = true;
  for (const action of sol.route) {
    const r = applyAction(st, action);
    if (!r.ok) { allOk = false; break; }
    st = r.state;
  }
  check(`order ${level.id}: certified route replays to a win at par`,
    allOk && st.status === 'won' && st.moves === level.par);
  check(`order ${level.id}: heuristic never overestimates par`,
    solverHeuristic(createState(level)) <= level.par);
}

// --- Pour rules ---
{
  const level = LEVELS[0];
  let st = createState(level);
  check('fresh state: playing, 0 moves, nothing matched',
    st.status === 'playing' && st.moves === 0 && matchedCount(st) === 0);
  // Shelf B (index 4) is [ember, plum]: top measure plum pours first.
  let r = applyAction(st, { type: 'pour', from: 4, to: 6 });
  check('pour moves only the top measure', r.ok &&
    r.state.flasks[4].join() === 'ember' && r.state.flasks[6].join() === 'plum');
  check('pour costs one move', r.state.moves === 1);
  check('original state untouched (pure sim)', st.flasks[4].length === 2 && st.moves === 0);
  st = r.state;
  r = applyAction(st, { type: 'pour', from: 4, to: 0 });
  check('ember lands as the bottom layer of Ember Plum',
    r.ok && r.state.flasks[0].join() === 'ember' && prefixLen(r.state, 0) === 1);
  st = r.state;
  r = applyAction(st, { type: 'pour', from: 6, to: 0 });
  check('plum completes the recipe and stamps the flask',
    r.ok && flaskMatches(r.state, 0) &&
    r.events.some((e) => e.type === 'flask-matched'));
}

// --- Named denials: free, and they change nothing ---
{
  const level = LEVELS[0];
  const st = createState(level);
  const cases = [
    [{ type: 'pour', from: 0, to: 1 }, /empty/, 'pour from empty order flask'],
    [{ type: 'pour', from: 6, to: 0 }, /empty/, 'pour from empty spare'],
    [{ type: 'pour', from: 3, to: 3 }, /itself/, 'pour into itself'],
    [{ type: 'pour', from: 3, to: 99 }, /No such flask/, 'pour to unknown flask'],
    [{ type: 'pour', from: -1, to: 0 }, /No such flask/, 'pour from unknown flask'],
    [{ type: 'dance' }, /not a thing/, 'unknown action'],
    [null, /not a thing/, 'null action'],
  ];
  for (const [action, pattern, label] of cases) {
    const r = applyAction(st, action);
    check(`denial named + free: ${label}`,
      !r.ok && pattern.test(r.denial) && r.state.moves === 0 &&
      JSON.stringify(r.state.flasks) === JSON.stringify(st.flasks), r.denial);
  }
  // Full flask: fill the spare (capacity 2), then pour into it again.
  let s2 = applyAction(st, { type: 'pour', from: 3, to: 6 }).state;
  s2 = applyAction(s2, { type: 'pour', from: 4, to: 6 }).state;
  const rFull = applyAction(s2, { type: 'pour', from: 5, to: 6 });
  check('denial named + free: pour into full flask',
    !rFull.ok && /full to the brim/.test(rFull.denial) && rFull.state.moves === 2, rFull.denial);
}

// --- The bell ---
{
  const level = LEVELS[0];
  let st = createState(level);
  let r = applyAction(st, { type: 'bell' });
  check('wrong bell is spent and names how many flasks are off',
    r.ok && r.state.moves === 1 && r.state.status === 'playing' &&
    r.events[0].type === 'bell-wrong' && r.events[0].off === 3);
  // Solve, then ring.
  const sol = solveLevel(level);
  st = createState(level);
  for (const action of sol.route.slice(0, -1)) st = applyAction(st, action).state;
  check('all matched before the bell, still playing',
    allMatched(st) && st.status === 'playing' && matchedCount(st) === orderCount(level));
  r = applyAction(st, { type: 'bell' });
  check('right bell wins', r.ok && r.state.status === 'won' && r.state.moves === level.par);
  const after = applyAction(r.state, { type: 'pour', from: 0, to: 6 });
  check('acting after the order closes is denied by name',
    !after.ok && /order is closed/.test(after.denial));
}

// --- Budget exhaustion ---
{
  const level = LEVELS[0];
  let st = createState(level);
  // Waste every move ringing the bell early.
  while (st.status === 'playing') st = applyAction(st, { type: 'bell' }).state;
  check('running out of moves loses with a named reason',
    st.status === 'lost' && st.moves === level.budget && /Out of moves/.test(st.failReason));
  check('movesLeft reaches zero', movesLeft(st) === 0);
}

// --- Scoring & ranks ---
{
  const level = LEVELS[0];
  const sol = solveLevel(level);
  let st = createState(level);
  for (const action of sol.route) st = applyAction(st, action).state;
  check('win score = 3 recipes + serving + moves spare',
    scoreFor(st) === 3 * 250 + 1000 + (level.budget - level.par) * 100,
    String(scoreFor(st)));
  check('rank S at par', rankFor(level, level.par) === 'S');
  check('rank A one over par', rankFor(level, level.par + 1) === 'A');
  check('rank B beyond that', rankFor(level, level.par + 2) === 'B');
  const fresh = createState(level);
  check('unfinished shelf scores only matched recipes', scoreFor(fresh) === 0);
}

// --- Legal pour enumeration ---
{
  const st = createState(LEVELS[0]);
  const pours = legalPours(st);
  check('legal pours exclude empty sources and full destinations',
    pours.every((p) => st.flasks[p.from].length > 0 &&
      st.flasks[p.to].length < st.level.flasks[p.to].capacity && p.from !== p.to));
  check('opening shelf offers pours', pours.length > 0);
}

// --- Depth system (a): reactions (seeded) ---
{
  check('reaction table seeded', REACTIONS.length >= 2);
  const fizz = applyReactions(['frost', 'ember']);
  check('emberroot over frostmint fizzes both away',
    fizz.stack.length === 0 && fizz.events.length === 1 && fizz.events[0].result === 'fizz');
  const jam = applyReactions(['honey', 'plum']);
  check('plum over honey sets to jam', jam.stack.join() === 'jam');
  const calm = applyReactions(['plum', 'ember', 'honey']);
  check('non-reacting stack is left alone',
    calm.stack.join() === 'plum,ember,honey' && calm.events.length === 0);
  const chain = applyReactions(['frost', 'ember', 'honey', 'plum']);
  check('reactions resolve until stable', chain.stack.join() === 'jam' && chain.events.length === 2);
  const orderMatters = applyReactions(['ember', 'frost']);
  check('frostmint over emberroot does not fizz (order matters)',
    orderMatters.stack.length === 2 && orderMatters.events.length === 0);
  // Reactions only bind when a level turns them on.
  const level = { ...LEVELS[0], reactions: true, budget: 99 };
  let st = createState(level);
  st.flasks[6] = ['frost'];
  const r = applyAction(st, { type: 'pour', from: 4, to: 6 }); // plum onto frost: calm
  check('calm pour under reactions stays put', r.ok && r.state.flasks[6].join() === 'frost,plum');
  st = createState(level);
  st.flasks[6] = ['frost'];
  st.flasks[4] = ['ember'];
  const r2 = applyAction(st, { type: 'pour', from: 4, to: 6 });
  check('reacting pour fizzes in the destination flask',
    r2.ok && r2.state.flasks[6].length === 0 &&
    r2.events.some((e) => e.type === 'reaction'));
  const plain = createState(LEVELS[0]);
  plain.flasks[6] = ['frost'];
  plain.flasks[4] = ['ember'];
  const r3 = applyAction(plain, { type: 'pour', from: 4, to: 6 });
  check('reactions do not bind in M1 orders', r3.ok && r3.state.flasks[6].join() === 'frost,ember');
}

// --- Depth system (b): patience & tips (seeded) ---
{
  const level = LEVELS[1];
  check('patience seeded at par + 2', patienceFor(level) === level.par + 2);
  check('patience drains per move', patienceLeft(level, 3) === level.par - 1);
  check('patience never goes negative', patienceLeft(level, 999) === 0);
  check('tip pays 10 coins per move of patience spare',
    tipFor(level, level.par) === 20 && tipFor(level, 999) === 0);
  check('extra measure has a named price', EXTRA_MEASURE_COST > 0);
  check('takings gate the extra measure',
    canBuyExtraMeasure(EXTRA_MEASURE_COST) && !canBuyExtraMeasure(EXTRA_MEASURE_COST - 1));
  check('named patience on a level wins over the seed',
    patienceFor({ ...level, patience: 5 }) === 5);
}

// --- Depth system (c): volatility (seeded) ---
{
  check('emberroot is volatile, frostmint is not',
    isVolatile('ember') && !isVolatile('frost'));
  check('spoil clock reads the most volatile measure',
    spoilAfter(['plum', 'ember']) === 4 && spoilAfter(['plum', 'honey']) === Infinity);
  check('uncapped volatile stack spoils after its named moves',
    spoiled(['ember'], 5, false) && !spoiled(['ember'], 4, false));
  check('sealing stops the spoil clock', !spoiled(['ember'], 99, true));
  check('calm stack never spoils', !spoiled(['plum', 'honey'], 999, false));
  // The cap verb is defined in the sim for M4.
  let st = createState(LEVELS[0]);
  let r = applyAction(st, { type: 'cap', flask: 4 });
  check('cap seals a flask for one move',
    r.ok && r.state.sealed[4] === true && r.state.moves === 1);
  st = r.state;
  r = applyAction(st, { type: 'pour', from: 4, to: 6 });
  check('sealed flask cannot pour, denied by name',
    !r.ok && /sealed with wax/.test(r.denial) && r.state.moves === 1);
  r = applyAction(st, { type: 'pour', from: 3, to: 4 });
  check('sealed flask cannot receive, denied by name',
    !r.ok && /sealed with wax/.test(r.denial));
  r = applyAction(st, { type: 'cap', flask: 4 });
  check('double-sealing denied by name', !r.ok && /already sealed/.test(r.denial));
}

console.log(`\nsmoke: ${passed}/${passed + failed} passed`);
if (failed) process.exitCode = 1;
