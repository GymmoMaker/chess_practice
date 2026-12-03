// Builds the Knight · Simple puzzle bank (puzzles/knight-simple.js). Run in Node:
//   node tools/generate-knight-simple.js COUNT SEED [BACK_SHARE TWO_SHARE] > part.txt
// (the optional shares override the minimums below, e.g. to top up a bank with mostly backward forks)
// Each output line is "FEN|winning knight moves", e.g. "r4rk1/...|d5-e7" (two moves if two forks win).
//
// How a position is made:
// 1. Kings on realistic squares (usually castled), pawn shields in front of them.
// 2. Plant the fork: a fork square F and two black pieces a knight jump from it.
// 3. Fill in pawn structures and the remaining pieces in their own half of the board.
// 4. Keep it only if a long list of checks passes (see `check`), using tools/chess.js,
//    including "could this have come from a real game?" (tools/plausible.js).
// 5. Balance: at most KING_SHARE of the positions are king forks, at least BACK_SHARE are forks where
//    the knight jumps backwards (towards white's side), and at least TWO_SHARE have two white knights.
'use strict';

const C = require('./chess.js');
const Plausible = require('./plausible.js');
const KING_SHARE = 0.4;
const BACK_SHARE = 0.3;  // v0.9: the player noticed every fork was a forward knight move
const TWO_SHARE = 0.4;   // v0.9: real games often have two knights
const { at } = C;

