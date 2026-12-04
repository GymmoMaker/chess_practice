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

console.log('Basic pairs seen:', Object.entries(pairCount).map(([k, v]) => `${k} ${v}`).join(', '));

// --- Knight · Simple puzzle bank ---
const C = require('../tools/chess.js');
const G = require('../tools/generate-knight-simple.js');
const Plausible = require('../tools/plausible.js');
const mirror = b => b.map((_, s) => b[(s >> 3) * 8 + 7 - (s % 8)]);
const fs = require('fs');
const win = {};
new Function('window', fs.readFileSync(require.resolve('../puzzles/knight-simple.js'), 'utf8'))(win);
const bank = win.KNIGHT_SIMPLE;
// "d3-e5,c4-e5" -> [{ from, to }]
const solutionsOf = entry => entry.split('|')[1].split(',').map(m => ({ from: C.squareIndex(m.slice(0, 2)), to: C.squareIndex(m.slice(3, 5)) }));
check(bank.length >= 300, 'Simple bank has at least 300 positions');
check(new Set(bank.map(e => e.split('|')[0])).size === bank.length, 'no duplicate Simple positions');
for (const entry of bank) {
  const [fen] = entry.split('|');
  const b = C.fromFen(fen);
  const count = p => b.filter(x => x === p).length;
  check(count('K') === 1 && count('k') === 1, 'one king each: ' + entry);
  check(count('N') === 1 || count('N') === 2, 'one or two white knights: ' + entry);
  check(![...b.slice(0, 8), ...b.slice(56)].some(x => x === 'P' || x === 'p'), 'no pawns on the first or last rank: ' + entry);
  check(!C.inCheck(b, true) && !C.inCheck(b, false), 'nobody in check: ' + entry);
  const why = Plausible.problems(b);
  check(!why.length, 'could come from a real game (' + why.join('; ') + '): ' + entry);
  check(!Plausible.problems(mirror(b)).length, 'mirrored version could come from a real game: ' + entry);
  b.forEach((x, sq) => {
    if (x === 'N') check(C.exchangeGain(b, sq, false) === 0, 'black cannot win a white knight at the start: ' + entry);
  });
  const moves = C.legalMoves(b, true, false);
  for (const { from, to } of solutionsOf(entry)) {
    check(b[from] === 'N' && moves.some(m => m.from === from && m.to === to && !m.captured), 'solution is a legal quiet knight move: ' + entry);
    check(!C.attacked(b, to, false), 'fork square is safe: ' + entry);
  }
}
// Not too many king forks (the player asked for more variety).
const kingForks = bank.filter(e => G.hitsKing(C.fromFen(e.split('|')[0]), solutionsOf(e)[0].to)).length;
check(kingForks <= Math.ceil(G.KING_SHARE * bank.length) + 2, `at most ${G.KING_SHARE * 100}% king forks (${kingForks} of ${bank.length})`);
// Backward forks and two-knight positions (v0.9: every fork used to be a forward move with a lone knight).
const backForks = bank.filter(e => G.isBack(solutionsOf(e)[0].from, solutionsOf(e)[0].to)).length;
check(backForks >= Math.floor(G.BACK_SHARE * bank.length) - 2, `at least ${G.BACK_SHARE * 100}% backward forks (${backForks} of ${bank.length})`);
const twoKnights = bank.filter(e => G.knightCount(C.fromFen(e.split('|')[0])) === 2).length;
check(twoKnights >= Math.floor(G.TWO_SHARE * bank.length) - 2, `at least ${G.TWO_SHARE * 100}% two-knight positions (${twoKnights} of ${bank.length})`);

