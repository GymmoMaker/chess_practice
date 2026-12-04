// Builds the What's hanging? · Simple puzzle bank (puzzles/hanging-simple.js). Run in Node:
//   node tools/generate-hanging-simple.js COUNT SEED [BACK_SHARE] > part.txt
// Each output line is "FEN|winning captures", e.g. "r4rk1/...|f3-e5" (several if more than one piece can take).
//
// How a position is made (the lessons in CLAUDE.md "Making positions look real" apply):
// 1. Pick the mix first: which black piece will be hanging and which white piece takes it (HANG_MIX, TAKER_MIX),
//    so no kind of answer dominates.
// 2. Kings on realistic squares (usually castled), pawn structures as in Knight · Simple (shields mostly home,
//    d/e pawns nearly always moved).
// 3. Plant the motif: the hanging black piece, a white piece that attacks it, and a trap (a black piece protected
//    by black, attacked by a more valuable white piece, so taking it loses material).
// 4. The remaining pieces, mostly in their own half, so both sides have the same pieces. A black piece that
//    would protect the hanging piece is moved elsewhere.
// 5. Keep it only if every check in `check` passes (tools/chess.js engine + tools/plausible.js).
'use strict';

const C = require('./chess.js');
const Plausible = require('./plausible.js');
const { rng } = require('./generate-knight-simple.js');
const { at } = C;

// Which black piece is hanging, and which white piece takes it. A hanging queen stays rare: it nearly always
// attacks something itself, and an undefended queen is the exception in real games too.
const HANG_MIX = ['p', 'p', 'p', 'n', 'n', 'n', 'b', 'b', 'b', 'r', 'r', 'q'];
const TAKER_MIX = ['p', 'p', 'n', 'n', 'n', 'b', 'b', 'b', 'r', 'r', 'q', 'q'];
const DEPTH = 3;
// At least this share of captures go backwards or sideways (towards white's side, or along a rank). Without it
// 85% went forward: free pieces always sat in black's half, so you'd learn to only look forward. In real games
// pieces invade (a knight on d3, a rook on the 2nd rank) and those are the ones that get missed.
const BACK_SHARE = 0.3;

const lineSquares = (sq, dirs) => {
  const out = [];
  for (const [df, dr] of dirs) out.push(...[1, 2, 3, 4, 5, 6, 7].map(k => at(sq % 8 + df * k, (sq >> 3) + dr * k)));
  return out.filter(s => s >= 0);
};
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// No piece on the squares of file f from `from` to `to` (`from` itself not counted, `to` included).
function pawnBlockFree(b, f, from, to) {
  const step = Math.sign((to >> 3) - (from >> 3));
  for (let r = (from >> 3) + step; r !== (to >> 3) + step; r += step) if (b[at(f, r)]) return false;
  return true;
}

// Does a `type` piece standing on `from` attack `to` on board b (white pawns attack upwards, black downwards)?
function hits(b, type, white, from, to) {
  const df = (to % 8) - (from % 8), dr = (to >> 3) - (from >> 3);
  if (type === 'p') return Math.abs(df) === 1 && dr === (white ? 1 : -1);
  if (type === 'n') return (Math.abs(df) === 1 && Math.abs(dr) === 2) || (Math.abs(df) === 2 && Math.abs(dr) === 1);
  if (type === 'k') return Math.max(Math.abs(df), Math.abs(dr)) === 1;
  const straight = df === 0 || dr === 0, diag = Math.abs(df) === Math.abs(dr);
  if (from === to || !((type === 'r' && straight) || (type === 'b' && diag) || (type === 'q' && (straight || diag)))) return false;
  const sf = Math.sign(df), sr = Math.sign(dr);
  for (let k = 1; ; k++) {
    const s = at(from % 8 + sf * k, (from >> 3) + sr * k);
    if (s === to) return true;
    if (b[s]) return false;
  }
}

