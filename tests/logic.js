// Checks the fork logic on hand-made positions and on many random puzzles. Run: node tests/logic.js
const F = require('../fork.js');
const errors = [];
const check = (ok, what) => { if (!ok && errors.length < 20) errors.push('FAILED: ' + what); };
const sq = name => (name.charCodeAt(0) - 97) + (Number(name[1]) - 1) * 8;
const P = (knight, ...targets) => ({
  knight: sq(knight),
  targets: targets.map(t => ({ type: t[0], sq: sq(t.slice(1)) })),
});

// --- basics ---
check(F.knightTargets(sq('a1')).length === 2, 'corner a1 has 2 knight moves');
check(F.knightTargets(sq('d4')).length === 8, 'centre d4 has 8 knight moves');
check(F.knightAttacks(sq('b1'), sq('c3')), 'b1 attacks c3');

// --- hand-made positions: what does the fork win after black's best defence? ---
// Nc7+ forks king e8 and rook a8: the king steps away, the knight takes the rook.
check(F.forkGain(P('b5', 'ke8', 'ra8'), sq('c7')) === 5, 'king + rook fork wins the rook');
// Nc6 hits rook d8 and bishop d4, but the rook guards the bishop: NxB RxN is only a trade.
check(F.forkGain(P('b4', 'rd8', 'bd4'), sq('c6')) === 0, 'bishop defended by rook is not a win');
check(F.forkGain(P('b4', 'qd8', 'bd4'), sq('c6')) === 0, 'bishop defended by queen is not a win');
// Nf5+ hits king e7 and bishop d6, but the king steps to d7 and guards the bishop.
check(F.forkGain(P('h4', 'ke7', 'bd6'), sq('f5')) === 0, 'bishop defended by king is not a win');
// Queen and rook guarding each other: still wins material (at least the exchange).
check(F.forkGain(P('b4', 'rd8', 'qd4'), sq('c6')) >= 1, 'queen + rook fork still wins material');
// Nb5+ hits king c7 and pawn d4: the king can't reach the pawn, so the pawn falls.
check(F.forkGain(P('a3', 'kc7', 'pd4'), sq('b5')) === 1, 'king + loose pawn wins a pawn');

// --- many random puzzles ---
let previous = null;
const N = 5000;
const pairCount = {};
for (let i = 0; i < N; i++) {
  const p = F.generatePuzzle(previous);
  const [a, b] = p.targets;
  const name = `N${F.squareName(p.knight)}, ${a.type}${F.squareName(a.sq)}, ${b.type}${F.squareName(b.sq)}`;
  const pair = [a.type, b.type].sort().join('');
  pairCount[pair] = (pairCount[pair] || 0) + 1;
  check(new Set([p.knight, a.sq, b.sq]).size === 3, 'pieces on different squares: ' + name);
  const sols = F.solutions(p);
  check(sols.length >= 1, 'has a forking move: ' + name);
  check(sols.every(s => F.forkGain(p, s) >= F.MIN_GAIN), 'every fork wins material: ' + name);
  check(!F.knightAttacks(p.knight, a.sq) && !F.knightAttacks(p.knight, b.sq), 'nothing attacked at start: ' + name);
  check(!['kk', 'qq', 'pp', 'bb', 'bq', 'pq'].includes(pair) && ![a.type, b.type].includes('n'), 'allowed pair: ' + name);
  check(p.targets.every(t => t.type !== 'p' || (t.sq >= 16 && t.sq < 56)), 'pawns on ranks 3-7: ' + name);
  check(JSON.stringify(p) !== JSON.stringify(previous), 'not repeated: ' + name);
  previous = p;
}

console.log(errors.length ? errors.join('\n') : `Logic test passed (${N} puzzles)`);
console.log('Pairs seen:', Object.entries(pairCount).map(([k, v]) => `${k} ${v}`).join(', '));
process.exit(errors.length ? 1 : 0);
