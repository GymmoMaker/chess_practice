# Chess Practice

A tiny, distraction-free trainer for basic chess "seeing" skills. The title screen has two groups:

- **Forks**: six pieces (pawn, knight, bishop, rook, queen, king), each with Basic, Simple and Advanced levels.
- **Free pieces**: **What's hanging?**, spotting a black piece you can simply take.

So far **Knight Forks · Basic**, **Knight Forks · Simple** and **What's hanging? · Basic** are playable; the rest say "Coming soon".

## Knight Forks · Basic

The board shows one white knight and two black pieces. Move the knight to the one square where it attacks both black pieces at once.

- Right: a happy jingle, and a new position appears.
- Wrong: a low jingle, and the same position resets until you find it.

Each position is solved in a single knight move, and every fork really wins material (at least a pawn) whatever black does next. Forks that only trade the knight for a defended piece are never shown. Positions are not meant to be legal chess games; there are no kings for both sides or other pieces, so all the attention goes to the fork.

## Knight Forks · Simple

Real-looking, legal positions with more pieces on the board, checked to be the kind of position that could come from a real game (pieces could have got where they are, pawns fit the stage of the game). Kings are usually castled behind their pawns and pieces stand where they would in a game. The task is the same: find the knight fork that wins material. No other white move wins anything, and black can never simply win your knight, so the puzzle is about seeing the fork, not saving a piece.

Forks go forwards and backwards, and many positions have two white knights. Both can be moved; only the right knight on the right square counts. At most 40% of forks involve the king. Background: `docs/decisions.md`.

## What's hanging? · Basic

A few white and black pieces (no kings). Exactly one black piece is hanging: one of your pieces attacks it and no black piece protects it. Take it with any white piece that can.

- Every position also has at least one trap: a protected black piece you could take, but only by losing a more valuable piece. Taking it is a wrong move, and the black pieces protecting it are outlined in red, so you see what you missed.
- Only captures count. Dragging a piece to an empty square just slides it back.
- Black never attacks any of your pieces (before or after you take), so the puzzle is "what can I take?", not "what do I save?".
- Each side has at most the pieces it starts with (one queen, two rooks, two knights, two bishops on different colours).
- The mix is balanced: the free piece and the piece that takes it vary (pawn, knight, bishop, rook, sometimes the queen).

## Play

Open `index.html` in a modern browser. No installation, build step, or server is needed. The latest preview is also published to GitHub Pages whenever the `preview` branch changes.

Drag a white piece to a square, or tap the piece and then tap a square. Dropping a piece on a square it can't reach is ignored, so it just slides back without counting as a wrong move.

Browsers only allow sound after your first click or tap on the page.

## Project structure

```text
chess_practice/
├── index.html   # Page structure
├── style.css    # Board and piece styling
├── pieces/     # Piece images (see pieces/LICENSE.md)
├── menu.js      # Title and level screens
├── hanging.js   # What's hanging?: attacks, protection, puzzle generator
├── puzzles/     # Ready-made positions for Knight · Simple
├── tools/       # Chess engine, real-game checks, generator, audit and sample image (Node only)
├── docs/        # Design decisions
├── fork.js      # Fork puzzle logic: knight moves, fork check, puzzle generator
├── app.js       # Board drawing, dragging, sounds, scores
├── tests/       # Automatic checks
├── CLAUDE.md    # Notes for the AI assistant
└── README.md
```

## Checks

```sh
node tests/logic.js    # checks thousands of generated puzzles (forks and What's hanging?)
node tests/smoke.js    # opens the page in a browser and plays a right and a wrong move (needs Playwright)
```

## Credits

Piece images: "cardinal" set by sadsnake1, from lichess.org, licensed CC BY-NC-SA 4.0. See `pieces/LICENSE.md`.
