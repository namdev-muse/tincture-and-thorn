# Devlog — Tincture & Thorn

## v0.1.0 — First Tincture (M1 core, 2026-12-15)

The shop opens. A candlelit apothecary at dusk — bottle-green walls,
amber glass, parchment labels, brass, a sleeping cat — and one readable
verb: **pour**. Tap a flask to lift it, tap another to pour one measure;
only the top measure of a stack pours, and it lands on top of the
destination. Match every recipe card exactly, then ring the shop bell
inside the move budget.

- 3 orders with distinct identities: *First Tincture* (par 8, teaches the
  park-in-the-spare move), *The Fever Shelf* (par 10), *Thorn & Thistle*
  (par 14, four measures deep). Budgets sit at par + 3.
- Pars are certified by an exact solver (A* over pours + bell with an
  admissible heuristic — plain BFS explodes on a seven-flask shelf, and
  the heuristic never overestimates, so the certified par is the true
  par). Random (0/500 seeded per order, bell in its choices),
  greedy-match, greedy-lookahead, same-pour-repeat, bell-spam and
  no-input bots all fail every order.
- Named denials, cheap failure: empty flask, full flask, wrong bell
  ("N flasks off", spent), instant restage. No oracle: the recipe card
  shows target stacks and stamps matches, never which pours to make.
- Depth systems seeded in the pure sim and unit-tested, locked in the UI
  as "?" recipe-card chips: **reactions** (emberroot over frostmint
  fizzes both away; plum over honey sets to jam), **patience & tips**
  (patience drains per move, tips score and later buy extra measures),
  **volatility** (emberroot spoils after 4 moves uncapped; wax seals).
- Live animated menu over the shop scene, order book with sealed pages
  and tonight's takings, how-to, settings (volume / shake / music / sfx /
  flashing / large text / contrast), pause. Juice: pour arcs, liquid
  slosh and bubbles, ✓ stamp pops, denial wiggles, bell flourish,
  trauma shake, Web Audio glugs, chimes and a brass bell.
- Tests: smoke 82/82, bot 21/21, render-check 34/34, tail-check 22/22,
  screenshots 19/19 eye-inspected at 1280×720 / 2560×1080 / 1080×2340.
