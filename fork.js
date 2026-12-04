// Puzzle logic for the knight fork trainer. No page code here, so Node can load it for tests.
// Squares are numbers 0..63: file = sq % 8 (0 = a), rank = floor(sq / 8) (0 = rank 1).
// Piece types: k king, q queen, r rook, b bishop, p pawn, n knight.
(function (root) {
  'use strict';

  const VERSION = '0.11';
  const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const KING_STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const RAYS = { r: [[1, 0], [-1, 0], [0, 1], [0, -1]], b: [[1, 1], [1, -1], [-1, 1], [-1, -1]] };
  RAYS.q = RAYS.r.concat(RAYS.b);
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
  const MIN_GAIN = 1; // a fork must win at least a pawn

  // Which two black pieces can be forked. Left out on purpose:
  // - two queens, two pawns: unrealistic / not a real fork.
  // - two bishops: both forked squares are always the same colour, so it's unrealistic.
  // - queen + bishop, queen + pawn: never wins here, the queen escapes while guarding the other piece.
  // - black knights: a knight on a fork square could simply take the forking knight.
  const PAIRS = ['kq', 'kr', 'kb', 'kp', 'qr', 'rr', 'rb', 'rp', 'bp'];

  const fileOf = sq => sq % 8;
  const rankOf = sq => Math.floor(sq / 8);
  const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
  const squareColour = sq => (fileOf(sq) + rankOf(sq)) % 2;

  // All squares a knight on `sq` can jump to.
  function knightTargets(sq) {
    const out = [];
    for (const [df, dr] of JUMPS) {
      const s = at(fileOf(sq) + df, rankOf(sq) + dr);
      if (s >= 0) out.push(s);
    }
    return out;
  }

  function knightAttacks(from, to) {
    const df = Math.abs(fileOf(from) - fileOf(to));
    const dr = Math.abs(rankOf(from) - rankOf(to));
    return (df === 1 && dr === 2) || (df === 2 && dr === 1);
  }

  // Does a knight standing on `sq` attack both black pieces of `puzzle`?
  function isFork(sq, puzzle) {
    return puzzle.targets.every(t => t.sq !== sq && knightAttacks(sq, t.sq));
  }

  // ---------- black pieces: what they attack and where they can go ----------

  // Does black piece `p` attack square `target`? `pieces` are all black pieces, `knight` the white knight's square.
  function blackAttacks(p, target, pieces, knight) {
    const f = fileOf(p.sq), r = rankOf(p.sq);
    if (p.type === 'k') return Math.max(Math.abs(f - fileOf(target)), Math.abs(r - rankOf(target))) === 1;
    if (p.type === 'p') return rankOf(target) === r - 1 && Math.abs(fileOf(target) - f) === 1; // black pawns capture downwards
    for (const [df, dr] of RAYS[p.type]) {
      for (let s = at(f + df, r + dr), k = 2; s >= 0; s = at(f + df * k, r + dr * k), k++) {
        if (s === target) return true;
        if (s === knight || pieces.some(o => o.sq === s)) break; // blocked
      }
    }
    return false;
  }

  // Squares black piece `p` can move to (including taking the knight).
  function blackMoves(p, pieces, knight) {
    const f = fileOf(p.sq), r = rankOf(p.sq), out = [];
    const own = s => pieces.some(o => o.sq === s);
    if (p.type === 'k') {
      for (const [df, dr] of KING_STEPS) {
        const s = at(f + df, r + dr);
        if (s >= 0 && !own(s)) out.push(s);
      }
    } else if (p.type === 'p') {
      const one = at(f, r - 1);
      if (one >= 0 && !own(one) && one !== knight) {
        out.push(one);
        const two = at(f, r - 2);
        if (r === 6 && !own(two) && two !== knight) out.push(two);
      }
      for (const df of [-1, 1]) if (at(f + df, r - 1) === knight) out.push(knight);
    } else {
      for (const [df, dr] of RAYS[p.type]) {
        for (let s = at(f + df, r + dr), k = 2; s >= 0; s = at(f + df * k, r + dr * k), k++) {
          if (own(s)) break;
          out.push(s);
          if (s === knight) break;
        }
      }
    }
    return out;
  }

  // ---------- does the fork really win material? ----------

  // White to move, knight on `knight`: best material white wins by taking something now
  // (minus the knight if black can take back). 0 if nothing is worth taking.
  function whiteGain(pieces, knight) {
    let gain = 0;
    pieces.forEach((x, i) => {
      if (x.type === 'k' || !knightAttacks(knight, x.sq)) return;
      const rest = pieces.filter((_, j) => j !== i);
      const retaken = rest.some(y => blackAttacks(y, x.sq, rest, x.sq));
      gain = Math.max(gain, VALUE[x.type] - (retaken ? VALUE.n : 0));
    });
    return gain;
  }

  // The knight has just jumped to `sq`. Black now makes its best defence (save one piece,
  // defend the other, step out of check...). Returns what white still wins after that,
  // or null if black has no legal move at all (mate or stalemate: not a fork puzzle).
  function forkGain(puzzle, sq) {
    const pieces = puzzle.targets;
    let best = Infinity;
    pieces.forEach((p, i) => {
      for (const to of blackMoves(p, pieces, sq)) {
        if (to === sq) { best = Math.min(best, -VALUE.n); continue; } // black takes the knight
        const after = pieces.map((t, j) => (j === i ? { sq: to, type: t.type } : t));
        const king = after.find(t => t.type === 'k');
        if (king && knightAttacks(sq, king.sq)) continue; // illegal: king left in check
        best = Math.min(best, whiteGain(after, sq));
      }
    });
    return best === Infinity ? null : best;
  }

  // Squares the knight can move to right now that fork both pieces.
  function solutions(puzzle) {
    return knightTargets(puzzle.knight).filter(sq => isFork(sq, puzzle));
  }

  // ---------- generator ----------

  function squareName(sq) {
    return 'abcdefgh'[fileOf(sq)] + (rankOf(sq) + 1);
  }

  function shuffle(list, rand) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function samePuzzle(a, b) {
    if (!a || !b || a.knight !== b.knight) return false;
    const key = p => p.targets.map(t => t.type + t.sq).sort().join();
    return key(a) === key(b);
  }

  // Black pawns only on ranks 3-7 (on rank 2 a pawn would be about to promote).
  function realistic(puzzle) {
    return puzzle.targets.every(t => t.type !== 'p' || (rankOf(t.sq) >= 2 && rankOf(t.sq) <= 6));
  }

  // Build a puzzle backwards: choose the fork square first, then place the knight and both
  // black pieces on squares a knight on the fork square would attack. Keep it only if every
  // double attack the knight can make really wins material.
  function generatePuzzle(previous, rand) {
    rand = rand || Math.random;
    for (;;) {
      const pair = PAIRS[Math.floor(rand() * PAIRS.length)]; // each pair equally often
      for (let attempt = 0; attempt < 400; attempt++) {
        const fork = Math.floor(rand() * 64);
        const around = shuffle(knightTargets(fork), rand);
        if (around.length < 3) continue; // corner squares only have 2 knight jumps
        const [knight, a, b] = around;
        const order = rand() < 0.5 ? [a, b] : [b, a];
        const puzzle = { knight, targets: [{ sq: order[0], type: pair[0] }, { sq: order[1], type: pair[1] }] };
        if (!realistic(puzzle)) continue;
        if (puzzle.targets.some(t => knightAttacks(knight, t.sq))) continue; // nothing attacked at the start
        if (!solutions(puzzle).every(sq => (forkGain(puzzle, sq) ?? -1) >= MIN_GAIN)) continue;
        if (samePuzzle(puzzle, previous)) continue;
        return puzzle;
      }
    }
  }

  const api = {
    VERSION, PAIRS, VALUE, MIN_GAIN, knightTargets, knightAttacks, isFork, solutions,
    forkGain, blackAttacks, squareName, squareColour, generatePuzzle,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fork = api;
})(this);
