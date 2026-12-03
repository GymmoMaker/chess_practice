// Audit the Knight · Simple bank (or any file of "FEN|from-to" lines): how many positions break each
// "real game" rule, and what the mix of puzzles looks like. Run in Node:
//   node tools/audit-bank.js                 (the bank in puzzles/knight-simple.js)
//   node tools/audit-bank.js part.txt        (a file of generator output)
// Use it before showing or pushing a bank: a problem seen in one puzzle usually affects many.
'use strict';

const fs = require('fs');
const path = require('path');
const C = require('./chess.js');
const G = require('./generate-knight-simple.js');
const Plausible = require('./plausible.js');

function load(file) {
  if (file) return fs.readFileSync(file, 'utf8').trim().split('\n');
  const win = {};
  new Function('window', fs.readFileSync(path.join(__dirname, '..', 'puzzles', 'knight-simple.js'), 'utf8'))(win);
  return win.KNIGHT_SIMPLE;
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
const pct = n => `${n} (${Math.round((100 * n) / entries.length)}%)`;
console.log(`${entries.length} positions`);
console.log(`fail a "real game" rule: ${pct(failing)}`);
for (const [w, n] of Object.entries(broken).sort((a, b) => b[1] - a[1])) console.log(`  ${n}  ${w}`);
console.log(`a white knight black can win at the start: ${pct(threatened)}`);
console.log(`king forks: ${pct(king)} (max ${G.KING_SHARE * 100}%)`);
console.log(`backward forks: ${pct(back)} (min ${G.BACK_SHARE * 100}%)`);
console.log(`two white knights: ${pct(two)} (min ${G.TWO_SHARE * 100}%)`);
console.log('pieces forked:', Object.entries(pairs).sort((a, b) => b[1] - a[1]).map(([p, n]) => `${p} ${n}`).join(', '));
