// Title screen, level screen, and switching between screens.
// The address bar keeps track of where you are (#knight, #knight-basic, #hanging-basic, ...),
// so the browser's back button works and refreshing keeps you on the same screen.
(function () {
  'use strict';

  // Fork trainers, one per piece. `name` is shown on the button and as the level screen's heading.
  const PIECES = [
    { id: 'pawn', name: 'Pawn Forks', img: 'wP' },
    { id: 'knight', name: 'Knight Forks', img: 'wN' },
    { id: 'bishop', name: 'Bishop Forks', img: 'wB' },
    { id: 'rook', name: 'Rook Forks', img: 'wR' },
    { id: 'queen', name: 'Queen Forks', img: 'wQ' },
    { id: 'king', name: 'King Forks', img: 'wK' },
  ];
  // Other trainers, listed under the forks.
  const OTHERS = [
    { id: 'hanging', name: "What's hanging?", img: 'bN' },
  ];
  const TRAINERS = PIECES.concat(OTHERS);
  const LEVELS = [
    { id: 'basic', name: 'Basic' },
    { id: 'simple', name: 'Simple' },
    { id: 'advanced', name: 'Advanced' },
  ];
  // Trainers that exist so far. Everything else shows "Coming soon".
  const READY = new Set(['knight-basic', 'knight-simple', 'hanging-basic', 'hanging-simple']);

  const screens = {
    title: document.getElementById('screen-title'),
    levels: document.getElementById('screen-levels'),
    trainer: document.getElementById('screen-trainer'),
  };

  function show(name) {
    for (const [key, el] of Object.entries(screens)) el.hidden = key !== name;
  }

  // ---------- title screen ----------

  for (const [listId, list] of [['piece-list', PIECES], ['other-list', OTHERS]]) {
    for (const p of list) {
      const a = document.createElement('a');
      a.className = 'choice';
      a.href = '#' + p.id;
      a.dataset.piece = p.id;
      a.innerHTML = `<img src="pieces/${p.img}.svg" alt=""><span>${p.name}</span>`;
      document.getElementById(listId).appendChild(a);
    }
  }

  // ---------- level screen ----------

  function showLevels(piece) {
    document.getElementById('levels-heading').textContent = piece.name;
    const list = document.getElementById('level-list');
    list.innerHTML = '';
    for (const level of LEVELS) {
      const key = piece.id + '-' + level.id;
      const ready = READY.has(key);
      const el = document.createElement(ready ? 'a' : 'div');
      el.className = 'choice level ' + (ready ? 'ready' : 'soon');
      el.dataset.level = key;
      if (ready) el.href = '#' + key;
      el.innerHTML = `<span>${level.name}</span>` + (ready ? '' : '<span class="tag">Coming soon</span>');
      list.appendChild(el);
    }
    show('levels');
  }

  // ---------- trainer screen ----------

  function showTrainer(piece, key) {
    document.getElementById('trainer-back').href = '#' + piece.id; // back goes to this piece's levels
    show('trainer');
    window.ForkTrainer.start(key);
  }

  // ---------- routing: read the part after # in the address ----------

  function route() {
    const hash = location.hash.slice(1);
    const [pieceId, levelId] = hash.split('-');
    const piece = TRAINERS.find(p => p.id === pieceId);
    if (piece && levelId && READY.has(hash)) showTrainer(piece, hash);
    else if (piece && !levelId) showLevels(piece);
    else show('title');
  }

  window.addEventListener('hashchange', route);
  route();
})();
