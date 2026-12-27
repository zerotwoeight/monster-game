// board-dial.js v1.5 (2026-12-21: stays away while the Temple reveal plays)
// board-dial.js v1.4 (2026-11-26, v1.4 = perf: layers on the GPU, no filter on the spinning container, no repeated style writes, gem glow redrawn in steps; looks the same) (v1.3 2026-11-22; v1.3 = stays visible until a merge ends, late split only after a roll was seen; v1.2 = isSplit getter renamed, it hid split()) — the board dial (img/game/dial.svg), animated.
// v1.1 = in the game (board v0.8.2): DIAL_STAGE = the user's lab picks; BoardDial.sync() runs after every render()
// and on a 100 ms watch (die landing). The Dial Lab sets window.SG_DIAL_MANUAL so it drives the dial itself.
//
// One persistent dial node: it is re-attached as the first child of .wheel-center after each board redraw,
// so its angles survive render(). The SVG is split into layers in code (file unchanged):
//   body     = outer ring + the 9 / 3 / 6 o'clock points (turns with the dial)
//   rings    = the two thin circles (idle drift)
//   diamonds = the ring of 12 shards (idle drift, other way)
//   pointer  = the blade + gem (+ shimmer); copied ×3 for the landing split
//
// API: BoardDial.turnTo(tile, colour, {clockwise, pulse})  ·  .point(tile, {quick})  ·  .split([a,b,c])  ·  .focus(i)
//      .merge(i)  ·  .kick()  ·  .doubles()  ·  .fadeOut() / .fadeIn()  ·  .snap(tile, colour)  ·  .setColour(c)
const DIAL_STAGE = {
  size: 420,
  // swing (turn change)
  swingMs: 900, windupDeg: 6, windupMs: 180, overshootDeg: 9, wobbles: 2, settleMs: 650,
  quickScale: 1,               // setup / sanction / tile click / browse: fraction of the swing times
  // landing split
  splitMs: 520, splitOvershoot: 5, mergeMs: 420, dimOthers: 0.45, focusGlow: 2.1,
  botHoldMs: 700,              // the split stays up at least this long before merging (bots pick at once)
  // idle life
  idleRings: true, ringSpeed: 5, diamondSpeed: -3.5,
  gemBreath: true, breathMs: 2400, glow: 8,
  shimmer: true, shimmerEvery: 4200, shimmerMs: 900, shimmerColour: '#e0b050',
  // tie-ins
  kick: true, kickDeg: 5, pulse: true, doublesSpin: true, doublesMs: 1100, fadeMs: 350,
  // colour
  colourMode: 'player-gem',     // white | player-all | player-pointer | player-gem
  gemColour: 'player',          // violet | white | player
  opacity: 1, idleOpacity: 1,
  // sound ('' = off, 'synth:tick' / 'synth:clunk' / 'synth:chime', or a file in /audio/sfx/)
  snd: { swing: 'sw-whooshshrttransitionalwhoosh-sft086203.mp3', settle: 'synth:clunk', split: 'synth:chime', merge: 'synth:chime', doubles: 'mg-bellmagicfairyb.mp3' },
  sndVol: 0.5,
  reduced: false,
};

