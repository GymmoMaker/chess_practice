// Opens the page in a browser and plays one wrong move and one right move. Not a play-test.
// Run from the repository root: node tests/smoke.js   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const check = (ok, what) => { if (!ok) errors.push('FAILED: ' + what); };
  // Click, then give the page a moment to switch screens.
  const click = async sel => { await page.click(sel); await page.waitForTimeout(150); };

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForTimeout(300);

  // Title screen -> Knight Forks -> Basic.
  check(await page.isVisible('#screen-title'), 'title screen shows first');
  check(await page.locator('#piece-list .choice').count() === 6, 'six piece choices');
  await click('[data-piece="pawn"]');
  check(await page.locator('#level-list .choice').count() === 3, 'three levels');
  check(await page.locator('#level-list .ready').count() === 0, 'pawn levels are not ready yet');
  await click('#screen-levels .back');
  await click('[data-piece="knight"]');
  check((await page.textContent('#levels-heading')) === 'Knight Forks', 'knight levels open');
  await click('[data-level="knight-basic"]');
  await page.waitForTimeout(200);
  check(await page.isVisible('#board'), 'knight basic opens the board');

  const box = await page.locator('#board').boundingBox();
  const centre = sq => ({
    x: box.x + (sq % 8 + 0.5) * box.width / 8,
    y: box.y + (7 - Math.floor(sq / 8) + 0.5) * box.height / 8,
  });
  const drag = async (from, to) => {
    const a = centre(from), b = centre(to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
  };
  const state = () => page.evaluate(() => {
    const p = window.ForkTrainer.puzzle;
    return { puzzle: JSON.parse(JSON.stringify(p)), stats: window.ForkTrainer.stats,
      moves: Fork.knightTargets(p.knight), good: Fork.solutions(p) };
  });

  check(await page.locator('.piece').count() === 3, 'three pieces on the board');

  // Wrong move: a legal knight move that is not a fork.
  let s = await state();
  const wrong = s.moves.find(m => !s.good.includes(m));
  if (wrong !== undefined) {
    await drag(s.puzzle.knight, wrong);
    check(await page.locator('.sq.bad').count() === 1, 'wrong move is marked red');
    await page.waitForTimeout(900);
    const after = await state();
    check(JSON.stringify(after.puzzle) === JSON.stringify(s.puzzle), 'same puzzle after a wrong move');
    check(after.stats.streak === 0 && after.stats.solved === 0, 'wrong move not counted as solved');
  }

  // Dropping on a square the knight can't reach: ignored.
  s = await state();
  const unreachable = [...Array(64).keys()].find(q => q !== s.puzzle.knight && !s.moves.includes(q)
    && !s.puzzle.targets.some(t => t.sq === q));
  await drag(s.puzzle.knight, unreachable);
  await page.waitForTimeout(300);
  check(await page.locator('.sq.bad').count() === 0, 'unreachable drop is not a wrong move');

  // Right move by dragging.
  s = await state();
  await drag(s.puzzle.knight, s.good[0]);
  check(await page.locator('.sq.good').count() === 1, 'fork square is marked green');
  await page.waitForTimeout(1100);
  let after = await state();
  check(after.stats.solved === 1 && after.stats.streak === 1, 'fork counted as solved');
  check(JSON.stringify(after.puzzle) !== JSON.stringify(s.puzzle), 'new puzzle after solving');

  // Right move by tapping knight, then the square.
  s = after;
  const k = centre(s.puzzle.knight), g = centre(s.good[0]);
  await page.mouse.click(k.x, k.y);
  await page.mouse.click(g.x, g.y);
  await page.waitForTimeout(1100);
  after = await state();
  check(after.stats.solved === 2, 'tap-tap move works');

  check(await page.locator('.piece img').evaluateAll(imgs => imgs.length === 3 && imgs.every(i => i.complete && i.naturalWidth > 0)), 'all piece images load');

  await click('#trainer-back');
  check(await page.isVisible('#screen-levels'), 'menu button goes back to the levels');
  await click('[data-level="knight-basic"]');
  check((await page.evaluate(() => window.ForkTrainer.stats)).solved === 0, 'score resets when reopened');

  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html') + '#');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.resolve(__dirname, '..', 'title.png') });
  await click('[data-piece="knight"]');
  await page.screenshot({ path: path.resolve(__dirname, '..', 'levels.png') });
  await click('[data-level="knight-basic"]');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.resolve(__dirname, '..', 'screenshot.png') });
  await browser.close();
  console.log(errors.length ? errors.join('\n') : 'Smoke test passed');
  process.exit(errors.length ? 1 : 0);
})();
