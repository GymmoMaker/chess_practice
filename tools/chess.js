// A small chess engine, used offline (in Node) to build and check the Knight · Simple puzzle bank.
// The web page doesn't load this file.
//
// Board: array of 64 squares, index = rank * 8 + file (a1 = 0, h8 = 63).
// Pieces: 'PNBRQK' for white, 'pnbrqk' for black, null for empty.
// Left out on purpose (never needed in our puzzles): castling and en passant.
'use strict';

const VALUE = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 };
const MATE = 100000;
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
const isWhite = p => p === p.toUpperCase();
const kind = p => p.toLowerCase();
const own = (p, white) => (white ? p.toUpperCase() : p.toLowerCase());

function squareName(sq) { return 'abcdefgh'[sq % 8] + ((sq >> 3) + 1); }
function squareIndex(name) { return name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8; }

// Is `sq` attacked by the side `byWhite`?
function attacked(b, sq, byWhite) {
  const f = sq % 8, r = sq >> 3;
  const pr = byWhite ? r - 1 : r + 1; // pawns attack forwards
  for (const df of [-1, 1]) { const s = at(f + df, pr); if (s >= 0 && b[s] === own('p', byWhite)) return true; }
  for (const [df, dr] of KNIGHT) { const s = at(f + df, r + dr); if (s >= 0 && b[s] === own('n', byWhite)) return true; }
  for (const [df, dr] of KING) { const s = at(f + df, r + dr); if (s >= 0 && b[s] === own('k', byWhite)) return true; }
  for (const [dirs, a, c] of [[STRAIGHT, 'r', 'q'], [DIAGONAL, 'b', 'q']]) {
    for (const [df, dr] of dirs) {
      for (let k = 1; ; k++) {
        const s = at(f + df * k, r + dr * k);
        if (s < 0) break;
        const p = b[s];
        if (!p) continue;
        if (p === own(a, byWhite) || p === own(c, byWhite)) return true;
        break;
      }
    }
  }
  return false;
}

const kingSquare = (b, white) => b.indexOf(white ? 'K' : 'k');
const inCheck = (b, white) => attacked(b, kingSquare(b, white), !white);

// Moves that obey how pieces move, before checking whether the own king is left in check.
function pseudoMoves(b, white, capturesOnly) {
  const out = [];
  const add = (from, to, piece) => {
    const target = b[to];
    if (target && isWhite(target) === white) return false;
    if (!capturesOnly || target) out.push({ from, to, piece, cap: target ? VALUE[kind(target)] : 0, captured: target });
    return !target;
  };
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (!p || isWhite(p) !== white) continue;
    const t = kind(p), f = sq % 8, r = sq >> 3;
    if (t === 'p') {
      const dir = white ? 1 : -1, last = white ? 7 : 0;
      const one = at(f, r + dir);
      if (one >= 0 && !b[one] && (!capturesOnly || r + dir === last)) {
        out.push({ from: sq, to: one, piece: 'p', cap: 0, promo: r + dir === last });
        const two = at(f, r + 2 * dir);
        if (!capturesOnly && r === (white ? 1 : 6) && !b[two]) out.push({ from: sq, to: two, piece: 'p', cap: 0 });
      }
      for (const df of [-1, 1]) {
        const s = at(f + df, r + dir);
        if (s >= 0 && b[s] && isWhite(b[s]) !== white) {
          out.push({ from: sq, to: s, piece: 'p', cap: VALUE[kind(b[s])], captured: b[s], promo: r + dir === last });
        }
      }
    } else if (t === 'n' || t === 'k') {
      for (const [df, dr] of t === 'n' ? KNIGHT : KING) {
        const s = at(f + df, r + dr);
        if (s >= 0) add(sq, s, t);
      }
    } else {
      const dirs = t === 'r' ? STRAIGHT : t === 'b' ? DIAGONAL : STRAIGHT.concat(DIAGONAL);
      for (const [df, dr] of dirs) {
        for (let k = 1; ; k++) {
          const s = at(f + df * k, r + dr * k);
          if (s < 0 || !add(sq, s, t)) break;
        }
      }
    }
  }
  return out;
}

