// player-setup-tour.js v0.6.01 — Setup hints (phones and Desktop Mode). Replaces the v0.5.98 Setup tours.
// No cards, no Next: one gold pulse + one short line on the thing to tap, shown on your first setup turn
// (after the 3 setup intro cards). Each hint goes as soon as you act; after your first claim they never show again.
//   ring  → "Tap a dot to pick a tile"                  (ends on a ring tap)
//   hand  → "Now pick a summon (gold = Home Boost)"     (ends when the Claim sheet opens)
//   claim → "Tap to claim · swipe for others"           (ends on claim; closing the sheet goes back to "hand")
// Skipped with Auto Setup. Done flag: localStorage sg_tour_setuphint.
(function () {
  const ID = 'setuphint';
  let stage = 'ring';

  const HINTS = {
    ring:  { sel: '#br-box', text: 'Tap a dot to pick a tile', pos: 'below', round: true, spot: true },   // v0.6.00: spotlight, not pulse
    hand:  { sel: '#hand-scroll', text: 'Now pick a summon <span class="sh-sub">(gold = Home Boost)</span>', pos: 'above', spot: true },   // v0.6.01: spotlight the mini cards
    claim: { sel: '#ds-actions .ds-act-row', text: 'Tap to claim · swipe for others', pos: 'above' },
  };

  function myFirstSetupTurn() {
    return typeof G !== 'undefined' && G && myIdx !== null && G.phase === 'setup' && !G.autoSetupRunning &&
      G.currentPlayer === myIdx && typeof _setupClaimSeen !== 'undefined' && _setupClaimSeen &&
      !(G.players[myIdx] || {}).eliminated;
  }

  function clear() {
    document.querySelectorAll('.sh-pulse').forEach(el => el.classList.remove('sh-pulse', 'sh-round'));
    document.querySelectorAll('.sh-pill, .sh-dim').forEach(el => el.remove());
  }

  // v0.6.00: ring step — a dim layer over the PLAY panel (phone: the screen) with a round hole on the ring.
  // Fixed on <html> so nothing in the page can paint over it; pointer-events off so the ring stays tappable.
  function drawDim(el, h) {
    const panel = document.getElementById('dw-play-body');
    const P = panel ? panel.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
    const r = el.getBoundingClientRect();
    let dim = document.querySelector('.sh-dim');
    if (dim && dim.dataset.stage !== stage) { dim.remove(); dim = null; }
    if (!dim) {
      dim = document.createElement('div');
      dim.className = 'sh-dim';
      dim.dataset.stage = stage;
      dim.innerHTML = `<div class="sh-hole"></div><div class="sh-pill sh-in-dim" data-stage="${stage}">${h.text}</div>`;
      document.documentElement.appendChild(dim);
    }
    Object.assign(dim.style, { left: P.left + 'px', top: P.top + 'px', width: P.width + 'px', height: P.height + 'px' });
    const pad = 4, hole = dim.querySelector('.sh-hole'), pill = dim.querySelector('.sh-pill');
    hole.style.borderRadius = h.round ? '50%' : '12px';
    Object.assign(hole.style, { left: (r.left - P.left - pad) + 'px', top: (r.top - P.top - pad) + 'px',
      width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
    // the panel is scaled in Desktop Mode: scale the pill to match
    const sc = panel ? P.width / panel.offsetWidth : 1;
    const above = h.pos === 'above';
    Object.assign(pill.style, { left: (r.left - P.left + r.width / 2) + 'px',
      top: (above ? r.top - P.top - 30 * sc : r.bottom - P.top + 30 * sc) + 'px',
      transform: `translateX(-50%) ${above ? 'translateY(-100%) ' : ''}scale(${sc})`, transformOrigin: above ? 'bottom center' : 'top center' });
  }
  addEventListener('resize', () => { const h = HINTS[stage], el = h && h.spot && document.querySelector('.sh-dim') && document.querySelector(h.sel); if (el) drawDim(el, h); });

  // Draw the current hint (re-run after every render: the ring and hand strip are rebuilt often)
  function apply() {
    if (SGTour.isDone(ID) || !myFirstSetupTurn()) { clear(); return; }
    const h = HINTS[stage], el = h && document.querySelector(h.sel);
    if (!el) { clear(); return; }
    if (h.spot) {   // ring / hand: dim layer instead of pulse; re-placed every render (both are rebuilt)
      const d = document.querySelector('.sh-dim');
      if (!d || d.dataset.stage !== stage) clear();
      drawDim(el, h);
      if (stage === 'ring' && !el._shTap) { el._shTap = true; el.addEventListener('pointerdown', onRingTap, { once: true }); }
      return;
    }
    const old = document.querySelector('.sh-pill');
    if (old && old.parentNode === el && old.dataset.stage === stage) return;   // already showing
    clear();
    el.classList.add('sh-pulse');
    if (h.round) el.classList.add('sh-round');
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    const pill = document.createElement('div');
    pill.className = 'sh-pill sh-' + h.pos;
    pill.dataset.stage = stage;
    pill.innerHTML = h.text;
    el.appendChild(pill);
  }

  function go(s) { stage = s; apply(); }
  function onRingTap() { if (stage === 'ring') setTimeout(() => go('hand'), 0); }

  SGTour.addTicker(apply);

  // The Claim sheet doesn't re-render the page, so hook the functions around it
  const wrap = (name, after) => {
    const f = window[name];
    if (typeof f !== 'function') return;
    window[name] = function () { const r = f.apply(this, arguments); try { after(); } catch (_) {} return r; };
  };
  wrap('openSetupClaimDetail', () => { if (!SGTour.isDone(ID) && myFirstSetupTurn()) setTimeout(() => go('claim'), 50); });
  wrap('closeCardDetail', () => { if (stage === 'claim' && !SGTour.isDone(ID)) setTimeout(() => go('hand'), 0); });
  wrap('doSetupClaimTile', () => { try { localStorage.setItem('sg_tour_' + ID, '1'); localStorage.setItem('sg_tour_turnhint', '1'); } catch (_) {} clear(); });   // first claim = they've found the PLAY panel
  wrap('doSetupPass', () => { stage = 'ring'; clear(); });   // passing keeps the hints for their next setup turn
})();
