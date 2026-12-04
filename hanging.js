// Puzzle logic for "What's hanging?" · Basic. No page code here, so Node can load it for tests.
// Squares are numbers 0..63 like in fork.js: file = sq % 8 (0 = a), rank = floor(sq / 8) (0 = rank 1).
// A piece is { sq, type, white }; types: p pawn, n knight, b bishop, r rook, q queen, k king (kings only in Simple,
// whose positions come from puzzles/hanging-simple.js; Basic has none).
//
// The puzzle: a few white and black pieces. Exactly one black piece is hanging: a white piece attacks it
// and no black piece protects it. Take it with any white piece that attacks it.
// To make it about *seeing* protection, there is always at least one trap: a black piece white can take
// that is protected, so taking it loses material.
(function (root) {
  'use strict';

  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const RAYS = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
  RAYS.q = RAYS.r.concat(RAYS.b);
  const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);

  // Squares that `p` attacks, given all `pieces` on the board (sliding pieces stop at the first piece they hit).
  function attacks(p, pieces) {
    const f = p.sq % 8, r = p.sq >> 3, out = [];
    const taken = new Set(pieces.map(x => x.sq));
    if (p.type === 'p') {
      const dr = p.white ? 1 : -1; // pawns capture diagonally forwards
      for (const df of [-1, 1]) { const s = at(f + df, r + dr); if (s >= 0) out.push(s); }
    } else if (p.type === 'n' || p.type === 'k') {
      for (const [df, dr] of p.type === 'n' ? JUMPS : STEPS) { const s = at(f + df, r + dr); if (s >= 0) out.push(s); }
    } else {
      for (const [df, dr] of RAYS[p.type]) {
        for (let k = 1; ; k++) {
          const s = at(f + df * k, r + dr * k);
          if (s < 0) break;
          out.push(s);
          if (taken.has(s)) break;
        }
      }
    }
    return out;
  }

  // Pieces of colour `white` that attack (or protect) square `sq`.
  function attackers(pieces, sq, white) {
    return pieces.filter(p => p.white === white && p.sq !== sq && attacks(p, pieces).includes(sq));
  }

  // Every capture white can make: { from, to, piece, target }.
  function captures(pieces, white = true) {
    const out = [];
    for (const p of pieces) {
      if (p.white !== white) continue;
      for (const s of attacks(p, pieces)) {
        const t = pieces.find(x => x.sq === s);
        if (t && t.white !== white) out.push({ from: p.sq, to: s, piece: p, target: t });
      }
    }
    return out;
  }

  const capture = (pieces, from, to) =>
    pieces.filter(p => p.sq !== to).map(p => (p.sq === from ? { ...p, sq: to } : p));

  // Would white's king be attacked after white plays from→to? (false when there's no white king, as in Basic)
  function leavesKingAttacked(pieces, from, to) {
    const after = capture(pieces, from, to);
    const king = after.find(p => p.white && p.type === 'k');
    return !!king && attackers(after, king.sq, false).length > 0;
  }

  // Does black attack any white piece? (Then white would have to think about saving it.)
  const blackThreatens = pieces => captures(pieces, false).length > 0;

  // Look at a position: which captures win a free piece, which are traps. Returns null if it isn't a clean puzzle.
  function analyse(pieces) {
    if (blackThreatens(pieces)) return null; // the puzzle is "what can I take", not "what do I save"
    const caps = captures(pieces, true);
    const free = [], traps = [];
    for (const c of caps) {
      const guards = attackers(pieces, c.to, false);
      if (!guards.length) free.push(c);
      // A protected piece taken by a cheaper piece still wins material: that's a different lesson, so skip these.
      else if (VALUE[c.piece.type] < VALUE[c.target.type]) return null;
      // Same value (e.g. bishop takes protected knight) is just a trade: not hanging, but not a clear trap either.
      else if (VALUE[c.piece.type] === VALUE[c.target.type]) return null;
      else traps.push(c);
    }
    const hanging = new Set(free.map(c => c.to));
    if (hanging.size !== 1 || !traps.length) return null;
    // After taking, black mustn't be able to win anything back (e.g. a piece that stepped off a line).
    for (const c of free) if (blackThreatens(capture(pieces, c.from, c.to))) return null;
    return { solutions: free.map(c => ({ from: c.from, to: c.to })), traps };
  }

  const WHITE_TYPES = ['p', 'n', 'n', 'b', 'b', 'r', 'r', 'q'];
  const MAX = { p: 8, n: 2, b: 2, r: 2, q: 1 }; // what each side has at the start
  const colour = sq => ((sq % 8) + (sq >> 3)) % 2;
  const BLACK_TYPES = ['p', 'p', 'p', 'n', 'n', 'b', 'b', 'r', 'r', 'q'];

  // `taker` and `hanging`: one white and one black piece of these types are always on the board.
  function randomPieces(rand, taker, hanging) {
    const pick = list => list[Math.floor(rand() * list.length)];
    const pieces = [];
    const add = (white, count, first) => {
      const own = () => pieces.filter(p => p.white === white);
      while (own().length < count) {
        const type = own().length || !first ? pick(white ? WHITE_TYPES : BLACK_TYPES) : first;
        // no more pieces than a side starts with (no third rook, no second queen)
        if (own().filter(p => p.type === type).length >= MAX[type]) continue;
        // pawns: white on ranks 2-6, black on ranks 3-7 (never where they couldn't stand)
        const rank = type !== 'p' ? Math.floor(rand() * 8) : white ? 1 + Math.floor(rand() * 5) : 2 + Math.floor(rand() * 5);
        const sq = at(Math.floor(rand() * 8), rank);
        if (pieces.some(p => p.sq === sq)) continue;
        // two bishops of one side stand on different colours, as in a real game
        if (type === 'b' && own().some(p => p.type === 'b' && colour(p.sq) === colour(sq))) continue;
        pieces.push({ sq, type, white });
      }
    };
    add(true, 2 + Math.floor(rand() * 2), taker);    // 2-3 white pieces
    add(false, 3 + Math.floor(rand() * 2), hanging); // 3-4 black pieces
    return pieces;
  }

  // Balance the mix. Left to chance, rooks and queens do most of the taking, pawns almost never, and a
  // hanging pawn is the answer far more often than anything else. So each puzzle first picks which white
  // piece should take and which black piece should be hanging, then keeps only a position that matches.
  const TAKER_MIX = ['p', 'n', 'n', 'b', 'b', 'r', 'r', 'q', 'q'];
  const HANGING_MIX = ['p', 'p', 'p', 'n', 'n', 'n', 'b', 'b', 'b', 'r', 'r', 'r', 'q'];

  // A new puzzle: { pieces, solutions: [{ from, to }] }. Never the same position twice in a row.
  function generatePuzzle(previous, rand = Math.random) {
    const pick = list => list[Math.floor(rand() * list.length)];
    let taker, hanging;
    for (let tries = 0; ; tries++) {
      // some combinations are rare (a black queen usually attacks something white), so pick a new one now and then
      if (tries % 4000 === 0) { taker = pick(TAKER_MIX); hanging = pick(HANGING_MIX); }
      const pieces = randomPieces(rand, taker, hanging);
      const result = analyse(pieces);
      if (!result) continue;
      const typeOn = sq => pieces.find(p => p.sq === sq).type;
      const s = result.solutions;
      if (typeOn(s[0].to) !== hanging || !s.some(m => typeOn(m.from) === taker)) continue;
      const puzzle = { pieces, solutions: result.solutions };
      if (previous && JSON.stringify(previous.pieces) === JSON.stringify(pieces)) continue;
      return puzzle;
    }
  }

  const api = { VALUE, attacks, attackers, captures, leavesKingAttacked, analyse, generatePuzzle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Hanging = api;
})(this);
