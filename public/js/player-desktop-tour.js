// player-desktop-tour.js v0.5.99 — Desktop Mode tour (4 steps) + first "your turn" hint on the PLAY panel.
// Runs once on the first Desktop Mode join (lobby or mid-game); replay from ☰ → Desktop Mode tour.
(function () {
  const TOUR = {
    id: 'desktop',
    steps: [
      { target: null, title: 'Welcome to Desktop Mode',
        text: 'Your controls and the game board, side by side in one window.' },
      { target: '#desktop-wrapper .dw-play', title: 'This is where you play',
        text: 'Every choice you make happens here: buying, rolling, picking tiles and battling. On a phone this is the whole game. Here it sits beside the board.' },
      { target: '#desktop-wrapper .dw-watch', title: 'This is the board',
        text: "It mirrors the host's screen so you can see every tile, summon and player. It's for watching only. Nothing you click here changes your game." },
      { target: null, title: 'Ready to play!',
        text: 'Your moves will appear in the panel on the left. Find this tour again any time under ☰.' },
    ],
    onDone: () => checkHint(),
  };

  const HINT_ID = 'turnhint';
  let hintEl = null;

  function myTurnNow() {
    return typeof G !== 'undefined' && G && myIdx !== null && G.currentPlayer === myIdx &&
      G.phase !== 'lobby' && G.phase !== 'game_over' && !(G.players[myIdx] || {}).eliminated;
  }

  // First time it's your turn after the tours: gold pulse on the PLAY panel + pill. Gone on the first tap there.
  function checkHint() {
    if (hintEl || !desktopMode || SGTour.busy() || SGTour.isDone(HINT_ID) || !SGTour.isDone('desktop') || !myTurnNow()) return;
    if (G.phase === 'setup' && !G.autoSetupRunning) return;   // v0.5.99: the Setup hints already point at the PLAY panel
    const play = document.querySelector('#desktop-wrapper .dw-play');
    if (!play) return;
    play.classList.add('tr-pulse');
    hintEl = document.createElement('div');
    hintEl.className = 'tr-hint';
    hintEl.innerHTML = '<span class="tr-hint-arrow">↩</span> Your turn: make your move here';
    document.getElementById('desktop-wrapper').appendChild(hintEl);
    const clear = () => {
      try { localStorage.setItem('sg_tour_' + HINT_ID, '1'); } catch (_) {}
      play.classList.remove('tr-pulse');
      if (hintEl) { hintEl.remove(); hintEl = null; }
      play.removeEventListener('pointerdown', clear, true);
    };
    play.addEventListener('pointerdown', clear, true);
  }

  window.SGDesktopTour = {
    tick() {
      if (!desktopMode || !document.getElementById('desktop-wrapper')) return;
      if (typeof G === 'undefined' || !G || myIdx === null) return;
      SGTour.queue(TOUR);
      queueMicrotask(checkHint);   // after every ticker this render (a queued Setup tour holds the hint back)
    },
    hint: checkHint,
    replay() { SGTour.replay(TOUR); },
  };
  SGTour.addTicker(() => SGDesktopTour.tick());
})();
