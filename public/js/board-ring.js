// board-ring.js v1.0 (2026-12-04, board v0.8.20) — the element ring under the board dial (img/game/center-ring.svg).
// Clockwise Light → Undead → Arcane → Dark → Beast → Nature; each arrow points at the element it beats.
// RING_STAGE = the user's Ring Lab picks. One persistent node, re-attached under the dial in .wheel-center after
// every render(); it fades with the dial (battles, card tables). Tune it in /ring-lab.html (local only).
const RING_STAGE = {
  size: 390,            // px on the 1440×900 board
  x: 0, y: 0,           // offset from the wheel centre
  rotate: 0,            // degrees (0 = Light at 12 o'clock)
  opacity: 1,
  lineOpacity: 0.26,    // the long ring arcs
  lineWidth: 3.3,
  arrowWidth: 1.5,
  arrowOpacity: 1,
  discScale: 0.84,      // element discs
  iconScale: 0.84,      // knocked-out icon inside the disc
  discOpacity: 1,
  glow: 0,              // px drop-shadow glow
  colourMode: 'white',  // element | gold | white | player
  layer: 'under',       // under = below the dial · over = above the dial (still under the die)
  spin: false, spinSpeed: -4.6,       // deg per second, idle drift
  breathe: false, breathMs: 3000,     // discs pulse gently
};

const BoardRing = (function () {
  const S = RING_STAGE;
  const node = document.createElement('div');
  node.className = 'sg-ring';
  fetch('/img/game/center-ring.svg?v=1.0').then(r => r.text()).then(t => { node.innerHTML = t; apply(); }).catch(() => {});

  const css = `
  .sg-ring{position:absolute;left:50%;top:50%;pointer-events:none;width:var(--rg-size);height:var(--rg-size);
    translate:calc(-50% + var(--rg-x)) calc(-50% + var(--rg-y));rotate:var(--rg-rot,0deg);opacity:var(--rg-op);z-index:0;
    transition:opacity 350ms, scale 350ms;scale:1}
  .sg-ring.rg-hidden{opacity:0;scale:.92}
  .sg-ring svg{width:100%;height:100%;display:block;overflow:visible}
  .sg-ring .rl{stroke-opacity:var(--rg-lop);stroke-width:var(--rg-lw)}
  .sg-ring .rc,.sg-ring .ra-l{stroke-width:var(--rg-aw)}
  .sg-ring .r-arrows{opacity:var(--rg-aop)}
  .sg-ring .rd{scale:var(--rg-ds);opacity:var(--rg-dop)}
  .sg-ring .rd-icon{scale:var(--rg-is)}
  .sg-ring.glow .r-lines,.sg-ring.glow .r-arrows,.sg-ring.glow .r-discs{filter:drop-shadow(0 0 var(--rg-glow) var(--rg-gc))}
  .sg-ring.mono .rc,.sg-ring.mono .ra-l{stroke:var(--rg-mono)}
  .sg-ring.mono .ra-h{fill:var(--rg-mono);stroke:var(--rg-mono)}
  .sg-ring.mono .rd circle{fill:var(--rg-mono)}
  .sg-ring.breathe .rd{animation:sgRingBreath var(--rg-bms) ease-in-out infinite}
  @keyframes sgRingBreath{0%,100%{filter:brightness(1)}50%{filter:brightness(1.35)}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const reduced = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    (typeof boardFxReduced === 'function' && boardFxReduced());
  function playerColour() { try { return (G.players[G.currentPlayer] || {}).color || '#ffffff'; } catch (e) { return '#ffffff'; } }

  function attach() {
    const wc = document.querySelector('.wheel-center');
    if (!wc) return;
    const dial = wc.querySelector('.sg-dial');
    if (S.layer === 'over' && dial) { if (node.previousElementSibling !== dial) dial.after(node); }
    else if (node !== wc.firstElementChild) wc.insertBefore(node, wc.firstChild);
    // follow the dial's fade (battles, card tables)
    node.classList.toggle('rg-hidden', !!(dial && dial.classList.contains('dl-hidden')));
    if (S.colourMode === 'player') node.style.setProperty('--rg-mono', playerColour());
  }

  function apply() {
    const R = node.style;
    R.setProperty('--rg-size', S.size + 'px'); R.setProperty('--rg-x', S.x + 'px'); R.setProperty('--rg-y', S.y + 'px');
    R.setProperty('--rg-op', S.opacity); R.setProperty('--rg-lop', S.lineOpacity); R.setProperty('--rg-lw', S.lineWidth);
    R.setProperty('--rg-aw', S.arrowWidth); R.setProperty('--rg-aop', S.arrowOpacity);
    R.setProperty('--rg-ds', S.discScale); R.setProperty('--rg-is', S.iconScale); R.setProperty('--rg-dop', S.discOpacity);
    R.setProperty('--rg-glow', S.glow + 'px'); R.setProperty('--rg-bms', S.breathMs + 'ms');
    R.setProperty('--rg-rot', S.rotate + 'deg');
    const mono = { gold: '#c9a05a', white: '#f2efe6', player: playerColour() }[S.colourMode];
    node.classList.toggle('mono', !!mono);
    if (mono) R.setProperty('--rg-mono', mono);
    R.setProperty('--rg-gc', mono || 'rgba(255,240,200,.35)');
    node.classList.toggle('glow', S.glow > 0);
    node.classList.toggle('breathe', S.breathe && !reduced());
    attach();
    if (S.spin && !reduced()) startSpin();
  }

  // idle spin: only runs while S.spin is on (off in the game)
  let spinning = false, spinA = 0;
  function startSpin() {
    if (spinning) return; spinning = true;
    let last = performance.now();
    (function tick(t) {
      if (!S.spin || reduced()) { spinning = false; spinA = 0; node.style.setProperty('--rg-rot', S.rotate + 'deg'); return; }
      spinA = (spinA + S.spinSpeed * (t - last) / 1000) % 360; last = t;
      node.style.setProperty('--rg-rot', (S.rotate + spinA) + 'deg');
      requestAnimationFrame(tick);
    })(last);
  }

  if (typeof afterRender === 'function') afterRender(attach);   // board v0.8.23
  else if (typeof render === 'function') {   // older pages (labs) without afterRender
    const _r = render;
    render = function () { const out = _r.apply(this, arguments); try { attach(); } catch (e) {} return out; };
  }
  // the dial fades between renders (battle start, card tables): mirror it cheaply
  setInterval(() => { try { if (node.isConnected) attach(); } catch (e) {} }, 200);

  return { apply, attach, node };
})();
