// player-tour.js v0.5.98 — reusable tour engine (Desktop Mode tour, Setup tours; Shop tour next).
// A tour is { id, steps, inPanel?, requires?, alive?, noTurnNote?, onDone? }. Each step is
//   { target: selector | [selectors] | null, round?: bool, place: 'side' | 'above' | 'below', title, text }
// 'side'  — card beside the target with the gold ↩ arrow (wide layouts: Desktop tour)
// 'above' / 'below' — card kept inside the PLAY panel (or the phone screen), no arrow. No target → centred
//   (inPanel tours centre inside the PLAY panel, others on the whole screen).
// The overlay is the top layer of #desktop-wrapper in Desktop Mode, or of the page on a phone. The game keeps
// running underneath; whatever is under the overlay can't be tapped until the tour ends.
// Tours queue: SGTour.queue(tour) runs it after any tour already showing. Done flags: localStorage sg_tour_<id>.
(function () {
  const LS = 'sg_tour_';
  let cur = null, step = 0, root = null, queue = [], onKey = null, onResize = null, maskSeq = 0;

  const isDone = (id) => { try { return localStorage.getItem(LS + id) === '1'; } catch (_) { return false; } };
  const setDone = (id) => { try { localStorage.setItem(LS + id, '1'); } catch (_) {} };
  const wrap = () => document.getElementById('desktop-wrapper');
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; } };
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Coordinate space of the overlay (desktop: the unscaled 1920×1200 layout; phone: the viewport)
  function space() {
    const w = wrap();
    if (w) { const hr = w.getBoundingClientRect(); return { left: hr.left, top: hr.top, sc: hr.width / w.offsetWidth || 1, W: w.offsetWidth, H: w.offsetHeight }; }
    return { left: 0, top: 0, sc: 1, W: innerWidth, H: innerHeight };
  }
  function rectOf(sel, sp) {
    const el = sel && document.querySelector(sel);
    if (!el || !el.isConnected) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    return { x: (r.left - sp.left) / sp.sc, y: (r.top - sp.top) / sp.sc, w: r.width / sp.sc, h: r.height / sp.sc };
  }
  // In-panel cards stay inside the PLAY panel in Desktop Mode, the whole screen on a phone
  function panelRect(sp) {
    return (wrap() && rectOf('#desktop-wrapper .dw-play', sp)) || { x: 0, y: 0, w: sp.W, h: sp.H };
  }

  function build() {
    root = document.createElement('div');
    root.id = 'sg-tour';
    root.className = wrap() ? 'in-desktop' : 'in-phone';
    if (reduced()) root.classList.add('reduced');
    root.innerHTML = `<svg class="tr-dim"></svg><div class="tr-arrow">↩</div>
      <div class="tr-card"><div class="tr-count"></div><div class="tr-title"></div><div class="tr-text"></div>
      <div class="tr-turn">It's your turn. Finish or skip the tour to play.</div>
      <div class="tr-btns"><button class="tr-skip">Skip tour</button><button class="tr-next">Next</button></div></div>`;
    root.querySelector('.tr-next').onclick = (e) => { e.stopPropagation(); next(); };
    root.querySelector('.tr-skip').onclick = (e) => { e.stopPropagation(); finish(true); };
    root.onclick = () => next();   // click anywhere advances
    // Desktop: straight into the wrapper (not body — body.appendChild is redirected into the PLAY panel there)
    (wrap() || document.body).appendChild(root);
    onKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); next(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); finish(true); }
    };
    addEventListener('keydown', onKey, true);   // capture: the detail sheet's own arrow keys don't fire underneath
    onResize = () => show(false);
    addEventListener('resize', onResize);
    document.body.classList.add('sg-tour-on');
    requestAnimationFrame(() => root && root.classList.add('on'));
  }

  // Dim layer: one SVG with a hole per target (several targets share one even dim) + a gold outline per hole
  function drawDim(sp, rects, round) {
    const svg = root.querySelector('.tr-dim');
    const id = 'trm' + (++maskSeq);
    svg.setAttribute('viewBox', `0 0 ${sp.W} ${sp.H}`);
    svg.setAttribute('width', sp.W); svg.setAttribute('height', sp.H);
    const pad = 6;
    const holes = rects.map(r => {
      const x = r.x - pad, y = r.y - pad, w = r.w + pad * 2, h = r.h + pad * 2;
      return { x, y, w, h, rad: round ? Math.min(w, h) / 2 : 14 };
    });
    svg.innerHTML = `<defs><mask id="${id}"><rect width="${sp.W}" height="${sp.H}" fill="#fff"/>` +
      holes.map(o => `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.rad}" fill="#000"/>`).join('') +
      `</mask></defs><rect class="tr-shade" width="${sp.W}" height="${sp.H}" mask="url(#${id})"/>` +
      holes.map(o => `<rect class="tr-ring" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" rx="${o.rad}"/>`).join('');
  }

  function show(pop = true) {
    if (!root || !cur) return;
    const s = cur.steps[step], last = step === cur.steps.length - 1;
    root.querySelector('.tr-count').textContent = `${step + 1} / ${cur.steps.length}`;
    root.querySelector('.tr-title').textContent = s.title;
    root.querySelector('.tr-text').innerHTML = esc(s.text).replace(/\n/g, '<br><br>');
    root.querySelector('.tr-next').textContent = last ? (cur.doneLabel || 'Got it') : 'Next';
    root.querySelector('.tr-skip').style.visibility = last ? 'hidden' : '';

    const sp = space();
    const rects = (s.target == null ? [] : [].concat(s.target)).map(q => rectOf(q, sp)).filter(Boolean);
    drawDim(sp, rects, s.round);

    const arrow = root.querySelector('.tr-arrow'), card = root.querySelector('.tr-card');
    const place = rects.length ? (s.place || 'side') : 'center';
    root.dataset.place = place;
    root.classList.toggle('in-panel', !!cur.inPanel || !wrap());
    card.style.left = card.style.top = card.style.width = card.style.transform = '';
    arrow.style.display = 'none';

    if (place === 'side') {
      const r = rects[0], W = sp.W, roomRight = W - (r.x + r.w), cw = 520, narrow = 320;
      arrow.style.display = '';
      if (roomRight > r.x) {   // target on the left → card on the right, arrow points left at it
        card.style.width = cw + 'px';
        card.style.left = Math.min(r.x + r.w + 150, W - cw - 40) + 'px';
        arrow.style.left = (r.x + r.w + 30) + 'px'; arrow.classList.remove('flip');
      } else {                 // target on the right → narrower card on its left, arrow points right at it
        const cardW = Math.min(cw, Math.max(narrow, r.x - 122));
        card.style.width = cardW + 'px';
        card.style.left = Math.max(18, r.x - cardW - 104) + 'px';
        arrow.style.left = (r.x - 92) + 'px'; arrow.classList.add('flip');
      }
      card.style.top = '50%'; arrow.style.top = '50%';
      card.style.transform = 'translateY(-50%)';
    } else if (place === 'center' && !cur.inPanel) {
      const cw = Math.min(620, sp.W - 28);   // whole-screen centre (Desktop tour welcome / ready)
      card.style.width = cw + 'px';
      card.style.left = ((sp.W - cw) / 2) + 'px';
      card.style.top = (sp.H / 2) + 'px'; card.style.transform = 'translateY(-50%)';
    } else {
      const P = panelRect(sp), m = 14;
      const cw = Math.min(P.w - m * 2, 520);
      card.style.width = cw + 'px';
      card.style.left = (P.x + (P.w - cw) / 2) + 'px';
      if (place === 'center') {
        card.style.top = (P.y + P.h / 2) + 'px'; card.style.transform = 'translateY(-50%)';
      } else {
        const top = Math.min(...rects.map(r => r.y)), bot = Math.max(...rects.map(r => r.y + r.h));
        if (place === 'below') card.style.top = Math.min(bot + 18, P.y + P.h - 60) + 'px';
        else { card.style.top = Math.max(top - 18, P.y + 60) + 'px'; card.style.transform = 'translateY(-100%)'; }
      }
    }
    if (pop) { card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop'); }
    turnNote();
  }

  function next() { if (!cur) return; if (step < cur.steps.length - 1) { step++; show(); } else finish(true); }

  // done=false: the tour lost its screen (e.g. the sheet closed under it) — not marked done, shows again next time
  function finish(done) {
    if (!cur) return;
    const t = cur; cur = null;
    if (done) setDone(t.id);
    removeEventListener('keydown', onKey, true);
    removeEventListener('resize', onResize);
    document.body.classList.remove('sg-tour-on');
    const r = root; root = null;
    if (r) { r.classList.remove('on'); setTimeout(() => r.remove(), reduced() ? 0 : 250); }
    if (done) { try { t.onDone && t.onDone(); } catch (_) {} }
    if (queue.length) setTimeout(() => { while (!cur && queue.length) { if (start(queue.shift())) break; } }, 300);
  }

  function ready(t) { return (!t.requires || document.querySelector(t.requires)) && (!t.alive || t.alive()); }
  function start(t) {
    if (!ready(t)) return false;
    cur = t; step = 0; build(); show(); return true;
  }

  // "It's your turn" line on the card while the tour is open
  function turnNote() {
    if (!root || !cur) return;
    const mine = !cur.noTurnNote && typeof G !== 'undefined' && G && typeof myIdx !== 'undefined' && myIdx !== null &&
      G.currentPlayer === myIdx && G.phase !== 'lobby' && G.phase !== 'game_over';
    root.classList.toggle('your-turn', !!mine);
  }

  const tickers = [];
  window.SGTour = {
    isDone,
    addTicker(fn) { tickers.push(fn); },
    runTickers() { for (const f of tickers) { try { f(); } catch (e) { console.warn('[SG tour]', e); } } SGTour.tick(); },
    active: () => !!cur,
    busy: () => !!cur || queue.length > 0,
    current: () => cur && cur.id,
    // Not started if its screen isn't up yet — callers re-queue on the next render
    queue(t) {
      if (isDone(t.id) && !t.force) return;
      if (cur) { if (cur.id !== t.id && !queue.some(q => q.id === t.id)) queue.push(t); }
      else start(t);
    },
    replay(t) { if (cur) finish(false); queue = []; start(Object.assign({}, t, { force: true })); },
    // After every render: drop a tour whose screen went away, keep the spotlight on its target, refresh the turn line
    tick() {
      if (!cur) return;
      if (!ready(cur)) { finish(false); return; }
      show(false);
    },
  };
})();

// Hook: run the tour checks after every render (render() has many early returns, so wrap it)
(function () {
  const _render = window.render;
  if (typeof _render !== 'function') return;
  window.render = function () {
    const r = _render.apply(this, arguments);
    try { SGTour.runTickers(); } catch (e) { console.warn('[SG tour]', e); }
    return r;
  };
})();
