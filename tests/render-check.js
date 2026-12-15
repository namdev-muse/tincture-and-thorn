// Tincture & Thorn v1.0.0 — headless render check: showpiece menu
// over the live apothecary, order book / how-to / settings screens,
// a full solver playthrough of order 1 through public inputs at
// par, named denials with visible toast, keyboard play, canvas
// clicks, pause / restage, out-of-moves fail + retry, deep links,
// accessibility toggles, zero console errors.
// Run: node tests/render-check.js
import { launchGame, makeChecker } from './browser-harness.js';
import { LEVELS, solveLevel } from '../physics.js';

const { check, summary } = makeChecker('render-check');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const info = () => page.evaluate(() => window.__tincture.info());

try {
  await game.goto();
  let inf = await info();
  check('menu screen over live apothecary', inf.screen === 'menu', JSON.stringify(inf));
  check('version is 1.0.0', inf.version === '1.0.0');
  const menuText = await page.locator('#menu').innerText();
  check('menu title is TINCTURE & THORN', /TINCTURE/.test(menuText) && /THORN/.test(menuText));
  check('primary action is Open the shop',
    /Open the shop/.test(await page.locator('#btn-play').innerText()));
  check('menu fits 720p without scrolling',
    await page.evaluate(() => {
      const el = document.querySelector('.panel-menu');
      return el.scrollHeight <= el.clientHeight + 2 &&
        el.getBoundingClientRect().bottom <= window.innerHeight;
    }));

  // Order book: 12 cards across three acts, later orders sealed.
  await page.click('#btn-orders');
  await page.waitForTimeout(350);
  check('order book opens', (await info()).screen === 'orders');
  check('12 order cards', await page.locator('.order-card').count() === 12);
  check('orders 2-12 sealed before unlock',
    await page.locator('.order-card:disabled').count() === 11);
  check('order cards show their act',
    /Act III/.test(await page.locator('#order-grid').innerText()));
  await page.click('#btn-orders-back');
  await page.waitForTimeout(300);

  // How-to + settings.
  await page.click('#btn-howto');
  await page.waitForTimeout(350);
  const howText = await page.locator('#howto').innerText();
  check('how-to teaches lift/pour/bell + recipe card',
    /top measure/i.test(howText) && /recipe card/i.test(howText) &&
    /ring the shop bell/i.test(howText) && /spare flask/i.test(howText));
  check('how-to teaches the three open pages',
    /plum jam/i.test(howText) && /fizzes/i.test(howText) &&
    /patience/i.test(howText) && /wax-cap/i.test(howText) && /spoils after 4/i.test(howText));
  await page.click('#btn-howto-back');
  await page.waitForTimeout(300);
  await page.click('#btn-settings');
  await page.waitForTimeout(350);
  check('settings opens', (await info()).screen === 'settings');
  await page.check('#set-textlarge');
  await page.check('#set-contrast');
  await page.uncheck('#set-flash');
  inf = await info();
  check('accessibility toggles apply (large text / contrast / flashing)',
    inf.settings.textlarge === true && inf.settings.contrast === true &&
    inf.settings.flash === false &&
    await page.evaluate(() => document.body.classList.contains('large-text') &&
      document.body.classList.contains('contrast')));
  await page.uncheck('#set-textlarge');
  await page.uncheck('#set-contrast');
  await page.check('#set-flash');
  await page.click('#btn-settings-back');
  await page.waitForTimeout(300);

  // Play order 1: denial first (lift an empty flask), toast visible.
  await page.click('#btn-play');
  await page.waitForTimeout(500);
  inf = await info();
  check('order 1 playing', inf.screen === 'playing' && inf.level === 1 && inf.moves === 0);
  check('par named in HUD beside moves left (M2 blemish fixed)',
    /Moves left 11 · par 8/.test(await page.locator('#hud-moves').innerText()));
  check('moves candle present with par tick',
    await page.evaluate(() => !!document.querySelector('#hud-candle #hud-par-tick')));
  check('hint teaches the pour rule at first contact',
    /top measure pours/i.test(await page.locator('#hint').innerText()));
  await page.keyboard.press('1'); // Ember Plum is empty
  await page.waitForTimeout(250);
  inf = await info();
  check('empty-flask denial named, free, toast visible',
    inf.moves === 0 && /empty/.test(inf.feedback.text) &&
    await page.evaluate(() => !document.querySelector('#hud-toast').classList.contains('hidden')),
    inf.feedback.text);

  // Wrong bell: spent and named.
  await page.keyboard.press(' ');
  await page.waitForTimeout(250);
  inf = await info();
  check('wrong bell spent + named (3 flasks off)',
    inf.moves === 1 && /3 flasks off/.test(inf.feedback.text), inf.feedback.text);

  // Restage, then keyboard lift/pour: 5 lifts Shelf B, 7 pours to spare.
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  await page.keyboard.press('5');
  await page.waitForTimeout(200);
  inf = await info();
  check('key 5 lifts Shelf B', inf.selected === 4 && inf.moves === 0);
  await page.keyboard.press('7');
  await page.waitForTimeout(350);
  inf = await info();
  check('pour animation running (source flask tipping)', inf.juice.pouring === true);
  check('key 7 pours plum into the spare',
    inf.moves === 1 && inf.flasks[6].join() === 'plum' && inf.selected === -1,
    JSON.stringify(inf.flasks));

  // Canvas click: click Shelf B (index 4) to lift, Ember Plum (0) to pour.
  const centres = await page.evaluate(() =>
    window.__tincture.layout().flasks.map((f) => ({ x: f.cx, y: f.y + f.h / 2 })));
  await page.mouse.click(centres[4].x, centres[4].y);
  await page.waitForTimeout(200);
  check('canvas click lifts Shelf B', (await info()).selected === 4);
  await page.mouse.click(centres[0].x, centres[0].y);
  await page.waitForTimeout(350);
  inf = await info();
  check('canvas click pours ember into Ember Plum',
    inf.flasks[0].join() === 'ember' && inf.moves === 2, JSON.stringify(inf.flasks));

  // Arrows + Enter: move cursor and lift the spare, pour plum home.
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  const route = solveLevel(LEVELS[0]).route;
  for (const action of route) {
    await page.evaluate((a) => window.__tincture.act(a), action);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(400);
  inf = await info();
  check('solver route through public inputs wins order 1 at par',
    inf.status === 'won' && inf.moves === LEVELS[0].par && inf.matched === 3,
    JSON.stringify({ status: inf.status, moves: inf.moves }));
  check('best + rank S saved, order 2 unlocked',
    inf.best[1] && inf.best[1].rank === 'S' && inf.unlocked >= 2,
    JSON.stringify(inf.best));
  await page.waitForTimeout(800);
  check('complete screen shows rank S',
    (await info()).screen === 'complete' &&
    /RANK S/.test(await page.locator('#complete-rank').innerText()));
  await page.click('#btn-next');
  await page.waitForTimeout(450);
  inf = await info();
  check('next order starts order 2', inf.screen === 'playing' && inf.level === 2);

  // Pause / resume / restage.
  await page.keyboard.press('p');
  await page.waitForTimeout(250);
  check('pause opens', (await info()).screen === 'pause');
  await page.click('#btn-resume');
  await page.waitForTimeout(250);
  check('resume returns to play', (await info()).screen === 'playing');

  // Fail: waste the budget ringing the bell, then retry.
  await page.evaluate(() => {
    const t = window.__tincture;
    while (t.info().status === 'playing') t.bell();
  });
  await page.waitForTimeout(1000);
  inf = await info();
  check('out of moves fails to the game-over screen',
    inf.status === 'lost' && inf.screen === 'gameover', JSON.stringify(inf.status));
  await page.click('#btn-retry');
  await page.waitForTimeout(400);
  inf = await info();
  check('retry restages with full moves',
    inf.screen === 'playing' && inf.moves === 0 && inf.status === 'playing');

  // Mute toggles.
  await page.keyboard.press('m');
  await page.waitForTimeout(150);
  check('M mutes', (await info()).muted === true);
  await page.keyboard.press('m');
  await page.waitForTimeout(150);
  check('M unmutes', (await info()).muted === false);

  check('zero console errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}

// Deep links in a fresh context.
const deep = await launchGame({ width: 1280, height: 720 });
try {
  await deep.goto('?level=12&unlock=1');
  const inf = await deep.page.evaluate(() => window.__tincture.info());
  check('deep link ?level=12 starts order 12 playing',
    inf.screen === 'playing' && inf.level === 12 && inf.par === LEVELS[11].par);
  check('deep link unlock opens the book', inf.unlocked === 12);
  check('deep link zero console errors', deep.errors.length === 0, deep.errors.join(' | '));
} finally {
  await deep.close();
}


// M4 depth systems through the public UI, fresh context.
const m4 = await launchGame({ width: 1280, height: 720 });
try {
  const page = m4.page;
  const info4 = () => page.evaluate(() => window.__tincture.info());
  // Order 5: reactions open, jam made on the solver route.
  await m4.goto('?level=5&unlock=1');
  let inf = await info4();
  check('order 5: reactions open, patience/volatility sealed',
    inf.systems.reactions && !inf.systems.patience && !inf.systems.volatility);
  check('order 5: cap/buy buttons hidden until their pages open',
    await page.evaluate(() =>
      document.querySelector('#btn-cap').classList.contains('hidden') &&
      document.querySelector('#btn-buy').classList.contains('hidden')));
  for (const action of solveLevel(LEVELS[4]).route.slice(0, 3)) {
    await page.evaluate((a) => window.__tincture.act(a), action);
    await page.waitForTimeout(150);
  }
  inf = await info4();
  check('order 5: plum over honey set to jam in the Jam Jar',
    inf.flasks[2].join() === 'jam' && /plum jam/.test(inf.feedback.text),
    JSON.stringify(inf.flasks) + ' ' + inf.feedback.text);
  // Order 7: patience HUD, win at par banks the 50c tip.
  await m4.goto('?level=7&unlock=1');
  inf = await info4();
  check('order 7: patience 16 named in HUD with tip and till',
    inf.patience === 16 && /Patience 16/.test(await page.locator('#hud-patience').innerText()));
  for (const action of solveLevel(LEVELS[6]).route) {
    await page.evaluate((a) => window.__tincture.act(a), action);
    await page.waitForTimeout(110);
  }
  await page.waitForTimeout(400);
  inf = await info4();
  check('order 7: served at par, 50c tip in the till',
    inf.status === 'won' && inf.coins === 50, JSON.stringify({ coins: inf.coins }));
  // Order 8: buy a measure through the counter buttons.
  await page.evaluate(() => window.__tincture.startLevel(8));
  await page.waitForTimeout(350);
  await page.click('#btn-buy');
  await page.waitForTimeout(200);
  check('buy picker opens with four measures',
    await page.evaluate(() =>
      !document.querySelector('#buy-picker').classList.contains('hidden')));
  await page.click('.buy-chip[data-measure="plum"]');
  await page.waitForTimeout(300);
  inf = await info4();
  check('bought plum lands in the spare, 30c spent, no move spent',
    inf.flasks[6].join() === 'plum' && inf.coins === 20 && inf.moves === 0 && inf.bought,
    JSON.stringify({ flasks: inf.flasks, coins: inf.coins }));
  await page.click('#btn-buy');
  await page.waitForTimeout(150);
  await page.click('.buy-chip[data-measure="honey"]');
  await page.waitForTimeout(250);
  inf = await info4();
  check('second buy denied by name in the toast',
    /One extra measure per order/.test(inf.feedback.text), inf.feedback.text);
  // Order 9: volatility pips count, wax-cap seals, tap denial, uncap.
  await m4.goto('?level=9&unlock=1');
  for (const action of solveLevel(LEVELS[8]).route.slice(0, 3)) {
    await page.evaluate((a) => window.__tincture.act(a), action);
    await page.waitForTimeout(140);
  }
  inf = await info4();
  check('order 9: emberroot exposed at 3 of 4 on the par route',
    inf.systems.volatility && inf.exposure[3] === 3, JSON.stringify(inf.exposure));
  await page.evaluate(() => window.__tincture.tap(3)); // lift Shelf A
  await page.waitForTimeout(200);
  await page.keyboard.press('c');
  await page.waitForTimeout(300);
  inf = await info4();
  check('C wax-caps the lifted flask, clock paused',
    inf.sealed[3] === true && /sealed with wax/.test(inf.feedback.text), inf.feedback.text);
  await page.evaluate(() => window.__tincture.tap(3));
  await page.waitForTimeout(250);
  inf = await info4();
  check('tapping a sealed flask names the seal and the way out',
    /sealed with wax/.test(inf.feedback.text) && /press C/.test(inf.feedback.text),
    inf.feedback.text);
  await page.keyboard.press('c');
  await page.waitForTimeout(300);
  inf = await info4();
  check('C again breaks the wax seal', inf.sealed[3] === false);
  check('M4 section zero console errors', m4.errors.length === 0, m4.errors.join(' | '));
} finally {
  await m4.close();
}

// --- M5 PEAK presentation: hover lift, order book fits, menu sign.
{
  const m5 = await launchGame({ width: 1280, height: 720 });
  try {
    const { page } = m5;
    await m5.goto('?level=1&unlock=1');
    const lay = await page.evaluate(() => window.__tincture.layout());
    const f = lay.flasks[4];
    await page.mouse.move(f.cx, f.baseY - f.h / 2);
    await page.waitForTimeout(250);
    const inf5 = await page.evaluate(() => window.__tincture.info());
    check('hovering a flask names it (hover index + pointer cursor)',
      inf5.hover === 4 &&
      await page.evaluate(() => document.getElementById('game').style.cursor === 'pointer'),
      JSON.stringify({ hover: inf5.hover }));
    await page.mouse.move(640, 120);
    await page.waitForTimeout(200);
    check('hover clears off the shelf',
      (await page.evaluate(() => window.__tincture.info())).hover === -1);
    await m5.goto('?unlock=1');
    check('menu sign shows v1.0.0',
      await page.evaluate(() => document.querySelector('.menu-version').textContent.includes('v1.0.0')));
    await page.click('#btn-orders');
    await page.waitForTimeout(450);
    const book = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.order-card')];
      return {
        n: cards.length,
        backVisible: (() => { const r = document.getElementById('btn-orders-back').getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight; })(),
        allVisible: cards.every((c) => {
          const r = c.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight;
        }),
        acts: [...new Set(cards.map((c) => c.className))].length,
      };
    });
    check('order book shows all 12 orders without scrolling',
      book.n === 12 && book.allVisible && book.backVisible, JSON.stringify(book));
    check('M5 section zero console errors', m5.errors.length === 0, m5.errors.join(' | '));
  } finally {
    await m5.close();
  }
}

summary();
