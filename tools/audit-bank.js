// Audit the Knight · Simple bank (or any file of "FEN|from-to" lines): how many positions break each
// "real game" rule, and what the mix of puzzles looks like. Run in Node:
//   node tools/audit-bank.js                 (the bank in puzzles/knight-simple.js)
//   node tools/audit-bank.js part.txt        (a file of generator output)
//   node tools/audit-bank.js hanging [FILE]  (What's hanging? · Simple: puzzles/hanging-simple.js, or a file)
// Use it before showing or pushing a bank: a problem seen in one puzzle usually affects many.
'use strict';

const fs = require('fs');
const path = require('path');
const C = require('./chess.js');
const G = require('./generate-knight-simple.js');
const Plausible = require('./plausible.js');

function load(file, bank = 'knight-simple', name = 'KNIGHT_SIMPLE') {
  if (file) return fs.readFileSync(file, 'utf8').trim().split('\n');
  const win = {};
  new Function('window', fs.readFileSync(path.join(__dirname, '..', 'puzzles', bank + '.js'), 'utf8'))(win);
  return win[name];
}

const pct = (n, all) => `${n} (${Math.round((100 * n) / all)}%)`;

// What's hanging? · Simple: real-game rules, and the mix (which piece hangs, which piece takes, which way).
function auditHanging(entries) {
  const broken = {}, hang = {}, taker = {}, dir = {}, sols = {}, stage = {};
  let failing = 0, attackedWhite = 0, protectedAnswer = 0;
  for (const e of entries) {
    const [fen, s] = e.split('|');
    const b = C.fromFen(fen);
    const why = Plausible.problems(b);
    if (why.length) failing++;
    for (const w of new Set(why.map(x => x.replace(/\d+/g, '#')))) broken[w] = (broken[w] || 0) + 1;
    const moves = s.split(',').map(m => ({ from: C.squareIndex(m.slice(0, 2)), to: C.squareIndex(m.slice(3, 5)) }));
    const to = moves[0].to;
    if (C.attacked(b, to, false)) protectedAnswer++;
    if (b.some((x, q) => x && C.isWhite(x) && x !== 'K' && C.exchangeGain(b, q, false) > 0)) attackedWhite++;
    const add = (o, k) => (o[k] = (o[k] || 0) + 1);
    add(hang, b[to]);
    for (const m of moves) add(taker, b[m.from]);
    const dr = (to >> 3) - (moves[0].from >> 3);
    add(dir, dr > 0 ? 'forward' : dr < 0 ? 'backward' : 'sideways');
    add(sols, moves.length + ' piece(s) can take');
    const pieces = b.filter(x => x && 'QRBNqrbn'.includes(x)).length;
    add(stage, pieces >= 11 ? 'many pieces (11-14)' : pieces >= 7 ? 'middle (7-10)' : 'few pieces (2-6)');
  }
  const n = entries.length;
  const list = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, n)}`).join(', ');
  console.log(`${n} positions`);
  console.log(`fail a "real game" rule: ${pct(failing, n)}`);
  for (const [w, k] of Object.entries(broken).sort((a, b) => b[1] - a[1])) console.log(`  ${k}  ${w}`);
  console.log(`answer is protected after all: ${pct(protectedAnswer, n)}`);
  console.log(`a white piece black can win at the start: ${pct(attackedWhite, n)}`);
  console.log('hanging piece:', list(hang));
  console.log('taken by:', list(taker));
  console.log('direction of the capture:', list(dir));
  console.log('answers:', list(sols));
  console.log('pieces on the board:', list(stage));
}

if (process.argv[2] === 'hanging') {
  auditHanging(load(process.argv[3], 'hanging-simple', 'HANGING_SIMPLE'));
  process.exit(0);
}

const entries = load(process.argv[2]);
const broken = {};
let failing = 0, king = 0, back = 0, two = 0, threatened = 0;
const pairs = {};
for (const e of entries) {
  const [fen, sols] = e.split('|');
  const b = C.fromFen(fen);
  const first = sols.split(',')[0];
  const from = C.squareIndex(first.slice(0, 2)), to = C.squareIndex(first.slice(3, 5));
  const why = Plausible.problems(b);
  if (why.length) failing++;
  for (const w of new Set(why.map(x => x.replace(/\d+/g, '#')))) broken[w] = (broken[w] || 0) + 1;
  if (G.hitsKing(b, to)) king++;
  if (G.isBack(from, to)) back++;
  if (G.knightCount(b) === 2) two++;
  if (b.some((x, s) => x === 'N' && C.exchangeGain(b, s, false) > 0)) threatened++;
  const hit = C.KNIGHT.map(([df, dr]) => C.at(to % 8 + df, (to >> 3) + dr))
    .filter(s => s >= 0 && b[s] && 'kqrb'.includes(b[s])).map(s => b[s]).sort().join('');
  pairs[hit] = (pairs[hit] || 0) + 1;
}
console.log(`${entries.length} positions`);
console.log(`fail a "real game" rule: ${pct(failing, entries.length)}`);
for (const [w, n] of Object.entries(broken).sort((a, b) => b[1] - a[1])) console.log(`  ${n}  ${w}`);
console.log(`a white knight black can win at the start: ${pct(threatened, entries.length)}`);
console.log(`king forks: ${pct(king, entries.length)} (max ${G.KING_SHARE * 100}%)`);
console.log(`backward forks: ${pct(back, entries.length)} (min ${G.BACK_SHARE * 100}%)`);
console.log(`two white knights: ${pct(two, entries.length)} (min ${G.TWO_SHARE * 100}%)`);
console.log('pieces forked:', Object.entries(pairs).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${n}`).join(', '));