// The rules of thumb themselves, on hand-made positions.
const problems = fen => Plausible.problems(C.fromFen(fen));
check(problems('rnbqk1nr/pppppppp/8/8/1b6/8/PPPPPPPP/RNBQKBNR').length === 1, 'bishop on b4 with e7 and g7 at home is impossible');
check(problems('rnbqkbnr/pppppppp/8/8/8/2P5/PPP1PPPP/RNBQKBNR').length === 1, 'doubled pawns need a capture');
check(problems('rnbqkbnr/ppppppp1/8/8/8/2P5/PPP1PPPP/RNBQKBNR').length === 0, 'doubled pawns are fine after a capture');
check(problems('rnbqkbnr/pppppppp/8/8/4R3/8/PPPPPPPP/1NBQKBNR').length === 1, 'rook out while all pawns are home is impossible');
check(problems('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ2KR').length === 1, 'castled king with the h1 rook still in the corner');
check(problems('r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1').length === 0, 'a normal opening position passes');
// The player's v0.7 example: knight on d3 hit by the c4 pawn (protected by the queen, but still lost).
const ex = C.fromFen('6k1/1p1qp1pp/b1r2p2/P4n1B/2p1P3/3N3Q/1P4PP/5RK1');
check(C.exchangeGain(ex, ex.indexOf('N'), false) > 0, 'knight attacked by a pawn counts as threatened');
const safe = C.fromFen('6k1/5ppp/8/5b2/8/3N4/4Q3/6K1'); // bishop hits the knight, queen protects it: just a trade
check(C.exchangeGain(safe, safe.indexOf('N'), false) === 0, 'protected knight attacked by a bishop is fine');
// Many pieces traded but black's pawns barely touched (player's example from v0.6, puzzle #23).
check(problems('6k1/bppp2pp/4pp2/P7/3r4/2N2P2/1P2P1PP/1R5K').some(p => p.startsWith('black')), 'traded-off pieces with untouched pawns is rejected');
check(problems('6k1/5ppp/p1p1p3/3p4/3P4/P1P1P3/5PPP/6K1').length === 0, 'an ordinary endgame pawn structure passes');

// The full check (search for every white move) is slow, so redo it for a random sample.
const SAMPLE = 30;
for (let i = 0; i < SAMPLE; i++) {
  const entry = bank[Math.floor(Math.random() * bank.length)];
  const [fen, sols] = entry.split('|');
  const b = C.fromFen(fen);
  const first = solutionsOf(entry)[0];
  const again = G.check(b, first.from, first.to);
  const names = again && again.map(m => C.squareName(m.from) + '-' + C.squareName(m.to)).sort().join();
  check(names === sols.split(',').sort().join(), 'full recheck agrees: ' + entry);
}

// --- What's hanging? · Basic ---
const H = require('../hanging.js');
const pcs = (...list) => list.map(x => ({ white: x[0] === 'w', type: x[1], sq: sq(x.slice(2)) }));
// Knight a3 takes the loose pawn on c4; the rook on d5 is protected by the e6 pawn, so Qxd5 would lose the queen.
const handMade = H.analyse(pcs('wna3', 'wqh1', 'bpc4', 'brd5', 'bpe6'));
check(handMade && handMade.solutions.length === 1 && handMade.solutions[0].to === sq('c4'), 'loose pawn is the answer');
// Same, but with a black bishop on b5 instead: the rook guards it along the 5th rank, so nothing is free.
check(H.analyse(pcs('wna3', 'wqh1', 'bbb5', 'brd5', 'bpe6')) === null, 'bishop protected along the rank is not hanging');
check(handMade && handMade.traps.some(t => t.to === sq('d5')), 'queen takes protected rook is a trap');
// A rook protects along a line, but not through another piece.
check(H.attackers(pcs('brd8', 'bpd6', 'bnd4'), sq('d4'), false).length === 0, 'rook does not protect through a pawn');
check(H.attackers(pcs('brd8', 'bnd4'), sq('d4'), false).length === 1, 'rook protects along an open file');
// Black pawns protect diagonally downwards, white pawns attack diagonally upwards.
check(H.attackers(pcs('bpe5', 'bnd4'), sq('d4'), false).length === 1, 'black pawn e5 protects d4');
check(H.attackers(pcs('bpe3', 'bnd4'), sq('d4'), false).length === 0, 'black pawn e3 does not protect d4');
check(H.attacks({ white: true, type: 'p', sq: sq('e4') }, []).sort().join() === [sq('d5'), sq('f5')].sort().join(), 'white pawn e4 attacks d5 and f5');
// Black threatening a white piece: not a clean puzzle.
check(H.analyse(pcs('wna3', 'wqh1', 'bpc4', 'brd5', 'bpe6', 'bpb4')) === null, 'black pawn hitting the knight is rejected');

