// Board, input, sounds and scores for every trainer. Puzzle rules live in fork.js (forks) and hanging.js
// ("What's hanging?"), screens and navigation in menu.js.
(function () {
  'use strict';

  const F = window.Fork;
  const H = window.Hanging;
  // Piece images in pieces/ (see pieces/LICENSE.md). w = white, b = black.
  const pieceImage = (type, color) => `pieces/${color === 'white' ? 'w' : 'b'}${type.toUpperCase()}.svg`;
  const GOOD_PAUSE = 850;  // ms to show a correct fork before the next puzzle
  const BAD_PAUSE = 650;   // ms to show a wrong move before resetting
  const SLIDE = 180;       // ms a piece takes to slide to a square (matches style.css)

  const board = document.getElementById('board');
  const statsEl = document.getElementById('stats');
  const soundBtn = document.getElementById('sound');
  document.getElementById('version').textContent = 'v' + F.VERSION;

  const squares = [];
  let mode = 'knight-basic';
  // { movers: [{ sq, type }], others: [{ sq, type, white }], solutions: [{ from, to }] }
  // movers are the white pieces the player can pick up (the knights in a fork trainer, every white piece in
  // "What's hanging?"); a solution says which piece goes where.
  let puzzle = null;
  let moverEls = [];       // one element per movable white piece, same order as puzzle.movers
  let otherEls = [];       // every other piece
  let locked = false;      // true while feedback is showing
  let selected = -1;       // index of the piece picked up by tapping, or -1
  let drag = null;
  let timer = null;        // pending 'next puzzle' or 'reset' step
  let solved = 0, streak = 0;
  let soundOn = true;
  try { soundOn = localStorage.getItem('forkTrainerSound') !== 'off'; } catch (e) { /* storage unavailable */ }

  // ---------- board ----------

  function buildBoard() {
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const sq = (7 - row) * 8 + col;
        const el = document.createElement('div');
        el.className = 'sq ' + ((row + col) % 2 === 0 ? 'light' : 'dark');
        if (row === 7) el.insertAdjacentHTML('beforeend', `<span class="coord file">${'abcdefgh'[col]}</span>`);
        if (col === 0) el.insertAdjacentHTML('beforeend', `<span class="coord rank">${8 - row}</span>`);
        squares[sq] = el;
        board.appendChild(el);
      }
    }
  }

  function placePiece(el, sq) {
    el.style.left = (sq % 8) * 12.5 + '%';
    el.style.top = (7 - Math.floor(sq / 8)) * 12.5 + '%';
  }

  function makePiece(type, color, sq) {
    const el = document.createElement('div');
    el.className = 'piece ' + color;
    el.dataset.piece = type;
    const img = document.createElement('img');
    img.src = pieceImage(type, color);
    img.alt = (color === 'white' ? 'white ' : 'black ') + { n: 'knight', k: 'king', q: 'queen', r: 'rook', b: 'bishop', p: 'pawn' }[type];
    img.draggable = false;
    el.appendChild(img);
    placePiece(el, sq);
    board.appendChild(el);
    return el;
  }

  function clearMarks() {
    for (const el of squares) el.classList.remove('from', 'good', 'bad', 'hit', 'guard');
  }

  function squareAt(x, y) {
    const r = board.getBoundingClientRect();
    const col = Math.floor((x - r.left) / (r.width / 8));
    const row = Math.floor((y - r.top) / (r.height / 8));
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return (7 - row) * 8 + col;
  }

  // ---------- puzzles ----------

  // Basic: made up on the spot by fork.js (bare board, two black pieces).
  let lastBasic = null;
  function basicPuzzle() {
    lastBasic = F.generatePuzzle(lastBasic);
    return {
      movers: [{ sq: lastBasic.knight, type: 'n' }],
      others: lastBasic.targets.map(t => ({ sq: t.sq, type: t.type, white: false })),
      solutions: F.solutions(lastBasic).map(to => ({ from: lastBasic.knight, to })),
    };
  }

  // Simple: real-looking positions from a ready-made bank (puzzles/knight-simple.js, puzzles/hanging-simple.js).
  // Each entry is "board in FEN notation|winning moves" (e.g. "d3-e5"). Half the time the board is
  // mirrored left-to-right, which keeps it a legal position and doubles the variety.
  // Returns every piece and the solutions; the caller says which white pieces can be moved.
  const lastPicked = {};
  function fromBank(name) {
    const bank = window[name];
    let i;
    do { i = Math.floor(Math.random() * bank.length); } while (bank.length > 1 && i === lastPicked[name]);
    lastPicked[name] = i;
    const [fen, sols] = bank[i].split('|');
    const flip = Math.random() < 0.5;
    const fix = sq => (flip ? (sq & ~7) | (7 - (sq % 8)) : sq);
    const pieces = [];
    fen.split('/').forEach((row, r) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { f += Number(ch); continue; }
        pieces.push({ sq: fix((7 - r) * 8 + f), type: ch.toLowerCase(), white: ch === ch.toUpperCase() });
        f++;
      }
    });
    const square = n => fix(n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8);
    return { pieces, solutions: sols.split(',').map(m => ({ from: square(m.slice(0, 2)), to: square(m.slice(3, 5)) })) };
  }

  // Knight · Simple: only the white knights can be moved.
  function simplePuzzle() {
    const { pieces, solutions } = fromBank('KNIGHT_SIMPLE');
    const knights = pieces.filter(p => p.white && p.type === 'n');
    return { movers: knights.map(p => ({ sq: p.sq, type: 'n' })), others: pieces.filter(p => !knights.includes(p)), solutions };
  }

  // What's hanging? · Simple: every white piece (the king too) can be moved.
  function hangingSimplePuzzle() {
    const { pieces, solutions } = fromBank('HANGING_SIMPLE');
    return {
      movers: pieces.filter(p => p.white).map(p => ({ sq: p.sq, type: p.type })),
      others: pieces.filter(p => !p.white),
      solutions,
    };
  }

  // What's hanging? · Basic: made up on the spot by hanging.js. Every white piece can be picked up.
  let lastHanging = null;
  function hangingPuzzle() {
    lastHanging = H.generatePuzzle(lastHanging);
    return {
      movers: lastHanging.pieces.filter(p => p.white).map(p => ({ sq: p.sq, type: p.type })),
      others: lastHanging.pieces.filter(p => !p.white),
      solutions: lastHanging.solutions,
    };
  }

  const SOURCES = {
    'knight-basic': basicPuzzle, 'knight-simple': simplePuzzle,
    'hanging-basic': hangingPuzzle, 'hanging-simple': hangingSimplePuzzle,
  };
  const isHanging = () => mode.startsWith('hanging');

  const allPieces = () => puzzle.movers.map(m => ({ ...m, white: true })).concat(puzzle.others);

  // Squares piece number i may move to. Fork trainers: knight jumps, not onto its own pieces.
  // What's hanging?: only captures count, so only squares with a black piece it attacks; never the black king,
  // and never a capture that leaves white's own king in check (as in a real game, the piece just slides back).
  function moverMoves(i = 0) {
    const m = puzzle.movers[i];
    if (isHanging()) {
      const pieces = allPieces();
      return H.attacks({ ...m, white: true }, pieces)
        .filter(sq => pieces.some(p => !p.white && p.type !== 'k' && p.sq === sq))
        .filter(sq => !H.leavesKingAttacked(pieces, m.sq, sq));
    }
    const own = sq => puzzle.movers.some(k => k.sq === sq) || puzzle.others.some(p => p.white && p.sq === sq);
    return F.knightTargets(m.sq).filter(sq => !own(sq));
  }

  function newPuzzle() {
    puzzle = SOURCES[mode]();
    for (const el of otherEls.concat(moverEls)) el.remove();
    otherEls = puzzle.others.map(p => makePiece(p.type, p.white ? 'white' : 'black', p.sq));
    moverEls = puzzle.movers.map((m, i) => {
      const el = makePiece(m.type, 'white', m.sq);
      el.classList.add('movable');
      el.addEventListener('pointerdown', e => onPieceDown(e, i));
      el.addEventListener('pointermove', e => onPieceMove(e, i));
      el.addEventListener('pointerup', e => onPieceUp(e, i));
      el.addEventListener('pointercancel', () => onPieceCancel(i));
      return el;
    });
    clearMarks();
    selected = -1;
    locked = false;
  }

  // Move a piece without the sliding animation.
  function jumpPiece(el, sq) {
    el.classList.add('instant');
    placePiece(el, sq);
    void el.offsetWidth; // apply the position before turning the animation back on
    el.classList.remove('instant');
  }

  function tryMove(i, sq, dropped) {
    const pieceEl = moverEls[i];
    const from = puzzle.movers[i].sq;
    selected = -1;
    clearMarks();
    if (sq === null || !moverMoves(i).includes(sq)) {
      // Not a move that counts: slide back (or stay), no sound, not counted.
      placePiece(pieceEl, from);
      return;
    }
    locked = true;
    if (dropped) jumpPiece(pieceEl, sq); else placePiece(pieceEl, sq);
    // A taken piece leaves the board the moment the taking piece lands, as in online chess:
    // straight away after a drag, at the end of the slide after a tap.
    const captured = otherEls.find((el, k) => puzzle.others[k].sq === sq);
    let captureTimer = null;
    if (captured) {
      if (dropped) captured.classList.add('captured');
      else captureTimer = setTimeout(() => captured.classList.add('captured'), SLIDE);
    }

    if (puzzle.solutions.some(m => m.from === from && m.to === sq)) {
      solved++; streak++;
      squares[sq].classList.add('good');
      if (!isHanging()) {
        // outline the forked pieces (pawns only when the fork is on a pawn)
        const hit = puzzle.others.filter(p => !p.white && F.knightAttacks(sq, p.sq));
        const big = hit.filter(p => p.type !== 'p');
        for (const p of big.length >= 2 ? big : hit) squares[p.sq].classList.add('hit');
      }
      playGood();
      updateStats();
      timer = setTimeout(newPuzzle, GOOD_PAUSE);
    } else {
      streak = 0;
      squares[sq].classList.add('bad');
      // What's hanging?: outline the black pieces that protect the piece you took (that's what you missed)
      if (isHanging()) for (const p of H.attackers(allPieces(), sq, false)) squares[p.sq].classList.add('guard');
      playBad();
      updateStats();
      timer = setTimeout(() => {
        clearTimeout(captureTimer);
        if (captured) captured.classList.remove('captured'); // the taken piece comes back with the reset
        clearMarks();
        placePiece(pieceEl, from); // slides back to the start square
        locked = false;
      }, BAD_PAUSE);
    }
  }

  function updateStats() {
    statsEl.textContent = `Solved ${solved} · Streak ${streak}`;
  }

  // ---------- input: drag, or tap a piece then tap a square ----------

  function onPieceDown(e, i) {
    if (locked) return;
    const pieceEl = moverEls[i];
    e.preventDefault();
    e.stopPropagation();
    unlockAudio();
    pieceEl.setPointerCapture(e.pointerId);
    const r = pieceEl.getBoundingClientRect();
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY, moved: false,
      offX: e.clientX - (r.left + r.width / 2), offY: e.clientY - (r.top + r.height / 2),
    };
  }

  function onPieceMove(e, i) {
    if (!drag || e.pointerId !== drag.id) return;
    const pieceEl = moverEls[i];
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      pieceEl.classList.add('dragging');
      clearMarks();
      squares[puzzle.movers[i].sq].classList.add('from');
    }
    // keep the piece centred under the pointer
    pieceEl.style.transform = `translate(${dx - drag.offX}px, ${dy - drag.offY}px)`;
  }

  function onPieceUp(e, i) {
    if (!drag || e.pointerId !== drag.id) return;
    const pieceEl = moverEls[i];
    const wasDrag = drag.moved;
    drag = null;
    pieceEl.style.transform = '';
    pieceEl.classList.remove('dragging');
    if (wasDrag) {
      tryMove(i, squareAt(e.clientX, e.clientY), true);
    } else {
      selected = selected === i ? -1 : i; // a tap picks this piece up (or puts it down again)
      clearMarks();
      if (selected >= 0) squares[puzzle.movers[i].sq].classList.add('from');
    }
  }

  function onPieceCancel(i) {
    const pieceEl = moverEls[i];
    drag = null;
    pieceEl.style.transform = '';
    pieceEl.classList.remove('dragging');
    clearMarks();
  }

  board.addEventListener('pointerdown', e => {
    unlockAudio();
    if (locked || selected < 0) return;
    tryMove(selected, squareAt(e.clientX, e.clientY), false);
  });

  // ---------- sound (generated in code, no files) ----------

  let audio = null;

  function unlockAudio() {
    if (!audio) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio = new Ctx();
    }
    if (audio.state === 'suspended') audio.resume();
  }

  function tone(freq, start, length, type, volume) {
    const t = audio.currentTime + start;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  function playGood() {
    if (!soundOn || !audio) return;
    // rising C major arpeggio
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.075, 0.28, 'triangle', 0.22));
  }

  function playBad() {
    if (!soundOn || !audio) return;
    // two low falling notes
    tone(233.08, 0, 0.22, 'square', 0.07);
    tone(174.61, 0.18, 0.38, 'square', 0.07);
  }

  function updateSoundButton() {
    soundBtn.textContent = soundOn ? 'Sound on' : 'Sound off';
  }

  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    try { localStorage.setItem('forkTrainerSound', soundOn ? 'on' : 'off'); } catch (e) { /* ignore */ }
    updateSoundButton();
  });

  // ---------- start ----------

  buildBoard();
  updateSoundButton();

  // Called by menu.js when the trainer screen opens: fresh score, fresh puzzle.
  function start(which) {
    clearTimeout(timer);
    mode = which;
    solved = 0; streak = 0;
    updateStats();
    newPuzzle();
  }

  // Used by menu.js, and by the automatic browser check (tests/smoke.js).
  window.ForkTrainer = {
    start,
    get puzzle() { return puzzle; },
    moves: i => moverMoves(i),
    get stats() { return { solved, streak }; },
    get locked() { return locked; },
  };
})();
