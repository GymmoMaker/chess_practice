# Fork Trainer — Project Context

Notes for Claude (or any AI assistant). The player explains ideas, the assistant does the coding. Explain IT things in basic terms. Act as a sparring partner: be critical where it helps, without disagreeing for its own sake.

Last updated: 2026-12-02

## Project purpose

A personal trainer for the "seeing" skill in chess: recognising very basic knight forks, over and over. The player found that chess.com and lichess puzzles ramp up too quickly (multi-move lines, complications). This app deliberately stays at the simplest level: one white knight, two black pieces, one move.

**Keep it clean.** Everything on screen should serve the fork. Don't add clutter, extra pieces, menus, or multi-move puzzles unless the player asks for them.

## Structure (since v0.4)

Title screen "Fork Trainer" → six choices: Pawn, Knight, Bishop, Rook, Queen, King Forks → each opens three levels: Basic, Simple, Advanced. Only **Knight · Basic** works so far (the trainer below); every other level shows "Coming soon". Which levels work is the `READY` list in `menu.js`.

Navigation uses the part after `#` in the address (`#knight`, `#knight-basic`), so the browser back button and refreshing work. Opening a trainer resets its score. "← Menu" under the board goes back to that piece's levels.

When building a new trainer: decide with the player what Basic / Simple / Advanced mean for that piece before coding. The current trainer code (`app.js`, `fork.js`) is knight-specific.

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
- `fork.js` — pure puzzle logic (no page code), also loadable in Node for tests
- `pieces/` — piece images and their license
- `menu.js` — title and level screens, switching screens
- `app.js` — board drawing, drag/tap input, Web Audio jingles (generated in code, no sound files), score line, sound toggle
- `tests/logic.js` — checks generated puzzles; `tests/smoke.js` — browser check with Playwright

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

## Testing checklist

Run before every push: `node tests/logic.js && node tests/smoke.js`. These show the logic is sound and that a right and a wrong move behave correctly in a browser; they are not a substitute for the player trying it.

Do not claim something was play-tested unless it was actually run and checked.

## Collaboration rules

1. Read this file and inspect the current branch and recent commits before editing.
2. Experimental work belongs on `preview`.
3. Make the smallest sensible change.
4. Explain what changed and what the player should test.
5. Update this file when a durable decision or piece of feedback is added. Keep it concise, not a transcript.
