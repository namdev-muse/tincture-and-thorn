# Tincture & Thorn

A candlelit apothecary pouring puzzle. Lift a flask, pour **one measure**
at a time — only the top measure of a stack ever pours — and fill every
order flask to match its recipe card exactly, layer for layer. Then ring
the shop bell before your moves run out.

**Play:** https://namdev-muse.github.io/tincture-and-thorn/

![The apothecary shelf mid-order](docs/screenshots/gameplay-1280x720.png)

## How to play

- **Tap a flask** to lift it (or keys **1–7**, or arrows + **Enter**), then
  tap another flask to pour one measure into it. Tap the lifted flask again
  to set it down — lifting is free, pouring costs a move.
- The **recipe card** shows each order flask's target stack, bottom to top,
  and stamps it ✓ when it matches. Which pours to make is your craft — the
  card never tells you.
- The **spare flask** parks a measure that stands in your way.
- **Ring the bell** (**Space**) when every recipe matches. The bell costs a
  move too, and ringing it early is spent — it tells you how many flasks are
  off. Pouring from an empty flask or into a full one is refused by name
  and costs nothing.
- **C** wax-caps a flask (order 9+), **B** buys a measure (order 7+),
  **R** restages instantly, **P** pauses, **M** mutes.
- Score rewards matched recipes, serving, and moves to spare. Best score
  and rank are saved per order: **S** at par, **A** one over, **B** any
  other finish.

Four ingredients — **emberroot**, **frostmint**, **plum**, **honey** — each
stamped with its own glyph, so measures never read by colour alone, and
each pours in its own voice: emberroot crackles, frostmint rings glassy,
plum is low and round, honey slow and thick. The source flask lifts and
tips over its destination as it pours; the **moves candle** in the top
strip burns down as you spend moves, its brass tick marking par (named
beside the moves left); ringing the bell flares the shop candle and
startles the cat. As recipes match, a harmony voice wakes in the music;
undo a match and the chime steps back down, told plainly in the toast.

## The sealed pages open (v0.4.0)

Twelve orders in three acts, pars 8–16 paced as a sawtooth, and the
three depth systems bind one at a time, then combined:

- **Reactions** (order 5+): plum poured over honey sets to **plum jam
  (J)** — recipes ask for jam by name, so you must make it, in the order
  flask or the spare. Emberroot poured over frostmint **fizzes: both
  measures are lost**, a hazard and occasionally a shortcut.
- **Patience & tips** (order 7+): each customer waits a named number of
  moves happily. Serve inside their patience and earn a tip of 10 coins
  per move to spare; tips bank in the till and **30 coins buy one extra
  measure** into the spare flask per order (**B**) — a rescue when a
  fizz or a spoil takes a measure you needed.
- **Volatility** (order 9+): emberroot left **on top** of a flask spoils
  after 4 moves exposed — pips above the flask count it down, urgent at
  3. Cover it, pour it on, or **wax-cap** the flask (**C**, one move;
  C again breaks the seal). A matched recipe is corked and safe.

The systems price the same route against each other: a reaction can
clear a volatile top but spends the moves patience is counting, and a
wax cap saves the emberroot at the cost of the tip. Every par is
certified by an exact solver over pours, caps and the bell (its
heuristic accounts for jam slots and fizz), the par route on every
order from 5 makes jam, and random, greedy, same-pour, bell-spam and
no-input bots all fail every order.

## The shop dressed for the evening (v0.5.0)

The PEAK presentation pass: the thorn the shop is named for creeps in
from the top corner (thorns, leaves, rose hips), plum curtains and a
valance frame the dusk window with chimney smoke over the rooftops,
back shelves carry leaning recipe books and a brass mortar between the
jars, and the cat sleeps on a plum cushion in the candlelight. Flasks
gained etched measure ticks, neck rings, a glass punt, per-ingredient
liquid textures (ember sparks, frost crystals, plum sheen, honey
drips, jam seeds) and counter plaques in walnut stands; hovering a
flask lifts it a breath, and a lifted flask wears a chip naming the
measure that pours next. Volatility pips now count *down* — filled
pips are the moves the emberroot has left. The order book shows all
twelve orders at once with act-coloured bands, the moves candle is
half again as tall, and the rank on the served card lands like an ink
stamp. No rules changed: every par, budget and bot gate is as v0.4.0
certified it.

## The shop opens its doors (v1.0.0)

Release build. Twelve orders in three acts, pars 8–16, every par
solver-certified and every order proof against random, greedy,
same-pour, bell-spam and no-input bots. Reactions, patience & tips
and volatility price the same route against each other from orders
5, 7 and 9. The candlelit shop — thorn vine, dusk window, jar
shelves, sleeping cat — is the menu, live behind the sign. No rules
changed from the playtested v0.5.0 build; this is the same shop,
open for the evening.

## Built with

Vanilla Canvas 2D, no build step, no dependencies at runtime. The sim
(`physics.js`) is pure and deterministic — no DOM, no canvas, no
`Math.random` — so the solver and bot gates certify every order headlessly.

```sh
npm test              # smoke + bot gates
npm run render-check  # headless browser playthrough
npm run tail-check    # framing at 1280x720 / 2560x1080 / 1080x2340
npm run screenshots   # screenshot sweep for eye inspection
npm run serve         # local server on :8945
```

## License

MIT — see [LICENSE](LICENSE).
