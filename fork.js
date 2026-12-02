// Puzzle logic for the knight fork trainer. No page code here, so Node can load it for tests.
// Squares are numbers 0..63: file = sq % 8 (0 = a), rank = floor(sq / 8) (0 = rank 1).
(function (root) {
  'use strict';

  const VERSION = '0.1';
  const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const TARGET_TYPES = ['k', 'q', 'r', 'b']; // king, queen, rook, bishop

  // All squares a knight on `sq` can jump to.
  function knightTargets(sq) {
    const f = sq % 8, r = Math.floor(sq / 8), out = [];
    for (const [df, dr] of JUMPS) {
      const nf = f + df, nr = r + dr;
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) out.push(nr * 8 + nf);
    }
    return out;
  }

  function knightAttacks(from, to) {
    const df = Math.abs((from % 8) - (to % 8));
    const dr = Math.abs(Math.floor(from / 8) - Math.floor(to / 8));
    return (df === 1 && dr === 2) || (df === 2 && dr === 1);
  }

  // Does a knight standing on `sq` fork both black pieces of `puzzle`?
  function isFork(sq, puzzle) {
    return puzzle.targets.every(t => t.sq !== sq && knightAttacks(sq, t.sq));
  }

  // Squares the knight can move to right now that fork both pieces.
  function solutions(puzzle) {
    return knightTargets(puzzle.knight).filter(sq => isFork(sq, puzzle));
  }

  function squareName(sq) {
    return 'abcdefgh'[sq % 8] + (Math.floor(sq / 8) + 1);
  }

  function pick(list, rand) {
    return list[Math.floor(rand() * list.length)];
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

  // Build a puzzle backwards: choose the fork square first, then place the knight
  // and both black pieces on squares a knight on the fork square would attack.
  function generatePuzzle(previous, rand) {
    rand = rand || Math.random;
    for (;;) {
      const fork = Math.floor(rand() * 64);
      const around = shuffle(knightTargets(fork), rand);
      if (around.length < 3) continue; // corner squares only have 2 knight jumps
      const [knight, a, b] = around;
      if (knightAttacks(knight, a) || knightAttacks(knight, b)) continue; // never already attacked
      const typeA = pick(TARGET_TYPES, rand);
      const typeB = pick(typeA === 'k' ? TARGET_TYPES.slice(1) : TARGET_TYPES, rand); // at most one king
      const puzzle = { knight, targets: [{ sq: a, type: typeA }, { sq: b, type: typeB }] };
      if (samePuzzle(puzzle, previous)) continue;
      return puzzle;
    }
  }

  const api = { VERSION, knightTargets, knightAttacks, isFork, solutions, squareName, generatePuzzle, TARGET_TYPES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Fork = api;
})(this);
