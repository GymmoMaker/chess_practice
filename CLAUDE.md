# Chess Practice (Fork Trainer) — Project Context

Notes for Claude (or any AI assistant). The player explains ideas, the assistant does the coding. Explain IT things in basic terms. Act as a sparring partner: be critical where it helps, without disagreeing for its own sake.

Last updated: 2026-12-04

## Project purpose

A personal trainer for the "seeing" skill in chess: recognising forks, over and over, starting with very basic knight forks. Since v0.10 also other motifs, starting with hanging pieces ("What's hanging?"); a mixed mode is planned once several motifs exist (player's choice: build the separate modes first). The player found that chess.com and lichess puzzles ramp up too quickly (multi-move lines, complications). This app deliberately stays at the simplest level: one white knight, two black pieces, one move.

**Keep it clean.** Everything on screen should serve the fork. Don't add clutter, extra pieces, menus, or multi-move puzzles unless the player asks for them.

## Structure (since v0.4)

Title screen "Chess Practice" (v0.10; was "Fork Trainer") → group **Forks**: six choices (Pawn, Knight, Bishop, Rook, Queen, King Forks); group **Free pieces**: What's hanging?. Each opens three levels: Basic, Simple, Advanced. Working so far: **Knight · Basic**, **Knight · Simple**, **What's hanging? · Basic**, **What's hanging? · Simple**; every other level shows "Coming soon". `PIECES` and `OTHERS` in `menu.js`.

What the levels mean (player's definitions, apply to every piece):
- **Basic**: bare basics, positions needn't be legal; only the forking piece and the targets. Pure visualisation of the fork.
- **Simple**: more pieces, legal positions with pieces in logical places (not scattered randomly), on a representative board. The answer is still just a fork that wins material: no tricks, no gimmicks.
- **Advanced**: placeholder for trickier positions; the player hasn't defined it yet. Which levels work is the `READY` list in `menu.js`.

Navigation uses the part after `#` in the address (`#knight`, `#knight-basic`, `#hanging-basic`), so the browser back button and refreshing work. Opening a trainer resets its score. "← Menu" under the board goes back to that piece's levels.

`app.js` plays any level that gives it a puzzle `{ movers: [{sq, type}], others: [{sq, type, white}], solutions: [{from, to}] }` (see `SOURCES` in `app.js`). `movers` are the white pieces the player can pick up (the knights in fork trainers, every white piece in What's hanging?); a move only counts if it's one of the solutions, so moving the wrong piece is a wrong move. Which squares count as a move at all is `moverMoves` (fork trainers: knight jumps, not onto own pieces; What's hanging?: captures only). New piece types for fork trainers need their own moves there.

## What's hanging? · Basic (v0.10)

Logic in `hanging.js` (pure, Node-loadable). Same spirit as Knight · Basic: not a legal game, no kings, only what serves the motif.
- 2-3 white and 3-4 black pieces. Exactly one black piece is hanging (attacked by white, protected by nothing black); every white piece attacking it is a solution.
- At least one **trap**: a protected black piece white can take, but only with a more valuable piece (loses material). Wrong capture → red square, and the protectors outlined in red (`.guard`).
- Rejected positions: black attacks any white piece (before or after the capture: "save your piece" isn't the puzzle); a protected piece takeable by a cheaper or equal piece (wins material or trades: a different lesson, and ambiguous).
- Each side at most its starting pieces (1Q, 2R, 2N, 2B on different colours). White pawns ranks 2-6, black ranks 3-7.
- Mix balanced by picking the taker type and the hanging type first (`TAKER_MIX`, `HANGING_MIX`); `tests/logic.js` checks no type is above 40%. A hanging black queen stays rare (a black queen nearly always attacks something white).
- Only captures count as moves; dragging to an empty square slides back silently.
- A taken piece disappears the moment the taking piece lands, like online chess (v0.11; before, the taker sat on top of it until the next puzzle): at once after a drag, after the slide (`SLIDE`) after a tap. After a wrong capture it comes back with the reset.
- Sample picture: `node tools/sample-image.js OUT.png 12 SEED hanging-basic`.

## What's hanging? · Simple (v0.12)

- Bank `puzzles/hanging-simple.js` (`window.HANGING_SIMPLE`, `FEN|from-to,...` = every capture that wins the free piece), mirrored half the time like Knight · Simple. Made offline: `node tools/generate-hanging-simple.js COUNT SEED [BACK_SHARE]` (~3-4 s per position; run two in parallel). Audit: `node tools/audit-bank.js hanging [FILE]`. Sample: `node tools/sample-image.js OUT.png 12 SEED hanging-simple`.
- Builder plants the motif (free black piece, a white piece that hits it, a trap) into a Knight-Simple-style position, applying the plausible.js rules while placing (bishop needs a pawn moved, no rook in the corner beside the castled king, no queen in a corner, d/e not both home, a pawn past the 3rd rank, no doubled/9th planted pawn). 98% of builds pass plausible.js.
- `check`: legal, plausible, level material (±1 pawn), free piece unprotected; black can't win a white piece and has no threats; every capture of the free piece wins its full value, none mates; 1-3 pieces can take it; every other capture takes a protected piece; at least one capture loses material (trap); no other white move wins anything.
- Mix: `HANG_MIX`/`TAKER_MIX` picked first; at least 30% backward/sideways captures (`BACK_SHARE`; first bank was 85% forward); tests: no free-piece type above 40%.
- Page: every white piece including the king is movable; only legal captures count (`H.leavesKingAttacked`; never the black king). `tests/logic.js` checks the page's capture list equals the engine's for every bank position.

## Knight · Simple

- Positions come from a ready-made bank, `puzzles/knight-simple.js` (about 400 entries of `FEN|winning knight moves`, e.g. `...|d3-e5`), shown mirrored left-to-right half the time. It's a `.js` file, not `.json`, so it also loads when `index.html` is opened straight from disk.
- The bank is made offline: `node tools/generate-knight-simple.js COUNT SEED [BACK_SHARE TWO_SHARE]` (seconds per position, much slower for the backward and two-knight quotas; run two in parallel with different seeds). It uses the small engine in `tools/chess.js` (legal moves, check, material search; no castling or en passant).
- Every position must pass: legal (one king each, nobody in check, kings apart, no pawns on rank 1/8, bishops on opposite colours); material within a pawn; the fork square is safe and not a capture; the knight hits two of K/Q/R/B; black has no threats of its own; black can't win the white knight at the start (v0.8: attacked by a pawn, or not protected enough; attacked but safely protected is fine — `exchangeGain` in `tools/chess.js`); the fork wins at least the exchange (2 points) after black's best defence, but isn't a mate; **no other white move wins anything**. Another knight square only counts as a second solution if it's also a real fork that wins.
- **Could it have come from a real game?** (`tools/plausible.js`, rules of thumb, not a full proof): a bishop away from home needs one of its two pawns moved (c1: b2/d2, f1: e2/g2, same for c8/f8); rooks/queens off the back rank need at least one 2nd-rank pawn moved; pawns that switched files or are doubled need captures, never more than the enemy units missing; no extra pieces (no promotions); a king on g1/h1 (or a1/b1) can't have that corner's rook still beside it. **Game stage** (v0.7, once 4+ pieces are off the board): at most 5 pawns per side still at home (4 once 8+ pieces are traded), the d- and e-pawn not both at home, and at least one pawn past its 3rd rank. This removes "middlegame pieces with opening pawns" positions. The rules give the same answer for the mirrored board. Added in v0.6, after 116 of the 401 old positions failed them; the game-stage rules failed 332 of the v0.6 bank.
- **Fork variety**: at most 40% of positions are king forks (`KING_SHARE`); the rest fork two of Q/R/B. Player asked for this in v0.6 (before: about 64% king forks).
- **Knight direction and number** (v0.9): at least 30% of forks are backward knight moves (`BACK_SHARE`; before: 14 of 410), and at least 40% of positions have two white knights (`TWO_SHARE`; before: none). Either knight may be moved; only the forking one solves it. Neither white knight may be winnable by black at the start.
- Placement: kings mostly castled with pawn shields (mostly at home), d/e pawns nearly always moved, other pawns a mix of home and advanced, pieces mostly in their own half, similar material for both sides.

## Making positions look real (applies to every future generator)

Lessons from Knight · Simple (v0.6–v0.9); the full reasoning, numbers and rejected options are in `docs/decisions.md`. Use them for every new level, piece or puzzle type (not just forks), so the player doesn't have to catch the same problems again.

- **Legal is not enough; the player wants positions that could plausibly come from a real game.** Run every generated position through `tools/plausible.js` (it doesn't depend on the puzzle type). Add rules there rather than in one generator, so all generators get them.
- **Fix the generator, don't just filter.** A filter that rejects most candidates hides the fact that the generator's choices are unrealistic. When a new rule rejects a lot, change how pieces/pawns are placed too.
- **Audit the whole bank before showing it** (`node tools/audit-bank.js`), not just a few examples: count how many positions break each rule and report the numbers. A problem the player spots in one puzzle usually affects many (v0.7: 332 of 410).
- **Keep the "game stage" consistent**: the pieces, the pawns and the material should all fit the same moment of a game. Many pieces traded or well developed → pawns have moved too (central pawns first); untouched pawns → it's still the opening. Don't mix opening pawns with middlegame/endgame pieces.
- **Check what blocked pieces need**: bishops need their pawns moved, rooks/queens need a way off the back rank, a castled king has its rook beside it, pawns on new files need captures, no promotions.
- **Watch the mix of answers**, not just correctness: count puzzle types (e.g. king forks were 64% before the cap; 396 of 410 forks went forward; no position had a second knight). Set a target share when one type dominates. Ask "which way does the solution go, which pieces are always/never there?" — patterns the player can learn without seeing the motif spoil the training.
- **Mirroring**: the trainer mirrors boards left-to-right, so every rule must give the same answer for the mirrored board (tested in `tests/logic.js`).
- **Show the player a picture before pushing**: a 12-position sample image, unmirrored, with answers (`node tools/sample-image.js OUT.png`, needs Playwright). Look at it critically yourself first and mention the oddities that remain.
- **Check that the motif being trained is what the player has to see.** The engine only measures whether a move wins; it doesn't know *why*. v0.8: in 22 of 410 positions black could win the white knight at the start (e.g. a pawn attacking it), so "save the knight" was part of the puzzle. A knight that's attacked but safely protected is fine. Ask which extra ideas are allowed. The player *likes* a slightly richer position where the fork works because of a second idea (e.g. the fork plus a hanging piece) — keep those. What the player doesn't want is a different motif being the main thing to spot (like avoiding material loss); the trainer is about visualising the motif.
- **When the player corrects a rule, re-check what the first version removed**: v0.8's first attempt banned every attacked knight; 139 good positions had to come back.
- These are rules of thumb, not proof. Known gaps: pieces sliding past a king on the back rank, odd corners (a queen tucked into a8 behind a rook). Add a rule when the player flags something.

## Rules of the Knight · Basic trainer

- Board shows one white knight and two black pieces that can be forked in one knight move.
- The player drags the knight (or taps knight, then a square).
- Correct (the knight attacks both black pieces from its new square): positive jingle, then a new puzzle.
- Wrong (a legal knight move that doesn't fork both): negative jingle, then the same puzzle resets until solved.
- Dropping on a square the knight can't reach is not a move: the knight slides back silently.
- Positions need not be legal (no kings for both sides required).
- Any square that forks both pieces counts as correct, even if a puzzle happens to have more than one.

Puzzle generator choices (in `fork.js`):
- **Every fork must really win material** (at least a pawn) against black's best one-move defence: saving one piece, guarding the other (so NxB, RxN is just a trade and doesn't count), or stepping the king out of check. `forkGain` works this out; pieces count P1 N3 B3 R5 Q9. Mate/stalemate positions are skipped.
- If the knight can double-attack from more than one square, every one of those squares must also win, so any double attack the player finds is correct.
- Allowed pairs: K+Q, K+R, K+B, K+P, Q+R, R+R, R+B, R+P, B+P (`PAIRS`).
- Left out: two queens, two pawns (unrealistic); two bishops (a knight's two fork squares are always the same colour, so always same-coloured bishops); Q+B and Q+P (never wins, the queen escapes while guarding); black knights (could take the forking knight).
- Black pawns only on ranks 3-7.
- The knight never attacks a black piece at the start, and the fork square is always empty.
- The same position is never shown twice in a row.

## Files

- `index.html` — page structure
- `style.css` — board, pieces, feedback colours
- `fork.js` — pure fork puzzle logic (no page code), also loadable in Node for tests; holds `VERSION`
- `hanging.js` — pure What's hanging? logic: attacks, protectors, captures, generator
- `pieces/` — piece images and their license
- `puzzles/knight-simple.js`, `puzzles/hanging-simple.js` — the Simple puzzle banks
- `tools/` — Node-only helpers; the page doesn't load them: `chess.js` (engine), `plausible.js` ("real game" checks), `generate-knight-simple.js` and `generate-hanging-simple.js` (bank generators), `audit-bank.js` (rule failures and puzzle mix; `hanging` for the hanging bank), `sample-image.js` (12-position picture)
- `docs/decisions.md` — why the Simple banks look the way they do (Knight v0.6–v0.9, Hanging v0.12): what was noticed, measured, changed and rejected
- `menu.js` — title and level screens, switching screens
- `app.js` — board drawing, drag/tap input, Web Audio jingles (generated in code, no sound files), score line, sound toggle
- `tests/logic.js` — checks Knight Basic puzzles, the Simple bank (and fully rechecks a random 30 positions), What's hanging? Basic, and the Hanging Simple bank (rechecks 20); `tests/smoke.js` — browser check with Playwright

No build step, package manager, framework or external dependency. It must keep working by opening `index.html` directly. Look: chess.com-style green board (`#ebecd0` / `#739552`). Pieces are the "cardinal" SVG set from lichess (CC BY-NC-SA 4.0, credit in `pieces/LICENSE.md`); only the six images used are in `pieces/`. chess.com's own piece artwork isn't freely licensed, so don't copy it.

Version number: `VERSION` in `fork.js`, shown at the bottom of the page. Raise it with each new set of changes.

**GitHub is the source of truth.** Inspect the current repository before editing; don't rebuild from conversation snippets.

## Branch workflow

- `main` is the stable, approved version.
- `preview` is for changes the player has not approved yet. Start new work there.
- Make focused edits; preserve what works.
- Push to `preview`, ask the player to test, iterate until approved.
- Only then merge into `main` (prefer a pull request so the diff is reviewable).
- Never force-push either branch. Keep commits small and descriptive.

## Preview deployment

`.github/workflows/deploy-preview.yml` publishes the `preview` branch to GitHub Pages on every push to `preview`. GitHub Pages must be set to "Source: GitHub Actions" in the repository settings. After pushing, tell the player to wait for the deployment and refresh.

## Feedback to preserve

- v0.1 looked "extremely good". Player rejected forks that only trade the knight for a defended bishop, and unrealistic pairs (same-colour bishops, two queens). Forks that win a pawn are fine. (v0.2)
- Player approved v0.2 (merged to main). Asked for the chess.com default look; Unicode pieces looked odd. (v0.3)
- Player approved v0.3 (merged to main). Asked for a title screen with six piece choices and Basic/Simple/Advanced levels; current trainer = Knight · Basic, the rest placeholders. (v0.4)
- Player approved v0.4 (merged to main) and defined Basic / Simple / Advanced (see Structure). Knight · Simple built. (v0.5)
- Player spotted impossible Simple positions (black f8 bishop out with e7 and g7 still home) and too many king forks: added "real game" checks and a king-fork cap, bank regenerated. (v0.6)
- Player liked the v0.6 sample, then noticed possible-but-unlikely positions: pieces well developed and traded while long pawn chains sat untouched. Added the game-stage rules and moved generated pawns further up the board. (v0.7)
- Player found a v0.7 puzzle where the fork itself only traded N for a protected B; it won because the knight move also escaped a pawn attack, which left a black knight hanging. The player likes slightly richer ideas like that, but not "avoid losing the knight" as the main point: black now can never win the knight at the start. A knight that's attacked but protected is fine (first attempt wrongly banned every attack). (v0.8)
- Player noticed every fork moved the knight forwards and every position had one white knight; asked for backward forks and two knights, as in real games. Both white knights are movable. (v0.9)
- Player approved v0.6–v0.9 (merged to main).
- Player wanted a non-fork exercise next (king forks etc. less relevant) and picked "What's hanging?"; a mixed mode only once more modes exist. Built What's hanging? · Basic; title became "Chess Practice". (v0.10)
- Player liked v0.10 ("almost perfect"); taken pieces must disappear like in online chess, not stay under the taking piece. (v0.11)
- Player approved v0.10–v0.11 (merged to main) and asked for What's hanging? · Simple next. Built it (v0.12); found and fixed before showing: 85% forward captures, 51/360 queens in corners.
- Player approved v0.12 (merged to main).

## Testing checklist

Run before every push: `node tests/logic.js && node tests/smoke.js`. These show the logic is sound and that a right and a wrong move behave correctly in a browser; they are not a substitute for the player trying it.

Do not claim something was play-tested unless it was actually run and checked.

## Collaboration rules

1. Read this file and inspect the current branch and recent commits before editing.
2. Experimental work belongs on `preview`.
3. Make the smallest sensible change.
4. Explain what changed and what the player should test.
5. Update this file when a durable decision or piece of feedback is added. Keep it concise, not a transcript.
