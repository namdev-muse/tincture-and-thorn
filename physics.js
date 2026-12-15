// Tincture & Thorn v0.5.0 — pure deterministic apothecary sim.
// No DOM, no canvas, no Math.random: flasks of stacked measures,
// pours, the shop bell, move budgets, scoring and an exact solver live here so smoke/bot tests can certify every order
// without a browser.
//
// One readable verb: pour. Tap a flask to lift it, tap another to
// pour ONE measure — only the top measure of a stack ever pours,
// and it lands on top of the destination stack. Win: every order
// flask exactly matches its recipe card (exact stack, bottom to
// top), then ring the shop bell (one move) inside the move budget.
//   {type:'pour', from, to}  one measure, top to top
//   {type:'bell'}            ring the bell (spent even when wrong)
//   {type:'cap', flask}      seal a flask (M4 volatility, seeded)
// Illegal pours are named denials: free, and they change nothing.
// A wrong bell is spent and named ("N flasks off").
//
// Depth systems (M4 binds them, one at a time in teaching order):
//   (a) Reactions (orders 5+) — plum poured over honey sets to
//       plum jam (recipes ask for jam by name); emberroot poured
//       over frostmint fizzes both measures away.
//   (b) Patience & tips (orders 7+) — patience drains per move;
//       serving inside it earns a tip in coins, and 30 coins buy
//       one extra measure into the spare flask, once per order.
//   (c) Volatility (orders 9+) — emberroot left on TOP of a flask
//       spoils after 4 moves exposed; cover it, pour it on, or
//       wax-cap the flask (C) to pause its clock. A matched
//       recipe is corked and safe. Systems interact: a reaction
//       can clear a volatile top but costs the moves patience
//       prices, and volatility prices slow, careful routes.

export const VERSION = '0.5.0';

// Ingredients: colour is never the only cue — each carries a glyph
// stamped on its measure and its recipe-card row.
export const INGREDIENTS = {
  ember: { name: 'Emberroot', glyph: 'E', colour: '#b8452e', deep: '#7e2a1c', pale: '#e08a5f' },
  frost: { name: 'Frostmint', glyph: 'F', colour: '#3f7d74', deep: '#28544d', pale: '#8fc4b8' },
  plum:  { name: 'Plum',      glyph: 'P', colour: '#6e3555', deep: '#4a2239', pale: '#a86a8c' },
  honey: { name: 'Honey',     glyph: 'H', colour: '#c98a2d', deep: '#8f5f1a', pale: '#eec27a' },
  jam:   { name: 'Plum jam',  glyph: 'J', colour: '#8a3a4a', deep: '#5e2632', pale: '#c47a86' },
};
export const INGREDIENT_KEYS = Object.keys(INGREDIENTS);

export const PALETTE = {
  bottleGreen: '#1e3a30', deepGreen: '#12241d', amber: '#c98a2d',
  parchment: '#ecdcb8', parchmentDeep: '#d9c08e', brass: '#b08a3e',
  walnut: '#4a3421', walnutDeep: '#2e2013', ink: '#2b2015',
  plum: '#6e3555', rose: '#b8452e', ochre: '#c98a2d', dusk: '#3a3550',
};

