// board-battledice3d.js v1.17 (2026-12-09, board v0.8.38: formula bar sounds — reel tick while spinning, lock click on Attack / Defense, punch on Damage (louder on 100+), replacing the dice clack) · v1.16 (2026-12-09, board v0.8.37: fight dice spots pinned from the lab — att −152/220, def 146/230) · v1.15 (2026-12-09, board v0.8.36: fight-screen dice land beside their own card, tunable with DICE3D.fAttX / fAttY / fDefX / fDefY — Battle Lab sliders) · v1.14 (2026-12-08, board v0.8.34: board dice are back in staggered fights (thrown beside the fight cards as each die is rolled, cleared as the next round starts); dice callouts drop the old "% vs rolling a 3" and show the total each die made) · v1.13 (2026-12-08, board v0.8.33: formula bar built once per round and painted every frame (smoother reel); a round's numbers hold until the next round's first die) · v1.12 (2026-12-08, board v0.8.32: formula numbers spin like a slot machine and lock with a bounce; damage jolts the bar) · v1.11 (2026-12-08, board v0.8.31: in the formula bar the damage counts up after the attack has finished, not with it) · v1.10 (2026-12-08, board v0.8.30: the formula bar stays until both fighters tap Got it, with "Waiting for Ann and Ben to tap Got it") · v1.9 (2026-12-08, board v0.8.29: formula bar only over the fight screen; pre-fight dim off) · v1.8 (2026-12-08, board v0.8.28: the commit dim fills the whole board panel like the fight overlay, with a round hole + purple ring over the centre wheel) · v1.7 (2026-12-08, board v0.8.27: the board dims as soon as a staggered attack is committed, like the fight; the centre wheel stays lit) · v1.6 (2026-12-08, board v0.8.26: LIVE FORMULA bar at the top of the board during a staggered fight — 50 × ATTACK ÷ DEFENSE = DAMAGE, amounts count up as the dice land) · v1.5 (2026-12-08, board v0.8.25: staggered REVEAL — round 1's two dice land, then the board says settled; later rounds show as callouts in the fight; Flurry has its own dice) · v1.4 (2026-12-08, board v0.8.24: STAGGERED dice — with G.battleRoll.mode 'staggered' each die is thrown on its own as it is rolled) · v1.3 (2026-11-28, board v0.8.7: v3 shows ATK ×N / DEF ×N) · v1.2 (2026-11-15, board v0.7.2; v1.2 = callouts read Attack / Defense, ATK / DEF like the phone) · v1.1 (2026-11-15, board v0.7.1, server v1.0.161; v1.1 = the board tells the server when every die has landed + holdMs, and only then does the fight start) · v1.0 (board v0.7.0) — 3D BATTLE DICE, in the game. Values PINNED 2026-11-15 from the Battle Lab.
// (v0.1 was the lab-only trial.)
// Preview: each player's pair is thrown in from their side of the screen, tumbles across the board and settles
// just outside the arena (attacker left, defender right), like dice on a real table. No labels on the board.
// The dice stay until the fight starts, then fade. Fight: the small dice beside the names are gone; each die is a
// callout on the outer edge of its card, lighting up with the strike it affects (attacker black + defender white on
// the first strike, defender black + attacker white on the counter). Numerals on the faces (user's pick).
// Needs board-battledice.js (it builds on it) and the _bdStrike hooks in board-battle.js (v0.6.99).
const DICE3D = {
  on: true,
  size: 58,          // die edge in board px
  throwMs: 1300,     // time from off-screen to resting
  spin: 1,           // tumble amount (×)
  bounce: 1,         // bounce height (×)
  stagger: 50,       // white die leaves this long after black
  spread: 0.6,         // distance between the two dice of a pair (×)
  tilt: 14,          // max resting twist in degrees (thrown, not lined up)
  attX: 76, attY: 32,  // nudge the attacker's landing spot (board px)
  defX: -106, defY: -16,  // nudge the defender's landing spot
  // v1.15: staggered fights throw onto the FIGHT screen — each die lands relative to its own card's centre (board px)
  fAttX: -152, fAttY: 220,   // attacker's die: left of / below the attacker card centre (user's lab pick 2026-12-09)
  fDefX: 146, fDefY: 230,    // defender's die: right of / below the defender card centre (user's lab pick 2026-12-09)
  critFx: true,      // Critical / Braced / Glancing / Exposed get their own beat
  critJolt: 1,       // strength of the Critical jolt (×)
  holdMs: 1200,      // v1.1: after the last die lands, this long to read the dice before the fight starts
  fadeMs: 400,       // dice fade when the fight starts
  coFadeMs: 280,     // a dice callout fading in
  coGap: 180,        // between the two callouts of one strike
};
(function () {
  // landing spots in board px, measured from the midpoint of the two preview cards (the user's marks, 2026-11-15)
  const SPOT = { att: { b: [-221, -214], w: [-306, -44] }, def: { b: [327, 7], w: [276, 194] } };
  const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
  const TBL = () => (G && G.diceTables) || { black: [0.5, 0.9, 1, 1.1, 1.2, 1.5], white: [1.25, 1.1, 1, 0.9, 0.8, 0.6] };
  const reducedFx = () => { try { return (window.BoardFX && BoardFX.level === 'reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const kScale = () => { const r = document.getElementById('scale-root'); return r ? (r.getBoundingClientRect().width / (r.offsetWidth || 1)) || 1 : 1; };

  document.head.insertAdjacentHTML('beforeend', `<style>
  #bd3-layer{position:fixed;inset:0;pointer-events:none;z-index:60;}
  .bd3-stage{position:absolute;perspective:900px;}
  .bd3-die{position:absolute;inset:0;transform-style:preserve-3d;}
  .bd3-face{position:absolute;inset:0;border-radius:20%;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;font-family:Inter,system-ui,sans-serif;font-weight:800;}
  .bd3-face.k{background:radial-gradient(circle at 30% 25%,#34314a,#16141f 60%,#0b0a12);color:#f2efe6;border:2px solid #5d5294;box-shadow:inset 0 0 12px rgba(0,0,0,.6);}
  .bd3-face.w{background:radial-gradient(circle at 30% 25%,#ffffff,#efe9dc 60%,#d6cfbd);color:#15131f;border:2px solid #b9b19c;box-shadow:inset 0 0 10px rgba(0,0,0,.18);}
  .bd3-shadow{position:absolute;border-radius:50%;background:radial-gradient(ellipse at center,rgba(0,0,0,.6),rgba(0,0,0,0) 70%);}
  .bd3-fx{position:absolute;border-radius:50%;pointer-events:none;}
  .bfx.neu{background:#1d1c2c;border:1px solid #4a4766;} .bfx.neu .bfx-name,.bfx.neu .bfx-val{color:#cfc8ff;}
  .bd3-chip{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:5px;font:800 13px/1 Inter,sans-serif;margin-right:8px;flex:none;}
  </style>`);
  let layer = null, curSeq = null; const thrown = {}, landAt = {}, acked = {};   // v1.1: landAt[seq] = { att, def } (ms) · acked[seq] = settled sent
  function getLayer() { if (!layer || !layer.isConnected) { layer = document.createElement('div'); layer.id = 'bd3-layer'; document.body.appendChild(layer); } return layer; }

  function buildDie(sz, white) {
    const die = document.createElement('div'); die.className = 'bd3-die'; const h = sz / 2;
    const faces = { 1: `translateZ(${h}px)`, 6: `rotateY(180deg) translateZ(${h}px)`, 3: `rotateY(90deg) translateZ(${h}px)`,
                    4: `rotateY(-90deg) translateZ(${h}px)`, 2: `rotateX(90deg) translateZ(${h}px)`, 5: `rotateX(-90deg) translateZ(${h}px)` };
    for (const v in faces) { const f = document.createElement('div'); f.className = 'bd3-face ' + (white ? 'w' : 'k'); f.style.transform = faces[v]; f.style.fontSize = Math.round(sz * .58) + 'px'; f.textContent = v; die.appendChild(f); }
    return die;
  }
  function fxCircle(x, y, css, kf, ms) {
    const e = document.createElement('div'); e.className = 'bd3-fx'; Object.assign(e.style, { left: x + 'px', top: y + 'px' }, css);
    getLayer().appendChild(e); e.animate(kf, { duration: ms, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }).onfinish = () => e.remove();
  }
  function jolt(px) {
    const r = document.getElementById('scale-root'); if (!r || !(px > 0)) return;
    try { r.animate([{ translate: '0 0' }, { translate: `${px}px ${-px * .6}px` }, { translate: `${-px * .7}px ${px * .4}px` }, { translate: `${px * .35}px 0` }, { translate: '0 0' }], { duration: 320, composite: 'add' }); } catch (e) {}
  }
  function landBeat(cx, cy, sz, v, white, col) {
    if (v === 1) return;   // a 1 lands dull: no ring (the thud is the stage squash)
    fxCircle(cx, cy, { width: sz + 'px', height: sz + 'px', marginLeft: -sz / 2 + 'px', marginTop: -sz / 2 + 'px', border: `3px solid ${col}`, boxSizing: 'border-box' },
             [{ transform: 'scale(.6)', opacity: .9 }, { transform: 'scale(2.1)', opacity: 0 }], 600);
    if (!DICE3D.critFx || v !== 6) return;
    if (!white) {   // Critical: gold burst + jolt
      fxCircle(cx, cy, { width: sz * 2 + 'px', height: sz * 2 + 'px', marginLeft: -sz + 'px', marginTop: -sz + 'px', background: 'radial-gradient(circle,rgba(255,215,122,.95),rgba(255,170,40,.35) 45%,rgba(255,170,40,0) 70%)' },
               [{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(1.6)', opacity: .8, offset: .35 }, { transform: 'scale(2.2)', opacity: 0 }], 700);
      jolt(7 * DICE3D.critJolt);
    } else {        // Braced: green shield pulse, twice
      [0, 160].forEach(d => setTimeout(() => fxCircle(cx, cy, { width: sz * 1.3 + 'px', height: sz * 1.3 + 'px', marginLeft: -sz * .65 + 'px', marginTop: -sz * .65 + 'px', border: '5px solid #7ee0a0', boxShadow: '0 0 18px #7ee0a0', boxSizing: 'border-box' },
               [{ transform: 'scale(.8)', opacity: 1 }, { transform: 'scale(1.7)', opacity: 0 }], 650), d));
    }
  }
  function sound(kind, j) { try { if (kind === 'roll' && typeof _playDiceRoll === 'function') _playDiceRoll(); else if (kind === 'clack' && typeof SFX !== 'undefined' && SFX.diceClack) SFX.diceClack(j); } catch (e) {} }

  function throwDie(side, white, v, delay, col) {
    const D = DICE3D, k = kScale(), sz = Math.round(D.size * k);
    const a = document.querySelector('.bs-prev-att') || document.querySelector('#baAttSide'), d = document.querySelector('.bs-prev-def') || document.querySelector('#baDefSide'); if (!a || !d) return;   // v1.14: the fight cards when the preview is skipped
    const ra = a.getBoundingClientRect(), rd = d.getBoundingClientRect();
    const mx = (ra.left + ra.right + rd.left + rd.right) / 4, my = (ra.top + ra.bottom + rd.top + rd.bottom) / 4;
    const sp = SPOT[side], mid = [(sp.b[0] + sp.w[0]) / 2, (sp.b[1] + sp.w[1]) / 2], own = white ? sp.w : sp.b;
    const nx = side === 'att' ? D.attX : D.defX, ny = side === 'att' ? D.attY : D.defY;
    let lx = mx + (mid[0] + (own[0] - mid[0]) * D.spread + nx) * k, ly = my + (mid[1] + (own[1] - mid[1]) * D.spread + ny) * k;
    if (!document.querySelector('.bs-prev-att')) {   // v1.15: fight screen — beside its own card, tunable (fAttX/Y, fDefX/Y)
      const r = side === 'att' ? ra : rd; lx = (r.left + r.right) / 2 + (side === 'att' ? D.fAttX : D.fDefX) * k; ly = (r.top + r.bottom) / 2 + (side === 'att' ? D.fAttY : D.fDefY) * k; }
    const stage = document.createElement('div'); stage.className = 'bd3-stage';
    Object.assign(stage.style, { left: (lx - sz / 2) + 'px', top: (ly - sz / 2) + 'px', width: sz + 'px', height: sz + 'px', opacity: 0 });
    const sh = document.createElement('div'); sh.className = 'bd3-shadow';
    Object.assign(sh.style, { width: sz * 1.25 + 'px', height: sz * .45 + 'px', left: -sz * .12 + 'px', top: sz * .78 + 'px' });
    const die = buildDie(sz, white); stage.appendChild(sh); stage.appendChild(die); getLayer().appendChild(stage);
    const [rx, ry] = FACE_ROT[v] || [0, 0], dir = side === 'att' ? 1 : -1;
    const sx = side === 'att' ? -(lx + sz * 2) : (innerWidth - lx + sz * 2), sy = (Math.random() * 120 - 60) * k;
    const spinX = (720 + 360 * Math.floor(Math.random() * 2)) * D.spin * (Math.random() < .5 ? 1 : -1), spinY = 1080 * D.spin * dir;
    const rz1 = (Math.random() * 2 - 1) * D.tilt, rz0 = rz1 + 220 * dir * D.spin, b = D.bounce;
    const T = (x, y, f, sc) => `translate(${x}px,${y}px) rotateZ(${rz0 + (rz1 - rz0) * f}deg) rotateX(${rx + spinX * (1 - f)}deg) rotateY(${ry + spinY * (1 - f)}deg) scale(${sc})`;
    const S = (x, y, h) => `translate(${x + h * 10 * k * dir}px,${y + h * 14 * k}px) scale(${1 - h * .35})`;
    const dur = reducedFx() ? 380 : D.throwMs;
    setTimeout(() => {
      if (!stage.isConnected) return;
      stage.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reducedFx() ? 300 : 120, fill: 'forwards' });
      if (reducedFx()) { die.style.transform = T(0, 0, 1, 1); return; }
      // top-down board: height reads as scale + shadow drift. Two bounces, a short skid, settle.
      const P = [[0, sx, sy, 0, 1 + .5 * b], [.42, sx * .30, sy * .30, .5, 1], [.56, sx * .16, sy * .15, .72, 1 + .16 * b], [.70, sx * .06, 0, .88, 1], [.80, sx * .025, 0, .95, 1 + .05 * b], [.90, sx * .005, 0, .99, 1], [1, 0, 0, 1, 1]];
      die.animate(P.map(([o, x, y, f, sc]) => ({ transform: T(x, y, f, sc), offset: o })), { duration: dur, easing: 'cubic-bezier(.25,.1,.3,1)', fill: 'forwards' });
      sh.animate(P.map(([o, x, y, f, sc]) => ({ transform: S(x, y, sc - 1), opacity: .35 + .65 * (1 - (sc - 1) * 2), offset: o })), { duration: dur, easing: 'cubic-bezier(.25,.1,.3,1)', fill: 'forwards' });
      [.42, .70, .90].forEach((f, j) => setTimeout(() => sound('clack', j), dur * f));
      setTimeout(() => {
        if (!stage.isConnected) return;
        if (v === 1) stage.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9,.84)' }, { transform: 'scale(1)' }], { duration: 220 });   // dull thud
        landBeat(lx, ly, sz, v, white, col);
      }, dur);
    }, delay);
  }
  function colOf(side) {
    try { const ai = G.currentPlayer, p = G.players.find(q => q.idx === ai) || G.players[ai];
      if (side === 'att') return p.color; const t = G.board[p.position]; const o = G.players.find(q => q.idx === t.ownerId); return (o && o.color) || '#c9a05a'; } catch (e) { return '#c9a05a'; }
  }
  function clearDice(fade) {
    const l = layer; if (!l || !l.children.length) return;
    [...l.querySelectorAll('.bd3-stage')].forEach(s => { if (fade) s.animate([{ opacity: getComputedStyle(s).opacity }, { opacity: 0 }], { duration: DICE3D.fadeMs, fill: 'forwards' }).onfinish = () => s.remove(); else s.remove(); });
    Object.keys(thrown).forEach(x => delete thrown[x]);
  }
  // v1.1: when both sides have landed, wait holdMs, then let the server start the fight (it falls back after 8 s on its own)
  function settle(R) {
    const L = landAt[R.seq]; if (!L || L.att == null || L.def == null || acked[R.seq]) return;
    acked[R.seq] = 1;
    const wait = Math.max(0, Math.max(L.att, L.def) - Date.now()) + DICE3D.holdMs, seq = R.seq;
    setTimeout(() => { try { if (G && G.battleRoll && G.battleRoll.seq === seq && typeof send === 'function') send('battle_dice_settled', { seq }); } catch (e) {} }, wait);
  }
  function sync() {
    const R0 = G && G.battleRoll;
    if (!DICE3D.on) {   // flat dice: they tumble ~0.65 s under the cards
      clearDice(false);
      if (R0 && G.phase === 'resolve:battle') { const L = landAt[R0.seq] || (landAt[R0.seq] = {}); ['att', 'def'].forEach(sd => { if (R0[sd] && L[sd] == null) L[sd] = Date.now() + 650; }); settle(R0); }
      return;
    }
    // the flat dice under the cards go; "Rolling…" stays for whoever has not rolled
    document.querySelectorAll('.bd-prev .bd-pair').forEach(e => e.remove());
    const R = G && G.battleRoll;
    if (!R || G.phase !== 'resolve:battle') { if (curSeq != null) { clearDice(true); curSeq = null; } return; }
    if (curSeq !== R.seq) { clearDice(false); curSeq = R.seq; }
    if (R.mode === 'staggered' && R.parts) {   // v1.4: one die at a time, in the order rolled
      const L = landAt[R.seq] || (landAt[R.seq] = {}), dl = L.die || (L.die = {});
      ['att', 'def'].forEach(side => ['b', 'w'].forEach(d => {
        const v = R.parts[side][d], key = R.seq + '|' + side + '|' + d; if (v == null || thrown[key]) return;
        thrown[key] = 1; sound('roll');
        throwDie(side, d === 'w', v, 0, colOf(side));
        dl[side + d] = Date.now() + (reducedFx() ? 380 : DICE3D.throwMs);
        if (dl[side + 'b'] != null && dl[side + 'w'] != null) L[side] = Math.max(dl[side + 'b'], dl[side + 'w']);
      }));
      if (!R.turn) {   // v1.5: the round is complete — once every die shown has landed, tell the server (it starts the fight)
        const v = Object.values(dl); if (v.length) { const t = Math.max(...v); L.att = L.att != null ? L.att : t; L.def = L.def != null ? L.def : t; }
      }
      settle(R);
      return;
    }
    ['att', 'def'].forEach(side => {
      const r = R[side], key = R.seq + '|' + side; if (!r || thrown[key]) return;
      thrown[key] = 1; const col = colOf(side);
      (landAt[R.seq] || (landAt[R.seq] = {}))[side] = Date.now() + DICE3D.stagger + (reducedFx() ? 380 : DICE3D.throwMs);   // v1.1
      sound('roll');
      throwDie(side, false, r.b, 0, col);
      throwDie(side, true, r.w, DICE3D.stagger, col);
    });
    settle(R);
  }
  // v1.6: LIVE FORMULA at the top of the board while a staggered fight is revealed — "50 × ATTACK ÷ DEFENSE = DAMAGE",
  // each amount counts up from 0 as its die is rolled (battleReveal.totals), damage once both are in. Stays 6 s after the last round.
  const FB = { el: null, anim: {}, doneAt: 0, seq: null };
  const fbFmt = (v, to) => (Math.round(to) === to ? String(Math.round(v)) : (Math.round(v * 10) / 10).toFixed(1));
  // v1.12: SLOT MACHINE (user's pick A) — each amount spins through random numbers like a reel, then locks on its value
  // with a little drop-and-bounce; the damage spins longer and jolts the bar when it locks (harder for big hits).
  // v1.13: built once per round and updated every animation frame (was rebuilt as HTML every 60 ms — looked sluggish);
  // a round's numbers stay up until the next round's first die is rolled.
  const SLOT = { spinMs: 750, dmgSpinMs: 1000, lockMs: 320, tickMs: 55 };
  // v1.17: formula bar sounds (board-sfx.js formulaTick / formulaLock / formulaHit)
  function fbSnd(k, o) { try { if (typeof sfxSample === 'function') sfxSample(k, o); } catch (e) {} }
  function fbLand(a, isDmg) { if (a.landed) return; a.landed = 1; if (isDmg) fbSnd('formulaHit', { vol: a.to >= 100 ? 1.3 : 1 }); else fbSnd('formulaLock', { gap: 60 }); }
  function fbSlotState(id, v, col, now, delay) {
    const isDmg = id.indexOf('|dmg') >= 0;
    const a = v == null ? null : (FB.anim[id] || (FB.anim[id] = { to: v, t0: now + (delay || 0), rnd: '', tick: -1 }));
    if (!a || now < a.t0) return { txt: '?', col: '#5d5878', tf: 'none', glow: 'none' };
    if (reducedFx()) { fbLand(a, isDmg); return { txt: fbFmt(a.to, a.to), col, tf: 'none', glow: '0 0 16px ' + col + '88' }; }
    const spin = isDmg ? SLOT.dmgSpinMs : SLOT.spinMs, el = now - a.t0;
    if (el < spin) {   // reel spinning: a new number every tickMs, a smooth vertical blur-bob in between
      const tick = Math.floor(el / SLOT.tickMs);
      if (tick !== a.tick) { a.tick = tick; if (tick % 2 === 0) fbSnd('formulaTick', { gap: 100 }); const mag = Math.max(10, Math.pow(10, String(Math.round(a.to)).length) - 1); a.rnd = String(Math.floor(Math.random() * mag * .9 + mag * .1)); }
      const ph = (el % SLOT.tickMs) / SLOT.tickMs;
      return { txt: a.rnd, col, tf: `translateY(${(-10 + 20 * ph).toFixed(1)}px)`, glow: 'none', blur: 1.2 };
    }
    const k = (el - spin) / SLOT.lockMs;
    let tf = 'none';
    fbLand(a, isDmg);
    if (k < 1) { const e = 1 - Math.pow(1 - k, 3), y = -16 * (1 - e) + Math.sin(k * Math.PI) * 5, sc = 1 + .18 * (1 - e) - Math.sin(k * Math.PI) * .05; tf = `translateY(${y.toFixed(1)}px) scale(${sc.toFixed(3)})`; }
    if (isDmg && !a.jolted && FB.el) { a.jolted = 1; const px = a.to >= 100 ? 7 : a.to >= 50 ? 5 : 3;
      FB.el.animate([{ transform: 'translateX(-50%)' }, { transform: `translateX(calc(-50% - ${px}px)) translateY(${px / 2}px)` }, { transform: `translateX(calc(-50% + ${px}px)) translateY(${-px / 2}px)` }, { transform: `translateX(calc(-50% - ${px / 2}px))` }, { transform: 'translateX(-50%)' }], { duration: 320 });}
    return { txt: fbFmt(a.to, a.to), col, tf, glow: '0 0 16px ' + col + '88' };
  }
  const SLOT_HTML = (cls, lab) => `<span style="display:inline-flex;flex-direction:column;align-items:center;min-width:86px"><span class="${cls}" style="display:inline-block;font:800 40px/1 Inter,sans-serif;will-change:transform">?</span><span style="font:700 10px Inter,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#8f8aa8;margin-top:4px">${lab}</span></span>`;
  function fbPaint(el, st) {
    if (!el) return;
    if (el.textContent !== st.txt) el.textContent = st.txt;
    el.style.color = st.col; el.style.transform = st.tf; el.style.textShadow = st.glow; el.style.filter = st.blur ? `blur(${st.blur}px)` : 'none';
  }
  function fbSync() {
    const RV = G && G.battleReveal, area = document.querySelector('.board-area');
    if (!RV || !area || !RV.keys || !RV.keys.length || G.phase !== 'resolve:battle_result') { if (FB.el) { FB.el.remove(); FB.el = null; if (FB.thrown) { clearDice(true); FB.thrown = {}; } } FB.anim = {}; FB.doneAt = 0; FB.key = null; return; }
    if (FB.seq !== RV.seq) { FB.seq = RV.seq; FB.anim = {}; FB.doneAt = 0; FB.key = null; }
    if (RV.done && RV.acked) { if (!FB.doneAt) FB.doneAt = Date.now(); if (Date.now() - FB.doneAt > 400) { if (FB.el) { FB.el.remove(); FB.el = null; clearDice(true); } return; } }
    if (!FB.el) { FB.el = document.createElement('div'); FB.el.id = 'bd3-formula'; FB.key = null;
      FB.el.style.cssText = 'position:absolute;left:50%;top:26px;transform:translateX(-50%);z-index:40;pointer-events:none;padding:10px 26px 12px;border-radius:18px;background:rgba(10,8,20,.88);border:1px solid #4a4370;box-shadow:0 8px 30px rgba(0,0,0,.5);text-align:center;white-space:nowrap'; }
    if (FB.el.parentNode !== area) area.appendChild(FB.el);
    // the round whose numbers show: the latest one with a die rolled (round 1 before any) — it stays until the next round's first die
    const k = Math.max(0, Math.floor((RV.step - 1) / 2));
    const dKey = RV.keys[2 * k], aKey = RV.keys[2 * k + 1], T = RV.totals || {};
    const dv = T[dKey] != null ? T[dKey] : null, av = T[aKey] != null ? T[aKey] : null, now = Date.now();
    const nm = sd => { const i = sd === 'att' ? RV.attIdx : RV.defIdx, q = i == null ? null : G.players.find(x => x.idx === i); return q ? q.name : 'Wild monster'; };
    const key = RV.seq + '|' + k;
    if (FB.key !== key) {   // build this round's bar once
      if (FB.key && FB.key.split('|')[0] === String(RV.seq)) clearDice(true);   // v1.14: last round's dice leave as the next round starts
      FB.key = key;
      const flurry = aKey === 'fb';
      FB.el.innerHTML = `<div style="font:700 12px Inter,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#a99fe0;margin-bottom:6px">${flurry ? 'Flurry' : 'Round ' + (k + 1)} · ${nm(RV.sides[2 * k + 1])} attacks · ${nm(RV.sides[2 * k])} defends</div>`
        + `<div style="display:flex;align-items:flex-start;justify-content:center;gap:10px;font:800 34px/1 Inter,sans-serif;color:#cfc8ff"><span style="padding-top:2px">50 ×</span>${SLOT_HTML('fb-a', 'Attack')}<span style="padding-top:2px">÷</span>${SLOT_HTML('fb-d', 'Defense')}<span style="padding-top:2px">=</span>${SLOT_HTML('fb-x', 'Damage')}</div>`
        + `<div class="fb-w" style="font:700 12px Inter,sans-serif;letter-spacing:.08em;color:#ffd77a;margin-top:8px;display:none"></div>`;
      FB.slots = { a: FB.el.querySelector('.fb-a'), d: FB.el.querySelector('.fb-d'), x: FB.el.querySelector('.fb-x'), w: FB.el.querySelector('.fb-w') };
    }
    // v1.14: BOARD DICE are back — each revealed die is thrown onto the table beside the fight cards
    FB.thrown = FB.thrown || {};
    for (let i = 0; i < RV.step; i++) { const kk = RV.keys[i], tk = RV.seq + '|' + kk; if (FB.thrown[tk] || !RV.revealed || RV.revealed[kk] == null) continue;
      FB.thrown[tk] = 1; if (i < 2 * k) continue;   // only the current round's dice
      sound('roll'); throwDie(RV.sides[i], kk[1] === 'w', RV.revealed[kk], 0, colOf(RV.sides[i])); }
    const dmg = av != null && dv != null ? Math.max(1, Math.round(50 * av / dv)) : null;
    fbPaint(FB.slots.a, fbSlotState(RV.seq + '|' + aKey, av, '#ffd77a', now));
    fbPaint(FB.slots.d, fbSlotState(RV.seq + '|' + dKey, dv, '#9fd0ff', now));
    fbPaint(FB.slots.x, fbSlotState(RV.seq + '|dmg' + k, dmg, '#ff7a6e', now, SLOT.spinMs + SLOT.lockMs + 150));
    let w = '';
    if (RV.done && RV.ack && !RV.acked) { const l = []; if (!RV.ack.att) l.push(nm('att')); if (!RV.ack.def) l.push(nm('def')); if (l.length) w = `Waiting for ${l.join(' and ')} to tap Got it`; }
    else if (RV.turn && RV.step % 2 === 0 && RV.step > 0) w = `Next: ${nm(RV.turn.side)} rolls ${RV.turn.die === 'w' ? 'defense ⚪' : 'attack ⚫'}`;
    if (FB.slots.w) { if (FB.slots.w.textContent !== w) FB.slots.w.textContent = w; FB.slots.w.style.display = w ? '' : 'none'; }
  }
  (function fbLoop() { try { fbSync(); } catch (e) {} requestAnimationFrame(fbLoop); })();   // v1.13: every frame
  const prevRender = render;
  render = function () { const r = prevRender.apply(this, arguments); try { sync(); fbSync(); } catch (e) { console.warn('[dice3d]', e); } return r; };
  window.Dice3D = { sync, clear: () => { clearDice(false); curSeq = null; } };

  // ── fight: dice callouts on the outer edge of each card, one strike at a time ──
  let F = null;
  const prevFight = window._bdFight;
  window._bdFight = function (overlay, lb) {
    if (!DICE3D.on) { F = null; return prevFight && prevFight(overlay, lb); }
    const dz = lb && lb.dice; F = dz ? { overlay, dz, shown: {}, lb } : null;
    if (!F) return;
    // the dice sit at the top of each callout column, abilities stack under them: top-align so nothing shifts as rows arrive
    ['#baAttFx', '#baDefFx'].forEach(s => { const c = overlay.querySelector(s); if (c && BATTLE_STAGE.fxPlace === 'side') { c.style.top = '22px'; c.style.bottom = 'auto'; c.style.transform = 'none'; } });
  };
  function row(white, v, total) {   // v1.14: no more "% vs rolling a 3" — the right side is the total the die made
    const word = white ? (v === 6 ? 'Braced' : v === 1 ? 'Exposed' : 'Defense') : (v === 6 ? 'Critical' : v === 1 ? 'Glancing' : 'Attack');   // flavour words kept (user)
    const tone = v >= 5 ? 'good' : v <= 2 ? 'bad' : 'neu', m = v;
    const val = total != null ? `${white ? 'Defense' : 'Attack'} ${total}` : '';
    const chip = `<span class="bd3-chip" style="${white ? 'background:#f2efe6;color:#15131f;border:2px solid #c9c4b4' : 'background:#15131f;color:#f2efe6;border:2px solid #5d5294'}">${v}</span>`;
    return `<div class="bfx ${tone} bd3-row"><div class="bfx-main" style="flex-direction:row;align-items:center">${chip}<div style="display:flex;flex-direction:column;gap:1px"><div class="bfx-name">${word}</div><div class="bfx-text">${white ? 'DEF' : 'ATK'} ×${(G && G.battleRules === 'v3') ? v : m}</div></div></div><div class="bfx-val">${val}</div></div>`;
  }
  function put(colSel, white, v, key, delay, animate, total) {
    if (!F || F.shown[key]) return; F.shown[key] = 1;
    const col = F.overlay.querySelector(colSel); if (!col) return;
    let box = col.querySelector(':scope > .bd3-box'); if (!box) { box = document.createElement('div'); box.className = 'bd3-box'; box.style.cssText = 'display:flex;flex-direction:column;gap:6px'; col.prepend(box); }
    const go = () => { box.insertAdjacentHTML('beforeend', row(white, v, total)); const el = box.lastElementChild;
      if (animate && el) el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: DICE3D.coFadeMs, easing: 'ease-out', fill: 'backwards' }); };
    animate && delay ? setTimeout(go, delay) : go();
  }
  // board-battle.js calls this as each strike starts ('att' = attacker strikes, 'def' = defender strikes) and with 'all' to finish
  window._bdStrike = function (overlay, who) {
    if (!F || F.overlay !== overlay) return;
    const z = F.dz, all = who === 'all', anim = !all;
    const st = (F.lb && Array.isArray(F.lb.strikes)) ? F.lb.strikes : [];   // v1.14: the totals each strike's dice made
    const cOf = (by, fl) => { const r = st.find(x => x.by === by && !!x.flurry === !!fl); return r && r.calc ? r.calc : null; };
    const ca = cOf('att', false), cd = cOf('def', false), cf = cOf('att', true);
    if (who === 'att' || all) { put('#baAttFx', false, z.ab, 'ab', 0, anim, ca && ca.atk); put('#baDefFx', true, z.dw, 'dw', DICE3D.coGap, anim, ca && ca.def); }
    if (who === 'def' || all) { put('#baDefFx', false, z.db, 'db', 0, anim, cd && cd.atk); put('#baAttFx', true, z.aw, 'aw', DICE3D.coGap, anim, cd && cd.def); }
    if (who === 'flurry' && z.fb != null) { put('#baAttFx', false, z.fb, 'fb', 0, anim, cf && cf.atk); put('#baDefFx', true, z.fw, 'fw', DICE3D.coGap, anim, cf && cf.def); }   // v1.5: staggered Flurry round
  };
})();
