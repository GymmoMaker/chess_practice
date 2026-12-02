// Checks the puzzle generator on many random puzzles. Run: node tests/logic.js
const F = require('../fork.js');
const errors = [];
const check = (ok, what) => { if (!ok && errors.length < 20) errors.push('FAILED: ' + what); };

check(F.knightTargets(0).length === 2, 'corner a1 has 2 knight moves');
check(F.knightTargets(27).length === 8, 'centre d4 has 8 knight moves');
check(F.knightAttacks(1, 18), 'b1 attacks c3');
check(!F.knightAttacks(0, 9), 'a1 does not attack b2');

let previous = null;
const N = 20000;
for (let i = 0; i < N; i++) {
  const p = F.generatePuzzle(previous);
  const [a, b] = p.targets;
  const name = `knight ${F.squareName(p.knight)}, ${a.type}${F.squareName(a.sq)}, ${b.type}${F.squareName(b.sq)}`;
  check(new Set([p.knight, a.sq, b.sq]).size === 3, 'pieces on different squares: ' + name);
  check(F.solutions(p).length >= 1, 'has a forking move: ' + name);
  check(!F.knightAttacks(p.knight, a.sq) && !F.knightAttacks(p.knight, b.sq), 'nothing attacked at start: ' + name);
  check(p.targets.every(t => F.TARGET_TYPES.includes(t.type)), 'only K/Q/R/B targets: ' + name);
  check(!(a.type === 'k' && b.type === 'k'), 'at most one king: ' + name);
  check(JSON.stringify(p) !== JSON.stringify(previous), 'not repeated: ' + name);
  previous = p;
}

console.log(errors.length ? errors.join('\n') : `Logic test passed (${N} puzzles)`);
process.exit(errors.length ? 1 : 0);
