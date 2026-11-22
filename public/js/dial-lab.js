// dial-lab.js v1.1 (2026-11-22; v1.1 = defaults are the user's picks, in the game from board v0.8.2) — DIAL LAB. Served at /dial-lab.html.
// Runs the real board code on the Battle Lab's saved game with no server, loads js/board-dial.js on top
// and puts buttons + sliders on DIAL_STAGE. "Copy settings" gives the JSON to lock in.
(function () {
  const FIX = window.BATTLE_LAB_FIXTURE;
  const fail = m => document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;top:10px;left:10px;color:#f88;z-index:99999">Dial Lab: ${m}</div>`);
  if (!FIX || typeof BoardDial === 'undefined') return fail('fixture or board-dial.js missing.');
  try { window._startBgMusic = function () {}; } catch (e) {}

  const S = DIAL_STAGE, DEF = JSON.parse(JSON.stringify(S));
  const LAB = { hop: true, doubles: false, loop: false, nPlayers: 0 };
  try {
    const sv = JSON.parse(localStorage.getItem('sg_dial_lab') || 'null');
    if (sv && sv.dial) Object.keys(sv.dial).forEach(k => { if (k in S) S[k] = sv.dial[k]; });
    if (sv && sv.lab) Object.assign(LAB, sv.lab);
  } catch (e) {}
  const save = () => { try { localStorage.setItem('sg_dial_lab', JSON.stringify({ dial: S, lab: LAB })); } catch (e) {} };

  const clone = o => JSON.parse(JSON.stringify(o));
  const base = clone(FIX.pre);
  const allPlayers = base.players.length;
  if (!LAB.nPlayers || LAB.nPlayers > allPlayers) LAB.nPlayers = allPlayers;
  const pos = base.players.map(p => p.position);
  let cur = 0, opts = null, busy = false, loopT = null;

  function state() {
    const g = clone(base);
    g.players = g.players.slice(0, LAB.nPlayers);
    g.phase = 'roll'; g.currentPlayer = cur;
    g.pendingAttackerSummon = null; g.lastBattle = null; g.wcTable = null; g.turnSummary = null;
    g.players.forEach((p, i) => { p.position = pos[i]; });
    return g;
  }
  function draw() { G = state(); try { _fxPrev = null; } catch (e) {} try { render(); } catch (e) { console.error('lab render', e); } }
  const P = () => G.players[cur];
  const say = t => { const m = document.getElementById('dl-meas'); if (m) m.textContent = t; };

  // ── moments ──
  function nextTurn(done) {
    if (busy) return; busy = true;
    cur = (cur + 1) % LAB.nPlayers; opts = null; draw();
    const t0 = performance.now();
    BoardDial.turnTo(pos[cur], P().color, { onEnd: () => { busy = false; say(`Turn → ${P().name} (tile ${pos[cur]}) in ${((performance.now() - t0) / 1000).toFixed(2)} s`); done && done(); } });
  }
  function rollDie(cb) {
    const face = document.getElementById('board-die-face'), die = document.getElementById('board-anim-die');
    let a = 1 + Math.floor(Math.random() * 6), b = LAB.doubles ? a : 1 + Math.floor(Math.random() * 6);
    const sum = Math.max(3, a + b);
    let n = 0;
    const iv = setInterval(() => {
      if (face) face.textContent = 2 + Math.floor(Math.random() * 11);
      if (die) { die.classList.remove('die-cycling'); void die.offsetWidth; die.classList.add('die-cycling'); }
      if (++n >= 8) {
        clearInterval(iv);
        if (face) face.textContent = sum;
        if (die) { die.classList.remove('die-cycling'); die.classList.add('die-landed'); }
        BoardDial.kick();
        cb(sum, a === b);
      }
    }, 75);
  }
  function roll(done) {
    if (busy) return; busy = true; opts = null;
    rollDie((sum, dbl) => {
      const p = pos[cur]; opts = [p + sum - 2, p + sum - 1, p + sum].map(t => t % 28);
      const go = () => BoardDial.split(opts, { onEnd: () => { busy = false; say(`Rolled ${sum}${dbl ? ' (doubles)' : ''} · options tiles ${opts.join(' / ')}`); done && done(); } });
      setTimeout(() => dbl ? BoardDial.doubles({ onEnd: go }) : go(), 250);
    });
  }
  function browse(i) { if (!opts) return say('Roll first.'); BoardDial.focus(i); say(`Browsing option ${i + 1} (tile ${opts[i]})`); }
  function select(i, done) {
    if (!opts || busy) return say('Roll first.'); busy = true;
    const to = opts[i], from = pos[cur]; opts = null;
    BoardDial.merge(i, { onEnd: () => {
      say(`Picked tile ${to}`);
      if (!LAB.hop) { pos[cur] = to; draw(); busy = false; return done && done(); }
      pos[cur] = to; G = state();
      try { boardTokenAnim = { playerIdx: cur, path: buildHopPath(from, to), step: 0 }; render(); advanceTokenAnim(); } catch (e) { console.error(e); draw(); }
      const w = setInterval(() => { if (typeof boardTokenAnim !== 'undefined' && boardTokenAnim) return; clearInterval(w); busy = false; done && done(); }, 60);
    } });
  }
  function setupBrowse() {
    const free = G.board.filter(t => t.element && t.ownerId == null && !t.summon).map(t => t.pos);
    const t = free.length ? free[Math.floor(Math.random() * free.length)] : Math.floor(Math.random() * 28);
    BoardDial.point(t); say(`Setup: browsing tile ${t}`);
  }
  let sxOffer = null, sxI = 0;
  function sanctionOffer() {
    if (!sxOffer) { const own = G.board.filter(t => t.ownerId != null).map(t => t.pos); sxOffer = own.sort(() => Math.random() - .5).slice(0, 3); sxI = 0; }
    if (!sxOffer.length) return say('No claimed tiles in this save.');
    const t = sxOffer[sxI++ % sxOffer.length]; BoardDial.point(t); say(`Sanction: offered tile ${t} (${sxOffer.join(' / ')})`);
  }
  function backToPlayer() { sxOffer = null; BoardDial.point(pos[cur]); say(`Back to ${P().name}`); }

  // tile click on the board → point at it
  document.addEventListener('click', e => {
    const tile = e.target.closest && e.target.closest('.tile'); if (!tile || !tile.parentNode) return;
    const idx = [...tile.parentNode.querySelectorAll(':scope > .tile')].indexOf(tile);
    if (idx >= 0 && !opts) { BoardDial.point(idx); say(`Tile click: tile ${idx} (Back to player returns)`); }
  }, true);

  function loop() {
    if (!LAB.loop) return;
    const W = (ms, f) => { loopT = setTimeout(f, ms); };
    nextTurn(() => W(700, () => roll(() => {
      let k = 0; const seq = [0, 1, 2, 1].slice(0, 2 + Math.floor(Math.random() * 3));
      const br = () => { if (k < seq.length) { browse(seq[k++]); W(650, br); } else W(500, () => select(seq[seq.length - 1], () => W(900, loop))); };
      W(500, br);
    })));
  }
  function stopAll() { LAB.loop = false; clearTimeout(loopT); setLoopBtn(); }

  // ── panel ──
  const css = `
  .board-dial:not(.sg-dial){display:none !important;}
  #dl{position:fixed;top:8px;right:8px;width:310px;max-height:calc(100vh - 16px);overflow:auto;z-index:99990;background:rgba(14,14,26,.95);border:1px solid #5d5294;border-radius:10px;
    color:#d8d4ea;font:12px/1.35 Inter,system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5);padding:10px 12px 12px;}
  #dl.min{width:auto;max-height:none;overflow:visible;padding:6px 10px;} #dl.min .b{display:none;}
  #dl h1{font:700 12px Cinzel,serif;letter-spacing:.14em;color:#ffd77a;margin:0;display:flex;justify-content:space-between;cursor:pointer;}
  #dl h2{font:600 10px Cinzel,serif;letter-spacing:.14em;text-transform:uppercase;color:#a99fe0;margin:10px 0 0;border-top:1px solid #2c2947;padding:8px 0 4px;}
  #dl .row{display:grid;grid-template-columns:120px 1fr 42px;gap:6px;align-items:center;margin:3px 0;}
  #dl .row.w{grid-template-columns:120px 1fr;}
  #dl input[type=range]{width:100%;accent-color:#9184d9;} #dl .v{text-align:right;color:#ffd77a;font-variant-numeric:tabular-nums;}
  #dl select{width:100%;background:#1c1a30;color:#d8d4ea;border:1px solid #3d3766;border-radius:5px;padding:2px;}
  #dl .btns{display:flex;flex-wrap:wrap;gap:5px;margin:4px 0;}
  #dl button{background:#2a2350;color:#fff;border:1px solid #5d5294;border-radius:6px;padding:5px 8px;font:600 11px Inter,sans-serif;cursor:pointer;}
  #dl button:hover{background:#3a2c66;} #dl button.on{background:#7a5c18;border-color:#ffd77a;}
  #dl label.ck{display:flex;gap:6px;align-items:center;margin:3px 0;cursor:pointer;}
  #dl textarea{width:100%;height:90px;background:#0c0b16;color:#bdb6e6;border:1px solid #3d3766;border-radius:5px;font:10px monospace;}
  #dl-meas{margin-top:6px;color:#9fe0b0;min-height:16px;}`;
  document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
  const el = document.createElement('div'); el.id = 'dl'; document.body.appendChild(el);

  const sfxFiles = ['', 'synth:tick', 'synth:clunk', 'synth:chime', 'sw-whooshshrttransitionalwhoosh-sft086203.mp3', 'dw-motion-dreamy-whoosh-19.mp3', 'ff-ghost-fantasy-apparition-whoosh-fant053.mp3',
    'fc-lowthudpunch-fs040204.mp3', 'med-medieval-fighting-war-club-01.mp3', 'csb-metallicmetalbending-sft043401.mp3', 'mg-bellmagicfairyb.mp3', 'mus-chinesechimesbells-ma020801.mp3',
    'mg-fantasy-dsl03-19-2.mp3', 'ff-accentsenhancers-ec07-16-1.mp3', 'sc-zaps-pet01-58-1.mp3', 'chk-checkpoint-error-riddle-sfx-01.mp3', 'chk-checkpoint-error-riddle-sfx-05.mp3', 'msa-magic-spell-attack-sfx-08.mp3'];
  const sl = (lab, k, min, max, st) => `<div class="row"><span>${lab}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${st}" value="${S[k]}"><span class="v" data-v="${k}">${S[k]}</span></div>`;
  const ck = (lab, k) => `<label class="ck"><input type="checkbox" data-k="${k}" ${S[k] ? 'checked' : ''}> ${lab}</label>`;
  const sel = (lab, k, list) => `<div class="row w"><span>${lab}</span><select data-k="${k}">${list.map(o => `<option value="${o[0]}" ${S[k] === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>`;
  const snd = ev => `<div class="row w"><span>${ev}</span><select data-snd="${ev}">${sfxFiles.map(f => `<option value="${f}" ${S.snd[ev] === f ? 'selected' : ''}>${f ? f.replace('.mp3', '') : 'off'}</option>`).join('')}</select></div>`;

  el.innerHTML = `<h1 id="dl-h"><span>DIAL LAB v1.1</span><span>▾</span></h1><div class="b">
    <h2>Moments</h2>
    <div class="btns"><button data-a="turn">Next turn</button><button data-a="roll">Roll</button><button data-a="dbl" class="${LAB.doubles ? 'on' : ''}">Doubles: ${LAB.doubles ? 'on' : 'off'}</button></div>
    <div class="btns"><button data-a="b0">Browse 1</button><button data-a="b1">Browse 2</button><button data-a="b2">Browse 3</button></div>
    <div class="btns"><button data-a="s0">Select 1</button><button data-a="s1">Select 2</button><button data-a="s2">Select 3</button><button data-a="hop" class="${LAB.hop ? 'on' : ''}">Hop token: ${LAB.hop ? 'on' : 'off'}</button></div>
    <div class="btns"><button data-a="setup">Setup browse</button><button data-a="sx">Sanction offer</button><button data-a="back">Back to player</button></div>
    <div class="btns"><button data-a="kick">Die kick</button><button data-a="flash">Doubles flash</button><button data-a="out">Battle / table in</button><button data-a="in">… and out</button></div>
    <div class="btns"><button data-a="loop" id="dl-loop">Auto-play: off</button><button data-a="snap">Snap to player</button></div>
    <div class="row"><span>Players</span><input type="range" id="dl-np" min="2" max="${allPlayers}" step="1" value="${LAB.nPlayers}"><span class="v" id="dl-npv">${LAB.nPlayers}</span></div>
    <div style="color:#8f88b8">Click any tile on the board to point at it.</div>
    <div id="dl-meas"></div>
    <h2>Swing</h2>${sl('Swing ms', 'swingMs', 300, 2000, 10)}${sl('Wind-up °', 'windupDeg', 0, 20, 0.5)}${sl('Wind-up ms', 'windupMs', 0, 500, 10)}
      ${sl('Overshoot °', 'overshootDeg', 0, 30, 0.5)}${sl('Wobbles', 'wobbles', 1, 5, 1)}${sl('Settle ms', 'settleMs', 0, 1500, 10)}${sl('Quick scale', 'quickScale', 0.2, 1, 0.05)}
    <h2>Split / merge</h2>${sl('Split ms', 'splitMs', 150, 1200, 10)}${sl('Split overshoot °', 'splitOvershoot', 0, 15, 0.5)}${sl('Merge ms', 'mergeMs', 150, 1000, 10)}
      ${sl('Dim others', 'dimOthers', 0, 1, 0.05)}${sl('Focus glow ×', 'focusGlow', 1, 3, 0.1)}
    <h2>Idle life</h2>${ck('Rings drift', 'idleRings')}${sl('Ring speed °/s', 'ringSpeed', -30, 30, 0.5)}${sl('Diamond speed °/s', 'diamondSpeed', -30, 30, 0.5)}
      ${ck('Gem breathes', 'gemBreath')}${sl('Breath ms', 'breathMs', 600, 6000, 100)}${sl('Glow px', 'glow', 0, 30, 0.5)}
      ${ck('Blade shimmer', 'shimmer')}${sl('Shimmer every ms', 'shimmerEvery', 1000, 12000, 100)}${sl('Shimmer ms', 'shimmerMs', 200, 2500, 50)}
      <div class="row w"><span>Shimmer colour</span><input type="color" data-k="shimmerColour" value="${S.shimmerColour}"></div>
    <h2>Tie-ins</h2>${ck('Die kick', 'kick')}${sl('Kick °', 'kickDeg', 0, 15, 0.5)}${ck('Turn pulse', 'pulse')}${ck('Doubles spin', 'doublesSpin')}${sl('Spin ms', 'doublesMs', 400, 2500, 50)}${sl('Fade ms', 'fadeMs', 100, 1000, 10)}
    <h2>Colour</h2>${sel('Colour', 'colourMode', [['white', 'White'], ['player-all', 'Player colour: all'], ['player-pointer', 'Player colour: pointer + gem'], ['player-gem', 'Player colour: gem only']])}
      ${sel('Gem', 'gemColour', [['violet', 'Violet'], ['white', 'White'], ['player', 'Player colour']])}
      ${sl('Opacity', 'opacity', 0.1, 1, 0.05)}${sl('Idle layers opacity', 'idleOpacity', 0, 1, 0.05)}${sl('Size px', 'size', 300, 650, 5)}
    <h2>Sound</h2>${snd('swing')}${snd('settle')}${snd('split')}${snd('merge')}${snd('doubles')}${sl('Volume', 'sndVol', 0, 1, 0.05)}
    <h2>Reduced effects</h2>${ck('Reduced (plain short ease, no idle / spin)', 'reduced')}
    <h2>Settings</h2><div class="btns"><button data-a="copy">Copy settings</button><button data-a="reset">Reset to defaults</button></div>
    <textarea id="dl-json" readonly></textarea></div>`;

  const json = () => { document.getElementById('dl-json').value = 'DIAL_STAGE = ' + JSON.stringify(S, null, 1) + ';'; };
  const setLoopBtn = () => { const b = document.getElementById('dl-loop'); b.textContent = 'Auto-play: ' + (LAB.loop ? 'on' : 'off'); b.classList.toggle('on', LAB.loop); };
  el.querySelector('#dl-h').onclick = () => el.classList.toggle('min');
  el.addEventListener('input', e => {
    const t = e.target, k = t.dataset.k;
    if (t.id === 'dl-np') { LAB.nPlayers = +t.value; document.getElementById('dl-npv').textContent = t.value; if (cur >= LAB.nPlayers) cur = 0; draw(); BoardDial.snap(pos[cur], P().color); save(); return; }
    if (t.dataset.snd) { S.snd[t.dataset.snd] = t.value; save(); json(); return; }
    if (!k) return;
    S[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value;
    const v = el.querySelector(`[data-v="${k}"]`); if (v) v.textContent = t.value;
    BoardDial.refresh(); save(); json();
  });
  el.addEventListener('click', e => {
    const a = e.target.dataset && e.target.dataset.a; if (!a) return;
    const b = e.target;
    if (a === 'turn') nextTurn();
    else if (a === 'roll') roll();
    else if (a === 'dbl') { LAB.doubles = !LAB.doubles; b.textContent = 'Doubles: ' + (LAB.doubles ? 'on' : 'off'); b.classList.toggle('on', LAB.doubles); save(); }
    else if (a === 'hop') { LAB.hop = !LAB.hop; b.textContent = 'Hop token: ' + (LAB.hop ? 'on' : 'off'); b.classList.toggle('on', LAB.hop); save(); }
    else if (a[0] === 'b' && a.length === 2) browse(+a[1]);
    else if (a[0] === 's' && a.length === 2) select(+a[1]);
    else if (a === 'setup') setupBrowse();
    else if (a === 'sx') sanctionOffer();
    else if (a === 'back') backToPlayer();
    else if (a === 'kick') BoardDial.kick();
    else if (a === 'flash') BoardDial.doubles();
    else if (a === 'out') BoardDial.fadeOut();
    else if (a === 'in') BoardDial.fadeIn();
    else if (a === 'snap') { busy = false; opts = null; BoardDial.snap(pos[cur], P().color); }
    else if (a === 'loop') { LAB.loop = !LAB.loop; setLoopBtn(); if (LAB.loop) { busy = false; loop(); } else stopAll(); }
    else if (a === 'copy') { json(); const ta = document.getElementById('dl-json'); ta.select(); try { navigator.clipboard.writeText(ta.value); } catch (er) { document.execCommand('copy'); } say('Settings copied.'); }
    else if (a === 'reset') { Object.keys(DEF).forEach(k => S[k] = JSON.parse(JSON.stringify(DEF[k]))); save(); location.reload(); }
  });
  LAB.loop = false; setLoopBtn(); json();

  // ── start ──
  draw();
  fetch('/img/game/dial.svg?v=1').then(r => r.text()).then(t => {
    BoardDial.init(t.replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, ''));
    BoardDial.snap(pos[cur], P().color);
    say(`${P().name} on tile ${pos[cur]}. Try Next turn, then Roll.`);
  }).catch(e => fail('could not load dial.svg (' + e + ')'));
})();
