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
- **R** restages instantly, **P** pauses, **M** mutes.
- Score rewards matched recipes, serving, and moves to spare. Best score
  and rank are saved per order: **S** at par, **A** one over, **B** any
  other finish.

Four ingredients — **emberroot**, **frostmint**, **plum**, **honey** — each
stamped with its own glyph, so measures never read by colour alone.

## The shelf tonight (v0.1.0)

Three orders: *First Tincture* (par 8), *The Fever Shelf* (par 10) and
*Thorn & Thistle* (par 14). Every par is certified by an exact solver over
pours + bell, and random, greedy, same-pour and no-input bots all fail
every order. Three sealed pages wait in the recipe book — reactions,
patience & tips, and volatility — marked "?" until the shop is ready.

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