function rng(seed) { // small seeded random number generator (mulberry32)
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function build(rand) {
  const pick = list => list[Math.floor(rand() * list.length)];
  const chance = p => rand() < p;
  const b = Array(64).fill(null);
  const rankFor = (white, idx) => (white ? idx : 7 - idx); // idx 0 = own back rank

  // ---- 1. kings ----
  const kingFiles = () => pick([6, 6, 6, 6, 7, 2, 1, 4, 4, 5]); // mostly castled kingside
  const wkf = kingFiles(), bkf = kingFiles();
  const wk = at(wkf, 0);
  const bk = at(bkf, chance(0.85) ? 7 : 6);
  b[wk] = 'K'; b[bk] = 'k';

  // ---- 2. plant the fork ----
  const back = chance(0.5);       // the forking knight jumps backwards (towards white's side)
  const twoKnights = chance(0.5); // white has a second knight
  const knightSquares = sq => C.KNIGHT.map(([df, dr]) => at(sq % 8 + df, (sq >> 3) + dr)).filter(s => s >= 0);
  const queens = chance(0.75);
  const rooks = chance(0.6) ? 2 : 1;
  const blackBig = ['r'].concat(rooks === 2 ? ['r'] : [], queens ? ['q'] : []);
  let F, targets;
  if (chance(0.3)) {
    // fork the king and a queen or rook
    F = pick(knightSquares(bk));
    const second = pick(blackBig);
    const spot = pick(knightSquares(F).filter(s => s !== bk && (s >> 3) >= 3));
    if (spot === undefined) return null;
    targets = [[spot, second]];
  } else {
    // fork two big pieces (rook, queen, or a bishop)
    F = at(Math.floor(rand() * 8), 2 + Math.floor(rand() * 5));
    const pool = blackBig.concat(['b']);
    const a = pick(pool);
    const rest = pool.slice(); rest.splice(rest.indexOf(a), 1);
    const c = pick(rest);
    const spots = knightSquares(F).filter(s => !b[s] && (s >> 3) >= 3);
    if (spots.length < 2) return null;
    const s1 = pick(spots), s2 = pick(spots.filter(s => s !== s1));
    targets = [[s1, a], [s2, c]];
  }
  if (b[F]) return null;
  for (const [s, p] of targets) { if (b[s]) return null; b[s] = p; }
  const used = { q: 0, r: 0, b: 0 };
  for (const [, p] of targets) used[p]++;

  // the white knight, one jump from the fork square: below it (forward fork) or above it (backward fork)
  const starts = knightSquares(F).filter(s => !b[s] && (back ? (s >> 3) > (F >> 3) && (s >> 3) <= 6 : (s >> 3) < (F >> 3)));
  if (!starts.length) return null;
  const knight = pick(starts);
  b[knight] = 'N';

  // The second white knight goes in before the pawns (white's 3rd-5th rank), so step 3 can avoid it too.
  if (twoKnights) {
    let s2 = -1;
    for (let tries = 0; tries < 30 && s2 < 0; tries++) {
      const s = at(Math.floor(rand() * 8), pick([2, 2, 3, 4]));
      if (!b[s] && s !== F && !knightSquares(s).some(t => b[t] && b[t] !== 'N')) s2 = s; // not touching any piece yet
    }
    if (s2 < 0) return null;
    b[s2] = 'N';
  }
  // squares a black pawn on `s` would attack
  const pawnHits = s => [s - 9, s - 7].filter(t => t >= 0 && Math.abs((t % 8) - (s % 8)) === 1);

  // ---- 3. pawns ----
  for (const white of [true, false]) {
    const kf = (white ? wk : bk) % 8;
    for (let f = 0; f < 8; f++) {
      const nearKing = Math.abs(f - kf) <= 1;
      if (!chance(nearKing ? 0.9 : 0.75)) continue;
      // shield pawns mostly at home; d/e pawns nearly always moved; the rest a mix (see plausible.js "game stage")
      const idx = nearKing ? (chance(0.75) ? 1 : 2)
        : f === 3 || f === 4 ? pick([1, 2, 3, 3, 3, 4])
        : pick([1, 1, 2, 2, 3, 3, 4]);
      const s = at(f, rankFor(white, idx));
      if (b[s] || s === F) continue;
      // no black pawn hitting a white knight: "save the knight" isn't the puzzle (fixes most rejections)
      if (!white && pawnHits(s).some(t => b[t] === 'N')) continue;
      // keep pawns on the same file in a sensible order (white below black)
      let blocked = false;
      for (let r = 0; r < 8; r++) {
        const p = b[at(f, r)];
        if (p === (white ? 'p' : 'P') && (white ? r <= rankFor(white, idx) : r >= rankFor(white, idx))) blocked = true;
      }
      if (!blocked) b[s] = white ? 'P' : 'p';
    }
  }

  // ---- 4. the remaining pieces, mostly in their own half ----
  const wBishops = pick([0, 1, 1, 2]);
  const bMinors = 1 + wBishops + (twoKnights ? 1 : 0); // same number of minor pieces as white
  const bBishops = Math.min(2, Math.max(used.b, pick([0, 1, 1, 2].filter(n => n <= bMinors))));
  const bKnights = Math.min(2, bMinors - bBishops);
  const want = {
    true: { q: queens ? 1 : 0, r: rooks, b: wBishops, n: 0 }, // a second knight was placed above
    false: { q: (queens ? 1 : 0) - used.q, r: rooks - used.r, b: bBishops - used.b, n: bKnights },
  };
  if (want.false.q < 0 || want.false.r < 0 || want.false.b < 0) return null;
  const zone = { r: [0, 0, 0, 1, 2], q: [0, 1, 1, 2, 3], b: [1, 1, 2, 2, 3, 4], n: [2, 2, 3, 4] };
  for (const white of [true, false]) {
    for (const t of ['r', 'q', 'b', 'n']) {
      for (let i = 0; i < want[white][t]; i++) {
        let placed = false;
        for (let tries = 0; tries < 30 && !placed; tries++) {
          const s = at(Math.floor(rand() * 8), rankFor(white, pick(zone[t])));
          if (b[s] || s === F) continue;
          b[s] = white ? t.toUpperCase() : t;
          // a black piece mustn't be able to win a white knight (see step 3); try another square
          if (!white && b.some((x, k) => x === 'N' && C.exchangeGain(b, k, false) > 0)) { b[s] = null; continue; }
          placed = true;
        }
        if (!placed) return null;
      }
    }
  }
  return { b, knight, F };
}

// Bishops of one side on opposite colours (a real game can't have two same-coloured bishops without promotion).
function bishopsOk(b) {
  for (const p of ['B', 'b']) {
    const cols = b.map((x, s) => (x === p ? ((s % 8) + (s >> 3)) % 2 : -1)).filter(c => c >= 0);
    if (cols.length === 2 && cols[0] === cols[1]) return false;
  }
  return true;
}

// Every check a puzzle must pass. Returns the winning knight moves [{from, to}], or null to reject.
// `knight` is the forking knight; white may have a second knight, which the player can move too.
function check(b, knight, F) {
  const DEPTH = 3;
  // legal and calm
  const wk = C.kingSquare(b, true), bk = C.kingSquare(b, false);
  if (Math.max(Math.abs(wk % 8 - bk % 8), Math.abs((wk >> 3) - (bk >> 3))) <= 1) return null;
  if (C.inCheck(b, true) || C.inCheck(b, false)) return null;
  if (!bishopsOk(b)) return null;
  // Black can't win the white knight at the start (attacked by a pawn, or not protected enough). Otherwise
  // "save the knight" becomes part of the puzzle; it should be about seeing the fork (v0.8).
  // Attacked but safely protected is fine.
  // (Applies to every white knight: the player may move either one.)
  for (let s = 0; s < 64; s++) if (b[s] === 'N' && C.exchangeGain(b, s, false) > 0) return null;
  if (Plausible.problems(b).length) return null; // could this have come from a real game?
  if (Math.abs(C.material(b)) > 100) return null; // roughly level material
  if (C.attacked(b, F, false)) return null; // the fork square is safe: no sacrifices, no tricks

  const moves = C.legalMoves(b, true, false);
  const forkMove = moves.find(m => m.from === knight && m.to === F);
  if (!forkMove || forkMove.captured) return null; // knight pinned, or the fork is also a capture

  // A real fork: from a safe square, the knight hits two real targets
  // (the king, or pieces worth at least a bishop; not knights, they could hit back).
  const isRealFork = m => {
    if (b[m.from] !== 'N' || m.captured || C.attacked(b, m.to, false)) return false;
    const after = C.makeMove(b, m);
    const hits = C.KNIGHT.map(([df, dr]) => at(m.to % 8 + df, (m.to >> 3) + dr))
      .filter(s => s >= 0 && after[s] && !C.isWhite(after[s]) && 'kqrb'.includes(after[s]));
    return hits.length >= 2;
  };
  if (!isRealFork(forkMove)) return null;

  // the fork wins at least the exchange, but isn't a mate (keep it about the fork)
  if (!C.winsAtLeast(b, forkMove, DEPTH, 200) || C.winsAtLeast(b, forkMove, DEPTH, 2000)) return null;

  // black has no threats of its own (if white did nothing, black couldn't win anything)
  const bT = 100 - C.material(b);
  if (C.search(b, false, 2, bT - 1, bT) >= bT) return null;

  // no other white move wins anything; other knight forks that win as well also count as correct
  const solutions = [{ from: knight, to: F }];
  for (const m of moves) {
    if (m === forkMove || !C.winsAtLeast(b, m, DEPTH, 100)) continue;
    const otherFork = isRealFork(m) && C.winsAtLeast(b, m, DEPTH, 200) && !C.winsAtLeast(b, m, DEPTH, 2000);
    if (!otherFork) return null;
    solutions.push({ from: m.from, to: m.to });
  }
  return solutions;
}

// Kinds of puzzle, for the balance quotas.
const isBack = (from, to) => (to >> 3) < (from >> 3);
const knightCount = b => b.filter(x => x === 'N').length;

// Does the fork from square F hit the black king?
function hitsKing(b, F) {
  return C.KNIGHT.some(([df, dr]) => { const s = at(F % 8 + df, (F >> 3) + dr); return s >= 0 && b[s] === 'k'; });
}

if (require.main === module) {
  const count = Number(process.argv[2] || 10);
  const rand = rng(Number(process.argv[3] || 1));
  const backShare = Number(process.argv[4] || BACK_SHARE), twoShare = Number(process.argv[5] || TWO_SHARE);
  let made = 0, tried = 0, kingForks = 0, forward = 0, oneKnight = 0;
  const seen = new Set();
  while (made < count) {
    tried++;
    const pos = build(rand);
    if (!pos) continue;
    const king = hitsKing(pos.b, pos.F);
    if (king && kingForks + 1 > KING_SHARE * count) continue; // enough king forks already
    const fwd = !isBack(pos.knight, pos.F), one = knightCount(pos.b) === 1;
    if (fwd && forward + 1 > (1 - backShare) * count) continue; // enough forward forks already
    if (one && oneKnight + 1 > (1 - twoShare) * count) continue; // enough one-knight positions already
    const sols = check(pos.b, pos.knight, pos.F);
    if (!sols) continue;
    const fen = C.toFen(pos.b);
    if (seen.has(fen)) continue;
    seen.add(fen);
    made++;
    if (king) kingForks++;
    if (fwd) forward++;
    if (one) oneKnight++;
    process.stdout.write(fen + '|' + sols.map(m => C.squareName(m.from) + '-' + C.squareName(m.to)).join(',') + '\n');
    if (made % 25 === 0) process.stderr.write(`${made} made, ${tried} tried\n`);
  }
}

module.exports = { build, check, rng, hitsKing, isBack, knightCount, KING_SHARE, BACK_SHARE, TWO_SHARE };