// `back`: plant the free piece where it can be taken backwards or sideways (it has come into white's half).
function build(rand, hangType, takerType, back = false) {
  const pick = list => list[Math.floor(rand() * list.length)];
  const chance = p => rand() < p;
  const b = Array(64).fill(null);
  const rankFor = (white, idx) => (white ? idx : 7 - idx); // idx 0 = own back rank
  const put = (s, p) => { if (s < 0 || b[s]) return false; b[s] = p; return true; };

  // ---- the armies: both sides get the same pieces (the mix of bishops/knights may differ) ----
  // The planted pieces (hanging piece, the piece that takes it) are always part of the army.
  const queens = hangType === 'q' || takerType === 'q' || chance(0.7) ? 1 : 0;
  const rooks = chance(0.65) ? 2 : 1;
  const minors = pick([1, 2, 2, 3, 3, 4]);
  const army = need => {
    let bs = Math.max(minors - 2, Math.min(2, Math.floor(rand() * (minors + 1)))); // at most 2 of each
    if (need === 'b' && bs === 0) bs = 1;
    if (need === 'n' && bs === minors) bs = minors - 1;
    if (bs < 0 || bs > 2 || minors - bs > 2) return null;
    return { q: queens, r: rooks, b: bs, n: minors - bs };
  };
  const want = { true: army(takerType), false: army(hangType) };
  if (!want.true || !want.false) return null;

  // ---- kings ----
  const kingFiles = () => pick([6, 6, 6, 6, 7, 2, 1, 4, 4, 5]); // mostly castled kingside
  const wk = at(kingFiles(), 0), bk = at(kingFiles(), chance(0.85) ? 7 : 6);
  put(wk, 'K'); put(bk, 'k');

  // ---- pawns (as in Knight · Simple) ----
  for (const white of [true, false]) {
    const kf = (white ? wk : bk) % 8;
    for (let f = 0; f < 8; f++) {
      const nearKing = Math.abs(f - kf) <= 1;
      if (!chance(nearKing ? 0.9 : 0.72)) continue;
      const idx = nearKing ? (chance(0.75) ? 1 : 2) : f === 3 || f === 4 ? pick([1, 2, 3, 3, 3, 4]) : pick([1, 1, 2, 2, 3, 3, 4]);
      const s = at(f, rankFor(white, idx));
      if (b[s]) continue;
      let blocked = false; // pawns on one file in a sensible order (white below black)
      for (let r = 0; r < 8; r++) {
        const p = b[at(f, r)];
        if (p === (white ? 'p' : 'P') && (white ? r <= s >> 3 : r >= s >> 3)) blocked = true;
      }
      if (!blocked) b[s] = white ? 'P' : 'p';
    }
  }
  // Game stage (see plausible.js): the d- and e-pawn aren't both at home, and at least one pawn got past its
  // 3rd rank. Fix it here instead of throwing the position away.
  for (const white of [true, false]) {
    const P = white ? 'P' : 'p', home = rankFor(white, 1);
    const advance = f => {
      const from = at(f, home);
      for (const idx of [3, 2]) {
        const to = at(f, rankFor(white, idx));
        const between = [...Array(idx - 1).keys()].map(k => at(f, rankFor(white, k + 2)));
        if (b[from] === P && !b[to] && between.every(t => !b[t] || t === to)) { b[from] = null; b[to] = P; return true; }
      }
      return false;
    };
    if (b[at(3, home)] === P && b[at(4, home)] === P) advance(pick([3, 4]));
    const far = () => b.some((x, s) => x === P && (white ? (s >> 3) >= 3 : (s >> 3) <= 4));
    for (const f of [3, 4, 2, 5, 0, 7, 1, 6]) if (!far()) {
      const s = [...Array(8).keys()].map(r => at(f, r)).find(t => b[t] === P);
      if (s === undefined) continue;
      const to = at(f, rankFor(white, 3));
      if (!b[to] && pawnBlockFree(b, f, s, to)) { b[s] = null; b[to] = P; }
    }
  }
  const pawnOrderOk = (s, white) => {
    for (let r = 0; r < 8; r++) {
      const p = b[at(s % 8, r)];
      if (p === (white ? 'p' : 'P') && (white ? r <= s >> 3 : r >= s >> 3)) return false;
    }
    return true;
  };
  const used = { true: { q: 0, r: 0, b: 0, n: 0 }, false: { q: 0, r: 0, b: 0, n: 0 } };
  const colour = s => ((s % 8) + (s >> 3)) % 2;
  // Could a piece have got to `s`? (the plausible.js rules, applied while placing)
  // A bishop needs one of the two pawns in front of its home square moved; a rook doesn't sit in the corner
  // beside its castled king; a queen doesn't sit in a corner.
  const reachable = (s, type, white) => {
    const P = white ? 'P' : 'p', home = rankFor(white, 1);
    if (type === 'b') {
      const cHome = colour(at(2, rankFor(white, 0))) === colour(s); // which bishop: the c-file one or the f-file one
      const [x, y] = cHome ? [1, 3] : [4, 6];
      if (b[at(x, home)] === P && b[at(y, home)] === P) return false;
    }
    // queens don't sit in a corner (possible, but rare in real games; 51 of the first 360 positions had one)
    if (type === 'q' && [0, 7, 56, 63].includes(s)) return false;
    if (type === 'r') {
      const k = b.indexOf(white ? 'K' : 'k'), back = rankFor(white, 0);
      if ((k === at(6, back) || k === at(7, back)) && s === at(7, back)) return false;
      if ((k === at(1, back) || k === at(0, back)) && s === at(0, back)) return false;
    }
    return true;
  };
  const place = (s, type, white) => {
    if (!reachable(s, type, white)) return false;
    const mine = white ? type.toUpperCase() : type;
    if (type !== 'p') { if (used[white][type] >= want[white][type]) return false; }
    else if (!pawnOrderOk(s, white) || (s >> 3) === 0 || (s >> 3) === 7) return false;
    // planted pawns: never a 9th pawn, never doubled (that needs captures the position may not explain)
    else if ([0, 1, 2, 3, 4, 5, 6, 7].some(r => b[at(s % 8, r)] === mine)) return false;
    // a side's two bishops stand on different colours
    if (type === 'b' && b.some((x, k) => x === mine && colour(k) === colour(s))) return false;
    if (!put(s, white ? type.toUpperCase() : type)) return false;
    if (type !== 'p') used[white][type]++;
    return true;
  };

  // ---- 3a. the hanging black piece: somewhere a black piece goes in a game (mostly its own half or the centre) ----
  const hangIdx = back
    ? (hangType === 'p' ? pick([3, 4, 4]) : pick([3, 4, 4, 5, 5, 6])) // invaded: middle of the board or white's half
    : (hangType === 'p' ? pick([2, 3, 3, 4]) : pick([1, 2, 2, 3, 3, 4, 5]));
  const H = at(Math.floor(rand() * 8), rankFor(false, hangIdx));
  if (!place(H, hangType, false)) return null;

  // ---- 3b. the white piece that takes it, from a square it could have reached ----
  const zoneOk = (s, type) => {
    const r = s >> 3;
    return type === 'p' ? r >= 1 && r <= 5 : type === 'n' ? r >= 1 && r <= 5 : type === 'b' ? r <= 5 : r <= 4;
  };
  const takerSquares = [...Array(64).keys()].filter(s => !b[s] && zoneOk(s, takerType) && hits(b, takerType, true, s, H) &&
    (!back || (s >> 3) >= (H >> 3)));
  if (!takerSquares.length) return null;
  if (!place(pick(takerSquares), takerType, true)) return null;

  // ---- 3c. the trap: a black piece black protects, attacked by a more valuable white piece ----
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const trapType = pick(['p', 'p', 'p', 'n', 'n', 'b', 'b', 'r'].filter(t => t === 'p' || used[false][t] < want[false][t]));
  if (!trapType) return null;
  const trapSquares = [...Array(64).keys()].filter(s => !b[s] && (s >> 3) >= 2 && (s >> 3) <= 5 && C.attacked(b, s, false));
  if (!trapSquares.length) return null;
  const T = pick(trapSquares);
  if (!place(T, trapType, false)) return null;
  const bigger = ['n', 'b', 'r', 'q'].filter(t => VAL[t] > VAL[trapType] && used[true][t] < want[true][t]);
  if (!bigger.length) return null;
  const wType = pick(bigger);
  const wSquares = [...Array(64).keys()].filter(s => !b[s] && zoneOk(s, wType) && hits(b, wType, true, s, T));
  if (!wSquares.length) return null;
  place(pick(wSquares), wType, true);

  // ---- 4. the remaining pieces, mostly in their own half ----
  const zone = { r: [0, 0, 0, 1, 2], q: [0, 1, 1, 2, 3], b: [1, 1, 2, 2, 3, 4], n: [2, 2, 3, 4] };
  for (const white of [true, false]) {
    for (const t of ['r', 'q', 'b', 'n']) {
      while (used[white][t] < want[white][t]) {
        let placed = false;
        for (let tries = 0; tries < 80 && !placed; tries++) {
          const s = at(Math.floor(rand() * 8), rankFor(white, pick(zone[t])));
          if (b[s]) continue;
          if (t === 'b' && b.some((x, k) => x === (white ? 'B' : 'b') && colour(k) === colour(s))) continue;
          if (!reachable(s, t, white)) continue;
          b[s] = white ? t.toUpperCase() : t;
          // a black piece mustn't protect the hanging piece; nothing may attack the other side's pieces for free
          const bad = (!white && C.attacked(b, H, false)) ||
            b.some((x, k) => x && x !== 'K' && x !== 'k' && C.exchangeGain(b, k, !C.isWhite(x)) > 0 && k !== H);
          if (bad) { b[s] = null; continue; }
          used[white][t]++;
          placed = true;
        }
        if (!placed) return null;
      }
    }
  }
  return { b, H };
}

