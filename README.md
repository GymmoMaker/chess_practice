# Fork Trainer

A tiny, distraction-free trainer for spotting **forks** in chess. The title screen lists six pieces (pawn, knight, bishop, rook, queen, king), each with Basic, Simple and Advanced levels. So far **Knight Forks · Basic** and **Knight Forks · Simple** are playable; the rest say "Coming soon".

## Knight Forks · Basic

The board shows one white knight and two black pieces. Move the knight to the one square where it attacks both black pieces at once.

- Right: a happy jingle, and a new position appears.
- Wrong: a low jingle, and the same position resets until you find it.

Each position is solved in a single knight move, and every fork really wins material (at least a pawn) whatever black does next. Forks that only trade the knight for a defended piece are never shown. Positions are not meant to be legal chess games; there are no kings for both sides or other pieces, so all the attention goes to the fork.

## Knight Forks · Simple

Real-looking, legal positions with more pieces on the board. Kings are usually castled behind their pawns and pieces stand where they would in a game. The task is the same: find the knight fork that wins material. There are no tricks, and in every position no other white move wins anything. Only the knight can be moved.

## Play

Open `index.html` in a modern browser. No installation, build step, or server is needed. The latest preview is also published to GitHub Pages whenever the `preview` branch changes.

Drag the knight to a square, or tap the knight and then tap a square. Dropping the knight on a square it can't reach is ignored, so the knight just slides back without counting as a wrong move.

Browsers only allow sound after your first click or tap on the page.

## Project structure

```text
chess_practice/
├── index.html   # Page structure
├── style.css    # Board and piece styling
├── pieces/     # Piece images (see pieces/LICENSE.md)
├── menu.js      # Title and level screens
├── puzzles/     # Ready-made positions for Knight · Simple
├── tools/       # Chess engine and generator for those positions (Node only)
├── fork.js      # Puzzle logic: knight moves, fork check, puzzle generator
├── app.js       # Board drawing, dragging, sounds, scores
├── tests/       # Automatic checks
├── CLAUDE.md    # Notes for the AI assistant
└── README.md
```

## Checks

```sh
node tests/logic.js    # checks thousands of generated puzzles
node tests/smoke.js    # opens the page in a browser and plays a right and a wrong move (needs Playwright)
```

## Credits

Piece images: "cardinal" set by sadsnake1, from lichess.org, licensed CC BY-NC-SA 4.0. See `pieces/LICENSE.md`.
