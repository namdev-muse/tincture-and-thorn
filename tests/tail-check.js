// Tincture & Thorn v0.2.0 — tail check: deep links, settings
// persistence across reload, mute, and framing/overflow at
// 1280x720 / 2560x1080 / 1080x2340 (no clipped HUD or controls,
// flasks + recipe card inside the viewport, card clear of flasks).
// Run: node tests/tail-check.js
import { launchGame, makeChecker } from './browser-harness.js';

const { check, summary } = makeChecker('tail-check');

async function framing(width, height, label) {
  const game = await launchGame({ width, height });
  try {
    await game.goto('?level=3&unlock=1');
    const inf = await game.page.evaluate(() => window.__tincture.info());
    check(`${label}: order 3 playing via deep link`,
      inf.screen === 'playing' && inf.level === 3);
    const geo = await game.page.evaluate(() => {
      const lay = window.__tincture.layout();
      const hud = document.querySelector('#hud').getBoundingClientRect();
      const controls = document.querySelector('#controls').getBoundingClientRect();
      return {
        lay, hudBottom: hud.bottom, controlsTop: controls.top,
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth, innerH: window.innerHeight,
      };
    });
    const { lay } = geo;
    check(`${label}: no horizontal overflow`, geo.scrollW <= geo.innerW + 1,
      `${geo.scrollW} vs ${geo.innerW}`);
    check(`${label}: recipe card inside viewport between HUD and controls`,
      lay.card.x >= 0 && lay.card.y >= geo.hudBottom - 1 &&
      lay.card.x + lay.card.w <= geo.innerW &&
      lay.card.y + lay.card.h <= geo.controlsTop + 2,
      JSON.stringify(lay.card));
    check(`${label}: all 7 flasks inside viewport, labels above controls`,
      lay.flasks.length === 7 && lay.flasks.every((f) =>
        f.x >= 0 && f.x + f.w <= geo.innerW &&
        f.y - 46 >= geo.hudBottom - 2 &&
        f.baseY + 56 <= geo.controlsTop + 2),
      JSON.stringify(lay.flasks.map((f) => [Math.round(f.x), Math.round(f.y), Math.round(f.baseY)])));
    const lastFlask = lay.flasks[lay.flasks.length - 1];
    check(`${label}: recipe card clear of the flasks`,
      lay.card.x >= lastFlask.x + lastFlask.w - 2 ||
      lay.card.y >= lastFlask.baseY + 56,
      `card ${JSON.stringify(lay.card)} lastFlask x+w ${lastFlask.x + lastFlask.w} baseY ${lastFlask.baseY}`);
    check(`${label}: zero console errors`, game.errors.length === 0,
      game.errors.join(' | '));
  } finally {
    await game.close();
  }
}

await framing(1280, 720, '1280x720');
await framing(2560, 1080, '2560x1080');
await framing(1080, 2340, '1080x2340');

// Settings + best persistence across reload.
const game = await launchGame({ width: 1280, height: 720 });
try {
  await game.goto();
  await game.page.click('#btn-settings');
  await game.page.waitForTimeout(300);
  await game.page.check('#set-textlarge');
  await game.page.uncheck('#set-music');
  await game.page.evaluate(() => {
    const el = document.querySelector('#set-volume');
    el.value = '35';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await game.page.waitForTimeout(250);
  await game.goto();
  const inf = await game.page.evaluate(() => window.__tincture.info());
  check('settings persist across reload',
    inf.settings.textlarge === true && inf.settings.music === false &&
    inf.settings.volume === 35, JSON.stringify(inf.settings));
  check('large-text class reapplies after reload',
    await game.page.evaluate(() => document.body.classList.contains('large-text')));
  // Menu framing at 720p.
  const menuGeo = await game.page.evaluate(() => {
    const el = document.querySelector('.panel-menu');
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, innerH: window.innerHeight, innerW: window.innerWidth };
  });
  check('menu panel inside 720p viewport',
    menuGeo.top >= 0 && menuGeo.bottom <= menuGeo.innerH &&
    menuGeo.left >= 0 && menuGeo.right <= menuGeo.innerW,
    JSON.stringify(menuGeo));
  check('persistence run zero console errors', game.errors.length === 0,
    game.errors.join(' | '));
} finally {
  await game.close();
}

summary();