// Bishops of one side on opposite colours.
function bishopsOk(b) {
  for (const p of ['B', 'b']) {
    const cols = b.map((x, s) => (x === p ? ((s % 8) + (s >> 3)) % 2 : -1)).filter(c => c >= 0);
    if (cols.length === 2 && cols[0] === cols[1]) return false;
  }
  return true;
}

// Every check a puzzle must pass. `H` is the hanging black piece. Returns the winning captures [{from, to}] or null.
function check(b, H) {
  const wk = C.kingSquare(b, true), bk = C.kingSquare(b, false);
  if (Math.max(Math.abs(wk % 8 - bk % 8), Math.abs((wk >> 3) - (bk >> 3))) <= 1) return null;
  if (C.inCheck(b, true) || C.inCheck(b, false)) return null;
  if (!bishopsOk(b)) return null;
  if (Plausible.problems(b).length) return null; // could this have come from a real game?
  if (Math.abs(C.material(b)) > 100) return null; // roughly level material before the capture
  if (!b[H] || C.isWhite(b[H]) || b[H] === 'k') return null;
  if (C.attacked(b, H, false)) return null; // really unprotected: that's the motif

  // "Save your piece" is not the puzzle: black can't win any white piece, and has no threats at all.
  for (let s = 0; s < 64; s++) if (b[s] && C.isWhite(b[s]) && b[s] !== 'K' && C.exchangeGain(b, s, false) > 0) return null;
  const bT = 100 - C.material(b);
  if (C.search(b, false, 2, bT - 1, bT) >= bT) return null;

  const moves = C.legalMoves(b, true, false);
  const value = C.VALUE[C.kind(b[H])];
  const takes = moves.filter(m => m.to === H);
  if (!takes.length || takes.length > 3) return null; // more than 3 pieces hitting it is too obvious
  // every capture of the hanging piece wins it (no hidden catch), but none is a mate (keep it about the free piece)
  for (const m of takes) if (!C.winsAtLeast(b, m, DEPTH, value) || C.winsAtLeast(b, m, DEPTH, 2000)) return null;

  // Every other capture takes a protected piece: the free piece is the only unprotected one you can take
  // (so a wrong capture always has protectors to show).
  if (moves.some(m => m.captured && m.to !== H && !C.attacked(b, m.to, false))) return null;

  // At least one trap: taking a protected piece loses material.
  const traps = moves.filter(m => m.captured && m.to !== H && C.attacked(b, m.to, false) && !C.winsAtLeast(b, m, DEPTH, 0));
  if (!traps.length) return null;

  // No other white move wins anything.
  for (const m of moves) if (m.to !== H && C.winsAtLeast(b, m, DEPTH, 100)) return null;
  return takes.map(m => ({ from: m.from, to: m.to }));
}

