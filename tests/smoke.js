// Opens the page in a browser, clicks through the menus and plays right and wrong moves
// in Knight · Basic and Knight · Simple. Not a play-test.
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
  const url = path.resolve(__dirname, '..', 'index.html');

  await page.goto('file://' + url);
  await page.waitForTimeout(300);

  // ---- menus ----
  check(await page.isVisible('#screen-title'), 'title screen shows first');
  check(await page.locator('#piece-list .choice').count() === 6, 'six piece choices');
  await click('[data-piece="pawn"]');
  check(await page.locator('#level-list .choice').count() === 3, 'three levels');
  check(await page.locator('#level-list .ready').count() === 0, 'pawn levels are not ready yet');
  await click('#screen-levels .back');
  await click('[data-piece="knight"]');
  check((await page.textContent('#levels-heading')) === 'Knight Forks', 'knight levels open');
  check(await page.locator('#level-list .ready').count() === 2, 'knight basic and simple are ready');

  // ---- helpers for playing ----
  let box;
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
  const state = () => page.evaluate(() => ({
    puzzle: JSON.parse(JSON.stringify(window.ForkTrainer.puzzle)),
    stats: window.ForkTrainer.stats,
    moves: window.ForkTrainer.knightMoves(),
  }));

  async function play(level) {
    await click(`[data-level="${level}"]`);
    await page.waitForTimeout(200);
    check(await page.isVisible('#board'), level + ': board opens');
    box = await page.locator('#board').boundingBox();

    let s = await state();
    check(await page.locator('.piece').count() === s.puzzle.others.length + 1, level + ': all pieces drawn');
    check(await page.locator('.piece img').evaluateAll(imgs => imgs.every(i => i.complete && i.naturalWidth > 0)),
      level + ': all piece images load');

    // wrong move: a knight move that isn't a winning fork
    const wrong = s.moves.find(m => !s.puzzle.solutions.includes(m));
    if (wrong !== undefined) {
      await drag(s.puzzle.knight, wrong);
      check(await page.locator('.sq.bad').count() === 1, level + ': wrong move is marked red');
      await page.waitForTimeout(900);
      const after = await state();
      check(JSON.stringify(after.puzzle) === JSON.stringify(s.puzzle), level + ': same puzzle after a wrong move');
      check(after.stats.solved === 0, level + ': wrong move not counted');
    }

    // dropping on a square the knight can't reach (or its own piece): ignored
    s = await state();
    const unreachable = [...Array(64).keys()].find(q => q !== s.puzzle.knight && !s.moves.includes(q));
    await drag(s.puzzle.knight, unreachable);
    await page.waitForTimeout(300);
    check(await page.locator('.sq.bad').count() === 0, level + ': unreachable drop is not a wrong move');

    // right move by dragging
    s = await state();
    await drag(s.puzzle.knight, s.puzzle.solutions[0]);
    check(await page.locator('.sq.good').count() === 1, level + ': fork square is marked green');
    check(await page.locator('.sq.hit').count() >= 2, level + ': forked pieces are outlined');
    await page.waitForTimeout(1100);
    let after = await state();
    check(after.stats.solved === 1 && after.stats.streak === 1, level + ': fork counted as solved');
    check(JSON.stringify(after.puzzle) !== JSON.stringify(s.puzzle), level + ': new puzzle after solving');

    // right move by tapping the knight, then the square
    s = after;
    const k = centre(s.puzzle.knight), g = centre(s.puzzle.solutions[0]);
    await page.mouse.click(k.x, k.y);
    await page.mouse.click(g.x, g.y);
    await page.waitForTimeout(1100);
    after = await state();
    check(after.stats.solved === 2, level + ': tap-tap move works');

    await page.screenshot({ path: path.resolve(__dirname, '..', `screenshot-${level}.png`) });
    await click('#trainer-back');
    check(await page.isVisible('#screen-levels'), level + ': menu button goes back to the levels');
  }

  await play('knight-basic');
  await play('knight-simple');
  await click('[data-level="knight-basic"]');
  check((await page.evaluate(() => window.ForkTrainer.stats)).solved === 0, 'score resets when reopened');

  await browser.close();
  console.log(errors.length ? errors.join('\n') : 'Smoke test passed');
  process.exit(errors.length ? 1 : 0);
})();
