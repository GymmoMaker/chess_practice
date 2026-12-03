// Board, input, sounds and scores for the knight fork trainer. Puzzle rules live in fork.js,
// screens and navigation in menu.js.
(function () {
  'use strict';

  const F = window.Fork;
  // Piece images in pieces/ (see pieces/LICENSE.md). w = white, b = black.
  const pieceImage = (type, color) => `pieces/${color === 'white' ? 'w' : 'b'}${type.toUpperCase()}.svg`;
  const GOOD_PAUSE = 850;  // ms to show a correct fork before the next puzzle
  const BAD_PAUSE = 650;   // ms to show a wrong move before resetting

  const board = document.getElementById('board');
  const statsEl = document.getElementById('stats');
  const soundBtn = document.getElementById('sound');
  document.getElementById('version').textContent = 'v' + F.VERSION;

  const squares = [];
  let mode = 'knight-basic';
  // { knights: [squares], others: [{ sq, type, white }], solutions: [{ from, to }] }
  // Every white knight can be moved (Simple positions may have two); a solution says which knight goes where.
  let puzzle = null;
  let knightEls = [];      // one element per white knight, same order as puzzle.knights
  let otherEls = [];       // every other piece
  let locked = false;      // true while feedback is showing
  let selected = -1;       // index of the knight picked up by tapping, or -1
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
    for (const el of squares) el.classList.remove('from', 'good', 'bad', 'hit');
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
      knights: [lastBasic.knight],
      others: lastBasic.targets.map(t => ({ sq: t.sq, type: t.type, white: false })),
      solutions: F.solutions(lastBasic).map(to => ({ from: lastBasic.knight, to })),
    };
  }

  // Simple: real-looking positions from the ready-made bank in puzzles/knight-simple.js.
  // Each entry is "board in FEN notation|winning knight moves" (e.g. "d3-e5"). Half the time the board is
  // mirrored left-to-right, which keeps it a legal position and doubles the variety.
  let lastSimple = -1;
  function simplePuzzle() {
    const bank = window.KNIGHT_SIMPLE;
    let i;
    do { i = Math.floor(Math.random() * bank.length); } while (bank.length > 1 && i === lastSimple);
    lastSimple = i;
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
    const knights = pieces.filter(p => p.white && p.type === 'n');
    const square = n => fix(n.charCodeAt(0) - 97 + (Number(n[1]) - 1) * 8);
    return {
      knights: knights.map(p => p.sq),
      others: pieces.filter(p => !knights.includes(p)),
      solutions: sols.split(',').map(m => ({ from: square(m.slice(0, 2)), to: square(m.slice(3, 5)) })),
    };
  }

  const SOURCES = { 'knight-basic': basicPuzzle, 'knight-simple': simplePuzzle };

  // Squares knight number i may move to: knight jumps, not onto its own pieces.
  function knightMoves(i = 0) {
    const own = sq => puzzle.knights.includes(sq) || puzzle.others.some(p => p.white && p.sq === sq);
    return F.knightTargets(puzzle.knights[i]).filter(sq => !own(sq));
  }

  function newPuzzle() {
    puzzle = SOURCES[mode]();
    for (const el of otherEls.concat(knightEls)) el.remove();
    otherEls = puzzle.others.map(p => makePiece(p.type, p.white ? 'white' : 'black', p.sq));
    knightEls = puzzle.knights.map((sq, i) => {
      const el = makePiece('n', 'white', sq);
      el.classList.add('movable');
      el.addEventListener('pointerdown', e => onKnightDown(e, i));
      el.addEventListener('pointermove', e => onKnightMove(e, i));
      el.addEventListener('pointerup', e => onKnightUp(e, i));
      el.addEventListener('pointercancel', () => onKnightCancel(i));
      return el;
    });
    clearMarks();
    selected = -1;
    locked = false;
  }

  // Move a knight without the sliding animation.
  function jumpKnight(el, sq) {
    el.classList.add('instant');
    placePiece(el, sq);
    void el.offsetWidth; // apply the position before turning the animation back on
    el.classList.remove('instant');
  }

  function tryMove(i, sq, dropped) {
    const knightEl = knightEls[i];
    selected = -1;
    clearMarks();
    if (sq === null || !knightMoves(i).includes(sq)) {
      // Not a knight move: slide back (or stay), no sound, not counted.
      placePiece(knightEl, puzzle.knights[i]);
      return;
    }
    locked = true;
    if (dropped) jumpKnight(knightEl, sq); else placePiece(knightEl, sq);

    if (puzzle.solutions.some(m => m.from === puzzle.knights[i] && m.to === sq)) {
      solved++; streak++;
      squares[sq].classList.add('good');
      // outline the forked pieces (pawns only when the fork is on a pawn)
      const hit = puzzle.others.filter(p => !p.white && F.knightAttacks(sq, p.sq));
      const big = hit.filter(p => p.type !== 'p');
      for (const p of big.length >= 2 ? big : hit) squares[p.sq].classList.add('hit');
      playGood();
      updateStats();
      timer = setTimeout(newPuzzle, GOOD_PAUSE);
    } else {
      streak = 0;
      squares[sq].classList.add('bad');
      const captured = otherEls.find((el, i) => puzzle.others[i].sq === sq);
      if (captured) captured.classList.add('hidden');
      playBad();
      updateStats();
      timer = setTimeout(() => {
        if (captured) captured.classList.remove('hidden');
        clearMarks();
        placePiece(knightEl, puzzle.knights[i]); // slides back to the start square
        locked = false;
      }, BAD_PAUSE);
    }
  }

  function updateStats() {
    statsEl.textContent = `Solved ${solved} · Streak ${streak}`;
  }

  // ---------- input: drag, or tap knight then tap square ----------

  function onKnightDown(e, i) {
    if (locked) return;
    const knightEl = knightEls[i];
    e.preventDefault();
    e.stopPropagation();
    unlockAudio();
    knightEl.setPointerCapture(e.pointerId);
    const r = knightEl.getBoundingClientRect();
    drag = {
      id: e.pointerId, x: e.clientX, y: e.clientY, moved: false,
      offX: e.clientX - (r.left + r.width / 2), offY: e.clientY - (r.top + r.height / 2),
    };
  }

  function onKnightMove(e, i) {
    if (!drag || e.pointerId !== drag.id) return;
    const knightEl = knightEls[i];
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      knightEl.classList.add('dragging');
      clearMarks();
      squares[puzzle.knights[i]].classList.add('from');
    }
    // keep the piece centred under the pointer
    knightEl.style.transform = `translate(${dx - drag.offX}px, ${dy - drag.offY}px)`;
  }

  function onKnightUp(e, i) {
    if (!drag || e.pointerId !== drag.id) return;
    const knightEl = knightEls[i];
    const wasDrag = drag.moved;
    drag = null;
    knightEl.style.transform = '';
    knightEl.classList.remove('dragging');
    if (wasDrag) {
      tryMove(i, squareAt(e.clientX, e.clientY), true);
    } else {
      selected = selected === i ? -1 : i; // a tap picks this knight up (or puts it down again)
      clearMarks();
      if (selected >= 0) squares[puzzle.knights[i]].classList.add('from');
    }
  }

  function onKnightCancel(i) {
    const knightEl = knightEls[i];
    drag = null;
    knightEl.style.transform = '';
    knightEl.classList.remove('dragging');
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
    knightMoves: i => knightMoves(i),
    get stats() { return { solved, streak }; },
    get locked() { return locked; },
  };
})();
