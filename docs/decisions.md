# Design decisions — Knight · Simple (v0.6 – v0.9)

Why the Simple puzzle bank looks the way it does. Each round: what the player noticed, what we measured,
what changed, and what we deliberately did *not* do. `CLAUDE.md` has the short version of the rules; this
file keeps the reasoning, so the same mistakes aren't repeated when other pieces and motifs are added.

Tools used for every round (both Node, in `tools/`):
- `node tools/audit-bank.js [file]`: counts rule failures and the mix of puzzles (king forks, backward forks,
  two knights, pieces forked). Run it on the old bank to size a problem, and on the new bank before pushing.
- `node tools/sample-image.js OUT.png [COUNT] [SEED] [file]`: 12 positions as one picture, shown to the
  player before anything is pushed.

## v0.6 — impossible positions, too many king forks

**Noticed:** a black dark-squared bishop on b4 while e7 and g7 were still at home: that bishop could never
have left f8. Also: most forks involved the king.

**Measured:** 116 of the 401 positions failed new "could this have come from a real game?" checks:
98 bishops that could never have left home, 41 castled kings with the corner rook still beside them,
1 rook out with every pawn at home. About 64% of forks involved the king.

**Changed:** `tools/plausible.js`, separate from the generator so every future generator can use it:
- a bishop away from home needs one of its two pawns moved (c1: b2/d2, f1: e2/g2; c8/f8 the same);
- rooks/queens off the back rank need at least one 2nd-rank pawn moved;
- pawns on another file, or doubled, need captures, never more than the enemy units missing
  (worked out as the cheapest way to match pawns to their starting files);
- no more pieces than at the start (no promotions);
- a king on g1/h1 (a1/b1) can't have that corner's rook still beside it.
King forks capped at 40% (`KING_SHARE`). Bank regenerated.

**Considered:** the rules are rules of thumb, not a proof that a position is reachable. Known gaps: a rook
sliding past a king on the back rank, odd corners like a queen tucked into a8 behind its rook.
Every rule gives the same answer on the mirrored board, because the trainer mirrors half the time.
The pawn rule never fired on this bank (the generator never moved pawns sideways); it's a safeguard.

## v0.7 — "middlegame pieces, opening pawns"

**Noticed:** positions that were possible but very unlikely: pieces developed and traded, while long pawn
chains sat untouched (example: black with b7, c7, d7, g7, h7 at home after 10 pieces were traded).

**Measured:** 332 of 410 positions failed the new rules. It was a generator habit, not a few bad puzzles:
about half the pawns were placed on their starting squares. Average pawns at home per side: 4.0.

**Changed:** "game stage" rules in `plausible.js`, only once at least 4 pieces are off the board
(before that it's the opening, and untouched pawns are normal):
- at most 5 pawns per side at home, at most 4 once 8+ pieces are traded;
- the d- and e-pawn not both at home;
- at least one pawn past its 3rd rank.
And the generator itself places pawns further up (shield pawns mostly home, d/e pawns nearly always moved).
Average pawns at home per side: 2.6.

**Considered:** fix the generator, not just the filter. A filter that throws away most candidates hides
that the generator's idea of a position is wrong. The thresholds are judgement, not data (no game
database was reachable); an ordinary endgame structure and a normal opening are in the tests as anchors.

## v0.8 — the puzzle was really "save your knight"

**Noticed:** a fork (Nb4 on a rook and bishop) that by itself only traded a knight for a protected bishop.
It still won, because the knight on d3 was attacked by a pawn: moving it also unleashed an attack on a
black knight. The player liked slightly richer puzzles like that in general, but not when "avoid losing the
knight" is the main point. The trainer is about *seeing* the fork.

**First attempt (wrong):** banned every position where the knight was attacked at all (161 of 410).
The player corrected this: attacked but safely protected is fine; only a knight black can actually *win* is
a problem.

**Changed:** `exchangeGain` in `tools/chess.js` plays out the captures on one square (cheapest piece first,
either side may stop). A position is rejected if black would come out ahead by taking the white knight:
e.g. a pawn attacking it, or too few protectors. 22 of 410 positions failed; the 139 wrongly removed
positions came back.

