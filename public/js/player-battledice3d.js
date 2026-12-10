// player-battledice3d.js v1.8 (2026-12-09, player v0.6.42: the single die is tossed in from the left or right with the old two-dice arc, not dropped from the top) · v1.7 (2026-12-08, player v0.6.41: the round screen lists the abilities that changed the strike just shown) · v1.6 (2026-12-08, player v0.6.40: dice callouts drop the old "% vs rolling a 3" and show the total each die made) · v1.5 (2026-12-08, player v0.6.36: after a die lands it is replaced by TOTAL ATTACK / TOTAL DEFENSE and the amount, from battleReveal.totals) · v1.4 (2026-12-08, player v0.6.35: each revealed strike shows the formula line "50 × ATK ÷ DEF = Dmg Given / Taken") · v1.3 (2026-12-08, player v0.6.34: STAGGERED REVEAL — driven by G.battleReveal: one die per round step, "Tap to defend" / "Tap to attack", the opponent's summon card with its HP, the last strike, "Waiting on Ann…"; stays up through every round, then the normal result screen) · v1.2 (2026-12-08, player v0.6.33: STAGGERED dice — when G.battleRoll.mode is 'staggered' each player rolls one die per tap, in turn: defender ⚪ → attacker ⚫ → attacker ⚪ → defender ⚫) · v1.1 (2026-11-28, player v0.5.85: v3 shows ATK ×N / DEF ×N) · v1.0 (2026-11-15, player v0.5.71: IN THE GAME, loaded by player.html) · v0.3 (ATK / DEF wording, top margin 88) · v0.2 (2026-11-15; v0.2 = top-aligned: header and tray stay put, callouts only add below) · v0.1 (2026-11-15) — BATTLE DICE ON THE PHONE, 3D version. Also used by /player-dice-lab.html.
// Replaces player-battledice.js (v1.0) when it goes into the game. Same server messages (G.battleRoll, roll_battle_dice).
// The movement roll's felt tray, with a black die (your hit) and a white die (the hit you take), numbers on the faces.
// Tap the tray → the dice shake while the server rolls → they tumble in and land → one callout per die under the tray.
// No visible timer: the server still rolls for you after 12 s; then the dice are thrown as if you had tapped ("Rolled for you").
// Built once per roll and updated in place (v1.0 rebuilt the screen every 400 ms, which made the bar jump).
const PBD3 = {
  size: 64,        // die edge (px)
  gap: 58,         // each die's distance from the tray centre (px)
  trayH: 190,      // tray height (px)
  throwMs: 1150,   // tumble time
  stagger: 90,     // white die leaves after black
  spin: 1,         // tumble amount (×)
  bounce: 1,       // bounce height (×)
  critFx: true,    // 6 = sparks + long buzz · 1 = thud, no ring
  coFadeMs: 320,   // a callout sliding in
  coGap: 260,      // between the two callouts
  vibrate: true,
  topPad: 88,      // v0.2: space above the header (px); everything stacks down from here
};
window.PBD3 = PBD3;   // the Phone Dice Lab reads and tunes it
(function () {
  const FACE_ROT = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
  const TBL = () => (G && G.diceTables) || { black: [0.5, 0.9, 1, 1.1, 1.2, 1.5], white: [1.25, 1.1, 1, 0.9, 0.8, 0.6] };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const buzz = p => { try { PBD3.vibrate && navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  document.head.insertAdjacentHTML('beforeend', `<style>
  #pbd3{position:fixed;inset:0;z-index:9000;display:none;flex-direction:column;align-items:center;justify-content:flex-start;gap:14px;padding:22px 18px;text-align:center;background:rgba(8,8,18,.95);color:#ece6d8;font-family:Inter,system-ui,sans-serif;overflow:auto}
  #pbd3 .dice-tray{max-width:360px}
  .pbd3-face{position:absolute;inset:0;border-radius:18%;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;font-family:Inter,system-ui,sans-serif;font-weight:800;box-sizing:border-box}
  .pbd3-face.k{background:radial-gradient(circle at 30% 25%,#34314a,#16141f 60%,#0b0a12);color:#f2efe6;border:2px solid #7a6fc0;box-shadow:inset 0 0 12px rgba(0,0,0,.6)}
  .pbd3-face.w{background:radial-gradient(circle at 30% 25%,#fff,#efe9dc 60%,#d6cfbd);color:#15131f;border:2px solid #b9b19c;box-shadow:inset 0 0 10px rgba(0,0,0,.18)}
  .pbd3-floor{position:absolute;bottom:10px;font:700 10px Inter,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#6f6a90;pointer-events:none;transform:translateX(-50%);white-space:nowrap}
  #pbd3 .bfx-list{max-width:360px}
  #pbd3 .bfx.neu{background:#1d1c2c;border:1px solid #4a4766} #pbd3 .bfx.neu .bfx-name,#pbd3 .bfx.neu .bfx-val{color:#cfc8ff}
  .pbd3-chip{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;font:800 15px/1 Inter,sans-serif;flex:none}
  #pbd3-foot{font:600 13px Inter,sans-serif;color:#8f8aa8;min-height:18px}
  </style>`);

  // ── sound: the movement roll's takes (dice-roll.mp3), on the phone's Sound Effects level ──
  const TAKES = [[0.12, 1.0], [1.52, 2.2], [3.02, 3.7], [4.42, 5.1], [5.52, 6.15], [6.82, 7.55], [8.37, 9.1], [9.47, 10.25], [10.67, 11.3]];
  let snd = null, sndT = null;
  function playRoll() {
    let L = 1; try { if (typeof _sfxLvl === 'function') L = _sfxLvl(); } catch (e) {} if (L <= 0) return;
    try { if (!snd) { snd = new Audio('/audio/dice-roll.mp3'); snd.preload = 'auto'; }
      const [a, b] = TAKES[Math.floor(Math.random() * TAKES.length)];
      clearTimeout(sndT); snd.volume = 0.7 * L; snd.currentTime = a; snd.play().catch(() => {}); sndT = setTimeout(() => { try { snd.pause(); } catch (e) {} }, (b - a) * 1000 + 120); } catch (e) {}
  }

  let el = null, tray = null, seq = null, state = null;   // state: { tapped, thrown, stopShake }
  function buildDie(sz, white) {
    const d = document.createElement('div'); d.className = 'dt-die'; d.style.width = d.style.height = sz + 'px'; const h = sz / 2;
    const t = { 1: `translateZ(${h}px)`, 6: `rotateY(180deg) translateZ(${h}px)`, 3: `rotateY(90deg) translateZ(${h}px)`, 4: `rotateY(-90deg) translateZ(${h}px)`, 2: `rotateX(90deg) translateZ(${h}px)`, 5: `rotateX(-90deg) translateZ(${h}px)` };
    for (const v in t) { const f = document.createElement('div'); f.className = 'pbd3-face ' + (white ? 'w' : 'k'); f.style.transform = t[v]; f.style.fontSize = Math.round(sz * .56) + 'px'; f.textContent = v; d.appendChild(f); }
    return d;
  }
  const geo = () => ({ cx: tray.clientWidth / 2, cy: tray.clientHeight - PBD3.size * .5 - 34, sz: PBD3.size, gap: PBD3.gap });
  function mk(cls, st) { const d = document.createElement('div'); d.className = cls; Object.assign(d.style, st || {}); tray.appendChild(d); return d; }
  function stage(side, white) {
    const { cx, cy, sz, gap } = geo();
    const st = mk('dt-stage', { left: (cx + side * gap - sz / 2) + 'px', top: (cy - sz / 2) + 'px', width: sz + 'px', height: sz + 'px' });
    const sh = document.createElement('div'); sh.className = 'dt-shadow';
    Object.assign(sh.style, { width: sz * 1.2 + 'px', height: sz * .35 + 'px', left: (-sz * .1) + 'px', top: (sz * .9) + 'px' });
    st.appendChild(sh); const die = buildDie(sz, white); st.appendChild(die);
    st.dataset.slot = white ? 'w' : 'b';   // v1.2: staggered dice replace one slot at a time
    return { st, sh, die };
  }
  function clearTray() { tray.querySelectorAll('.dt-stage,.dt-fx').forEach(e => e.remove()); }
  function idle() {   // resting dice before the tap, tilted like the movement roll's
    clearTray();
    [[6, -1, 16, false], [3, 1, -20, true]].forEach(([v, side, rz, white]) => { const { die } = stage(side, white); const [rx, ry] = FACE_ROT[v];
      die.style.transform = `rotateX(${rx - 14}deg) rotateY(${ry + 18 * side}deg) rotateZ(${rz}deg)`; });
  }
  function shake(slot) {
    const an = [...tray.querySelectorAll('.dt-stage')].filter(st => !slot || st.dataset.slot === slot).map(st => st.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(-4px,-6px) rotate(-8deg)' }, { transform: 'translate(4px,-3px) rotate(7deg)' }, { transform: 'translate(0,0) rotate(0)' }], { duration: 260, iterations: Infinity }));
    return () => an.forEach(a => { try { a.cancel(); } catch (e) {} });
  }
  function ring(x, y, size, color) {
    const d = mk('dt-fx', { width: size + 'px', height: size + 'px', left: (x - size / 2) + 'px', top: (y - size / 2) + 'px', border: `3px solid ${color}`, boxShadow: `0 0 18px ${color}, inset 0 0 12px ${color}` });
    d.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(.6)', opacity: 1, offset: .15 }, { transform: 'scale(2.1)', opacity: 0 }], { duration: 600, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).onfinish = () => d.remove();
  }
  function sparks(x, y, color, n, dist) {
    for (let i = 0; i < n; i++) { const ang = (i / n) * Math.PI * 2 + Math.random() * .5, r = dist * (.6 + Math.random() * .6), s = 4 + Math.random() * 4;
      const d = mk('dt-fx', { width: s + 'px', height: s + 'px', left: (x - s / 2) + 'px', top: (y - s / 2) + 'px', background: color, boxShadow: `0 0 ${s * 2}px ${color}` });
      d.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${Math.cos(ang) * r}px,${Math.sin(ang) * r}px) scale(.2)`, opacity: 0 }], { duration: 800, easing: 'cubic-bezier(.15,.8,.3,1)', fill: 'forwards' }).onfinish = () => d.remove(); }
  }
  // tumble in from above, two bounces, land on the server's faces (the movement roll's throw, black then white)
  function throwDice(b, w, color, onLand) {
    clearTray();
    const red = reduced(), dur = red ? 650 : PBD3.throwMs, sz = PBD3.size;
    setTimeout(playRoll, red ? 0 : 120);
    [[b, false], [w, true]].forEach(([v, white], i) => {
      const side = i ? 1 : -1, { st, sh, die } = stage(side, white), delay = i * PBD3.stagger;
      st.style.opacity = 0;
      const [rx, ry] = FACE_ROT[v] || [0, 0];
      const spinX = (red ? 360 : 720 + Math.floor(Math.random() * 2) * 360) * PBD3.spin * (Math.random() < .5 ? 1 : -1), spinY = (red ? 360 : 1080) * PBD3.spin * side;
      const sx = side * (70 + Math.random() * 40), sy = -(140 + Math.random() * 30) * PBD3.bounce, bb = PBD3.bounce;
      const T = (x, y, f, sc = 1) => `translate(${x}px,${y}px) rotateX(${rx + spinX * (1 - f)}deg) rotateY(${ry + spinY * (1 - f)}deg) scale(${sc})`;
      setTimeout(() => {
        die.animate(red ? [{ transform: T(0, -30, 0) }, { transform: T(0, 0, 1) }] : [
          { transform: T(sx, sy, 0, 1.15), offset: 0 }, { transform: T(sx * .35, sy * .1, .45, 1.05), offset: .38 },
          { transform: T(sx * .08, 0, .75), offset: .58 }, { transform: T(sx * .03, -18 * bb, .9), offset: .72 },
          { transform: T(0, 0, .98), offset: .86 }, { transform: T(0, -6 * bb, 1), offset: .93 }, { transform: T(0, 0, 1), offset: 1 }
        ], { duration: dur, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' });
        st.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * .3, fill: 'forwards' });   // fade the stage, never the die
        sh.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], { duration: dur * .6, fill: 'forwards' });
        setTimeout(() => {
          const x = parseFloat(st.style.left) + sz / 2, y = parseFloat(st.style.top) + sz / 2;
          if (v === 1 && PBD3.critFx) st.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9,.84)' }, { transform: 'scale(1)' }], { duration: 220 });
          else if (!red) ring(x, y, sz, color || '#c9a05a');
          if (v === 6 && PBD3.critFx && !red) sparks(x, y, white ? '#7ee0a0' : '#ffd77a', 14, 90);
        }, dur);
      }, delay);
    });
    setTimeout(() => { buzz(b === 6 || w === 6 ? [40, 40, 120] : (b === 1 || w === 1) ? [90] : 40); try { onLand && onLand(); } catch (e) {} }, dur + PBD3.stagger + 40);
  }
  // v1.2: STAGGERED — throw one die into its slot (the other die stays where it is)
  function throwOne(v, white, color, onLand, center) {
    if (center) tray.querySelectorAll('.dt-stage').forEach(e => e.remove());   // v1.3: one die in the middle
    else { const old = tray.querySelector(`.dt-stage[data-slot="${white ? 'w' : 'b'}"]`); if (old) old.remove(); }
    const red = reduced(), dur = red ? 650 : PBD3.throwMs, sz = PBD3.size, side = center ? 0 : (white ? 1 : -1);
    const thr = center ? (Math.random() < .5 ? -1 : 1) : side;   // v1.8: a lone die is tossed in from a side (like the old pair), not dropped from the top
    const { st, sh, die } = stage(side, white); st.style.opacity = 0;
    setTimeout(playRoll, red ? 0 : 60);
    const [rx, ry] = FACE_ROT[v] || [0, 0];
    const spinX = (red ? 360 : 720 + Math.floor(Math.random() * 2) * 360) * PBD3.spin * (Math.random() < .5 ? 1 : -1), spinY = (red ? 360 : 1080) * PBD3.spin * thr;
    const sx = thr * (center ? 120 + Math.random() * 40 : 70 + Math.random() * 40), sy = -(center ? 90 + Math.random() * 30 : 140 + Math.random() * 30) * PBD3.bounce, bb = PBD3.bounce;
    const T = (x, y, f, sc = 1) => `translate(${x}px,${y}px) rotateX(${rx + spinX * (1 - f)}deg) rotateY(${ry + spinY * (1 - f)}deg) scale(${sc})`;
    die.animate(red ? [{ transform: T(0, -30, 0) }, { transform: T(0, 0, 1) }] : [
      { transform: T(sx, sy, 0, 1.15), offset: 0 }, { transform: T(sx * .35, sy * .1, .45, 1.05), offset: .38 },
      { transform: T(sx * .08, 0, .75), offset: .58 }, { transform: T(sx * .03, -18 * bb, .9), offset: .72 },
      { transform: T(0, 0, .98), offset: .86 }, { transform: T(0, -6 * bb, 1), offset: .93 }, { transform: T(0, 0, 1), offset: 1 }
    ], { duration: dur, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'forwards' });
    st.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur * .3, fill: 'forwards' });
    sh.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], { duration: dur * .6, fill: 'forwards' });
    setTimeout(() => {
      const x = parseFloat(st.style.left) + sz / 2, y = parseFloat(st.style.top) + sz / 2;
      if (v === 1 && PBD3.critFx) st.animate([{ transform: 'scale(1)' }, { transform: 'scale(.9,.84)' }, { transform: 'scale(1)' }], { duration: 220 });
      else if (!red) ring(x, y, sz, color || '#c9a05a');
      if (v === 6 && PBD3.critFx && !red) sparks(x, y, white ? '#7ee0a0' : '#ffd77a', 14, 90);
      buzz(v === 6 ? [40, 40, 120] : v === 1 ? [90] : 40);
      try { onLand && onLand(); } catch (e) {}
    }, dur + 40);
  }
  function addCallout(white, v, total) {
    const box = el && el.querySelector('#pbd3-co'); if (!box) return;
    box.insertAdjacentHTML('beforeend', callout(white, v, total)); const r = box.lastElementChild;
    if (r && !reduced()) r.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: PBD3.coFadeMs, easing: 'ease-out', fill: 'backwards' });
  }
  const DIE_WORD = d => d === 'b' ? 'attack' : 'defense', DIE_DOT = d => d === 'b' ? '⚫' : '⚪';
  function setLabel(txt) {
    let l = tray.querySelector('.dt-label');
    if (!txt) { if (l) l.remove(); tray.classList.remove('idle'); return; }
    if (!l) { l = document.createElement('div'); l.className = 'dt-label'; tray.appendChild(l); }
    if (l.textContent !== txt) l.textContent = txt;
    tray.classList.add('idle');
  }
  function updateStagger(R, side) {
    const mine = (R.parts && R.parts[side]) || {}, other = side === 'att' ? 'def' : 'att', theirs = (R.parts && R.parts[other]) || {};
    const me = G.players[myIdx];
    ['b', 'w'].forEach(d => {
      if (mine[d] != null && !state.landed[d]) { state.landed[d] = 1; if (state.stopShake) { state.stopShake(); state.stopShake = null; }
        throwOne(mine[d], d === 'w', me && me.color, () => addCallout(d === 'w', mine[d])); }
    });
    const turn = R.turn, myTurn = !!(turn && turn.side === side);
    if (myTurn && state.tappedStep !== R.step) setLabel('TAP TO ROLL ' + DIE_WORD(turn.die).toUpperCase());
    else setLabel('');
    const f = el.querySelector('#pbd3-foot'); if (!f) return;
    const foe = el.dataset.foe, show = (d) => theirs[d] != null ? `${DIE_DOT(d)} ${theirs[d]}` : `${DIE_DOT(d)} –`;
    const line = `<div style="font:600 12px Inter;color:#8f8aa8;margin-bottom:6px">${foe}: ${show('w')} · ${show('b')}</div>`;
    const txt = !turn ? 'Watch the board ⚔'
      : myTurn ? (state.tappedStep === R.step ? 'Rolling…' : `Your turn: roll your ${DIE_DOT(turn.die)} ${DIE_WORD(turn.die)} die`)
      : `Waiting for ${foe} to roll their ${DIE_DOT(turn.die)} ${DIE_WORD(turn.die)} die…`;
    const auto = (R[side] && R[side].auto) ? '<div style="font:600 11px Inter;color:#6f6a90;margin-top:4px">Rolled for you</div>' : '';
    const html = line + `<div style="font:600 14px Inter;color:${myTurn ? '#ffd77a' : '#b9b4d2'}">${txt}</div>` + auto;
    if (f.dataset.h !== html) { f.dataset.h = html; f.innerHTML = html; }
  }

  // ── v1.3: STAGGERED REVEAL (G.battleReveal) ──────────────────────────────────────────────────────────────────
  const pName = i => { const q = G.players.find(x => x.idx === i); return q ? q.name : 'The wild monster'; };
  function rvFighters(RV, side) {
    const lb = G.lastBattle && G.lastBattle.reveal === RV.seq ? G.lastBattle : null;
    const att = G.players[RV.attIdx], tile = att ? G.board[att.position] : null;
    const aM = lb ? lb.attM : G.pendingAttackerSummon, dM = lb ? lb.defM : (tile && tile.summon);
    let aHp = aM ? aM.hp : 0, dHp = dM ? dM.hp : 0;
    if (lb) { aHp = lb.attHpBefore != null ? lb.attHpBefore : aHp; dHp = lb.defHpBefore != null ? lb.defHpBefore : dHp;
      const rec = RV.shown > 0 && lb.strikes ? lb.strikes[RV.shown - 1] : null; if (rec) { aHp = rec.attHp; dHp = rec.defHp; } }
    const me = side === 'att' ? { m: aM, hp: aHp } : { m: dM, hp: dHp }, foe = side === 'att' ? { m: dM, hp: dHp } : { m: aM, hp: aHp };
    return { lb, me, foe };
  }
  function rvBuild(RV, side) {
    if (!el) { el = document.createElement('div'); el.id = 'pbd3'; document.body.appendChild(el); }
    el.innerHTML = `<div id="rv-head" style="font:700 13px Inter;letter-spacing:.2em;text-transform:uppercase;color:${side === 'att' ? '#a99fe0' : '#e2685f'}"></div>`
      + `<div id="rv-card" style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="position:relative;width:132px;height:189px;border-radius:12px;overflow:hidden;border:2px solid #4a4370;background:#15131f"><img id="rv-img" alt="" style="width:100%;height:100%;object-fit:cover"></div>`
      + `<div id="rv-name" style="font:700 17px Georgia,serif;color:#ffd77a"></div><div style="width:150px;height:8px;border-radius:4px;background:#2a2638;overflow:hidden"><div id="rv-hp" style="height:100%;width:100%;background:#7ee0a0;transition:width .6s ease"></div></div><div id="rv-hpt" style="font:600 12px Inter;color:#b9b4d2"></div></div>`
      + `<div id="rv-strike" style="min-height:20px;font:700 15px Inter;color:#ffb35c"></div><div id="rv-fx" class="bfx-list" style="max-width:360px;width:100%"></div>`
      + `<div class="dice-tray" id="pbd3-tray" style="height:${Math.round(PBD3.trayH * .8)}px;margin-top:2px"></div>`
      + `<div class="bfx-list" id="pbd3-co"></div><div id="pbd3-foot"></div>`;
    tray = el.querySelector('#pbd3-tray');
    tray.addEventListener('click', () => {
      const R1 = G && G.battleReveal; if (!R1 || !state || R1.seq !== state.rv) return;
      if (!R1.turn || R1.turn.side !== side || state.tappedStep === R1.step || !state.idleKey) return;
      state.tappedStep = R1.step; setLabel(''); state.stopShake = shake(); buzz(30);
      if (typeof send === 'function') send('roll_battle_dice', { seq: R1.seq });
    });
    el.style.paddingTop = Math.round(PBD3.topPad * .5) + 'px';
    el.style.display = 'flex';
  }
  // v1.5: after a die lands, it is replaced by the total it makes — "TOTAL ATTACK" / "TOTAL DEFENSE" and a big number
  function showTotal(key, white, tot) {
    if (!tray || !tray.isConnected || tot == null || state == null || state.idleKey) return;
    tray.querySelectorAll('.dt-stage,.rv-total').forEach(e => e.remove());
    const d = document.createElement('div'); d.className = 'rv-total';
    d.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;pointer-events:none';
    d.innerHTML = `<div style="font:700 12px Cinzel,serif;letter-spacing:.2em;text-transform:uppercase;color:${white ? '#cfe8ff' : '#ffd77a'}">Total ${white ? 'Defense' : 'Attack'}</div>`
      + `<div style="font:800 54px/1 Inter,sans-serif;color:#fff;text-shadow:0 0 18px ${white ? 'rgba(126,200,255,.45)' : 'rgba(255,190,80,.45)'}">${tot}</div>`;
    tray.appendChild(d);
    if (!reduced()) d.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'scale(1.08)', offset: .6 }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'ease-out' });
  }
  function rvUpdate(RV, side) {
    const me = G.players[myIdx], now = Date.now();
    const { lb, foe } = rvFighters(RV, side);
    // the opponent's summon card
    const img = el.querySelector('#rv-img'), id = foe.m && foe.m.id;
    if (img && id && img.dataset.id !== id) { img.dataset.id = id; img.src = `/img/monsters/still/monster-${id}.webp`; }
    const nm = el.querySelector('#rv-name'); if (nm) nm.textContent = foe.m ? foe.m.name : '';
    const max = foe.m && foe.m.maxHp ? foe.m.maxHp : 1, hp = Math.max(0, Math.round(foe.hp || 0));
    const bar = el.querySelector('#rv-hp'); if (bar) { bar.style.width = Math.max(0, Math.min(100, hp / max * 100)) + '%'; bar.style.background = hp / max > .5 ? '#7ee0a0' : hp / max > .25 ? '#ffd77a' : '#e2685f'; }
    const ht = el.querySelector('#rv-hpt'); if (ht) ht.textContent = `${hp} / ${max} HP`;
    const hd = el.querySelector('#rv-head');
    if (hd) hd.textContent = RV.turn ? `Battle · Round ${RV.turn.round}` : (RV.done ? 'Battle' : (side === 'att' ? 'Battle' : 'You are under attack'));
    // the strike that was just revealed
    const sk = el.querySelector('#rv-strike');
    if (sk) { const rec = lb && RV.shown > 0 && lb.strikes ? lb.strikes[RV.shown - 1] : null;
      const txt = rec ? (typeof _battleFormulaLine === 'function' && rec.calc ? _battleFormulaLine(rec, side) : `${rec.flurry ? 'Flurry! ' : ''}${rec.by === 'att' ? lb.attM.name : lb.defM.name} hits for ${rec.dmg}`) : '';   // v1.4: the formula line
      if (sk.dataset.h !== txt) { sk.dataset.h = txt; sk.innerHTML = txt; if (txt && !reduced()) sk.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 260 }); } }
    // v1.7: abilities that changed the strike just revealed (Piercing Light, Battle Charm, Home Ground…) — both sides'
    const fxBox = el.querySelector('#rv-fx');
    if (fxBox && lb && Array.isArray(lb.effects) && typeof battleFxRow === 'function') {
      const i = RV.shown - 1, list = i < 0 ? [] : lb.effects.filter(e => e && (e.strike === i || (i === 0 && e.strike == null)));
      const h = list.map(battleFxRow).join('');
      if (fxBox.dataset.h !== String(i) + h.length) { fxBox.dataset.h = String(i) + h.length; fxBox.innerHTML = h; }
    }
    // my dice: throw each one that has been revealed
    RV.keys.forEach((k, i) => {
      if (i >= RV.step || RV.sides[i] !== side || state.thrown[k]) return;
      state.thrown[k] = 1; state.idleKey = null; tray.querySelectorAll('.rv-total').forEach(e => e.remove()); state.lastThrowAt = now; if (state.stopShake) { state.stopShake(); state.stopShake = null; }
      const white = k[1] === 'w', v = RV.revealed[k];
      const tot = RV.totals ? RV.totals[k] : null, key = k;
      throwOne(v, white, me && me.color, () => { addCallout(white, v, tot); setTimeout(() => showTotal(key, white, tot), 650); }, true);   // v1.5: then the die gives way to its total
    });
    // my turn: an idle die to tap
    const myTurn = !!(RV.turn && RV.turn.side === side);
    if (myTurn && state.tappedStep !== RV.step) {
      if (now - (state.lastThrowAt || 0) > PBD3.throwMs + 2600) {   // v1.5: leave my last total up a moment before the next die
        if (state.idleKey !== RV.turn.key) { state.idleKey = RV.turn.key; tray.querySelectorAll('.dt-stage,.rv-total').forEach(e => e.remove());
          const white = RV.turn.die === 'w', { die } = stage(0, white), [rx, ry] = FACE_ROT[white ? 3 : 6]; die.style.transform = `rotateX(${rx - 14}deg) rotateY(${ry + 14}deg) rotateZ(${white ? -14 : 12}deg)`;
          const box = el.querySelector('#pbd3-co'); if (box && RV.turn.round > 1 && box.dataset.r !== String(RV.turn.round)) { box.dataset.r = String(RV.turn.round); box.innerHTML = ''; }
          if (side === 'def' && RV.turn.round === 1) buzz([60, 60, 60]); else buzz(40); }
        setLabel(RV.turn.die === 'w' ? 'TAP TO DEFEND' : 'TAP TO ATTACK');
      } else setLabel('');
    } else setLabel('');
    // foot
    const f = el.querySelector('#pbd3-foot'); if (!f) return;
    let txt;
    if (RV.done || !RV.turn) txt = 'Watch the board ⚔';
    else if (myTurn) txt = state.tappedStep === RV.step ? 'Rolling…' : (RV.turn.die === 'w' ? `Roll your ⚪ defense die` : `Roll your ⚫ attack die`);
    else txt = `Waiting on ${pName(RV.turn.side === 'att' ? RV.attIdx : RV.defIdx)}…` + (RV.released || side === 'def' ? '<div style="font:600 12px Inter;color:#6f6a90;margin-top:4px">Watch the host board</div>' : '');
    const html = `<div style="font:600 14px Inter;color:${myTurn && state.tappedStep !== RV.step ? '#ffd77a' : '#b9b4d2'}">${txt}</div>`;
    if (f.dataset.h !== html) { f.dataset.h = html; f.innerHTML = html; }
  }

  // one callout per die, the board's wording
  function callout(white, v, total) {   // v1.6: no more "% vs rolling a 3" — the right side is the total the die made
    const word = white ? (v === 6 ? 'Braced' : v === 1 ? 'Exposed' : 'Defense') : (v === 6 ? 'Critical' : v === 1 ? 'Glancing' : 'Attack');
    const tone = v >= 5 ? 'good' : v <= 2 ? 'bad' : 'neu', m = v;
    const val = total != null ? `${white ? 'Defense' : 'Attack'} ${total}` : '';
    const chip = `<span class="pbd3-chip" style="${white ? 'background:#f2efe6;color:#15131f;border:2px solid #c9c4b4' : 'background:#15131f;color:#f2efe6;border:2px solid #7a6fc0'}">${v}</span>`;
    return `<div class="bfx ${tone}">${chip}<div class="bfx-main"><div class="bfx-name">${word}</div><div class="bfx-text">${white ? 'DEF' : 'ATK'} ×${(G && G.battleRules === 'v3') ? v : m}</div></div><div class="bfx-val">${val}</div></div>`;
  }
  function showCallouts(mine) {
    const box = el.querySelector('#pbd3-co'); if (!box) return; box.innerHTML = '';
    [[false, mine.b], [true, mine.w]].forEach(([white, v], i) => setTimeout(() => {
      box.insertAdjacentHTML('beforeend', callout(white, v)); const r = box.lastElementChild;
      if (r && !reduced()) r.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: PBD3.coFadeMs, easing: 'ease-out', fill: 'backwards' });
    }, i * PBD3.coGap));
  }

  function build(R, side) {
    if (!el) { el = document.createElement('div'); el.id = 'pbd3'; document.body.appendChild(el); }
    const att = G.players[R.attIdx], def = R.defIdx != null ? G.players[R.defIdx] : null;
    const tile = att ? G.board[att.position] : null, defSummon = tile && tile.summon ? tile.summon.name : 'the defender';
    const attSummon = G.pendingAttackerSummon ? G.pendingAttackerSummon.name : 'their summon';
    const foe = side === 'att' ? (def ? def.name : 'the wild monster') : (att ? att.name : 'The attacker');
    const head = side === 'att'
      ? `<div style="font:700 13px Inter;letter-spacing:.2em;text-transform:uppercase;color:#a99fe0">Battle</div><div style="font:700 22px Georgia,serif;color:#ffd77a;line-height:1.25">${esc(attSummon)} attacks ${esc(defSummon)}</div>`
      : `<div style="font:700 13px Inter;letter-spacing:.2em;text-transform:uppercase;color:#e2685f">You are under attack</div><div style="font:700 22px Georgia,serif;color:#ffd77a;line-height:1.25">${esc(foe)} sends ${esc(attSummon)} at your ${esc(defSummon)}</div>`;
    el.innerHTML = head + `<div class="dice-tray idle" id="pbd3-tray" style="height:${PBD3.trayH}px;margin-top:6px"><div class="dt-label">TAP TO ROLL</div>`
      + `<div class="pbd3-floor" style="left:calc(50% - ${PBD3.gap}px)">ATK</div><div class="pbd3-floor" style="left:calc(50% + ${PBD3.gap}px)">DEF</div></div>`
      + `<div class="bfx-list" id="pbd3-co"></div><div id="pbd3-foot"></div>`;
    el.dataset.foe = foe;
    tray = el.querySelector('#pbd3-tray');
    tray.addEventListener('click', () => {
      const R1 = G && G.battleRoll;
      if (R1 && R1.mode === 'staggered') {   // v1.2: one die per tap, only on my turn
        if (!state || !R1.turn || R1.turn.side !== side || state.tappedStep === R1.step) return;
        state.tappedStep = R1.step; setLabel(''); state.stopShake = shake(R1.turn.die); buzz(30);
        if (typeof send === 'function') send('roll_battle_dice', { seq: R1.seq });
        return;
      }
      if (!state || state.tapped || state.thrown) return;
      state.tapped = true; tray.classList.remove('idle'); const l = tray.querySelector('.dt-label'); if (l) l.remove();
      state.stopShake = shake(); buzz(30);
      if (typeof send === 'function') send('roll_battle_dice');
    });
    el.style.paddingTop = PBD3.topPad + 'px';   // v0.2
    el.style.display = 'flex';
    idle();
  }
  function foot(R, side) {
    const f = el && el.querySelector('#pbd3-foot'); if (!f) return;
    const mine = R[side], theirs = R[side === 'att' ? 'def' : 'att'];
    const txt = !mine ? '' : !theirs ? `Waiting for ${el.dataset.foe} to roll…` : 'Watch the board ⚔';
    const auto = mine && mine.auto ? '<div style="font:600 11px Inter;color:#6f6a90;margin-top:4px">Rolled for you</div>' : '';
    const html = txt + auto; if (f.dataset.h !== html) { f.dataset.h = html; f.innerHTML = html; }
  }
  function hide() { if (el) el.style.display = 'none'; if (state && state.stopShake) state.stopShake(); seq = null; state = null; }

  function update() {
    try {
      const RV = G && G.battleReveal;   // v1.3: staggered reveal owns the screen while it runs
      if (RV && myIdx != null && (RV.attIdx === myIdx || RV.defIdx === myIdx)) {
        const side = RV.attIdx === myIdx ? 'att' : 'def';
        if (!state || state.rv !== RV.seq) { if (state && state.stopShake) state.stopShake(); seq = 'rv' + RV.seq; state = { rv: RV.seq, thrown: {}, tappedStep: null, idleKey: null, lastThrowAt: 0, doneAt: 0, stopShake: null }; rvBuild(RV, side); }
        if (RV.done && !state.doneAt) state.doneAt = Date.now();
        if (state.doneAt && Date.now() - state.doneAt > PBD3.throwMs + 1200) { if (el && el.style.display !== 'none') { el.style.display = 'none'; } return; }
        rvUpdate(RV, side);
        return;
      }
      if (state && state.rv != null) { hide(); }
      const R = G && G.battleRoll;
      if (!R || myIdx == null || (R.attIdx !== myIdx && R.defIdx !== myIdx) || G.phase !== 'resolve:battle') { if (el && el.style.display !== 'none') hide(); return; }
      const side = R.attIdx === myIdx ? 'att' : 'def';
      if (seq !== R.seq) { seq = R.seq; state = { tapped: false, thrown: false, stopShake: null, landed: {}, tappedStep: null }; build(R, side); if (side === 'def') buzz([60, 60, 60]); }
      if (R.mode === 'staggered') { updateStagger(R, side); return; }   // v1.2
      const mine = R[side];
      if (mine && !state.thrown) {   // my roll is in (tapped, or rolled for me): throw
        state.thrown = true; if (state.stopShake) state.stopShake();
        tray.classList.remove('idle'); const l = tray.querySelector('.dt-label'); if (l) l.remove();
        const me = G.players[myIdx];
        throwDice(mine.b, mine.w, me && me.color, () => showCallouts(mine));
      }
      foot(R, side);
    } catch (e) { console.warn('[dice3d]', e); }
  }
  const origRender = render;
  render = function () { const r = origRender.apply(this, arguments); update(); return r; };
  setInterval(update, 400);   // safety net: some state updates redraw without render()
  window.PlayerDice3D = { update, hide };
})();