const HN = 3000;
const hangMix = {}, takerMix = {};
let prevHang = null;
for (let i = 0; i < HN; i++) {
  const p = H.generatePuzzle(prevHang);
  const name = p.pieces.map(x => (x.white ? 'w' : 'b') + x.type + F.squareName(x.sq)).join(' ');
  const pieces = p.pieces;
  const on = s => pieces.find(x => x.sq === s);
  check(new Set(pieces.map(x => x.sq)).size === pieces.length, 'hanging: pieces on different squares: ' + name);
  check(!pieces.some(x => x.type === 'k'), 'hanging: no kings in Basic: ' + name);
  check(pieces.filter(x => x.white).length >= 2 && pieces.filter(x => !x.white).length >= 3, 'hanging: enough pieces: ' + name);
  check(pieces.every(x => x.type !== 'p' || (x.white ? x.sq >= 8 && x.sq < 48 : x.sq >= 16 && x.sq < 56)), 'hanging: pawns on sensible ranks: ' + name);
  check(H.captures(pieces, false).length === 0, 'hanging: black attacks nothing white: ' + name);
  for (const white of [true, false]) {
    const side = pieces.filter(x => x.white === white);
    const n = t => side.filter(x => x.type === t).length;
    check(n('q') <= 1 && n('r') <= 2 && n('n') <= 2 && n('b') <= 2, 'hanging: no more pieces than at the start: ' + name);
    const bc = side.filter(x => x.type === 'b').map(x => ((x.sq % 8) + (x.sq >> 3)) % 2);
    check(bc.length < 2 || bc[0] !== bc[1], 'hanging: bishops on different colours: ' + name);
  }
  check(new Set(p.solutions.map(m => m.to)).size === 1, 'hanging: exactly one free piece: ' + name);
  for (const m of p.solutions) {
    check(on(m.from).white && !on(m.to).white, 'hanging: solution is white taking black: ' + name);
    check(H.attackers(pieces, m.to, false).length === 0, 'hanging: the answer is unprotected: ' + name);
  }
  // every capture that isn't an answer must lose material: a more valuable piece takes a protected one
  const caps = H.captures(pieces, true);
  const traps = caps.filter(c => !p.solutions.some(m => m.from === c.from && m.to === c.to));
  check(traps.length >= 1, 'hanging: at least one trap: ' + name);
  for (const t of traps) {
    check(H.attackers(pieces, t.to, false).length > 0 && H.VALUE[t.piece.type] > H.VALUE[t.target.type], 'hanging: trap loses material: ' + name);
  }
  check(JSON.stringify(p) !== JSON.stringify(prevHang), 'hanging: not repeated: ' + name);
  hangMix[on(p.solutions[0].to).type] = (hangMix[on(p.solutions[0].to).type] || 0) + 1;
  takerMix[on(p.solutions[0].from).type] = (takerMix[on(p.solutions[0].from).type] || 0) + 1;
  prevHang = p;
}
const mixText = m => Object.entries(m).sort().map(([k, v]) => `${k} ${v}`).join(', ');
console.log(`Hanging: free piece ${mixText(hangMix)}; taken by ${mixText(takerMix)}`);
// No single kind of free piece or taker dominates (the player shouldn't be able to guess).
check(Math.max(...Object.values(hangMix)) < HN * 0.4, 'hanging: no free-piece type above 40%');
check(Math.max(...Object.values(takerMix)) < HN * 0.4, 'hanging: no taker type above 40%');

// --- What's hanging? · Simple (the bank) ---
// Kings in hanging.js: they attack the squares around them, and a capture may not leave white's king attacked.
check(H.attackers(pcs('bkg8', 'bnf7'), sq('f7'), false).length === 1, 'black king protects f7');
// Bishop f2 is pinned to the king on g1 by the queen on c5: taking on g3 leaves the line, taking on e3 stays on it.
check(H.leavesKingAttacked(pcs('wkg1', 'wbf2', 'bqc5', 'bpg3'), sq('f2'), sq('g3')), 'pinned bishop may not leave the pin line');
check(!H.leavesKingAttacked(pcs('wkg1', 'wbf2', 'bqc5', 'bpe3'), sq('f2'), sq('e3')), 'pinned bishop may take along the pin line');
check(!H.leavesKingAttacked(pcs('wnc3', 'bbb5'), sq('c3'), sq('b5')), 'no king (Basic): never "in check"');