// The capture goes up the board (towards black's side).
const isForward = m => (m.to >> 3) > (m.from >> 3);

if (require.main === module) {
  const count = Number(process.argv[2] || 10);
  const rand = rng(Number(process.argv[3] || 1));
  const pick = list => list[Math.floor(rand() * list.length)];
  const backShare = Number(process.argv[4] || BACK_SHARE);
  let made = 0, tried = 0, forward = 0;
  const seen = new Set();
  while (made < count) {
    const hangType = pick(HANG_MIX), takerType = pick(TAKER_MIX);
    const back = forward + 1 > (1 - backShare) * count || rand() < backShare; // enough forward captures already?
    // a few hundred tries per chosen pair, then pick a new pair (some pairs are rare)
    for (let k = 0; k < 400 && made < count; k++) {
      tried++;
      const pos = build(rand, hangType, takerType, back);
      if (!pos) continue;
      const sols = check(pos.b, pos.H);
      if (!sols) continue;
      if (!sols.some(m => C.kind(pos.b[m.from]) === takerType)) continue;
      const fwd = isForward(sols[0]);
      if (fwd && forward + 1 > (1 - backShare) * count) continue;
      const fen = C.toFen(pos.b);
      if (seen.has(fen)) continue;
      seen.add(fen);
      made++;
      if (fwd) forward++;
      process.stdout.write(fen + '|' + sols.map(m => C.squareName(m.from) + '-' + C.squareName(m.to)).join(',') + '\n');
      if (made % 10 === 0) process.stderr.write(`${made} made, ${tried} tried\n`);
      break;
    }
  }
}

module.exports = { build, check, isForward, HANG_MIX, TAKER_MIX, BACK_SHARE };