function makeMove(b, m) {
  const nb = b.slice();
  nb[m.to] = m.promo ? (isWhite(b[m.from]) ? 'Q' : 'q') : nb[m.from];
  nb[m.from] = null;
  return nb;
}

function legalMoves(b, white, capturesOnly) {
  return pseudoMoves(b, white, capturesOnly).filter(m => !inCheck(makeMove(b, m), white));
}

// Material balance in centipawns, from white's point of view.
function material(b) {
  let s = 0;
  for (const p of b) if (p) s += isWhite(p) ? VALUE[kind(p)] : -VALUE[kind(p)];
  return s;
}

function ordered(moves) {
  return moves.sort((a, c) => (c.cap - VALUE[c.piece] / 100) - (a.cap - VALUE[a.piece] / 100));
}

// Only captures (and getting out of check), until things calm down.
function quiesce(b, white, alpha, beta, depth) {
  const check = inCheck(b, white);
  let moves;
  if (check) {
    moves = legalMoves(b, white, false);
    if (!moves.length) return -MATE;
  } else {
    const stand = white ? material(b) : -material(b);
    if (stand >= beta || depth >= 8) return stand;
    if (stand > alpha) alpha = stand;
    moves = legalMoves(b, white, true);
  }
  for (const m of ordered(moves)) {
    const score = -quiesce(makeMove(b, m), !white, -beta, -alpha, depth + 1);
    if (score >= beta) return score;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

// Best material outcome for the side to move, looking `depth` moves ahead, then captures.
function search(b, white, depth, alpha = -Infinity, beta = Infinity) {
  if (depth <= 0) return quiesce(b, white, alpha, beta, 0);
  const moves = legalMoves(b, white, false);
  if (!moves.length) return inCheck(b, white) ? -MATE - depth : 0;
  for (const m of ordered(moves)) {
    const score = -search(makeMove(b, m), !white, depth - 1, -beta, -alpha);
    if (score >= beta) return score;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

// How much material white wins (centipawns) if white plays `m` and both sides then play well.
function gainAfter(b, m, depth) {
  return -search(makeMove(b, m), false, depth) - material(b);
}

// Yes/no version of gainAfter: does white win at least `threshold` centipawns with `m`?
// Much faster, because the search can stop as soon as the answer is clear.
function winsAtLeast(b, m, depth, threshold) {
  const T = threshold + material(b);
  return search(makeMove(b, m), false, depth, -T, -T + 1) <= -T;
}

// Exchange on one square: how much the side `white` wins (centipawns) by starting to capture on `sq`,
// each side capturing with its cheapest piece and free to stop. 0 = taking there doesn't win anything.
// Example: a knight attacked by a pawn loses material even if it's protected; a protected knight attacked
// by a bishop is only an even trade (0).
function exchangeGain(b, sq, white) {
  const caps = legalMoves(b, white, true).filter(m => m.to === sq);
  if (!caps.length) return 0;
  const m = caps.sort((x, y) => VALUE[x.piece] - VALUE[y.piece])[0];
  return Math.max(0, VALUE[kind(b[sq])] - exchangeGain(makeMove(b, m), sq, !white));
}

// ---------- FEN (board part only) ----------

function toFen(b) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '', empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = b[r * 8 + f];
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += p;
    }
    rows.push(row + (empty || ''));
  }
  return rows.join('/');
}

function fromFen(fen) {
  const b = Array(64).fill(null);
  fen.split(' ')[0].split('/').forEach((row, i) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else { b[(7 - i) * 8 + f] = ch; f++; }
    }
  });
  return b;
}

module.exports = {
  VALUE, MATE, KNIGHT, at, isWhite, kind, attacked, inCheck, kingSquare, legalMoves, makeMove,
  material, search, gainAfter, winsAtLeast, exchangeGain, toFen, fromFen, squareName, squareIndex,
};
