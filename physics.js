// Tincture & Thorn v0.2.0 — pure deterministic apothecary sim.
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
// Depth systems (M4 binds them; M1 seeds the rules here, defined
// and unit-tested, locked in the UI as "?" recipe-card chips):
//   (a) Reactions — certain ingredient pairs react when adjacent
//       in a stack (emberroot over frostmint fizzes both away;
//       plum over honey sets to jam), changing stack composition.
//   (b) Customer patience & tips — patience drains per move; the
//       tip it leaves scores, and later buys extra measures.
//   (c) Volatility — volatile measures (emberroot) destabilise
//       after a named number of moves uncapped and spoil the
//       flask; capping seals it. Systems interact: a reaction can
//       save a volatile stack but costs the moves patience prices,
//       and volatility prices slow, careful routes.

export const VERSION = '0.2.0';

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
    hint: 'Frostmint under emberroot, plum over honey — the sealed pages stir. Pour as written.',
    seed: 'reactions: frost→ember and honey→plum adjacencies sit inside the recipes',
    par: 13, budget: 16,
    flasks: [
      { kind: 'order', name: 'Ember Plum', capacity: 3, start: [], target: ['plum', 'ember', 'honey'] },
      { kind: 'order', name: 'Fizz Draught', capacity: 3, start: [], target: ['plum', 'frost', 'ember'] },
      { kind: 'order', name: 'Jam Jar', capacity: 4, start: [], target: ['honey', 'plum', 'frost', 'honey'] },
      { kind: 'stock', name: 'Shelf A', capacity: 4, start: ['frost', 'plum', 'honey', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['plum', 'ember', 'ember'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['plum', 'honey', 'honey'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 6, act: 'Act II · The Deep Shelves', name: 'Ember at the Bottom',
    customer: 'The smith, who likes his tonics warm',
    hint: 'Every recipe starts with emberroot, and every emberroot is buried. Dig with intent.',
    seed: 'volatility: emberroot at the bottom of every recipe and deep in stock',
    par: 15, budget: 18,
    flasks: [
      { kind: 'order', name: 'Hearth Plum', capacity: 4, start: [], target: ['ember', 'honey', 'frost', 'plum'] },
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
    hint: 'Frostmint first in every flask. The spare is deep tonight — use the quiet.',
    seed: 'rest beat; patience seed — a patient customer before impatient ones',
    par: 12, budget: 15,
    flasks: [
      { kind: 'order', name: 'Frost Ember', capacity: 3, start: [], target: ['frost', 'plum', 'ember'] },
      { kind: 'order', name: 'Frost Jam', capacity: 3, start: [], target: ['frost', 'honey', 'plum'] },
      { kind: 'order', name: 'Frost Honey', capacity: 3, start: [], target: ['frost', 'plum', 'honey'] },
      { kind: 'stock', name: 'Shelf A', capacity: 4, start: ['frost', 'frost', 'ember', 'plum'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['frost', 'plum', 'honey'] },
      { kind: 'stock', name: 'Shelf C', capacity: 2, start: ['plum', 'honey'] },
      { kind: 'spare', name: 'Spare flask', capacity: 3, start: [] },
    ],
  },
  {
    id: 8, act: 'Act II · The Deep Shelves', name: 'Three Hearths',
    customer: 'The innkeeper, before the supper rush',
    hint: 'Plum over honey in two flasks, emberroot under everything. The rush is coming.',
    seed: 'patience: a long order against a deadline; jam adjacencies in two recipes',
    par: 15, budget: 18,
    flasks: [
      { kind: 'order', name: 'Hearth Jam', capacity: 4, start: [], target: ['ember', 'plum', 'honey', 'plum'] },
      { kind: 'order', name: 'Frost Hearth', capacity: 4, start: [], target: ['ember', 'frost', 'honey', 'plum'] },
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
    hint: 'The thorn cabinet opens: twelve measures, plum and honey in every flask.',
    seed: 'reactions + patience: jam adjacency in every recipe, long route',
    par: 15, budget: 18,
    flasks: [
      { kind: 'order', name: 'Storm Plum', capacity: 4, start: [], target: ['frost', 'plum', 'honey', 'ember'] },
      { kind: 'order', name: 'Frost Jam', capacity: 4, start: [], target: ['frost', 'plum', 'honey', 'frost'] },
      { kind: 'order', name: 'Honey Frost', capacity: 4, start: [], target: ['honey', 'plum', 'honey', 'frost'] },
      { kind: 'stock', name: 'Shelf A', capacity: 5, start: ['plum', 'frost', 'ember', 'frost', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 4, start: ['honey', 'plum', 'honey', 'honey'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['plum', 'honey', 'frost'] },
      { kind: 'spare', name: 'Spare flask', capacity: 2, start: [] },
    ],
  },
  {
    id: 10, act: 'Act III · The Thorn Cabinet', name: 'The Night Train',
    customer: 'Draughts for the 9:40, and the porter is waiting',
    hint: 'A deep spare and a waiting porter. Frostmint under emberroot — mind the fizz that isn’t.',
    seed: 'rest beat before the climax; fizz adjacency inside one recipe',
    par: 13, budget: 16,
    flasks: [
      { kind: 'order', name: 'Double Frost', capacity: 3, start: [], target: ['frost', 'plum', 'frost'] },
      { kind: 'order', name: 'Fizz Ember', capacity: 4, start: [], target: ['honey', 'ember', 'frost', 'ember'] },
      { kind: 'order', name: 'Plum Ember', capacity: 3, start: [], target: ['plum', 'ember', 'frost'] },
      { kind: 'stock', name: 'Shelf A', capacity: 4, start: ['plum', 'ember', 'frost', 'frost'] },
      { kind: 'stock', name: 'Shelf B', capacity: 3, start: ['honey', 'frost', 'ember'] },
      { kind: 'stock', name: 'Shelf C', capacity: 3, start: ['plum', 'ember', 'frost'] },
      { kind: 'spare', name: 'Spare flask', capacity: 3, start: [] },
    ],
  },
  {
    id: 11, act: 'Act III · The Thorn Cabinet', name: 'One Measure of Room',
    customer: 'The midwife, and she does not wait',
    hint: 'The spare holds a single measure tonight. Every park is a promise to return.',
    seed: 'volatility + patience: one-measure spare, fizz and jam adjacencies',
    par: 15, budget: 18,
    flasks: [
      { kind: 'order', name: 'Frost Jam', capacity: 4, start: [], target: ['frost', 'plum', 'honey', 'plum'] },
      { kind: 'order', name: 'Fizz Honey', capacity: 4, start: [], target: ['frost', 'ember', 'honey', 'ember'] },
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
    hint: 'Six measures deep on Shelf A, one measure of room. The whole night, in one order.',
    seed: 'climax: deep stock, one-measure spare, fizz and jam adjacencies',
    par: 16, budget: 19,
    flasks: [
      { kind: 'order', name: 'Fizz Frost', capacity: 4, start: [], target: ['frost', 'ember', 'frost', 'honey'] },
      { kind: 'order', name: 'Ember Frost', capacity: 4, start: [], target: ['ember', 'plum', 'frost', 'honey'] },
      { kind: 'order', name: 'Jam Frost', capacity: 4, start: [], target: ['ember', 'honey', 'plum', 'frost'] },
      { kind: 'stock', name: 'Shelf A', capacity: 6, start: ['plum', 'ember', 'frost', 'honey', 'honey', 'plum'] },
      { kind: 'stock', name: 'Shelf B', capacity: 4, start: ['ember', 'frost', 'frost', 'honey'] },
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

// --- Depth system (b): patience & tips (seeded, M4 binds) ---------
export function patienceFor(level) {
  // Named per order in M4; M1 seed: two moves of grace past par.
  return level.patience != null ? level.patience : level.par + 2;
}
export function patienceLeft(level, movesUsed) {
  return Math.max(0, patienceFor(level) - movesUsed);
}
export function tipFor(level, movesUsed) {
  // 10 coins per move of patience to spare, nothing once it is gone.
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
// Moves a stack may sit uncapped before its most volatile measure
// spoils the flask; Infinity when nothing volatile is in it.
export function spoilAfter(stack) {
  let n = Infinity;
  for (const key of stack) if (isVolatile(key)) n = Math.min(n, VOLATILE[key]);
  return n;
}
export function spoiled(stack, movesUncapped, sealed) {
  return !sealed && movesUncapped > spoilAfter(stack);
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
    if (next.moves >= level.budget) {
      next.status = 'lost';
      next.failReason = 'Out of moves — the customer takes their custom elsewhere.';
      events.push({ type: 'lost', reason: next.failReason });
    }
    return { ok: true, state: next, events };
  }

  if (action.type === 'cap') {
    // M4 volatility verb, seeded: seal a flask with wax (one move).
    const { flask } = action;
    if (!Number.isInteger(flask) || flask < 0 || flask >= level.flasks.length) {
      return { ok: false, state, denial: 'No such flask on the shelf.', events: [] };
    }
    if (state.sealed[flask]) {
      return { ok: false, state, denial: `${level.flasks[flask].name} is already sealed.`, events: [] };
    }
    const next = cloneState(state);
    next.sealed[flask] = true;
    next.moves += 1;
    const events = [{ type: 'cap', flask }];
    if (next.moves >= level.budget) {
      next.status = 'lost';
      next.failReason = 'Out of moves — the customer takes their custom elsewhere.';
      events.push({ type: 'lost', reason: next.failReason });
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
// When reactions bind (M4) a pour can clear two measures at once,
// so the heuristic falls back to a safe floor; M4 must also teach
// the solver the cap verb before volatility binds.
function stateKey(state) {
  return state.flasks.map((s) => s.map((k) => k[0]).join('')).join('|') +
    '#' + state.sealed.map((b) => (b ? 1 : 0)).join('');
}

export function solverHeuristic(state) {
  if (allMatched(state)) return 1;
  if (state.level.reactions) return 2;
  let prefixRem = 0, correct = 0, totalTarget = 0, totalMeasures = 0;
  state.level.flasks.forEach((f, i) => {
    totalMeasures += state.flasks[i].length;
    if (f.kind === 'order') {
      totalTarget += f.target.length;
      const p = prefixLen(state, i);
      correct += p;
      prefixRem += f.target.length - p;
    }
  });
  const surplus = Math.max(0, totalMeasures - totalTarget);
  const misplaced = totalMeasures - correct - surplus;
  return Math.max(prefixRem, misplaced) + 1;
}

export function solveLevel(level, maxDepth = level.budget) {
  const start = createState(level);
  const heap = [];
  const push = (node) => {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].f <= heap[i].f) break;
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
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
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
    for (const action of legalPours(node.state)) {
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