const BoardDial = (function () {
  const S = DIAL_STAGE, N = 28;
  let root = null, L = null, ready = false, colour = '#ffffff';
  let svgText = null;
  const body = { angle: 0, anim: null };
  let ptrs = [];                       // [{ angle, anim, el, gem, shine, grad, alpha }]
  let ringPh = 0, diaPh = 0, lastT = performance.now(), shimT0 = performance.now();
  let kickT0 = -1e9, flashT0 = -1e9;
  let focusIdx = -1, uid = 0;
  const W = { size: null, op: null, f: null };   // v1.4: last values written to the container

  const reduced = () => S.reduced || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ||
    (typeof boardFxReduced === 'function' && boardFxReduced());
  const tileAngle = t => ((((t % N) + N) % N) / N) * 360;

  // ── sound ──
  let actx = null;
  function synth(kind) {
    try {
      actx = SGAudio.ctx();
      const t = actx.currentTime, g = actx.createGain(), o = actx.createOscillator();
      g.connect(actx.destination); o.connect(g);
      const v = S.sndVol * 0.5;
      if (kind === 'tick') { o.type = 'square'; o.frequency.setValueAtTime(1800, t); g.gain.setValueAtTime(v * 0.4, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.04); o.start(t); o.stop(t + 0.05); }
      else if (kind === 'clunk') { o.type = 'triangle'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.15); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2); o.start(t); o.stop(t + 0.22); }
      else { o.type = 'sine'; o.frequency.setValueAtTime(1320, t); g.gain.setValueAtTime(v * 0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); o.start(t); o.stop(t + 0.62);
        const o2 = actx.createOscillator(); o2.type = 'sine'; o2.frequency.setValueAtTime(1980, t); o2.connect(g); o2.start(t); o2.stop(t + 0.4); }
    } catch (e) {}
  }
  function play(ev) {
    const s = S.snd && S.snd[ev]; if (!s) return;
    if (s.startsWith('synth:')) return synth(s.slice(6));
    try { const a = new SgSound('/audio/sfx/' + s); a.volume = Math.max(0, Math.min(1, S.sndVol)); a.play().catch(() => {}); } catch (e) {}
  }

  // ── build layers from the SVG text ──
  function build() {
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
    const l1 = doc.getElementById('Layer_1'), l3 = doc.getElementById('Layer_3');
    const paths = l1 ? [...l1.querySelectorAll('path')] : [];
    const outer = paths[0], blade = paths[paths.length - 1];
    const circles = l1 ? [...l1.querySelectorAll('circle')] : [];
    const polys = l1 ? [...l1.querySelectorAll('polygon')] : [];
    const isCardinal = p => (p.getAttribute('points') || '').split(/[\s,]+/).map(Number).some(v => v < 150 || v > 650);
    const card = polys.filter(isCardinal), dia = polys.filter(p => !isCardinal(p));
    const gem = l3 ? l3.querySelector('polygon,path') : null;
    const ser = el => el ? new XMLSerializer().serializeToString(el).replace(/ xmlns="[^"]*"/g, '').replace(/ class="[^"]*"/g, '') : '';
    const svg = (cls, inner, extra) => `<svg class="${cls}" viewBox="0 0 800 800" ${extra || ''}>${inner}</svg>`;
    root.innerHTML =
      svg('dl-rings', circles.map(c => ser(c)).join(''), 'fill="none" stroke="currentColor" stroke-width="1.5"') +
      svg('dl-dia', dia.map(ser).join(''), 'fill="currentColor"') +
      svg('dl-body', ser(outer) + card.map(ser).join(''), 'fill="currentColor"') +
      '<div class="dl-ptrs"></div><div class="dl-pulse"></div>';
    L = { rings: root.querySelector('.dl-rings'), dia: root.querySelector('.dl-dia'), body: root.querySelector('.dl-body'),
      ptrWrap: root.querySelector('.dl-ptrs'), pulse: root.querySelector('.dl-pulse'), bladeD: blade ? blade.getAttribute('d') : '', gemM: ser(gem) };
    ptrs = []; addPtr(body.angle);
    ready = true; applyColour();
  }
  function addPtr(angle) {
    const id = 'dlg' + (++uid);
    const el = document.createElement('div'); el.className = 'dl-ptr';
    el.innerHTML = `<svg viewBox="0 0 800 800"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="120">
      <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" class="dl-shc" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
      <path class="dl-blade" fill="currentColor" d="${L.bladeD}"/><path class="dl-shine" fill="url(#${id})" d="${L.bladeD}" opacity="0"/>
      <g class="dl-gem">${L.gemM}</g></svg>`;
    L.ptrWrap.appendChild(el);
    const p = { angle, anim: null, el, gem: el.querySelector('.dl-gem'), shine: el.querySelector('.dl-shine'), grad: el.querySelector('linearGradient'), alpha: 1, alphaTo: 1 };
    ptrs.push(p); applyColour(); return p;
  }

  function applyColour() {
    if (!ready) return;
    const m = S.colourMode, pc = colour, W = '#ffffff';
    const bodyC = m === 'player-all' ? pc : W, ptrC = (m === 'player-all' || m === 'player-pointer') ? pc : W;
    const gemC = (m === 'player-gem' || S.gemColour === 'player') ? pc : S.gemColour === 'white' ? W : '#2a1f4a';
    L.body.style.color = L.rings.style.color = L.dia.style.color = bodyC;
    L.rings.style.opacity = L.dia.style.opacity = S.idleOpacity;
    root.style.setProperty('--dl-pc', pc);
    ptrs.forEach(p => {
      p.el.style.color = ptrC;
      p.gem.querySelectorAll('*').forEach(e => e.setAttribute('fill', gemC));
      p.el.querySelectorAll('.dl-shc').forEach(s => s.setAttribute('stop-color', S.shimmerColour));
    });
    L.pulse.style.borderColor = pc;
  }

  // ── tweening ──
  const eio = u => u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  function mkAnim(from, to, o) {
    o = o || {};
    const sc = o.quick ? S.quickScale : 1, red = reduced();
    const a = { t0: performance.now(), from, to, onEnd: o.onEnd, red };
    if (red) { a.w = 0; a.wMs = 0; a.ms = o.ms || 350; a.os = 0; a.sMs = 0; return a; }
    const d = to - from, dir = Math.sign(d) || 1;
    a.w = o.noWindup ? 0 : S.windupDeg * dir * sc; a.wMs = o.noWindup ? 0 : S.windupMs * sc;
    a.ms = o.ms != null ? o.ms : S.swingMs * sc;
    a.os = Math.min(o.os != null ? o.os : S.overshootDeg * sc, Math.abs(d) * 0.5) * dir;
    a.sMs = o.sMs != null ? o.sMs : S.settleMs * sc; a.wob = Math.max(1, S.wobbles);
    a.settled = false; a.onSettle = o.onSettle;
    return a;
  }
  function evalAnim(a, now) {
    let t = now - a.t0;
    if (t < a.wMs) return a.from - a.w * Math.sin((Math.PI / 2) * (t / a.wMs));
    t -= a.wMs;
    const peak = a.to + a.os, start = a.from - a.w;
    if (t < a.ms) return start + (peak - start) * eio(t / a.ms);
    if (!a.settled) { a.settled = true; play('settle'); a.onSettle && a.onSettle(); }
    t -= a.ms;
    if (t < a.sMs && a.os) { const u = t / a.sMs; return a.to + a.os * Math.cos(Math.PI * (2 * a.wob - 1) * u / 1) * Math.pow(1 - u, 1.6); }
    return null;   // done
  }
  function step(obj, now) {
    if (!obj.anim) return;
    const v = evalAnim(obj.anim, now);
    if (v == null) { obj.angle = obj.anim.to; const cb = obj.anim.onEnd; obj.anim = null; cb && cb(); }
    else obj.angle = v;
  }
  // target angle going clockwise (or shortest), kept unbounded
  function aim(cur, tile, clockwise) {
    const t = tileAngle(tile); let d = ((t - cur) % 360 + 360) % 360;
    if (!clockwise && d > 180) d -= 360;
    return cur + d;
  }

  // ── frame loop ──
  function ensure() {
    const wc = document.querySelector('.wheel-center');
    if (wc && root.parentNode !== wc) wc.insertBefore(root, wc.firstChild);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (!root) return;
    ensure();
    // v1.4: only touch the container's size / opacity when they change (they were rewritten 60 times a second)
    if (W.size !== S.size) { W.size = S.size; root.style.width = root.style.height = S.size + 'px'; root.style.margin = (-S.size / 2) + 'px 0 0 ' + (-S.size / 2) + 'px'; }
    if (W.op !== S.opacity) { W.op = S.opacity; root.style.setProperty('--dl-op', S.opacity); }
    if (!ready) return;
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    const red = reduced();
    if (S.idleRings && !red) { ringPh += S.ringSpeed * dt; diaPh += S.diamondSpeed * dt; }
    step(body, now); ptrs.forEach(p => step(p, now));
    // kick: a short damped wobble + scale bump on everything
    const kt = (now - kickT0) / 1000; let kOff = 0, kSc = 1;
    if (kt < 0.6 && !red) { kOff = S.kickDeg * Math.sin(kt * 28) * Math.pow(1 - kt / 0.6, 2); kSc = 1 + 0.045 * Math.pow(1 - kt / 0.6, 3); }
    const rot = (el, a) => { const v = `rotate(${(a + kOff).toFixed(2)}deg) scale(${kSc.toFixed(4)})`; if (el._sgT !== v) { el._sgT = v; el.style.transform = v; } };   // v1.4: skip unchanged writes
    rot(L.body, body.angle); rot(L.rings, body.angle + ringPh); rot(L.dia, body.angle + diaPh);
    // gem breath + shimmer
    const br = S.gemBreath && !red ? 0.55 + 0.45 * Math.sin((now / S.breathMs) * Math.PI * 2) : 0.6;
    const st = (now - shimT0) % Math.max(S.shimmerEvery, S.shimmerMs + 100);
    const shOn = S.shimmer && !red && st < S.shimmerMs, sy = 200 - (st / S.shimmerMs) * 240;   // band runs from the base up to the tip
    const flash = Math.max(0, 1 - (now - flashT0) / 900);
    ptrs.forEach((p, i) => {
      p.alpha += (p.alphaTo - p.alpha) * Math.min(1, dt * 12);
      rot(p.el, p.angle);
      const op = Math.round(p.alpha * 100) / 100;
      if (p._op !== op) { p._op = op; p.el.style.opacity = op; }
      const g = S.glow * br * (focusIdx === i && ptrs.length > 1 ? S.focusGlow : 1);
      // v1.4: the gem glow is a blur filter; redraw it in 0.5 px steps (about 8 times a second while breathing) instead of every frame
      const gq = Math.round(g * 2) / 2;
      const gc = flash > 0 ? `rgba(255,215,122,${(Math.round((0.9 * flash + 0.1) * 10) / 10)})` : 'var(--dl-pc)';
      const gf = gq > 0.3 ? `drop-shadow(0 0 ${gq.toFixed(1)}px ${gc})` : '';
      if (p._gf !== gf) { p._gf = gf; p.gem.style.filter = gf; }
      if (shOn) { p.grad.setAttribute('y1', sy - 60); p.grad.setAttribute('y2', sy + 60); if (!p._sh) { p._sh = 1; p.shine.setAttribute('opacity', 1); } }
      else if (p._sh !== 0) { p._sh = 0; p.shine.setAttribute('opacity', 0); }
    });
    const rf = flash > 0 ? `drop-shadow(0 0 ${(18 * flash).toFixed(1)}px rgba(255,215,122,${flash.toFixed(2)})) brightness(${1 + 0.5 * flash})` : '';
    if (W.f !== rf) { W.f = rf; root.style.filter = rf; }
  }

  function dropCopies() { while (ptrs.length > 1) { const p = ptrs.pop(); p.el.remove(); } focusIdx = -1; ptrs[0].alphaTo = 1; }

  function pulse() {
    if (!S.pulse || !ready || reduced()) return;
    const el = L.pulse; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  }

  // ── public ──
  const api = {
    init(text) {
      svgText = text;
      root = document.createElement('div'); root.className = 'board-dial sg-dial';
      build(); requestAnimationFrame(frame);
    },
    setColour(c) { colour = c || '#ffffff'; applyColour(); },
    refresh() { applyColour(); },
    snap(tile, c) { if (c) api.setColour(c); dropCopies(); body.anim = null; body.angle = ptrs[0].angle = tileAngle(tile); ptrs[0].anim = null; },
    // turn change: always clockwise, full heavy swing
    turnTo(tile, c, o) {
      o = o || {}; if (!ready) return;
      if (c) api.setColour(c);
      dropCopies();
      const to = aim(body.angle, tile, o.clockwise !== false);
      if (Math.abs(to - body.angle) < 0.5) { pulse(); return o.onEnd && o.onEnd(); }
      play('swing');
      body.anim = mkAnim(body.angle, to, { onSettle: () => { if (o.pulse !== false) pulse(); } });
      ptrs[0].anim = mkAnim(ptrs[0].angle, to, { onEnd: o.onEnd });
    },
    // setup / sanction / tile click / browse: quicker, shortest way
    point(tile, o) {
      o = o || {}; if (!ready) return;
      dropCopies();
      const to = aim(body.angle, tile, !!o.clockwise);
      if (Math.abs(to - body.angle) < 0.5) return o.onEnd && o.onEnd();
      play(o.quick === false ? 'swing' : 'tick');
      body.anim = mkAnim(body.angle, to, { quick: o.quick !== false });
      ptrs[0].anim = mkAnim(ptrs[0].angle, to, { quick: o.quick !== false, onEnd: o.onEnd });
    },
    // dice landed: swing ahead to the first option, then split into 3 pointers
    split(tiles, o) {
      o = o || {}; if (!ready || !tiles || !tiles.length) return;
      dropCopies();
      const first = aim(body.angle, tiles[0], true);
      const fan = () => {
        play('split');
        const red = reduced();
        tiles.slice(1).forEach(t => {
          const target = aim(first, t, true);
          const p = addPtr(red ? target : first);
          if (red) { p.alpha = 0; p.alphaTo = 1; }
          else p.anim = mkAnim(first, target, { noWindup: true, ms: S.splitMs, os: S.splitOvershoot, sMs: S.settleMs * 0.6 });
        });
        o.onEnd && setTimeout(o.onEnd, red ? 200 : S.splitMs + 200);
      };
      if (Math.abs(first - body.angle) < 0.5) return fan();
      play('swing');
      body.anim = mkAnim(body.angle, first, {});
      ptrs[0].anim = mkAnim(ptrs[0].angle, first, { onEnd: fan });
    },
    // the option the player is looking at on their phone
    focus(i) {
      if (ptrs.length < 2) return;
      focusIdx = i;
      ptrs.forEach((p, k) => p.alphaTo = k === i ? 1 : S.dimOthers);
      play('tick');
    },
    // the player picked option i: the other pointers swing into it and the dial is one again
    merge(i, o) {
      o = o || {}; if (!ready) return;
      if (ptrs.length < 2) return o.onEnd && o.onEnd();
      const chosen = ptrs[i] || ptrs[0], target = chosen.angle, red = reduced();
      ptrs.forEach(p => { p.alphaTo = 1; });
      focusIdx = i;
      ptrs.forEach(p => { if (p !== chosen) { if (red) p.alphaTo = 0; else p.anim = mkAnim(p.angle, target, { noWindup: true, ms: S.mergeMs, os: 0, sMs: 0 }); } });
      body.anim = mkAnim(body.angle, target, { ms: S.mergeMs * 1.3, os: red ? 0 : S.splitOvershoot, noWindup: true });
      setTimeout(() => {
        const keep = chosen; ptrs.forEach(p => { if (p !== keep) p.el.remove(); });
        ptrs = [keep]; L.ptrWrap.appendChild(keep.el); focusIdx = -1; keep.alphaTo = 1;
        play('merge'); pulse(); o.onEnd && o.onEnd();
      }, (red ? 200 : S.mergeMs) + 30);
    },
    kick() { if (S.kick) kickT0 = performance.now(); },
    // doubles: a full clockwise spin with a gold flash
    doubles(o) {
      o = o || {}; if (!ready) return;
      flashT0 = performance.now(); play('doubles');
      if (!S.doublesSpin || reduced()) return setTimeout(() => o.onEnd && o.onEnd(), 300);
      dropCopies();
      const to = body.angle + 360;
      body.anim = mkAnim(body.angle, to, { ms: S.doublesMs, noWindup: true, os: 0, sMs: 0 });
      ptrs[0].anim = mkAnim(ptrs[0].angle, to, { ms: S.doublesMs, noWindup: true, os: 0, sMs: 0, onEnd: o.onEnd });
    },
    fadeOut() { if (root) { root.style.transition = `opacity ${S.fadeMs}ms, scale ${S.fadeMs}ms`; root.classList.add('dl-hidden'); } },
    fadeIn() { if (root) { root.style.transition = `opacity ${S.fadeMs}ms, scale ${S.fadeMs}ms`; root.classList.remove('dl-hidden'); } },
    get busy() { return !!(body.anim || ptrs.some(p => p.anim)); },
    get ready() { return ready; },
  };
  return api;
})();

