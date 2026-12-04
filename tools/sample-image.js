// Draw a few random positions from the Knight · Simple bank (or a generator output file) as one PNG,
// to show the player before pushing. Unmirrored, with the answer under each board. Needs Playwright.
//   node tools/sample-image.js OUT.png [COUNT=12] [SEED=1] [FILE]
// FILE = hanging-basic draws freshly made "What's hanging?" · Basic puzzles instead;
// FILE = hanging-simple draws the What's hanging? · Simple bank (a FILE path with "hanging" in its name too).
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { chromium } = require('playwright');

const [out = 'sample.png', count = 12, seed = 1, file] = process.argv.slice(2);
const repo = path.join(__dirname, '..');

const C = require('./chess.js');
const H = require('../hanging.js');

// "What's hanging?" puzzles as "FEN|answers" lines, so they're drawn like the bank. Answers read e.g. "Nc3xb5".
function hangingLines(n) {
  const out = [];
  let prev = null, s = Number(seed);
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    prev = H.generatePuzzle(prev, rand);
    const b = Array(64).fill(null);
    for (const p of prev.pieces) b[p.sq] = p.white ? p.type.toUpperCase() : p.type;
    const answers = prev.solutions.map(m => b[m.from].replace('P', '') + C.squareName(m.from) + 'x' + C.squareName(m.to));
    const traps = H.analyse(prev.pieces).traps.map(t => b[t.from].replace('P', '') + 'x' + C.squareName(t.to));
    out.push(C.toFen(b) + '|' + answers.join(' or ') + '|' + traps.join(', '));
  }
  return out;
}

const hangingBank = file && file !== 'hanging-basic' && file.includes('hanging');

function load() {
  if (file === 'hanging-basic') return hangingLines(Number(count));
  if (file === 'hanging-simple') {
    const win = {};
    new Function('window', fs.readFileSync(path.join(repo, 'puzzles', 'hanging-simple.js'), 'utf8'))(win);
    return win.HANGING_SIMPLE;
  }
  if (file) return fs.readFileSync(file, 'utf8').trim().split('\n');
  const win = {};
  new Function('window', fs.readFileSync(path.join(repo, 'puzzles', 'knight-simple.js'), 'utf8'))(win);
  return win.KNIGHT_SIMPLE;
}

const lines = load();
let x = Number(seed);
const rnd = () => (x = (x * 9301 + 49297) % 233280) / 233280;
const picks = new Set();
while (picks.size < Math.min(Number(count), lines.length)) picks.add(Math.floor(rnd() * lines.length));

const img = p => 'file://' + path.join(repo, 'pieces', (p === p.toUpperCase() ? 'w' : 'b') + p.toUpperCase() + '.svg');
const cell = (r, f, p) =>
  `<div style="width:32px;height:32px;background:${(r + f) % 2 === 0 ? '#ebecd0' : '#739552'}">` +
  (p ? `<img src="${img(p)}" style="width:32px;height:32px">` : '') + '</div>';

let html = '<html><body style="margin:0;background:#fff;font-family:sans-serif">' +
  '<div style="display:grid;grid-template-columns:repeat(4,264px);gap:14px;padding:14px">';
for (const i of picks) {
  const [fen, sols] = lines[i].split('|');
  let cells = '';
  fen.split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) for (let k = 0; k < Number(ch); k++) cells += cell(r, f++, null);
      else cells += cell(r, f++, ch);
    }
  });
  let caption;
  if (file === 'hanging-basic') {
    caption = `#${i + 1} · answer: ${sols} · trap: ${lines[i].split('|')[2]}`;
  } else if (hangingBank) {
    const b = C.fromFen(fen);
    caption = `#${i + 1} · answer: ` + sols.split(',').map(m => b[C.squareIndex(m.slice(0, 2))].replace('P', '') + m.slice(0, 2) + 'x' + m.slice(3, 5)).join(' or ');
  } else {
    const back = Number(sols[4]) < Number(sols[1]) ? ' (backward)' : '';
    const two = (fen.match(/N/g) || []).length === 2 ? ' · 2 knights' : '';
    caption = `#${i + 1} · answer: N${sols.replace(/,/g, ' or N')}${back}${two}`;
  }
  html += `<div><div style="display:grid;grid-template-columns:repeat(8,32px);border:4px solid #333;width:256px">${cells}</div>` +
    `<div style="font-size:12px;margin-top:4px">${caption}</div></div>`;
}
html += '</div></body></html>';

(async () => {
  const tmp = path.join(os.tmpdir(), 'fork-trainer-sample.html');
  fs.writeFileSync(tmp, html);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1140, height: 900 } });
  await page.goto('file://' + tmp);
  await page.waitForTimeout(500);
  await page.screenshot({ path: out, fullPage: true });
  await browser.close();
  console.log('wrote ' + out);
})();
