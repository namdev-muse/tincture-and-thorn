// Tincture & Thorn v0.4.0 — screenshot sweep for eye inspection:
// menu + active play at 1280x720 / 2560x1080 / 1080x2340, order
// book, order 2/3 play, a pour motion sequence (anticipation →
// stream → settled), complete and fail states.
// Run: node tests/screenshots.js
import path from 'node:path';
import { launchGame, makeChecker, GAME_DIR } from './browser-harness.js';
import { LEVELS, solveLevel } from '../physics.js';

const { check, summary } = makeChecker('screenshots');
const OUT = path.join(GAME_DIR, 'docs', 'screenshots');

async function playRoute(page, levelIndex, count) {
  const route = solveLevel(LEVELS[levelIndex]).route.slice(0, count);
  for (const action of route) {
    await page.evaluate((a) => window.__tincture.act(a), action);
    await page.waitForTimeout(160);
  }
}

for (const [w, h, label] of [[1280, 720, '1280x720'], [2560, 1080, '2560x1080'], [1080, 2340, '1080x2340']]) {
  const game = await launchGame({ width: w, height: h });
  try {
    await game.goto();
    check(`menu ${label}`, await game.shot(path.join(OUT, `menu-${label}.png`)));
    await game.goto('?level=1&unlock=1');
    await playRoute(game.page, 0, 3);
    await game.page.waitForTimeout(500);
    check(`gameplay order1 ${label}`,
      await game.shot(path.join(OUT, `gameplay-${label}.png`)));
    check(`no console errors at ${label}`, game.errors.length === 0,
      game.errors.join(' | '));
  } finally {
    await game.close();
  }
}

const game = await launchGame({ width: 1280, height: 720 });
try {
  const { page } = game;
  await game.goto('?unlock=1');
  await page.click('#btn-orders');
  await page.waitForTimeout(450);
  check('order book 1280x720', await game.shot(path.join(OUT, 'order-book-1280x720.png')));

  // Motion sequence: lift (anticipation), stream, settled.
  await game.goto('?level=1&unlock=1');
  await page.evaluate(() => window.__tincture.tap(4)); // lift Shelf B
  await page.waitForTimeout(420);
  check('motion a: flask lifted', await game.shot(path.join(OUT, 'motion-a-lifted-1280x720.png')));
  await page.evaluate(() => window.__tincture.tap(6)); // pour into spare
  await page.waitForTimeout(340);
  check('motion b: pour stream', await game.shot(path.join(OUT, 'motion-b-pour-1280x720.png')));
  await page.waitForTimeout(650);
  check('motion c: settled', await game.shot(path.join(OUT, 'motion-c-settled-1280x720.png')));

  // Denial toast state.
  await page.evaluate(() => window.__tincture.tap(0)); // empty order flask
  await page.waitForTimeout(300);
  check('denial toast', await game.shot(path.join(OUT, 'denial-1280x720.png')));

  // Order 2 and 3 mid-play.
  await game.goto('?level=2&unlock=1');
  await playRoute(page, 1, 5);
  await page.waitForTimeout(500);
  check('order2 mid-play', await game.shot(path.join(OUT, 'order2-fever-1280x720.png')));
  await game.goto('?level=3&unlock=1');
  await playRoute(page, 2, 7);
  await page.waitForTimeout(500);
  check('order3 mid-play', await game.shot(path.join(OUT, 'order3-thorn-1280x720.png')));

  // M4 pages: jam set (order 5), patience HUD (order 7),
  // emberroot exposed at 3 of 4 with urgent pips (order 9).
  await game.goto('?level=5&unlock=1');
  await playRoute(page, 4, 5);
  await page.waitForTimeout(500);
  check('order5 jam mid-play', await game.shot(path.join(OUT, 'order5-jam-1280x720.png')));
  await game.goto('?level=7&unlock=1');
  await playRoute(page, 6, 4);
  await page.waitForTimeout(500);
  check('order7 patience mid-play', await game.shot(path.join(OUT, 'order7-patience-1280x720.png')));
  await game.goto('?level=9&unlock=1');
  await playRoute(page, 8, 3);
  await page.waitForTimeout(500);
  check('order9 volatility pips', await game.shot(path.join(OUT, 'order9-volatility-1280x720.png')));

  // Late orders mid-play: Act II spike and the climax.
  await game.goto('?level=8&unlock=1');
  await playRoute(page, 7, 7);
  await page.waitForTimeout(500);
  check('order8 mid-play', await game.shot(path.join(OUT, 'order8-hearths-1280x720.png')));
  await game.goto('?level=12&unlock=1');
  await playRoute(page, 11, 8);
  await page.waitForTimeout(500);
  check('order12 mid-play', await game.shot(path.join(OUT, 'order12-last-customer-1280x720.png')));

  // Complete state (full solver route on order 1).
  await game.goto('?level=1&unlock=1');
  await playRoute(page, 0, 99);
  await page.waitForTimeout(1600);
  check('complete state', await game.shot(path.join(OUT, 'complete-1280x720.png')));

  // Fail state.
  await game.goto('?level=1&unlock=1');
  await page.evaluate(() => {
    const t = window.__tincture;
    while (t.info().status === 'playing') t.bell();
  });
  await page.waitForTimeout(1300);
  check('fail state', await game.shot(path.join(OUT, 'fail-1280x720.png')));
  check('no console errors in sweep', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}

summary();