// styles (kept here so the lab and, later, the board need only this file)
(function () {
  const css = `
  .sg-dial{position:absolute;left:50%;top:50%;z-index:0;pointer-events:none;opacity:var(--dl-op,1);scale:1;color:#fff;}
  .sg-dial.dl-hidden{opacity:0;scale:.82;}
  .sg-dial > svg, .sg-dial .dl-ptr{position:absolute;inset:0;width:100%;height:100%;overflow:visible;transform-origin:50% 50%;}
  .sg-dial .dl-ptrs{position:absolute;inset:0;}
  .sg-dial .dl-ptr svg{width:100%;height:100%;display:block;overflow:visible;}
  .sg-dial > svg{filter:drop-shadow(0 0 6px rgba(0,0,0,.25));}
  .sg-dial{filter:none;contain:layout style;}
  .sg-dial > svg, .sg-dial .dl-ptr{will-change:transform;}   /* v1.4: each layer is drawn once and turned by the GPU */
  .sg-dial .dl-pulse{position:absolute;inset:22%;border-radius:50%;border:3px solid #fff;opacity:0;pointer-events:none;}
  .sg-dial .dl-pulse.go{animation:dlPulse .9s ease-out;}
  @keyframes dlPulse{0%{opacity:.85;transform:scale(.9);}100%{opacity:0;transform:scale(1.35);}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
})();

// ─── v1.1: game wiring (board v0.8.2) ───────────────────────────────────────────────────────────
// Watches G after each render() and tells the dial what to do. Board side only.
(function () {
  if (window.SG_DIAL_MANUAL) return;               // Dial Lab drives the dial itself
  const N = 28, mod = t => ((t % N) + N) % N;
  const M = { started: false, turnKey: null, tile: null, rolling: false, rollEnded: 0,
    splitKey: null, opts: null, splitAt: 0, focus: -1, merging: false, startPos: null, hidden: false, sawRoll: false };
  const g = () => (typeof G !== 'undefined' ? G : null);
  const rolling = () => typeof boardRollAnimating !== 'undefined' && boardRollAnimating;

  fetch('/img/game/dial.svg?v=1').then(r => r.text()).then(t => {
    BoardDial.init(t.replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, ''));
    sync();
  }).catch(e => console.warn('board dial', e));

  function hideNow(G) {
    const ph = G.phase || '';
    if (!document.querySelector('.wheel-center .arcane-die')) return true;
    if (typeof TempleFX !== 'undefined' && TempleFX.pending && TempleFX.pending(G)) return true;   // v1.5: wait until the Ascendant's caption has gone
    return ph === 'resolve:battle' || ph === 'resolve:battle_result' || ph === 'resolve:temple'
      || ph.startsWith('resolve:wildcard') || ph.startsWith('sanction:') || !!(G.wcTable && /wildcard/.test(ph));
  }
  // where the dial should point when nothing special is going on
  function restTile(G) {
    const cp = G.currentPlayer, p = G.players[cp]; if (!p) return null;
    if (typeof selectedTile !== 'undefined' && selectedTile !== null) return selectedTile;
    if (G.phase === 'setup') {
      const sp = G.setupPreview;
      if (sp && sp.idx === cp && sp.turn === (G.setupTurnIdx || 0) && sp.pos != null) return sp.pos;
      return p.position;
    }
    if (G.phase && G.phase.startsWith('sanction:') && G.sanction) {
      const sx = G.sanction;
      return sx.pickedPos != null ? sx.pickedPos : (sx.previewPos != null ? sx.previewPos : p.position);
    }
    return p.position;
  }
  // landing options, clockwise from where the token stands
  function order(opts, from) { return opts.slice().sort((a, b) => mod(a - from) - mod(b - from)); }

  function doSplit(G, opts, key) {
    const p = G.players[G.currentPlayer];
    M.splitKey = key; M.opts = opts; M.focus = -1; M.splitAt = Infinity; M.merging = false;
    const go = () => BoardDial.split(opts, { onEnd: () => { M.splitAt = performance.now(); } });
    const d = p && p.lastDice;
    if (Array.isArray(d) && d.length === 2 && d[0] === d[1]) BoardDial.doubles({ onEnd: go }); else go();
  }
  function doMerge(tile) {
    if (M.merging || !M.opts) return;
    const wait = Math.max(0, (M.splitAt === Infinity ? 1e9 : M.splitAt + DIAL_STAGE.botHoldMs) - performance.now());
    if (wait > 0) { setTimeout(() => doMerge(tile), Math.min(wait, 150)); return; }
    M.merging = true;
    let i = M.opts.indexOf(tile); if (i < 0) i = 0;
    BoardDial.merge(i, { onEnd: () => { M.opts = null; M.merging = false; M.tile = tile; try { sync(); } catch (e) {} } });
  }

  function sync() {
    const G = g();
    if (!BoardDial.ready || !G || !Array.isArray(G.players) || !G.players.length) return;
    const ph = G.phase || '';
    if (ph === 'lobby' || ph === 'game_over') { M.started = false; return; }
    const cp = G.currentPlayer, p = G.players[cp]; if (!p) return;

    // fade out / in around battles, card tables, Temple, Sanction
    const hide = hideNow(G) && !M.opts;              // a split / merge finishes on screen first
    if (hide !== M.hidden) { M.hidden = hide; hide ? BoardDial.fadeOut() : BoardDial.fadeIn(); }

    const turnKey = `${cp}|${G.turnCount || 0}|${ph === 'setup' ? (G.setupTurnIdx || 0) : ''}`;
    if (!M.started) {                                  // page load / reconnect: no swing
      M.started = true; M.turnKey = turnKey; M.startPos = p.position; M.sawRoll = ph === 'roll';
      M.tile = restTile(G); BoardDial.snap(M.tile, p.color); return;
    }
    if (turnKey !== M.turnKey) {                       // new turn: clockwise swing to the token
      M.turnKey = turnKey; M.startPos = p.position; M.opts = null; M.splitKey = null; M.merging = false; M.sawRoll = ph === 'roll';
      M.tile = p.position;
      BoardDial.turnTo(p.position, p.color);
      return;
    }
    if (ph === 'roll' || rolling()) M.sawRoll = true;
    if (rolling()) return;                             // the die is still tumbling

    // landing choice: split into the 3 options, follow the phone, merge on the pick
    if (ph === 'resolve:landing' && G.pendingLanding && Array.isArray(G.pendingLanding.options) && G.pendingLanding.options.length > 1) {
      const key = turnKey + '|' + G.pendingLanding.options.join(',');
      if (M.splitKey !== key) doSplit(G, order(G.pendingLanding.options, p.position), key);
      const pv = G.pendingLanding.previewPos;
      const fi = pv != null && M.opts ? M.opts.indexOf(pv) : -1;
      if (fi !== M.focus && fi >= 0 && M.splitAt !== Infinity) { M.focus = fi; BoardDial.focus(fi); }
      return;
    }
    if (M.opts && !M.merging) {                        // the pick came in
      if (p.position !== M.startPos || M.opts.includes(p.position)) return doMerge(p.position);
      return doMerge(M.opts[0]);
    }
    // a bot picked before the die finished: we never saw the landing phase, so split and merge now
    if (M.splitKey === null && M.sawRoll && p.position !== M.startPos && p.lastDiceRoll >= 3 && ph !== 'roll' && ph !== 'shop') {
      const r = p.lastDiceRoll, opts = order([M.startPos + r - 2, M.startPos + r - 1, M.startPos + r].map(mod), M.startPos);
      if (opts.includes(p.position)) { doSplit(G, opts, turnKey + '|late'); doMerge(p.position); return; }
    }
    if (M.opts || M.merging) return;

    // everything else: setup browse, Sanction offers, tile click, warps
    const t = restTile(G);
    if (t != null && t !== M.tile) { M.tile = t; BoardDial.point(t); }
  }

  // render() hook + a watch for the die landing (render doesn't run while it tumbles)
  if (typeof afterRender === 'function') afterRender(sync);   // board v0.8.23
  else if (typeof render === 'function') {   // older pages (labs) without afterRender
    const _r = render;
    render = function () { const out = _r.apply(this, arguments); try { sync(); } catch (e) { console.warn('dial sync', e); } return out; };
  }
  setInterval(() => {
    const r = rolling();
    if (M.rolling && !r) { BoardDial.kick(); M.rollEnded = performance.now(); try { sync(); } catch (e) {} }
    M.rolling = r;
    const tp = typeof TempleFX !== 'undefined' && !!TempleFX.pending && !!g() && TempleFX.pending(g());   // v1.5: the Temple moment ended → fade the dial back in
    if (M.temple && !tp) { try { sync(); } catch (e) {} }
    M.temple = tp;
  }, 100);
  window._dialSync = sync;
})();
