// Opens the page in a browser, clicks through the menus and plays right and wrong moves
// in Knight · Basic, Knight · Simple and What's hanging? · Basic and Simple. Not a play-test.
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
  // `starts`: squares of the white pieces the player can move; `moves[i]`: where piece i may go.
  const state = () => page.evaluate(() => {
    const puzzle = JSON.parse(JSON.stringify(window.ForkTrainer.puzzle));
    return {
      puzzle,
      starts: puzzle.movers.map(m => m.sq),
      stats: window.ForkTrainer.stats,
      moves: puzzle.movers.map((_, i) => window.ForkTrainer.moves(i)),
    };
  });

  // Black pieces still showing on the board (a taken piece must disappear, like in online chess).
  const visibleBlack = () => page.locator('.piece.black').evaluateAll(els => els.filter(e => getComputedStyle(e).visibility !== 'hidden').length);

  async function play(level) {
    await click(`[data-level="${level}"]`);
    await page.waitForTimeout(200);
    check(await page.isVisible('#board'), level + ': board opens');
    box = await page.locator('#board').boundingBox();

    let s = await state();
    check(await page.locator('.piece').count() === s.puzzle.others.length + s.starts.length, level + ': all pieces drawn');
    check(await page.locator('.piece img').evaluateAll(imgs => imgs.every(i => i.complete && i.naturalWidth > 0)),
      level + ': all piece images load');

    // wrong move: a move (with any movable piece) that isn't a solution
    const isSolution = (from, to) => s.puzzle.solutions.some(m => m.from === from && m.to === to);
    let wrong;
    s.starts.forEach((from, i) => {
      const to = s.moves[i].find(t => !isSolution(from, t));
      if (!wrong && to !== undefined) wrong = { from, to };
    });
    if (wrong) {
      await drag(wrong.from, wrong.to);
      check(await page.locator('.sq.bad').count() === 1, level + ': wrong move is marked red');
      if (level.startsWith('hanging')) {
        check(await page.locator('.sq.guard').count() >= 1, level + ': protectors of a wrong capture are outlined');
        check(await visibleBlack() === s.puzzle.others.length - 1, level + ': a wrongly taken piece disappears');
      }
      await page.waitForTimeout(900);
      const after = await state();
      check(JSON.stringify(after.puzzle) === JSON.stringify(s.puzzle), level + ': same puzzle after a wrong move');
      check(after.stats.solved === 0, level + ': wrong move not counted');
      check(await visibleBlack() === s.puzzle.others.filter(p => !p.white).length, level + ': taken piece comes back after a wrong move');
    }

    // dropping on a square the piece can't reach (or its own piece; in What's hanging? any non-capture): ignored
    s = await state();
    const unreachable = [...Array(64).keys()].find(q => !s.starts.includes(q) && !s.moves[0].includes(q));
    await drag(s.starts[0], unreachable);
    await page.waitForTimeout(300);
    check(await page.locator('.sq.bad').count() === 0, level + ': unreachable drop is not a wrong move');

    // right move by dragging
    s = await state();
    await drag(s.puzzle.solutions[0].from, s.puzzle.solutions[0].to);
    check(await page.locator('.sq.good').count() === 1, level + ': solution square is marked green');
    if (level.startsWith('hanging')) check(await visibleBlack() === s.puzzle.others.length - 1, level + ': the taken piece disappears at once (drag)');
    if (level.startsWith('knight')) check(await page.locator('.sq.hit').count() >= 2, level + ': forked pieces are outlined');
    await page.waitForTimeout(1100);
    let after = await state();
    check(after.stats.solved === 1 && after.stats.streak === 1, level + ': fork counted as solved');
    check(JSON.stringify(after.puzzle) !== JSON.stringify(s.puzzle), level + ': new puzzle after solving');

    // right move by tapping the knight, then the square
    s = after;
    const k = centre(s.puzzle.solutions[0].from), g = centre(s.puzzle.solutions[0].to);
    await page.mouse.click(k.x, k.y);
    await page.mouse.click(g.x, g.y);
    if (level.startsWith('hanging')) {
      await page.waitForTimeout(400); // after the slide, before the next puzzle
      check(await visibleBlack() === s.puzzle.others.length - 1, level + ': the taken piece disappears after the slide (tap)');
    }
    await page.waitForTimeout(1100);
    after = await state();
    check(after.stats.solved === 2, level + ': tap-tap move works');

    await page.screenshot({ path: path.resolve(__dirname, '..', `screenshot-${level}.png`) });
    await click('#trainer-back');
    check(await page.isVisible('#screen-levels'), level + ': menu button goes back to the levels');
  }

  await play('knight-basic');
  await play('knight-simple');

  // Simple positions with two white knights: the other knight can move too, but its moves are wrong.
  await click('[data-level="knight-simple"]');
  await page.waitForTimeout(200);
  box = await page.locator('#board').boundingBox();
  let two = null;
  for (let t = 0; t < 60 && !two; t++) {
    const s = await state();
    if (s.starts.length === 2) two = s;
    else await page.evaluate(() => window.ForkTrainer.start('knight-simple'));
  }
  check(two, 'two-knight positions show up');
  if (two) {
    check(await page.locator('.piece.movable').count() === 2, 'both white knights can be picked up');
    const sol = two.puzzle.solutions[0];
    const i = two.starts.findIndex(k => k !== sol.from);
    const to = two.moves[i].find(t => !two.puzzle.solutions.some(m => m.from === two.starts[i] && m.to === t));
    if (to !== undefined) {
      await drag(two.starts[i], to);
      check(await page.locator('.sq.bad').count() === 1, 'moving the other knight is a wrong move');
      await page.waitForTimeout(900);
    }
    await drag(sol.from, sol.to);
    check(await page.locator('.sq.good').count() === 1, 'the forking knight solves a two-knight puzzle');
    await page.waitForTimeout(1100);
  }
  await click('#trainer-back');
  await click('[data-level="knight-basic"]');
  check((await page.evaluate(() => window.ForkTrainer.stats)).solved === 0, 'score resets when reopened');

  // ---- What's hanging? ----
  await page.goto('file://' + url + '#');
  await page.waitForTimeout(200);
  check(await page.locator('#other-list .choice').count() === 1, "What's hanging? is on the title screen");
  await click('[data-piece="hanging"]');
  check((await page.textContent('#levels-heading')) === "What's hanging?", "What's hanging? levels open");
  check(await page.locator('#level-list .ready').count() === 2, "What's hanging? basic and simple are ready");
  await play('hanging-basic');
  await play('hanging-simple');
  // the kings are on the board, and the black king can never be taken
  await click('[data-level="hanging-simple"]');
  await page.waitForTimeout(200);
  const hs = await state();
  check(hs.puzzle.movers.some(m => m.type === 'k') && hs.puzzle.others.some(p => p.type === 'k'), 'hanging-simple: both kings on the board');
  const bk = hs.puzzle.others.find(p => p.type === 'k').sq;
  check(hs.moves.every(list => !list.includes(bk)), 'hanging-simple: the black king is never a capture');
  await click('#trainer-back');

  await browser.close();
  console.log(errors.length ? errors.join('\n') : 'Smoke test passed');
  process.exit(errors.length ? 1 : 0);
})();