// --- Orders -------------------------------------------------------
// flasks: [{kind:'order'|'stock'|'spare', name, capacity, start,
//           target?}] — stacks are bottom-first arrays of ingredient
// keys. Order flasks start empty; their capacity is the recipe
// length, so a finished flask is exactly full. par is
// solver-certified (asserted in tests, never trusted by formula);
// budget = par + 3 (the bell is one of the moves).
export const LEVELS = [
  {
    id: 1, act: 'Act I · First Lamplight', name: 'First Tincture', customer: 'Widow Hart’s bedtime draughts',
    hint: 'Only the top measure pours. Park it in the spare flask to reach what lies beneath.',
    seed: 'teach: top-measure rule and the spare-flask park',
    par: 8, budget: 11,
    flasks: [
      { kind: 'order', name: 'Ember Plum', capacity: 2, start: [], target: ['ember', 'plum'] },
      { kind: 'order', name: 'Mint Honey', capacity: 2, start: [], target: ['frost', 'honey'] },
      { kind: 'order', name: 'Frost Plum', capacity: 2, start: [], target: ['frost', 'plum'] },
      { kind: 'stock', name: 'Shelf A', capacity: 2, start: ['frost', 'honey'] },
      { kind: 'stock', name: 'Shelf B', capacity: 2, start: ['ember', 'plum'] },
      { kind: 'stock', name: 'Shelf C', capacity: 2, start: ['frost', 'plum'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 2, act: 'Act I · First Lamplight', name: 'The Fever Shelf', customer: 'Three fever draughts for the miller’s boys',
    hint: 'Three recipes, one spare flask. A measure parked is a measure you must fetch back.',
    seed: 'teach: parking costs a fetch-back',
    par: 10, budget: 13,
    flasks: [
      { kind: 'order', name: 'Feverfew', capacity: 3, start: [], target: ['frost', 'ember', 'honey'] },
      { kind: 'order', name: 'Night Plum', capacity: 3, start: [], target: ['plum', 'honey', 'frost'] },
      { kind: 'order', name: 'Hearth Tonic', capacity: 3, start: [], target: ['honey', 'plum', 'ember'] },
      { kind: 'stock', name: 'Shelf A', capacity: 3, start: ['honey', 'frost', 'ember'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['ember', 'plum', 'honey'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['plum', 'honey', 'frost'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 3, act: 'Act I · First Lamplight', name: 'Thorn & Thistle', customer: 'The thorn-cutter’s winter stock',
    hint: 'Four measures deep, and the spare holds only two. Plan the whole shelf before the first pour.',
    seed: 'Act I spike: four deep, spare holds two',
    par: 14, budget: 17,
    flasks: [
      { kind: 'order', name: 'Thorn Balm', capacity: 4, start: [], target: ['plum', 'ember', 'honey', 'frost'] },
      { kind: 'order', name: 'Thistle Wine', capacity: 3, start: [], target: ['plum', 'honey', 'frost'] },
      { kind: 'order', name: 'Golden Syrup', capacity: 3, start: [], target: ['plum', 'frost', 'ember'] },
      { kind: 'stock', name: 'Shelf A', capacity: 4, start: ['ember', 'plum', 'honey', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['plum', 'frost', 'frost'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['plum', 'ember', 'honey'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 4, act: 'Act I · First Lamplight', name: 'Honey for the Choir',
    customer: 'Three throat draughts for the chapel choir',
    hint: 'A kinder shelf: the spare flask holds three tonight. Breathe, and park deep.',
    seed: 'rest beat after the Act I spike; roomy spare teaches deep parking',
    par: 11, budget: 14,
    flasks: [
      { kind: 'order', name: 'Plum Ember', capacity: 3, start: [], target: ['plum', 'ember', 'honey'] },
      { kind: 'order', name: 'Double Frost', capacity: 3, start: [], target: ['frost', 'plum', 'frost'] },
      { kind: 'order', name: 'Orchard Frost', capacity: 3, start: [], target: ['plum', 'frost', 'honey'] },
      { kind: 'stock', name: 'Shelf A', capacity: 3, start: ['plum', 'frost', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['ember', 'plum', 'honey'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['plum', 'frost', 'honey'] },
      { kind: 'spare', name: 'Spare flask', capacity: 3, start: [] },
    ],
  },
  {
    id: 5, act: 'Act II · The Deep Shelves', name: 'The Fizzing Page',
    customer: 'The alchemist’s apprentice, asking odd questions',
    hint: 'The sealed page opens: plum over honey sets to jam (J); emberroot over frostmint fizzes both away.',
    seed: 'reactions teach: a jam recipe to make, a fizz pair to avoid', reactions: true,
    par: 13, budget: 16,
    flasks: [
      { kind: 'order', name: 'Ember Plum', capacity: 3, start: [], target: ['plum', 'ember', 'honey'] },
      { kind: 'order', name: 'Ember Frost', capacity: 3, start: [], target: ['plum', 'ember', 'frost'] },
      { kind: 'order', name: 'Jam Jar', capacity: 3, start: [], target: ['jam', 'frost', 'honey'] },
      { kind: 'stock', name: 'Shelf A', capacity: 4, start: ['frost', 'plum', 'honey', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['plum', 'ember', 'ember'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['plum', 'honey', 'honey'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 6, act: 'Act II · The Deep Shelves', name: 'Ember at the Bottom',
    customer: 'The smith, who likes his tonics warm',
    hint: 'Every recipe starts with emberroot, buried deep — and one wants jam: honey, then plum over it.',
    seed: 'reactions test: jam under pressure, emberroot buried', reactions: true,
    par: 15, budget: 18,
    flasks: [
      { kind: 'order', name: 'Hearth Jam', capacity: 3, start: [], target: ['ember', 'jam', 'frost'] },
      { kind: 'order', name: 'Warm Frost', capacity: 3, start: [], target: ['ember', 'frost', 'honey'] },
      { kind: 'order', name: 'Double Ember', capacity: 4, start: [], target: ['ember', 'plum', 'ember', 'frost'] },
      { kind: 'stock', name: 'Shelf A', capacity: 5, start: ['ember', 'ember', 'frost', 'plum', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['ember', 'frost', 'plum'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['ember', 'honey', 'honey'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 7, act: 'Act II · The Deep Shelves', name: 'A Quiet Shelf',
    customer: 'Old Tam, in no hurry at all',
    hint: 'Old Tam is patient: serve inside his patience and the tip is yours. Tips buy a measure (30c).',
    seed: 'patience teach: a patient customer, a generous tip', reactions: true, patience: 16,
    par: 11, budget: 14,
    flasks: [
      { kind: 'order', name: 'Frost Ember', capacity: 3, start: [], target: ['frost', 'plum', 'ember'] },
      { kind: 'order', name: 'Frost Jam', capacity: 2, start: [], target: ['frost', 'jam'] },
      { kind: 'order', name: 'Frost Honey', capacity: 3, start: [], target: ['frost', 'plum', 'honey'] },
      { kind: 'stock', name: 'Shelf A', capacity: 4, start: ['frost', 'frost', 'plum', 'ember'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['plum', 'honey', 'frost'] },
      { kind: 'stock', name: 'Shelf C', capacity: 2, start: ['plum', 'honey'] },
      { kind: 'spare', name: 'Spare flask', capacity: 3, start: [] },
    ],
  },
  {
    id: 8, act: 'Act II · The Deep Shelves', name: 'Three Hearths',
    customer: 'The innkeeper, before the supper rush',
    hint: 'Two jam recipes and a short patience — the supper rush prices every parked measure.',
    seed: 'patience test: two jams against a short patience', reactions: true, patience: 15,
    par: 14, budget: 17,
    flasks: [
      { kind: 'order', name: 'Hearth Jam', capacity: 3, start: [], target: ['ember', 'plum', 'jam'] },
      { kind: 'order', name: 'Frost Hearth', capacity: 3, start: [], target: ['ember', 'frost', 'jam'] },
      { kind: 'order', name: 'Honey Ember', capacity: 3, start: [], target: ['ember', 'honey', 'ember'] },
      { kind: 'stock', name: 'Shelf A', capacity: 5, start: ['ember', 'ember', 'plum', 'honey', 'honey'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['ember', 'plum', 'honey'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['ember', 'frost', 'plum'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 9, act: 'Act III · The Thorn Cabinet', name: 'Plum & Honey Weather',
    customer: 'A traveller who will not take off her gloves',
    hint: 'Emberroot on top spoils in 4 moves — cover it, pour it on, or wax-cap the flask (C).',
    seed: 'volatility teach: one emberroot, exposed clocks, cap verb', reactions: true, patience: 16, volatility: true,
    par: 13, budget: 16,
    flasks: [
      { kind: 'order', name: 'Storm Plum', capacity: 4, start: [], target: ['frost', 'plum', 'honey', 'ember'] },
      { kind: 'order', name: 'Frost Again', capacity: 4, start: [], target: ['frost', 'plum', 'honey', 'frost'] },
      { kind: 'order', name: 'Honey Frost', capacity: 3, start: [], target: ['jam', 'honey', 'frost'] },
      { kind: 'stock', name: 'Shelf A', capacity: 5, start: ['frost', 'frost', 'plum', 'ember', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 4, start: ['plum', 'honey', 'honey', 'honey'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['honey', 'frost', 'plum'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 10, act: 'Act III · The Thorn Cabinet', name: 'The Night Train',
    customer: 'Draughts for the 9:40, and the porter is waiting',
    hint: 'A deep spare, a waiting porter, and emberroot that will not sit still on top.',
    seed: 'combined rest beat: jam, patience, volatility, deep spare', reactions: true, patience: 16, volatility: true,
    par: 14, budget: 17,
    flasks: [
      { kind: 'order', name: 'Double Frost', capacity: 3, start: [], target: ['frost', 'plum', 'frost'] },
      { kind: 'order', name: 'Ember Pair', capacity: 4, start: [], target: ['honey', 'ember', 'ember', 'frost'] },
      { kind: 'order', name: 'Jam Ember', capacity: 3, start: [], target: ['jam', 'ember', 'frost'] },
      { kind: 'stock', name: 'Shelf A', capacity: 4, start: ['plum', 'ember', 'frost', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['honey', 'ember', 'frost'] },
      { kind: 'stock', name: 'Shelf C', capacity: 4, start: ['plum', 'ember', 'frost', 'honey'] },
      { kind: 'spare', name: 'Spare flask', capacity: 3, start: [] },
    ],
  },
  {
    id: 11, act: 'Act III · The Thorn Cabinet', name: 'One Measure of Room',
    customer: 'The midwife, and she does not wait',
    hint: 'One measure of room, a midwife who does not wait, and emberroot spoiling on top.',
    seed: 'combined spike: one-measure spare, short patience, volatility', reactions: true, patience: 16, volatility: true,
    par: 15, budget: 18,
    flasks: [
      { kind: 'order', name: 'Frost Jam', capacity: 3, start: [], target: ['frost', 'plum', 'jam'] },
      { kind: 'order', name: 'Ember Honey', capacity: 4, start: [], target: ['ember', 'frost', 'honey', 'ember'] },
      { kind: 'order', name: 'Frost Plum', capacity: 4, start: [], target: ['frost', 'honey', 'ember', 'plum'] },
      { kind: 'stock', name: 'Shelf A', capacity: 5, start: ['honey', 'ember', 'plum', 'honey', 'ember'] },
      { kind: 'stock', name: 'Shelf B', capacity: 4, start: ['frost', 'honey', 'ember', 'plum'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['frost', 'plum', 'frost'] },
      { kind: 'spare', name: 'Spare flask', capacity: 1, start: [] },
    ],
  },
  {
    id: 12, act: 'Act III · The Thorn Cabinet', name: 'The Last Customer',
    customer: 'Whoever knocks after the candles are snuffed',
    hint: 'Six deep on Shelf A, one measure of room, every page open. The whole night, in one order.',
    seed: 'climax combined: deep stock, one-measure spare, all systems', reactions: true, patience: 18, volatility: true,
    par: 16, budget: 19,
    flasks: [
      { kind: 'order', name: 'First Ember', capacity: 4, start: [], target: ['ember', 'frost', 'frost', 'honey'] },
      { kind: 'order', name: 'Plum Frost', capacity: 4, start: [], target: ['ember', 'plum', 'frost', 'honey'] },
      { kind: 'order', name: 'Jam Frost', capacity: 3, start: [], target: ['ember', 'jam', 'frost'] },
      { kind: 'stock', name: 'Shelf A', capacity: 6, start: ['ember', 'frost', 'plum', 'plum', 'honey', 'honey'] },
      { kind: 'stock', name: 'Shelf B', capacity: 4, start: ['ember', 'frost', 'honey', 'frost'] },
      { kind: 'stock', name: 'Shelf C', capacity: 2, start: ['ember', 'frost'] },
      { kind: 'spare', name: 'Spare flask', capacity: 1, start: [] },
    ],
  },
];

// --- State --------------------------------------------------------
export function createState(level) {
  return {
    level,
    flasks: level.flasks.map((f) => f.start.slice()),
    sealed: level.flasks.map(() => false),
    exposure: level.flasks.map(() => 0), // moves top emberroot has sat exposed
    bought: false, // extra measure bought this attempt (once per order)
    moves: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    failReason: null,
    lastBellOff: null,
  };
}

export function cloneState(state) {
  return {
    level: state.level,
    flasks: state.flasks.map((s) => s.slice()),
    sealed: state.sealed.slice(),
    exposure: (state.exposure || state.flasks.map(() => 0)).slice(),
    bought: !!state.bought,
    moves: state.moves,
    status: state.status,
    failReason: state.failReason,
    lastBellOff: state.lastBellOff,
  };
}

export function topOf(stack) {
  return stack.length ? stack[stack.length - 1] : null;
}

export function isOrder(level, i) {
  return level.flasks[i] && level.flasks[i].kind === 'order';
}

// How many bottom measures of flask i already match its recipe.
export function prefixLen(state, i) {
  const target = state.level.flasks[i].target;
  if (!target) return 0;
  const stack = state.flasks[i];
  let n = 0;
  while (n < stack.length && n < target.length && stack[n] === target[n]) n++;
  return n;
}

export function flaskMatches(state, i) {
  const target = state.level.flasks[i].target;
  if (!target) return false;
  const stack = state.flasks[i];
  return stack.length === target.length && stack.every((v, j) => v === target[j]);
}

export function matchedCount(state) {
  let n = 0;
  state.level.flasks.forEach((f, i) => { if (f.kind === 'order' && flaskMatches(state, i)) n++; });
  return n;
}

export function orderCount(level) {
  return level.flasks.filter((f) => f.kind === 'order').length;
}

export function allMatched(state) {
  return matchedCount(state) === orderCount(state.level);
}

export function movesLeft(state) {
  return state.level.budget - state.moves;
}

// --- Depth system (a): reactions (seeded, M4 binds) ---------------
// Adjacent pair [below, above] -> result. 'fizz' removes both
// measures; a key transmutes the pair into one measure of it.
export const REACTIONS = [
  { below: 'frost', above: 'ember', result: 'fizz',
    note: 'Emberroot over frostmint fizzes — both measures are lost.' },
  { below: 'honey', above: 'plum', result: 'jam',
    note: 'Plum over honey sets to plum jam — one measure, new recipe.' },
];

// Resolve every reacting adjacent pair in a stack, bottom-up,
// until stable. Pure: returns {stack, events:[{below,above,result}]}.
export function applyReactions(stack) {
  let cur = stack.slice();
  const events = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i + 1 < cur.length; i++) {
      const rule = REACTIONS.find((r) => r.below === cur[i] && r.above === cur[i + 1]);
      if (!rule) continue;
      events.push({ below: rule.below, above: rule.above, result: rule.result, at: i });
      cur = rule.result === 'fizz'
        ? [...cur.slice(0, i), ...cur.slice(i + 2)]
        : [...cur.slice(0, i), rule.result, ...cur.slice(i + 2)];
      changed = true;
      break;
    }
  }
  return { stack: cur, events };
}

// --- Depth system (b): patience & tips (orders 7+) ----------------
// patience is the move count the customer will wait happily;
// serving inside it earns a tip of 10 coins per move to spare.
// Orders before the page opens have no patience (null) and no tip.
export function patienceFor(level) {
  return level.patience != null ? level.patience : null;
}
export function patienceLeft(level, movesUsed) {
  const patience = patienceFor(level);
  return patience == null ? 0 : Math.max(0, patience - movesUsed);
}
export function tipFor(level, movesUsed) {
  return patienceLeft(level, movesUsed) * 10;
}
export const EXTRA_MEASURE_COST = 30;
export function canBuyExtraMeasure(takings) {
  return takings >= EXTRA_MEASURE_COST;
}

// --- Depth system (c): volatility (seeded, M4 binds) --------------
export const VOLATILE = { ember: 4 }; // ingredient -> moves uncapped before it spoils
export function isVolatile(key) {
  return Object.prototype.hasOwnProperty.call(VOLATILE, key);
}
// Moves a stack may sit before its most volatile measure spoils;
// Infinity when nothing volatile is in it. In play only emberroot
// on TOP is exposed to the air and counts (see tickVolatility):
// cover it with another measure and its clock resets.
export function spoilAfter(stack) {
  let n = Infinity;
  for (const key of stack) if (isVolatile(key)) n = Math.min(n, VOLATILE[key]);
  return n;
}
export function spoiled(stack, movesUncapped, sealed) {
  return !sealed && movesUncapped >= spoilAfter(stack);
}
// Advance every exposed emberroot clock by one move. A flask whose
// top measure is emberroot, unsealed and not a matched (corked)
// recipe, ticks; at VOLATILE.ember moves the emberroot burns away
// (named 'spoiled' event — the measure is lost, the order is not).
// Covering emberroot resets its clock; wax-capping pauses it.
export function tickVolatility(state, events) {
  if (!state.level.volatility) return;
  state.level.flasks.forEach((f, i) => {
    if (state.sealed[i]) return; // wax pauses the clock
    if (topOf(state.flasks[i]) !== 'ember') { state.exposure[i] = 0; return; }
    if (f.kind === 'order' && flaskMatches(state, i)) { state.exposure[i] = 0; return; }
    state.exposure[i] += 1;
    if (state.exposure[i] >= VOLATILE.ember) {
      state.flasks[i].pop();
      state.exposure[i] = 0;
      events.push({ type: 'spoiled', flask: i, measure: 'ember' });
    }
  });
}

// --- Actions ------------------------------------------------------
// Returns {ok, state, denial?, events}. Denials are named, free,
// and return the state unchanged. A wrong bell is ok:true (the
// move is spent) with events [{type:'bell-wrong', off}].
export function applyAction(state, action) {
  const level = state.level;
  if (!action || typeof action.type !== 'string') {
    return { ok: false, state, denial: 'That is not a thing the shop allows.', events: [] };
  }
  if (state.status !== 'playing') {
    return { ok: false, state, denial: 'The order is closed — restage (R) for a fresh shelf.', events: [] };
  }

  if (action.type === 'pour') {
    const { from, to } = action;
    const valid = (i) => Number.isInteger(i) && i >= 0 && i < level.flasks.length;
    if (!valid(from) || !valid(to)) {
      return { ok: false, state, denial: 'No such flask on the shelf.', events: [] };
    }
    if (from === to) {
      return { ok: false, state, denial: `${level.flasks[from].name} cannot pour into itself.`, events: [] };
    }
    if (state.sealed[from]) {
      return { ok: false, state, denial: `${level.flasks[from].name} is sealed with wax.`, events: [] };
    }
    if (state.sealed[to]) {
      return { ok: false, state, denial: `${level.flasks[to].name} is sealed with wax.`, events: [] };
    }
    if (state.flasks[from].length === 0) {
      return { ok: false, state, denial: `${level.flasks[from].name} is empty — nothing to pour.`, events: [] };
    }
    if (state.flasks[to].length >= level.flasks[to].capacity) {
      return { ok: false, state, denial: `${level.flasks[to].name} is full to the brim.`, events: [] };
    }
    const next = cloneState(state);
    const measure = next.flasks[from].pop();
    next.flasks[to].push(measure);
    next.moves += 1;
    const events = [{ type: 'pour', from, to, measure }];
    if (level.reactions) {
      const r = applyReactions(next.flasks[to]);
      if (r.events.length) {
        next.flasks[to] = r.stack;
        for (const e of r.events) events.push({ type: 'reaction', flask: to, ...e });
      }
    }
    if (isOrder(level, to) && flaskMatches(next, to)) {
      events.push({ type: 'flask-matched', flask: to });
    }
    tickVolatility(next, events);
    if (next.moves >= level.budget) {
      next.status = 'lost';
      next.failReason = 'Out of moves — the customer takes their custom elsewhere.';
      events.push({ type: 'lost', reason: next.failReason });
    }
    return { ok: true, state: next, events };
  }

  if (action.type === 'bell') {
    const next = cloneState(state);
    next.moves += 1;
    if (allMatched(next)) {
      next.status = 'won';
      next.lastBellOff = 0;
      return { ok: true, state: next, events: [{ type: 'bell-right' }, { type: 'won' }] };
    }
    const off = orderCount(level) - matchedCount(next);
    next.lastBellOff = off;
    const events = [{ type: 'bell-wrong', off }];
    tickVolatility(next, events);
    if (next.moves >= level.budget) {
      next.status = 'lost';
      next.failReason = 'Out of moves — the customer takes their custom elsewhere.';
      events.push({ type: 'lost', reason: next.failReason });
    }
    return { ok: true, state: next, events };
  }

  if (action.type === 'cap' || action.type === 'uncap') {
    // Volatility verb: wax-cap a flask to pause its emberroot
    // clock, or break the seal to pour again. Each costs a move.
    const { flask } = action;
    if (!level.volatility) {
      return { ok: false, state, denial: 'No wax on the counter for this order — that page opens later.', events: [] };
    }
    if (!Number.isInteger(flask) || flask < 0 || flask >= level.flasks.length) {
      return { ok: false, state, denial: 'No such flask on the shelf.', events: [] };
    }
    if (action.type === 'cap' && state.sealed[flask]) {
      return { ok: false, state, denial: `${level.flasks[flask].name} is already sealed with wax.`, events: [] };
    }
    if (action.type === 'cap' && state.flasks[flask].length === 0) {
      return { ok: false, state, denial: `${level.flasks[flask].name} is empty — nothing to seal.`, events: [] };
    }
    if (action.type === 'uncap' && !state.sealed[flask]) {
      return { ok: false, state, denial: `${level.flasks[flask].name} has no wax seal to break.`, events: [] };
    }
    const next = cloneState(state);
    next.sealed[flask] = action.type === 'cap';
    next.moves += 1;
    const events = [{ type: action.type, flask }];
    tickVolatility(next, events);
    if (next.moves >= level.budget) {
      next.status = 'lost';
      next.failReason = 'Out of moves — the customer takes their custom elsewhere.';
      events.push({ type: 'lost', reason: next.failReason });
    }
    return { ok: true, state: next, events };
  }

  if (action.type === 'buy') {
    // Tip economy: 30 coins buy one extra measure into the spare
    // flask, once per order, no move spent. The caller passes the
    // coins it holds; the 'bought' event tells it to deduct.
    const { measure, coins } = action;
    if (patienceFor(level) == null) {
      return { ok: false, state, denial: 'No tips change hands on this order — that page opens later.', events: [] };
    }
    if (!['ember', 'frost', 'plum', 'honey'].includes(measure)) {
      return { ok: false, state, denial: 'The shop sells emberroot, frostmint, plum or honey — not that.', events: [] };
    }
    if (state.bought) {
      return { ok: false, state, denial: 'One extra measure per order — the shelf is not bottomless.', events: [] };
    }
    if (!(coins >= EXTRA_MEASURE_COST)) {
      return { ok: false, state, denial: `An extra measure costs ${EXTRA_MEASURE_COST} coins of tips — you hold ${coins || 0}.`, events: [] };
    }
    const spare = level.flasks.findIndex((f) => f.kind === 'spare');
    if (state.sealed[spare]) {
      return { ok: false, state, denial: 'The spare flask is sealed with wax.', events: [] };
    }
    if (state.flasks[spare].length >= level.flasks[spare].capacity) {
      return { ok: false, state, denial: 'The spare flask is full — pour it somewhere first.', events: [] };
    }
    const next = cloneState(state);
    next.bought = true;
    next.flasks[spare].push(measure);
    const events = [{ type: 'bought', flask: spare, measure, cost: EXTRA_MEASURE_COST }];
    if (level.reactions) {
      const r = applyReactions(next.flasks[spare]);
      if (r.events.length) {
        next.flasks[spare] = r.stack;
        for (const e of r.events) events.push({ type: 'reaction', flask: spare, ...e });
      }
    }
    return { ok: true, state: next, events };
  }

  return { ok: false, state, denial: 'That is not a thing the shop allows.', events: [] };
}

export function legalPours(state) {
  const out = [];
  const n = state.level.flasks.length;
  for (let from = 0; from < n; from++) {
    for (let to = 0; to < n; to++) {
      if (from === to) continue;
      if (state.flasks[from].length === 0) continue;
      if (state.flasks[to].length >= state.level.flasks[to].capacity) continue;
      if (state.sealed[from] || state.sealed[to]) continue;
      out.push({ type: 'pour', from, to });
    }
  }
  return out;
}

// --- Scoring ------------------------------------------------------
export function scoreFor(state) {
  const matched = matchedCount(state);
  let score = matched * 250;
  if (state.status === 'won') {
    score += 1000 + Math.max(0, movesLeft(state)) * 100;
    score += tipFor(state.level, state.moves) * 5; // tip, in score points
  }
  return score;
}

export function rankFor(level, movesUsed) {
  if (movesUsed <= level.par) return 'S';
  if (movesUsed <= level.par + 1) return 'A';
  return 'B';
}

// --- Exact solver -------------------------------------------------
// A* over pours + bell, searching THROUGH applyAction so denials
// and (when bound) depth systems shape the search. Plain BFS
// explodes on a seven-flask shelf (measured: L2 frontier still
// growing at 120s), so the search is guided by an admissible
// heuristic — it never overestimates, so the par it certifies is
// exact, the same par BFS would return:
//   * every order flask still needs (target - correct prefix)
//     pours into it, and one pour adds at most one correct layer;
//   * every measure outside a correct prefix (less any true
//     surplus) must move at least once, one measure per pour;
//   * the bell is one more move.
// The bell is only rung when every flask matches — ringing it
// earlier changes no stack and can never shorten a route.
// Reactions (a pour can clear two measures), jam slots (two pours
// for one layer) and volatility (several tops can burn in one
// move) each shape the bound below; the solver also knows the
// cap/uncap verbs so par routes can seal a volatile flask.
function stateKey(state) {
  return state.flasks.map((s) => s.map((k) => k[0]).join('')).join('|') +
    '#' + state.sealed.map((b) => (b ? 1 : 0)).join('') +
    (state.level.volatility ? ':' + state.exposure.join(',') : '');
}

export function solverHeuristic(state) {
  if (allMatched(state)) return 1;
  let prefixRem = 0, correct = 0, totalTarget = 0, totalMeasures = 0;
  let jamSlots = 0, honeyInPlace = 0, jamOnShelf = 0;
  state.level.flasks.forEach((f, i) => {
    totalMeasures += state.flasks[i].length;
    jamOnShelf += state.flasks[i].filter((k) => k === 'jam').length;
    if (f.kind === 'order') {
      totalTarget += f.target.length;
      const p = prefixLen(state, i);
      correct += p;
      prefixRem += f.target.length - p;
      f.target.forEach((k, j) => {
        if (k === 'jam' && j >= p) {
          jamSlots++;
          if (state.flasks[i][j] === 'honey') honeyInPlace++;
        }
      });
    }
  });
  // A jam slot still to fill needs honey AND plum poured (2 pours
  // for 1 prefix layer) unless the honey already sits in the slot
  // or a made jam waits on the shelf. Each such slot adds a pour
  // the prefix count misses; no single pour can cover two slots.
  const jamExtra = Math.max(0, jamSlots - honeyInPlace - jamOnShelf);
  let bound = prefixRem + jamExtra;
  if (!state.level.volatility) {
    // Misplaced measures: one pour moves one measure, and a
    // reaction can clear at most two misplaced measures at once
    // (fizz) or merge two into a correct jam — so with reactions
    // the misplaced count halves; without, it stands. Volatility
    // can burn several tops in one move, so it voids this term.
    const surplus = Math.max(0, totalMeasures - totalTarget);
    const misplaced = totalMeasures - correct - surplus;
    const misplacedBound = state.level.reactions
      ? Math.ceil(misplaced / 2) : misplaced;
    bound = Math.max(bound, misplacedBound);
  }
  return bound + 1; // + the bell
}

export function solveLevel(level, maxDepth = level.budget) {
  const start = createState(level);
  const heap = [];
  const push = (node) => {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].f < heap[i].f || (heap[p].f === heap[i].f && heap[p].g >= heap[i].g)) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && (heap[l].f < heap[m].f || (heap[l].f === heap[m].f && heap[l].g > heap[m].g))) m = l;
        if (r < heap.length && (heap[r].f < heap[m].f || (heap[r].f === heap[m].f && heap[r].g > heap[m].g))) m = r;
        if (m === i) break; // (f, then deeper g) ordering
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  push({ state: start, g: 0, f: solverHeuristic(start), route: [] });
  const best = new Map([[stateKey(start), 0]]);
  let expanded = 0;
  while (heap.length) {
    const node = pop();
    expanded++;
    if (allMatched(node.state)) {
      if (node.g + 1 > maxDepth) return null;
      return { par: node.g + 1, route: [...node.route, { type: 'bell' }], expanded };
    }
    if (node.g + 2 > maxDepth) continue; // need at least a pour + the bell
    const actions = legalPours(node.state);
    if (node.state.level.volatility) {
      // Cap only when the clock is pressing (capping earlier is
      // never better than capping later — same cost, fewer
      // options); uncap any sealed flask. The buy verb is a
      // rescue, never part of a par route.
      node.state.level.flasks.forEach((f, i) => {
        if (node.state.sealed[i]) actions.push({ type: 'uncap', flask: i });
        else if (topOf(node.state.flasks[i]) === 'ember' &&
                 node.state.exposure[i] >= 2 &&
                 !(f.kind === 'order' && flaskMatches(node.state, i))) {
          actions.push({ type: 'cap', flask: i });
        }
      });
    }
    for (const action of actions) {
      const r = applyAction(node.state, action);
      if (!r.ok || r.state.status === 'lost') continue;
      const g = node.g + 1;
      const key = stateKey(r.state);
      if (best.has(key) && best.get(key) <= g) continue;
      best.set(key, g);
      push({ state: r.state, g, f: g + solverHeuristic(r.state), route: [...node.route, action] });
    }
  }
  return null;
}