**Considered and not done:** "the fork alone must win" (taking the leftover target must be worth 2 points by
itself). It would remove about 32 positions, but those are exactly the slightly richer puzzles the player
likes. Lesson: ask which extra ideas are welcome before banning them; the engine only knows a move wins,
not why.

## v0.9 — every fork went forward, never two knights

**Noticed:** every puzzle pushed the knight forward, and there was always exactly one white knight.

**Measured:** 396 of 410 forks were forward moves; 0 positions had a second white knight.
Like the king forks, nothing was wrong with any single puzzle, but a pattern the player can learn without
seeing the fork spoils the training.

**Changed:**
- The forking knight may start above the fork square and jump backwards (it can start up to the 7th rank).
- White sometimes has a second knight (black then gets one extra minor piece, to keep material level).
- Quotas: at least 30% backward forks (`BACK_SHARE`), at least 40% two-knight positions (`TWO_SHARE`),
  still at most 40% king forks. The generator takes optional shares (`COUNT SEED BACK TWO`) to top up a bank.
- Both white knights can be moved in the trainer; only the forking one solves it, moving the other is a
  wrong move. In a real game you also have to choose the knight. The bank format became `FEN|from-to`
  so it says which knight forks.
- Neither white knight may be winnable by black at the start (the v0.8 rule, for both).
- Generator placement fixed rather than filtered: black pawns and pieces aren't put where they could win a
  white knight. Before that, most backward and two-knight candidates were thrown away.

**Result:** 229 new positions + 181 kept from v0.8. 32% backward, 43% two knights, 39% king forks.

**Open points to watch:** the second knight is placed early and avoids touching pieces, so with enough play
the "other" knight might feel like decoration; knights side by side on the edge (h5/h6) look artificial.

## v0.12 — What's hanging? · Simple (first version)

Built with the lessons above from the start; these are the numbers from building it.

**Generator, not filter:** the first builder placed the armies without making sure the planted pieces (the
free piece, the piece that takes it) were in them, and only 362 of 20,000 builds succeeded; of those, about
82% then failed a "real game" rule. Fixed in the builder: armies always include the planted types, planted
pawns never double or make a 9th pawn, bishops go on different colours and only where their pawns have moved,
no rook in the corner beside the castled king, the d/e pawns aren't both at home and some pawn gets past its
3rd rank (a pawn is pushed if needed). After that 98% of built positions pass `plausible.js`.

**Mix:** the first bank had 85% forward captures (free pieces always sat in black's half). Free pieces now
sometimes invade (middle of the board, white's half), with a quota: at least 30% backward or sideways
(`BACK_SHARE`). The free piece and the taker are picked first (`HANG_MIX`, `TAKER_MIX`). At most 3 white
pieces may hit the free piece (one position had 5: too obvious).

**Clean motif:** every capture other than the answer takes a protected piece, so a wrong capture always has
protectors to outline; black can't win any white piece and has no threats; every capture of the free piece
wins it (no hidden catch), none is a mate. Captures that would leave white's king in check don't count as
moves on the page (the piece slides back), and the tests check the page and the engine agree on every capture.

**Spotted in the sample:** 51 of 360 positions had a queen tucked into a corner (a8/h8/a1/h1). Possible, rare
in real games; the builder no longer puts queens in corners, those 51 were dropped and the bank topped up.

**Open points to watch:** busy clusters of pieces on one wing; a few black kings walked to the centre
(14 of 360); a white king occasionally takes (1 of 360).

## General lessons (also in CLAUDE.md)

1. Legal isn't enough: positions must look like they came from a real game. Shared rules go in `plausible.js`.
2. Fix the generator, don't only filter.
3. Audit the whole bank with numbers; one spotted puzzle usually means many.
4. Keep the game stage consistent (pieces, pawns, material at the same moment of a game).
5. Watch the mix: target, direction, number of pieces. Cap or require shares when one kind dominates.
6. Check that the motif being trained is what the player has to see, not a different one (saving a piece).
   Richer puzzles with a second idea are welcome; ask before banning a kind of puzzle.
7. Every rule must hold for the mirrored board.
8. Show a 12-position sample image before pushing, and point out the oddities yourself.
9. When the player corrects a rule, re-check what the first version removed (v0.8: 139 positions came back).
