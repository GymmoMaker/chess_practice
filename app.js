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
  let puzzle = null;
  let knightEl = null;
  let targetEls = [];
  let locked = false;      // true while feedback is showing
  let selected = false;    // knight picked up by tapping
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

  function newPuzzle() {
    puzzle = F.generatePuzzle(puzzle);
    for (const el of targetEls) el.remove();
    targetEls = puzzle.targets.map(t => makePiece(t.type, 'black', t.sq));
    if (!knightEl) {
      knightEl = makePiece('n', 'white', puzzle.knight);
      knightEl.addEventListener('pointerdown', onKnightDown);
      knightEl.addEventListener('pointermove', onKnightMove);
      knightEl.addEventListener('pointerup', onKnightUp);
      knightEl.addEventListener('pointercancel', onKnightCancel);
    }
    jumpKnight(puzzle.knight);
    clearMarks();
    selected = false;
    locked = false;
  }

  // Move the knight without the sliding animation.
  function jumpKnight(sq) {
    knightEl.classList.add('instant');
    placePiece(knightEl, sq);
    void knightEl.offsetWidth; // apply the position before turning the animation back on
    knightEl.classList.remove('instant');
  }

  function tryMove(sq, dropped) {
    selected = false;
    clearMarks();
    if (sq === null || sq === puzzle.knight || !F.knightTargets(puzzle.knight).includes(sq)) {
      // Not a knight move: slide back (or stay), no sound, not counted.
      placePiece(knightEl, puzzle.knight);
      return;
    }
    locked = true;
    if (dropped) jumpKnight(sq); else placePiece(knightEl, sq);

    if (F.isFork(sq, puzzle)) {
      solved++; streak++;
      squares[sq].classList.add('good');
      for (const t of puzzle.targets) squares[t.sq].classList.add('hit');
      playGood();
      updateStats();
      timer = setTimeout(newPuzzle, GOOD_PAUSE);
    } else {
      streak = 0;
      squares[sq].classList.add('bad');
      const captured = targetEls.find((el, i) => puzzle.targets[i].sq === sq);
      if (captured) captured.classList.add('hidden');
      playBad();
      updateStats();
      timer = setTimeout(() => {
        if (captured) captured.classList.remove('hidden');
        clearMarks();
        placePiece(knightEl, puzzle.knight); // slides back to the start square
        locked = false;
      }, BAD_PAUSE);
    }
  }

  function updateStats() {
    statsEl.textContent = `Solved ${solved} · Streak ${streak}`;
  }

  // ---------- input: drag, or tap knight then tap square ----------

  function onKnightDown(e) {
    if (locked) return;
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

  function onKnightMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      knightEl.classList.add('dragging');
      clearMarks();
      squares[puzzle.knight].classList.add('from');
    }
    // keep the piece centred under the pointer
    knightEl.style.transform = `translate(${dx - drag.offX}px, ${dy - drag.offY}px)`;
  }

  function onKnightUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const wasDrag = drag.moved;
    drag = null;
    knightEl.style.transform = '';
    knightEl.classList.remove('dragging');
    if (wasDrag) {
      tryMove(squareAt(e.clientX, e.clientY), true);
    } else {
      selected = !selected; // a tap picks the knight up or puts it down
      clearMarks();
      if (selected) squares[puzzle.knight].classList.add('from');
    }
  }

  function onKnightCancel() {
    drag = null;
    knightEl.style.transform = '';
    knightEl.classList.remove('dragging');
    clearMarks();
  }

  board.addEventListener('pointerdown', e => {
    unlockAudio();
    if (locked || !selected) return;
    tryMove(squareAt(e.clientX, e.clientY), false);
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
  function start() {
    clearTimeout(timer);
    solved = 0; streak = 0;
    updateStats();
    newPuzzle();
  }

  // Used by menu.js, and by the automatic browser check (tests/smoke.js).
  window.ForkTrainer = {
    start,
    get puzzle() { return puzzle; },
    get stats() { return { solved, streak }; },
    get locked() { return locked; },
  };
})();
