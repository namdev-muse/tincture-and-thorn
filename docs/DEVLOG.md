# Devlog — Tincture & Thorn

## v1.0.0 — The shop opens its doors (M6 release, 2026-12-15)

Release-only bump from the playtested v0.5.0 build: no gameplay,
feel or UI code changed. Twelve orders, solver-certified pars
8–16, reactions/patience/volatility binding from orders 5/7/9,
PEAK scorecard 2.6 average with no category below 2 at M5, final
live playthrough before the release tag. Screenshots refreshed
from the release build.

## v0.5.0 — The shop dressed for the evening (M5 PEAK pass, 2026-12-15)

Graphics + menu max-out, no rules changed. World: thorn vine with
rose hips creeping in top-right, plum curtains/valance + chimney
smoke at the dusk window, candlelight pools and plaster patches/
cracks, counter drawers with label cards and brass pulls replacing
the empty panelling, back-shelf brackets/shadows, leaning recipe
books and a brass mortar between jars, jar glass highlights, herb
bundles threaded with berries, a stub candle and light pooled on
the counter, the cat on a plum cushion with a candle rim-light (and
on top of the recipe card, no longer over its title). Heroes: etched
capacity ticks, neck rings, dark mouth, glass punt, cork grain,
per-ingredient liquid textures (ember sparks, frost crystals, plum
sheen, honey drips, jam seeds), meniscus light, glyph drop shadows;
the twine tripod labels became counter plaques in walnut stands with
brass number rivets; group captions sit on brass-riveted walnut
plaques; hover lifts a flask with a brass ring and pointer cursor;
a lifted flask wears a chip naming the top measure that pours next.
Recipe card: parchment fibres/stains, thorn corner doodle, mini
corks, and the ✓ stamp no longer overlaps the ingredient line.
Volatility pips count DOWN (filled = moves left) with a named count.
Menu: narrower sign so the live shop shows, title rule, parchment
fibre texture and corner ornaments on every panel, button shine
sweeps and focus rings, an authored SVG bell, order book four-across
with act bands so all 12 orders fit, bigger HUD moves candle, wood
grain on both walnut strips, rank lands as an ink stamp.

## v0.4.0 — The sealed pages open (M4 depth systems, 2026-12-15)

The three seeded systems now bind, one at a time in teaching order,
then combined. Reactions from order 5: plum over honey sets to plum
jam and every recipe from there asks for jam by name, so the par route
must make it; emberroot over frostmint fizzes both measures away.
Patience & tips from order 7: Old Tam waits 16 moves and tips 50c for
a par serve, the midwife waits par+1; tips bank in a till (once per
improvement, no farming) and 30c buys one extra measure into the spare
flask per order — the rescue for a fizzed or spoiled measure.
Volatility from order 9: emberroot on top spoils after 4 exposed
moves, pips counting down over the flask; cover it, pour it on, or
wax-cap the flask (C) to pause the clock. On the order-9 par route the
emberroot sits at 3 of 4 — the clock prices even the perfect route.
Orders 5–12 were re-shelved so no recipe or shelf starts with a
reacting pair, pars re-certified by the exact solver (now cap-aware,
with a jam-aware heuristic): 8/10/14/11/13/15/11/14/13/14/15/16.
Greedy bots still fail everywhere — order 9 was re-shelved twice until
they did.

## v0.3.0 — The shop breathes (M3 feel & juice, 2026-12-15)

Feel pass. The pour is now a physical act: the source flask lifts,
travels and tips over its destination while the stream falls from its
mouth, then settles back onto the counter. Each ingredient pours in
its own voice (emberroot crackles, frostmint rings and rises, plum is
low and round, honey slow and reluctant). Ringing the bell swings the
brass button, flares the shop candle and startles the cat — one amber
eye opens. Refusals ring the flask in ember-orange as it wiggles. The
moves-left readout became a burning candle in the HUD: wax height is
moves left, the brass tick is par, the flame sputters under four moves
— and par is finally named beside the moves left during play (the M2
playtest blemish). A harmony voice wakes in the music as recipes
match; pouring a matched flask apart steps the chime back down and
says so in the toast.

## v0.2.0 — Twelve orders, three acts (M2 level craft, 2026-12-15)

The order book fills in. Twelve orders across three acts — *Act I ·
First Lamplight*, *Act II · The Deep Shelves*, *Act III · The Thorn
Cabinet* — paced as a sawtooth (pars 8, 10, 14, **11**, 13, 15, **12**,
15, 15, **13**, 15, 16): a spike, then a quieter shelf with a deeper
spare flask to breathe in. The spare itself becomes a difficulty lever —
three measures of room on the rest beats, one single measure for the
last two orders — and stock shelves run up to six measures deep by the
climax, *The Last Customer*.

- Every new order was searched against the exact solver and the bot
  gates before it earned its page: par certified, random 0/500,
  greedy-match, greedy-lookahead, same-pour, bell-spam and no-input
  bots all fail all twelve orders.
- Depth-system seeds are planted in the order design, ready for M4:
  frostmint-under-emberroot and plum-over-honey adjacencies inside
  recipes (reactions), emberroot buried at the bottom of every recipe
  in *Ember at the Bottom* (volatility), long orders against impatient
  customers (patience & tips).
- Order-book cards now show their act; locked orders keep their act
  visible as a silhouette of what's coming.
- Tests: smoke 166/166, bot 84/84, render-check 35/35, tail-check
  22/22, screenshots 21/21 eye-inspected (incl. order 8 and the
  order-12 climax mid-play).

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