const GH = require('../tools/generate-hanging-simple.js');
const hwin = {};
new Function('window', fs.readFileSync(require.resolve('../puzzles/hanging-simple.js'), 'utf8'))(hwin);
const hbank = hwin.HANGING_SIMPLE;
check(hbank.length >= 300, 'Hanging Simple bank has at least 300 positions');
check(new Set(hbank.map(e => e.split('|')[0])).size === hbank.length, 'no duplicate Hanging Simple positions');
const hMix = {}, hTaker = {};
let notForward = 0;
for (const entry of hbank) {
  const [fen] = entry.split('|');
  const b = C.fromFen(fen);
  const count = p => b.filter(x => x === p).length;
  check(count('K') === 1 && count('k') === 1, 'hanging simple: one king each: ' + entry);
  check(![...b.slice(0, 8), ...b.slice(56)].some(x => x === 'P' || x === 'p'), 'hanging simple: no pawns on the first or last rank: ' + entry);
  check(!C.inCheck(b, true) && !C.inCheck(b, false), 'hanging simple: nobody in check: ' + entry);
  const why = Plausible.problems(b);
  check(!why.length, 'hanging simple: could come from a real game (' + why.join('; ') + '): ' + entry);
  check(!Plausible.problems(mirror(b)).length, 'hanging simple: mirrored version could come from a real game: ' + entry);
  b.forEach((x, q) => {
    if (x && C.isWhite(x) && x !== 'K') check(C.exchangeGain(b, q, false) === 0, 'hanging simple: black cannot win a white piece at the start: ' + entry);
  });
  const sols = solutionsOf(entry);
  const moves = C.legalMoves(b, true, false);
  check(new Set(sols.map(m => m.to)).size === 1, 'hanging simple: one free piece: ' + entry);
  for (const { from, to } of sols) {
    check(moves.some(m => m.from === from && m.to === to && m.captured), 'hanging simple: answer is a legal capture: ' + entry);
    check(!C.attacked(b, to, false), 'hanging simple: the answer is unprotected: ' + entry);
  }
  // every capture of the free piece is an answer; every other capture takes a protected piece
  for (const m of moves.filter(m => m.captured)) {
    const answer = sols.some(x => x.from === m.from && x.to === m.to);
    if (m.to === sols[0].to) check(answer, 'hanging simple: every capture of the free piece counts: ' + entry);
    else check(C.attacked(b, m.to, false), 'hanging simple: other captures take protected pieces: ' + entry);
  }
  // the page's own move rules agree with the engine about which captures are legal
  const pieces = [];
  b.forEach((x, q) => { if (x) pieces.push({ sq: q, type: x.toLowerCase(), white: C.isWhite(x) }); });
  const pageCaps = pieces.filter(p => p.white).flatMap(p => H.attacks(p, pieces)
    .filter(t => pieces.some(o => !o.white && o.type !== 'k' && o.sq === t) && !H.leavesKingAttacked(pieces, p.sq, t))
    .map(t => p.sq + '-' + t)).sort().join();
  check(pageCaps === moves.filter(m => m.captured).map(m => m.from + '-' + m.to).sort().join(), 'hanging simple: page and engine agree on captures: ' + entry);
  if (!GH.isForward(sols[0])) notForward++;
  hMix[b[sols[0].to]] = (hMix[b[sols[0].to]] || 0) + 1;
  for (const m of sols) hTaker[b[m.from]] = (hTaker[b[m.from]] || 0) + 1;
}
console.log(`Hanging Simple: free piece ${mixText(hMix)}; taken by ${mixText(hTaker)}; ${notForward} backward/sideways`);
check(notForward >= Math.floor(GH.BACK_SHARE * hbank.length) - 2, `hanging simple: at least ${GH.BACK_SHARE * 100}% backward or sideways captures (${notForward} of ${hbank.length})`);
check(Math.max(...Object.values(hMix)) < hbank.length * 0.4, 'hanging simple: no free-piece type above 40%');
const HSAMPLE = 20;
for (let i = 0; i < HSAMPLE; i++) {
  const entry = hbank[Math.floor(Math.random() * hbank.length)];
  const again = GH.check(C.fromFen(entry.split('|')[0]), solutionsOf(entry)[0].to);
  const names = again && again.map(m => C.squareName(m.from) + '-' + C.squareName(m.to)).sort().join();
  check(names === entry.split('|')[1].split(',').sort().join(), 'hanging simple: full recheck agrees: ' + entry);
}

console.log(errors.length ? errors.join('\n') : `Logic test passed (${N} Basic puzzles, ${bank.length} Simple positions, ${SAMPLE} fully rechecked, ${HN} Hanging puzzles, ${hbank.length} Hanging Simple positions)`);
process.exit(errors.length ? 1 : 0);
