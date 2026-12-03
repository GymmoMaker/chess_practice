// "Could this position have come from a real game?" checks, used by the Knight · Simple generator.
// The engine in chess.js only knows whether a position is legal *right now*. These checks look
// backwards: could the pieces have got to where they are, starting from the normal opening setup?
//
// They are deliberately simple rules of thumb, not a full proof:
// - Bishops: a bishop away from its starting square needs one of the two pawns in front of it moved
//   (c1 needs b2 or d2 moved, f1 needs e2 or g2; same for black's c8 and f8).
// - Rooks and queens: off the back rank only if at least one pawn on the 2nd rank has moved
//   (otherwise there is no way out).
// - Pawns: a pawn that changed files (this includes doubled pawns) did so by capturing. We work out the
//   smallest number of captures that explains all pawns of one side; it can't be more than the number
//   of enemy units that are missing from the board. A pawn on rank n can't have captured more than n-2 times.
// - No more pieces than at the start (no promotions): 1 queen, 2 rooks, 2 bishops on different colours, 2 knights.
// - Castling: a king on g1/h1 can't have its h1 rook still in the corner beside it, nor a king on a1/b1
//   with the a1 rook (that only happens if the king walked there, not by castling).
// - Game stage (possible, but very unlikely otherwise): once 4+ pieces are off the board, at most 5 pawns
//   per side still at home (4 once 8+ are off), not both the d- and e-pawn at home, and at least one pawn
//   past its 3rd rank.
//
// The rules are the same when the board is mirrored left to right (the trainer shows positions mirrored
// half the time), so a mirrored position passes exactly when the original does.
'use strict';

const at = (f, r) => r * 8 + f;
const colour = sq => ((sq % 8) + (sq >> 3)) % 2; // 0 = dark (a1), 1 = light

// Turn the board upside down and swap colours, so black's checks can reuse white's code.
function flip(b) {
  const out = Array(64).fill(null);
  for (let s = 0; s < 64; s++) {
    const p = b[s];
    if (p) out[at(s % 8, 7 - (s >> 3))] = p === p.toUpperCase() ? p.toLowerCase() : p.toUpperCase();
  }
  return out;
}

// Smallest number of captures that explains where white's pawns stand, or Infinity if impossible.
// Each pawn started on its own file; one moving from file o to file f needed |f - o| captures.
function pawnCaptures(b) {
  const pawns = []; // [file, rank]
  for (let s = 0; s < 64; s++) if (b[s] === 'P') pawns.push([s % 8, s >> 3]);
  pawns.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  // Best matching of pawns (left to right) to starting files (left to right): small dynamic programme.
  // best[i][o] = fewest captures for the first i pawns using only starting files below o.
  const n = pawns.length;
  const best = Array.from({ length: n + 1 }, () => Array(9).fill(Infinity));
  for (let o = 0; o <= 8; o++) best[0][o] = 0;
  for (let i = 1; i <= n; i++) {
    const [f, r] = pawns[i - 1];
    for (let o = 1; o <= 8; o++) {
      best[i][o] = best[i][o - 1]; // starting file o-1 not used
      const from = o - 1, cost = Math.abs(f - from);
      if (cost > r - 1) continue; // each capture also moves the pawn one rank up
      best[i][o] = Math.min(best[i][o], best[i - 1][o - 1] + cost);
    }
  }
  return best[n][8];
}

// Problems with white's pieces (call on a flipped board for black). Returns a list of short reasons.
// `side` only changes the square names in the messages (black's checks run on a flipped board).
function whiteProblems(b, side) {
  const out = [];
  const name = (f, r) => 'abcdefgh'[f] + (side === 'black' ? 8 - r : r + 1);
  const count = p => b.filter(x => x === p).length;
  const pawnOn = (f, r) => b[at(f, r)] === 'P';

  // no promotions
  if (count('Q') > 1 || count('R') > 2 || count('N') > 2 || count('B') > 2 || count('P') > 8) out.push('too many pieces');

  // bishops
  const bishops = [];
  for (let s = 0; s < 64; s++) if (b[s] === 'B') bishops.push(s);
  if (bishops.length === 2 && colour(bishops[0]) === colour(bishops[1])) out.push('two same-coloured bishops');
  for (const s of bishops) {
    const home = colour(s) === 0 ? at(2, 0) : at(5, 0); // dark-squared bishop starts on c1, light on f1
    const [x, y] = colour(s) === 0 ? [1, 3] : [4, 6]; // b2/d2 or e2/g2
    if (s !== home && pawnOn(x, 1) && pawnOn(y, 1)) out.push('bishop could never have left ' + name(colour(s) === 0 ? 2 : 5, 0));
  }

  // rooks and queens off the back rank need a way out
  let allHome = true;
  for (let f = 0; f < 8; f++) if (!pawnOn(f, 1)) allHome = false;
  for (let s = 8; s < 64; s++) {
    if ((b[s] === 'R' || b[s] === 'Q') && allHome) { out.push('rook/queen could never have left the back rank'); break; }
  }

  // pawns that changed file
  const missing = 16 - b.filter(x => x && x === x.toLowerCase()).length; // enemy units gone
  const caps = pawnCaptures(b);
  if (caps > missing) out.push(caps === Infinity ? 'impossible pawn structure' : `pawns need ${caps} capture(s), only ${missing} enemy unit(s) missing`);

  // Game stage: pieces traded off and active, but pawns hardly touched, doesn't happen in real games.
  // By the time many pieces are gone, most pawns have moved, and the d- or e-pawn nearly always has.
  // (Only checked once at least 4 pieces are off the board; earlier it's still the opening.)
  const traded = 14 - b.filter(x => x && 'QRBNqrbn'.includes(x)).length; // pieces off the board, both sides
  if (traded >= 4) {
    const home = [...Array(8).keys()].filter(f => pawnOn(f, 1)).length;
    const maxHome = traded >= 8 ? 4 : 5;
    if (home > maxHome) out.push(`${home} pawns still at home after ${traded} pieces were traded (at most ${maxHome})`);
    if (pawnOn(3, 1) && pawnOn(4, 1)) out.push(`${name(3, 1)} and ${name(4, 1)} pawns both still at home`);
    const pawns = b.map((x, s) => (x === 'P' ? s >> 3 : -1)).filter(r => r >= 0);
    if (pawns.length && !pawns.some(r => r >= 3)) out.push('no pawn has got past the 3rd rank');
  }

  // castling
  const k = b.indexOf('K');
  if ((k === at(6, 0) || k === at(7, 0)) && b[at(7, 0)] === 'R') out.push('castled kingside with the ' + name(7, 0) + ' rook still in the corner');
  if ((k === at(1, 0) || k === at(0, 0)) && b[at(0, 0)] === 'R') out.push('castled queenside with the ' + name(0, 0) + ' rook still in the corner');
  return out;
}

// All problems with a position; an empty list means it could have come from a real game.
function problems(b) {
  return whiteProblems(b, 'white').map(p => 'white: ' + p).concat(whiteProblems(flip(b), 'black').map(p => 'black: ' + p));
}

module.exports = { problems, pawnCaptures, flip };
