// board-layout-lab.js v3.0 (2026-11-21; v3.0 = the look is IN THE GAME (board v0.8.0): when the board has SG_ART the lab stops applying its own changes and just previews the game on the saved game; v2.9 = v2.9 = user's final settings LOCKED (no wedges) + right panel no longer grows on the Log tab; v2.8 = v2.8 = summon cards tapered into wedges instead (element tiles back to normal) — TRIAL; v2.7 = v2.7 = ring tiles tapered into wedges (sides point at the centre) — TRIAL; v2.6 = v2.6 = title centred over the board (not the window) + user's settings LOCKED; v2.5 = v2.5 = game title in the top bar, phase on the current player's row; v2.4.1 = v2.4.1 = white dial; v2.4 = v2.4 = centre dial (img/game/dial.svg) behind the die, pointing at the current player — look only (TRIAL); v2.3 = v2.3 = colour tokens + base + banners 0.9 LOCKED; v2.2.1 = v2.2.1 = test players 5/6 use the game's real colours; v2.2 = v2.2 = token base in the player's colour too; v2.1 = v2.1 = tokens built from img/players/Blank.svg in each player's colour, with their sigil; v2.0 = v2.0 = whole look LOCKED by the user (tile frames, grey unclaimed, player frames, crown 37px); v1.9 = v1.9 = player-frame.svg on every chip in the player's colour + Crown.svg on the leader; v1.8.1 = v1.8.1 = leader-frame.svg never cached; v1.8 = leader frame (user's img/frames/leader-frame.svg) instead of the crown on the chip; v1.7 = unclaimed tiles grey + desaturated art; v1.6 = claimed tiles: frame (tile base) in the owner's colour; v1.5 = round centred on the ✦ corner stars; v1.4 = claimed tiles get an overlay in the owner's colour (trial); v1.3 = "· Tile N" after every player's name, user's v1.2 settings locked; v1.2 = "Adventurers" label off + active row in purple; v1.1 = user's look locked as the default + round in the Adventurers panel) — BOARD LAYOUT LAB. Served at /board-layout-lab.html.
// Runs the real board code (board v0.7.25) on the Battle Lab's saved game with no server, then trims the
// game screen after each render() according to the switches below. LAB ONLY: nothing here changes the game.
// "Copy settings" gives the JSON to paste back to Claude to pin a look into the board.
(function () {
  const FIX = window.BATTLE_LAB_FIXTURE;
  if (!FIX || typeof render !== 'function') { document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;top:10px;left:10px;color:#f88;z-index:9999">Board Layout Lab could not start (fixture or board code missing).</div>'); return; }
  try { window._startBgMusic = function () {}; } catch (e) {}

  // ── settings ───────────────────────────────────────────────────────────
  const TODAY = {
    version: true,            // "Board · v0.7.25 srv v1.0.175" in the top-left
    topName: true,            // current player's name in the top bar
    topPhase: true,           // phase under the name ("Shop Phase")
    topNameSize: 32,          // px
    round: 'both',            // where "Round N of M" shows: both / top / panel / off
    lastRoll: true,           // "Last Roll" slot in the top bar
    centreTitle: true,        // "Summoners Gambit" under the die
    topTitle: false,          // "Summoners Gambit" in the middle of the top bar
    topTitleSize: 22,         // px
    chipPhase: false,         // "· Shop Phase" after the current player's tile number
    centreSub: 'name+phase',  // name+phase / phase / off
    centreDie: true,          // the idle die in the middle
    chipStyle: 'full',        // full / compact (tiles + Mana only; W/L on hover)
    chipArrow: true,          // the ◄ after the active player's name
    chipTint: false,          // (v1.0) kept for old JSON; chipActive replaces it
    chipActive: 'default',    // active row: default / purple (game's deep violet) / lilac (pale accent) / player (player's colour)
    advLabel: true,           // the ADVENTURERS label above the rows
    chipTile: false,          // "· Tile N" (where their token is) after every player's name
    chipNameSize: 13, chipSubSize: 10, chipManaSize: 18,
    panelName: true,          // player name in the tile panel header
    panelHead: true,          // tile panel header at all
    tokenScale: 1, tokenOpacity: 1,
    hpNum: true, hpNumSize: 8,
    elemLabel: true,          // BEAST / UNDEAD text on tiles
    ownTint: 'off',           // claimed tiles: off / tint (colour wash) / color (recolour the art) / glow (edge only)
    ownTintAmt: 0.45,         // overlay strength
    colourTokens: false,      // board tokens built at game time from img/players/Blank.svg: flag in the player's colour + their sigil
    tokenBase: false,         // colour tokens: base (the puck) in the player's colour too
    dial: false,              // img/game/dial.svg in the board centre, behind the die
    dialSize: 490,            // px (wheel space; the wheel is 720)
    dialColour: 'player',     // player (whose turn) / gold / ink
    dialOpacity: 0.85,
    dialAim: 'player',        // player (points at the current player's token) / fixed (dialTurn)
    dialTurn: 0,              // degrees, when fixed
    keystone: false,          // ring tiles as wedges: sides on lines from the board centre, outer/inner edges on arcs
    keyGap: 3,                // px gap between neighbouring tiles (measured at the tile centre)
    keyFrame: 3,              // px of frame showing round the art
    cardWedge: false,         // summon cards on the ring tapered: sides on lines from the board centre
    cardWidth: 54,            // px at the card's outer edge (game today 54)
    playerFrame: false,       // every chip: img/frames/player-frame.svg in that player's colour
    crownLight: 0.55,         // leader crown (img/icons/Crown.svg): how much white is mixed into the player's colour
    crownSize: 31,            // px
    leaderFrame: 'off',       // leader's chip: off / crown (Crown.svg) / gold (leader-frame.svg) / player (leader-frame.svg in their colour)
    leaderCrown: true,        // 👑 before the leader's name on the chip
    freeGrey: false,          // unclaimed element tiles: grey frame
    freeDesat: 0,             // unclaimed element tiles: art desaturation 0–1
    roundSize: 13             // px, round line when it sits in the Adventurers panel
  };
  // LOCKED (user, 2026-11-21): name + phase + Last Roll gone from the top bar; round moved to the top of the Adventurers panel
  // LOCKED (user, 2026-11-21, v2.9 final): everything below is confirmed — nothing on trial
  const LOCKED = Object.assign({}, TODAY, {
    topName: false, topPhase: false, lastRoll: false, round: 'adventurers', roundSize: 13,
    advLabel: false, chipActive: 'purple', chipArrow: false, chipTile: true, panelName: false, panelHead: false,
    ownTint: 'frame', ownTintAmt: 0.45, freeGrey: true, freeDesat: 0.85,
    playerFrame: true, leaderFrame: 'crown', leaderCrown: false, crownSize: 37, crownLight: 0,
    colourTokens: true, tokenBase: true, tokenScale: 0.9,
    dial: true, dialColour: 'white', dialSize: 450, dialOpacity: 1, dialAim: 'player',
    centreTitle: false, topTitle: true, topTitleSize: 34, chipPhase: true, centreSub: 'off',
    cardWedge: false, cardWidth: 66 });
  const L = Object.assign({}, LOCKED);
  const LAB = { look: 'lab', players: 6, phase: 'shop', current: 4, min: false };
  try {
    const sv = JSON.parse(localStorage.getItem('sg_layout_lab_v29') || 'null');
    if (sv && sv.layout) Object.keys(sv.layout).forEach(k => { if (k in L) L[k] = sv.layout[k]; });
    if (sv && sv.lab) Object.assign(LAB, sv.lab);
  } catch (e) {}
  const save = () => { try { localStorage.setItem('sg_layout_lab_v29', JSON.stringify({ layout: L, lab: LAB })); } catch (e) {} };
  const S = () => (LAB.look === 'today' ? TODAY : L);

  // ── saved game, padded to 6 players like the screenshot ─────────────────
  const clone = o => JSON.parse(JSON.stringify(o));
  const EXTRA = [{ name: 'Sid', color: '#c07fd8' }, { name: 'zero', color: '#60cdc0' }];   // v2.2.1: the game's real P5 / P6 colours (server PLAYER_COLORS); v1.0–v2.2 used made-up #3fc1b0 / #e0566b
  function state() {
    const g = clone(FIX.pre);
    g.lastBattle = null; g.wcTable = null; g.turnSummary = null; g.pendingAttackerSummon = null;
    while (g.players.length < Number(LAB.players)) {
      const k = g.players.length - 4, src = clone(g.players[k % 4]), x = EXTRA[k] || { name: 'P' + (k + 5), color: '#aaa' };
      Object.assign(src, x, { idx: g.players.length, position: (src.position + 9 + k * 5) % 28, tileCount: 0, stationedCount: 0, battlesWon: 1, battlesLost: 0, streak: 0, grudges: {} });
      g.players.push(src);
    }
    g.players.length = Math.min(g.players.length, Number(LAB.players));
    g.currentPlayer = Math.min(Number(LAB.current), g.players.length - 1);
    g.phase = LAB.phase;
    const cp = g.players[g.currentPlayer];
    if (LAB.phase === 'resolve:battle') {   // put the current player on someone else's summon
      const t = g.board.find(t => t.summon && t.ownerId != null && t.ownerId !== g.currentPlayer);
      if (t) cp.position = t.pos != null ? t.pos : g.board.indexOf(t);
    }
    return g;
  }
  function still() { G = state(); try { _fxPrev = null; } catch (e) {} try { render(); } catch (e) { console.error('lab render', e); } }

  // ── leader frame: the user's SVG, recolourable (fills/strokes → currentColor, <style> dropped) ──
  // the user's SVGs, fetched fresh every load (no cache) so edits show on a normal refresh; fills/strokes → currentColor
  const SVG = {};
  function loadSvg(key, url, stretch) {
    fetch(url + '?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text()).then(t => {
      t = t.replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<defs>[\s\S]*?<\/defs>/, '')
        .replace(/class="st0"/g, 'fill="currentColor"').replace(/class="st1"/g, 'fill="none" stroke="currentColor" stroke-miterlimit="10" stroke-width="3"');
      if (stretch) t = t.replace(/<svg /, '<svg preserveAspectRatio="none" ');
      SVG[key] = t; still();
    }).catch(e => console.warn(url, e));
  }
  loadSvg('leader', '/img/frames/leader-frame.svg', true);
  loadSvg('player', '/img/frames/player-frame.svg', true);
  loadSvg('crown', '/img/icons/Crown.svg', false);
  // dial has its own classes: .st0 = thin ring outlines (stroke), .st1 = the white gem in the pointer; unclassed shapes = solid
  fetch('/img/game/dial.svg?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text()).then(t => {
    SVG.dial = t.replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<defs>[\s\S]*?<\/defs>/, '')
      .replace(/class="st0"/g, 'fill="none" stroke="currentColor" stroke-width="1.5"')
      .replace(/class="st1"/g, 'class="dial-gem"')
      .replace('<svg ', '<svg fill="currentColor" ');
    still();
  }).catch(e => console.warn('dial.svg', e));
  // token template: kept raw (gradients intact); recoloured per player in makeToken()
  let TOKEN_TPL = null;
  fetch('/img/players/Blank.svg?t=' + Date.now(), { cache: 'no-store' }).then(r => r.text()).then(t => {
    TOKEN_TPL = t.replace(/<\?xml[^>]*>/, '').replace(/<!--[\s\S]*?-->/g, ''); still();
  }).catch(e => console.warn('Blank.svg', e));
  const hex = c => { c = String(c || '#888').trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = '#' + c.slice(1).split('').map(x => x + x).join(''); return /^#[0-9a-f]{6}$/i.test(c) ? c : '#888888'; };
  const mix = (a, b, t) => { const A = hex(a).slice(1).match(/../g).map(x => parseInt(x, 16)), B = hex(b).slice(1).match(/../g).map(x => parseInt(x, 16)); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  // one token per player, made from the template: unique ids, flag gradient + under-shadow in their colour, sigil on the flag
  function makeToken(player, size) {
    const c = hex(player.color), id = 'tk' + player.idx + '-';
    let t = TOKEN_TPL.replace(/id="([^"]+)"/g, `id="${id}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${id}$1)`)
      .replace(/\.st(\d)/g, `.${id}st$1`).replace(/class="st(\d)"/g, `class="${id}st$1"`);
    // flag face (linear-gradient3): white at the top → the player's colour (was white → lilac #b5abfc)
    t = t.replace(/(<linearGradient id="[^"]*linear-gradient3"[\s\S]*?>)[\s\S]*?(<\/linearGradient>)/,
      `$1<stop offset="0" stop-color="#fff"/><stop offset=".19" stop-color="${mix(c, '#ffffff', .75)}"/><stop offset=".54" stop-color="${mix(c, '#ffffff', .3)}"/><stop offset=".72" stop-color="${c}"/>$2`);
    // the flag's under-layer / shadow (was gold #a97b40) → a darker shade of their colour
    t = t.replace(new RegExp(`\\.${id}st6 \\{([^}]*?)fill: #a97b40;`), `.${id}st6 {$1fill: ${mix(c, '#000000', .45)};`);
    if (S().tokenBase) {   // v2.2: base — top face (linear-gradient: #3f424d → #000) and side band (.st3 #2b2e3c) in shades of their colour
      t = t.replace(/(<linearGradient id="[^"]*linear-gradient"[\s\S]*?>)[\s\S]*?(<\/linearGradient>)/,
        `$1<stop offset=".38" stop-color="${mix(c, '#000000', .1)}"/><stop offset="1" stop-color="${mix(c, '#000000', .65)}"/>$2`);
      t = t.replace(new RegExp(`\\.${id}st3 \\{([^}]*?)fill: #2b2e3c;`), `.${id}st3 {$1fill: ${mix(c, '#000000', .55)};`);
    }
    // sigil on the flag, deep violet like the original tokens
    const sig = playerSigilSVG(Object.assign({}, player, { color: '#2a1f4a' }), 30).replace('<svg ', '<svg x="55" y="12" ');   // same size/spot as the original Player1–6 tokens
    t = t.replace(/<\/svg>\s*$/, sig + '</svg>');
    return t.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block;pointer-events:none;" `);
  }
  const _playerTokenSVG = playerTokenSVG;
  playerTokenSVG = function (player, size) {
    if (!PINNED && S().colourTokens && TOKEN_TPL) { try { return makeToken(player, size || 40); } catch (e) { console.warn('token', e); } }
    return _playerTokenSVG.apply(this, arguments);
  };
  window.playerTokenSVG = playerTokenSVG;

  // ── keystone tiles (v2.7): the board puts each 70×102 tile's centre 316px out (R in board-render.js), top outward, 28 tiles ──
  const KR = 316, KH = 102, KN = 28;
  function keyGeom(gap) {
    const a = (Math.PI / KN) - (gap / KR) / 2;            // half the tile's angle, minus half the gap
    const ro = KR + KH / 2, ri = KR - KH / 2;
    const W = Math.ceil(2 * ro * Math.sin(a)) + 2;       // box wide enough for the outer edge
    // point at radius r, angle f from the tile's axis → tile-box px (origin top-left)
    const pt = (r, f) => [W / 2 + r * Math.sin(f), KH / 2 - (r * Math.cos(f) - KR)];
    return { a, ro, ri, W, pt };
  }
  function keyPoly(g, inset, ox = 0, oy = 0) {        // wedge, shrunk by `inset` px all round, shifted into an element's own box
    const ai = g.a - inset / KR, ro = g.ro - inset, ri = g.ri + inset, P = [], n = 10;
    for (let k = 0; k <= n; k++) P.push(g.pt(ro, -ai + 2 * ai * k / n));
    for (let k = n; k >= 0; k--) P.push(g.pt(ri, -ai + 2 * ai * k / n));
    return 'polygon(' + P.map(([x, y]) => `${(x - ox).toFixed(1)}px ${(y - oy).toFixed(1)}px`).join(',') + ')';
  }
  let keyCss = null;
  function keystoneStyle(s) {
    if (!keyCss) { keyCss = document.createElement('style'); keyCss.id = 'lab-keystone'; document.head.appendChild(keyCss); }
    if (!s.keystone) { keyCss.textContent = ''; return null; }
    const g = keyGeom(s.keyGap);
    keyCss.textContent = `.wheel .tile{width:${g.W}px;margin-left:${-g.W / 2}px;border-radius:0;}
      .wheel .tile .tile-inner{border-radius:0;clip-path:${keyPoly(g, 0)};}
      .wheel .tile .tile-art,.wheel .tile .tile-art-icon,.wheel .tile .tile-art-img{border-radius:0;}
      .wheel .tile.selected .tile-inner,.wheel .tile.active-tile .tile-inner,.wheel .tile.bonus-tile .tile-inner{box-shadow:none;}
      .wheel .tile.selected .tile-body{filter:drop-shadow(0 0 2px var(--accent)) drop-shadow(0 0 8px rgba(145,132,217,.6));}
      .wheel .tile.active-tile .tile-body{filter:drop-shadow(0 0 2px var(--gold-glow)) drop-shadow(0 0 8px rgba(201,160,90,.55));}
      .wheel .tile.bonus-tile .tile-body{filter:drop-shadow(0 0 2px #fffa) drop-shadow(0 0 6px rgba(255,255,255,.3));}`;
    return g;
  }

  // ── trim the game screen after every render ─────────────────────────────
  const hide = el => { if (el) el.style.display = 'none'; };
  const PINNED = typeof SG_ART !== 'undefined';   // v3.0: board v0.8.0+ draws the locked look itself
  function apply() {
    if (PINNED) return;
    const s = S();
    const root = document.querySelector('.topbar'); if (!root) return;
    const rl = document.querySelector('.room-lbl');
    if (rl && !s.version) rl.querySelectorAll('span').forEach(hide);
    const an = document.querySelector('.tb-center .active-name');
    if (an) { if (!s.topName) hide(an); else an.style.fontSize = s.topNameSize + 'px'; }
    if (!s.topPhase) hide(document.querySelector('.tb-center .phase-lbl'));
    if (s.round !== 'both' && s.round !== 'top') hide(document.querySelector('.tb-center .turn-lbl'));
    if (s.topTitle) {   // v2.5: game title in the middle of the top bar (where the name / phase / round used to be)
      const tc = document.querySelector('.tb-center');
      if (tc && !tc.querySelector('.lab-title')) {
        const t = document.createElement('div'); t.className = 'lab-title'; t.textContent = 'Summoners Gambit';
        t.style.cssText = `font-family:'Cinzel',serif;font-weight:700;font-size:${s.topTitleSize}px;letter-spacing:.22em;text-transform:uppercase;white-space:nowrap;color:#e8d5b0;text-shadow:0 0 14px rgba(201,160,90,.35),0 2px 3px rgba(0,0,0,.6);line-height:1;`;
        tc.appendChild(t);
      }
      // v2.6: centre it over the board (the wheel), not the whole window — shift by the gap between the two centres
      const lt = tc && tc.querySelector('.lab-title'), wh = document.querySelector('.wheel'), tb = document.querySelector('.topbar');
      if (lt && wh && tb) {
        const k = tb.getBoundingClientRect().width / (tb.offsetWidth || 1);   // the board's scale
        const tr = tc.getBoundingClientRect(), wr = wh.getBoundingClientRect();
        const dx = ((wr.left + wr.width / 2) - (tr.left + tr.width / 2)) / k;
        lt.style.transform = `translateX(${Math.round(dx)}px)`;
      }
    }
    if (!s.lastRoll) { const rb = document.querySelector('.roll-block'); if (rb) { hide(rb.nextElementSibling); hide(rb); } }
    // centre
    if (!s.centreTitle) hide(document.querySelector('.center-title'));
    const cs = document.querySelector('.center-sub');
    if (cs) { if (s.centreSub === 'off') hide(cs); else if (s.centreSub === 'name') { const cp = G.players[G.currentPlayer]; cs.textContent = cp ? cp.name : ''; if (cp) cs.style.color = '#3d1f0d'; } else if (s.centreSub === 'phase') { const cp = G.players[G.currentPlayer]; cs.textContent = (PHASE_LABELS[G.phase] || G.phase); if (cp) cs.style.color = '#3d1f0d'; } }
    if (!s.centreDie) { const d = document.querySelector('.center-idle .arcane-die'); if (d) d.style.visibility = 'hidden'; }
    // adventurers
    document.querySelectorAll('.player-chip:not(.tp-open)').forEach(chip => {
      const p = G.players[Number(chip.dataset.pidx)]; if (!p) return;
      const nm = chip.querySelector('.chip-name');
      if (nm) { nm.style.fontSize = s.chipNameSize + 'px';
        if (!s.chipArrow) nm.childNodes.forEach(n => { if (n.nodeType === 3 && n.textContent.includes('◄')) n.textContent = n.textContent.replace(/\s*◄/, ''); }); }
      if (s.chipTile && nm && !p.eliminated && !nm.querySelector('.lab-tile')) {
        let pos = p.position; try { pos = getEffectivePosition(p.idx); } catch (e) {}
        const t = document.createElement('span'); t.className = 'lab-tile';
        t.textContent = ` · Tile ${pos}`;
        t.style.cssText = 'font-weight:500;font-size:.85em;color:var(--parch-sub,#6b5a3a);white-space:nowrap;text-shadow:none;';
        const nb = [...nm.childNodes].reverse().find(n => n.nodeType === 3 && /\S/.test(n.textContent));   // after the name, before badges/tags
        nm.insertBefore(t, nb ? nb.nextSibling : null);
      }
      if (s.chipPhase && nm && chip.classList.contains('active') && !nm.querySelector('.lab-phase')) {   // v2.5
        const ph = document.createElement('span'); ph.className = 'lab-phase';
        ph.textContent = ' · ' + (PHASE_LABELS[G.phase] || G.phase);
        ph.style.cssText = 'font-weight:600;font-size:.85em;white-space:nowrap;text-shadow:none;color:' + ((s.chipActive || 'default') === 'purple' ? '#ffd77a' : 'var(--parch-sub,#6b5a3a)') + ';';
        const lt = nm.querySelector('.lab-tile'), nb2 = [...nm.childNodes].reverse().find(n => n.nodeType === 3 && /\S/.test(n.textContent));
        nm.insertBefore(ph, lt ? lt.nextSibling : (nb2 ? nb2.nextSibling : null));
      }
      let lead = -1; try { lead = _leaderIdx; } catch (e) {}
      const isLead = p.idx === lead && !p.eliminated;
      if (!s.leaderCrown && nm) nm.querySelectorAll('span[title^="Leading"]').forEach(hide);
      // frames: player-frame on every chip (their colour), or the old leader-frame on the leader; crown on the leader
      const oldLead = isLead && (s.leaderFrame === 'gold' || s.leaderFrame === 'player');
      const fKey = oldLead ? 'leader' : (s.playerFrame && !p.eliminated ? 'player' : null);
      if (fKey && SVG[fKey] && !chip.querySelector('.lab-frame')) {
        if (getComputedStyle(chip).position === 'static') chip.style.position = 'relative';
        [...chip.children].forEach(ch => { if (getComputedStyle(ch).position === 'static') ch.style.position = 'relative'; ch.style.zIndex = '1'; });
        const f = document.createElement('div'); f.className = 'lab-frame'; f.innerHTML = SVG[fKey];
        f.style.cssText = `position:absolute;inset:-1px;z-index:0;pointer-events:none;color:${fKey === 'leader' && s.leaderFrame === 'gold' ? '#ffc83d' : p.color};`;
        f.firstElementChild.style.cssText = 'width:100%;height:100%;display:block;';
        chip.insertBefore(f, chip.firstChild);
        const mvx = chip.querySelector('.chip-mana-val'), mlx = chip.querySelector('.chip-mana-lbl');
        if (mvx) mvx.style.color = '#1a1710'; if (mlx) mlx.style.color = '#2a2014';   // dark on the coloured Mana block
        chip.dataset.labLead = '1';
      }
      if (isLead && s.leaderFrame === 'crown' && SVG.crown && !chip.querySelector('.lab-crown')) {
        if (getComputedStyle(chip).position === 'static') chip.style.position = 'relative';
        const cr = document.createElement('div'); cr.className = 'lab-crown'; cr.innerHTML = SVG.crown;
        const z = s.crownSize;   // sits on the Mana block's slanted edge, behind the number (as in the user's mock-up)
        cr.style.cssText = `position:absolute;right:${Math.round(265 * 0.16 - z * 0.15)}px;top:${Math.round((46 - z) / 2) - 1}px;width:${z}px;height:${z}px;z-index:0;pointer-events:none;color:color-mix(in srgb, ${p.color}, #fff ${Math.round(s.crownLight * 100)}%);`;
        cr.firstElementChild.style.cssText = 'width:100%;height:100%;display:block;';
        const fr = chip.querySelector('.lab-frame'); chip.insertBefore(cr, fr ? fr.nextSibling : chip.firstChild);
      }
      const sub = chip.querySelector('.chip-sub');
      if (sub) { sub.style.fontSize = s.chipSubSize + 'px';
        if (s.chipStyle === 'compact' && !p.eliminated) { const full = sub.textContent.trim(); const m = full.match(/^(\d+ tiles?)/); if (m) { sub.textContent = m[1]; chip.title = full; } } }
      const mv = chip.querySelector('.chip-mana-val'); if (mv) mv.style.fontSize = s.chipManaSize + 'px';
      const act = s.chipActive || (s.chipTint ? 'player' : 'default');
      if (chip.classList.contains('active') && act !== 'default') {
        if (act === 'player') { chip.style.background = `color-mix(in srgb, ${p.color} 22%, rgba(255,255,255,.6))`; chip.style.borderColor = p.color; chip.style.boxShadow = `0 0 0 1px ${p.color}66, 0 0 10px ${p.color}55`; }
        else if (act === 'lilac') { chip.style.background = 'var(--accent-pale,#d2cefd)'; chip.style.borderColor = 'var(--accent,#9184d9)'; }
        else {   // purple: the game's deep violet, light text so it reads
          chip.style.background = 'linear-gradient(160deg,#3a2c66,var(--violet-deep,#2a1f4a))'; chip.style.borderColor = 'var(--accent,#9184d9)'; chip.style.boxShadow = '0 0 0 1px rgba(145,132,217,.45),0 2px 10px rgba(42,31,74,.45)';
          const sb = chip.querySelector('.chip-sub'); if (sb) sb.style.color = '#c9c3e8';
          const lt = chip.querySelector('.lab-tile'); if (lt) lt.style.color = '#c9c3e8';
          if (mv && !chip.dataset.labLead) mv.style.color = '#fff';
          const ml = chip.querySelector('.chip-mana-lbl'); if (ml && !chip.dataset.labLead) ml.style.color = '#b5abfc';
          if (nm && !p.eliminated) nm.style.textShadow = '0 1px 2px rgba(0,0,0,.4)';
        }
      }
    });
    // tile panel header
    const head = document.querySelector('.tp-head');
    if (head) {
      if (!s.panelHead) hide(head);
      else {
        if (!s.panelName) head.querySelectorAll('b').forEach(hide);
        if (s.round !== 'both' && s.round !== 'panel') [...head.children].forEach(c => { if (/^Round /.test(c.textContent.trim())) hide(c); });
      }
    }
    if (!s.advLabel) hide(document.querySelector('.paper .paper-lbl'));
    // round at the top of the Adventurers panel (between the corner stars)
    if (s.round === 'adventurers') {
      const paper = document.querySelector('.paper'), lbl = paper && paper.querySelector('.paper-lbl');
      if (lbl && !paper.querySelector('.lab-round')) {
        const r = document.createElement('div'); r.className = 'lab-round';
        r.textContent = G.phase === 'setup' ? `Setup ${G.setupRound || 1} of 3` : `Round ${G.round != null ? G.round : '?'} of ${G.roundLimit || 20}`;
        // v1.5: centred on the corner stars (.corner-tl/tr: top 8px, 24px tall → centre 20px), between them
        r.style.cssText = `position:absolute;top:20px;left:40px;right:40px;transform:translateY(-50%);line-height:1;white-space:nowrap;font-family:'Cinzel',serif;font-weight:700;font-size:${s.roundSize}px;letter-spacing:.2em;text-transform:uppercase;text-align:center;color:var(--parch-ink,#3d2a14);pointer-events:none;`;
        paper.insertBefore(r, lbl);
      }
    }
    // centre dial (v2.4, look only): behind the die, pointer aimed at the current player's token
    const wcx = document.querySelector('.wheel-center');
    if (wcx) {
      let dl = wcx.querySelector('.lab-dial');
      if (!s.dial || !SVG.dial) { if (dl) dl.remove(); }
      else {
        const cp = G.players[G.currentPlayer] || G.players[0];
        let pos = cp ? cp.position : 0; try { pos = getEffectivePosition(cp.idx); } catch (e) {}
        const N = (G.board || []).length || 28;
        const deg = s.dialAim === 'player' ? (pos / N) * 360 : s.dialTurn;
        const col = s.dialColour === 'white' ? '#ffffff' : s.dialColour === 'gold' ? 'var(--gold,#a97b40)' : s.dialColour === 'ink' ? '#3d1f0d' : (cp ? cp.color : '#a97b40');
        if (!dl) {
          dl = document.createElement('div'); dl.className = 'lab-dial';
          dl.innerHTML = SVG.dial;
          dl.firstElementChild.style.cssText = 'width:100%;height:100%;display:block;overflow:visible;';
          wcx.insertBefore(dl, wcx.firstChild);
          [...wcx.children].forEach(ch => { if (ch !== dl) { if (getComputedStyle(ch).position === 'static') ch.style.position = 'relative'; ch.style.zIndex = '1'; } });
        }
        const gem = dl.querySelector('.dial-gem'); if (gem) { gem.setAttribute('fill', s.dialColour === 'white' ? '#2a1f4a' : '#fff'); gem.setAttribute('fill-opacity', s.dialColour === 'white' ? '1' : '.85'); }
        dl.style.cssText = `position:absolute;left:50%;top:50%;width:${s.dialSize}px;height:${s.dialSize}px;margin:${-s.dialSize / 2}px 0 0 ${-s.dialSize / 2}px;transform:rotate(${deg}deg);color:${col};opacity:${s.dialOpacity};z-index:0;pointer-events:none;filter:drop-shadow(0 0 6px rgba(0,0,0,.25));`;
      }
    }
    // keystone tiles (v2.7): wedge-shaped frame; the art inside gets a smaller wedge so the frame shows all round
    const kg = keystoneStyle(s);
    document.querySelectorAll('.wheel > .tile').forEach(tEl => {
      const art = tEl.querySelector('.tile-art-icon, .tile-art');
      if (!art) return;
      if (!kg) { art.style.clipPath = ''; return; }
      art.style.clipPath = keyPoly(kg, s.keyFrame, art.offsetLeft, art.offsetTop);
    });
    // summon card wedges (v2.8): card top sits at 62% of the 102px tile → 303.8px from the centre; card 70px tall
    document.querySelectorAll('.wheel > .tile .tile-badge').forEach(bd => {
      const card = bd.querySelector('.tmc-card'), art = card && card.querySelector('.tmc-art'), hp = bd.querySelector('.tmc-hp-wrap');
      if (!card) return;
      if (!s.cardWedge) { card.style.clipPath = card.style.width = card.style.borderWidth = card.style.background = card.style.borderRadius = card.style.boxShadow = ''; if (art) art.style.clipPath = ''; if (hp) hp.style.width = hp.style.margin = ''; const wr0 = bd.querySelector('.tmc-wrap'); if (wr0) wr0.style.filter = ''; return; }
      const cw = s.cardWidth, ch = 70, rT = KR - (KH * 0.62 - KH / 2), a = Math.asin((cw / 2) / rT), bw = 2;
      const pt = (r, f) => [cw / 2 + r * Math.sin(f), rT - r * Math.cos(f)];
      const poly = (ins, ox, oy) => { const ai = a - ins / rT, ro = rT - ins, ri = rT - ch + ins, P = [];
        for (let k = 0; k <= 10; k++) P.push(pt(ro, -ai + 2 * ai * k / 10));
        for (let k = 10; k >= 0; k--) P.push(pt(ri, -ai + 2 * ai * k / 10));
        return 'polygon(' + P.map(([x, y]) => `${(x - ox).toFixed(1)}px ${(y - oy).toFixed(1)}px`).join(',') + ')'; };
      const own = card.style.borderColor || getComputedStyle(card).borderTopColor;
      card.style.width = cw + 'px'; card.style.borderWidth = '0'; card.style.borderRadius = '0'; card.style.boxShadow = 'none';
      card.style.background = own;                                   // the owner-colour border, drawn as the wedge's background
      card.style.clipPath = poly(0, 0, 0);
      if (art) { art.style.position = 'absolute'; art.style.inset = '0'; art.style.clipPath = poly(bw, 0, 0); }
      const wr = bd.querySelector('.tmc-wrap'); if (wr) wr.style.filter = 'drop-shadow(0 2px 4px rgba(0,0,0,.55))';
      if (hp) { hp.style.width = Math.round(2 * (rT - ch - 3) * Math.sin(a)) + 'px'; hp.style.margin = '2px auto 0'; }
    });
    // tiles + tokens
    document.querySelectorAll('.wheel > .tile').forEach((tEl, i) => {
      const tile = G.board[i], inner = tEl.querySelector('.tile-inner'); if (!tile || !inner) return;
      let ov = inner.querySelector('.lab-own');
      const owner = tile.ownerId != null && !tile.feral ? G.players.find(q => q.idx === tile.ownerId) : null;
      const free = !owner && tile.kind === 'element' && tile.ownerId == null && !tile.summon;   // unclaimed element tile
      const want = owner && s.ownTint === 'frame' ? 'own' : (free && s.freeGrey ? 'grey' : null);
      if (inner.dataset.labBg != null && !want) { inner.style.background = inner.dataset.labBg; inner.style.border = inner.dataset.labBd; delete inner.dataset.labBg; const n0 = inner.querySelector('.tile-name'); if (n0 && n0.dataset.labC != null) { n0.style.color = n0.dataset.labC; delete n0.dataset.labC; } }
      const img = inner.querySelector('.tile-art-img, .tile-art-icon');
      if (img) img.style.filter = free && s.freeDesat > 0 ? `grayscale(${s.freeDesat})` : '';
      if (want === 'grey') {   // v1.7
        if (ov) ov.remove();
        if (inner.dataset.labBg == null) { inner.dataset.labBg = inner.style.background; inner.dataset.labBd = inner.style.border; }
        inner.style.background = 'linear-gradient(160deg,#5b5d68,#33343d)';
        inner.style.border = '1px solid #8a8c96';
        const nmEl = inner.querySelector('.tile-name'); if (nmEl) { if (nmEl.dataset.labC == null) nmEl.dataset.labC = nmEl.style.color; nmEl.style.color = '#c4c6cf'; }
        return;
      }
      if (owner && s.ownTint === 'frame') {   // v1.6: the tile's base (frame round the art) in the owner's colour, element colour gone
        if (ov) ov.remove();
        if (inner.dataset.labBg == null) { inner.dataset.labBg = inner.style.background; inner.dataset.labBd = inner.style.border; }
        const c = owner.color, k = Math.round(40 + s.ownTintAmt * 50);   // strength = how much owner colour vs dark
        inner.style.background = `linear-gradient(160deg,color-mix(in srgb,${c} ${k}%,#10111e),color-mix(in srgb,${c} ${Math.round(k * 0.65)}%,#0c0d1a))`;
        inner.style.border = `${tile.bonusTile ? 2 : 1}px solid ${c}`;
        return;
      }
      if (!owner || s.ownTint === 'off') { if (ov) ov.remove(); return; }
      if (!ov) { ov = document.createElement('div'); ov.className = 'lab-own'; inner.style.position = inner.style.position || 'relative'; inner.style.isolation = 'isolate'; inner.appendChild(ov); }   // isolate: the wash stays under the summon card
      const c = owner.color, a = s.ownTintAmt;
      let css = 'position:absolute;inset:0;border-radius:inherit;pointer-events:none;z-index:2;';
      if (s.ownTint === 'tint') css += `background:${c};opacity:${a};mix-blend-mode:normal;`;
      else if (s.ownTint === 'color') css += `background:${c};opacity:${Math.min(1, a * 1.6)};mix-blend-mode:color;`;
      else css += `box-shadow:inset 0 0 ${Math.round(6 + a * 30)}px ${Math.round(2 + a * 8)}px ${c};`;
      ov.style.cssText = css;
    });
    document.querySelectorAll('.player-token').forEach(t => { t.style.scale = String(s.tokenScale); t.style.transformOrigin = '50% 100%'; if (s.tokenOpacity < 1) t.style.opacity = String(s.tokenOpacity); });
    document.querySelectorAll('.tmc-hp-num').forEach(n => { if (!s.hpNum) hide(n); else n.style.fontSize = s.hpNumSize + 'px'; });
    if (!s.elemLabel) document.querySelectorAll('.tile-name').forEach(n => { n.style.visibility = 'hidden'; });
  }
  // the lab panel is docked on the right, so the board scales into the space left of it (nothing is covered)
  scaleRoot = function (root) {
    const pw = LAB.min ? 0 : 316;
    const vw = (document.documentElement.clientWidth || window.innerWidth) - pw, vh = document.documentElement.clientHeight || window.innerHeight;
    const s = Math.min(vw / 1440, vh / 900);
    root.style.transform = `scale(${s})`;
    root.style.left = Math.max(0, (vw - 1440 * s) / 2) + 'px';
    root.style.top = Math.max(0, (vh - 900 * s) / 2) + 'px';
    document.body.style.background = '#0d0e1c';
  };
  window.scaleRoot = scaleRoot;
  const _render = render;
  render = function () { const r = _render.apply(this, arguments); try { apply(); } catch (e) { console.error('lab apply', e); } return r; };
  window.render = render;

  // ── panel ──────────────────────────────────────────────────────────────
  const css = `
  #lab{position:fixed;top:0;right:0;width:316px;box-sizing:border-box;height:100vh;overflow:auto;z-index:99990;background:rgba(14,14,26,.95);border-left:1px solid #5d5294;
    color:#d8d4ea;font:12px/1.35 Inter,system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5);padding:10px 12px 12px;}
  #lab.min{width:auto;height:auto;overflow:visible;padding:6px 10px;border:1px solid #5d5294;border-radius:0 0 0 8px;} #lab.min .lab-body{display:none;}
  #lab h1{font:700 12px Cinzel,serif;letter-spacing:.14em;color:#ffd77a;margin:0;display:flex;justify-content:space-between;align-items:center;gap:10px;cursor:pointer;}
  #lab h2{font:600 10px Cinzel,serif;letter-spacing:.14em;text-transform:uppercase;color:#a99fe0;margin:10px 0 0;border-top:1px solid #2c2947;padding:8px 0 4px;}
  #lab .row{display:grid;grid-template-columns:118px 1fr 34px;gap:6px;align-items:center;margin:3px 0;}
  #lab .row.wide{grid-template-columns:118px 1fr;}
  #lab label{color:#b9b4d2;} #lab .val{text-align:right;color:#ffd77a;font-variant-numeric:tabular-nums;}
  #lab input[type=range]{width:100%;accent-color:#9184d9;} #lab select{width:100%;background:#1c1b30;color:#e6e2f5;border:1px solid #3a3660;border-radius:5px;padding:3px;}
  #lab .btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;} #lab button{background:#2a2748;color:#e6e2f5;border:1px solid #5d5294;border-radius:6px;padding:5px 9px;font:600 11px Inter,system-ui,sans-serif;cursor:pointer;}
  #lab button:hover{background:#383464;} #lab button.go{background:#5a4a1c;border-color:#c9922a;color:#ffe6a8;} #lab button.on{background:#4b4590;border-color:#a99fe0;}
  #lab .note{color:#8f8aa8;font-size:10.5px;margin-top:4px;} #lab textarea{width:100%;height:92px;background:#12111f;color:#bfe3bf;border:1px solid #3a3660;border-radius:6px;font:10.5px/1.3 ui-monospace,Consolas,monospace;margin-top:6px;}
  #lab .dis{opacity:.38;pointer-events:none;}
  #lab-tag{position:fixed;left:8px;bottom:6px;z-index:99990;font:600 10px system-ui;letter-spacing:.12em;color:#ffd77a;background:rgba(40,30,8,.75);border:1px solid rgba(255,200,90,.45);border-radius:6px;padding:4px 7px;pointer-events:none;}
  #conn-chip{display:none!important;}
  /* v2.9 FIX (also needed in the game, board.css): the Log tab's 40 rows made the right rail grow ~35px, which resized the board.
     The log already scrolls (.paper-scroll), but nothing above it had a bounded height. Bound the column so it scrolls instead. */
  .main{min-height:0;} .right-rail{min-height:0;overflow:hidden;} .right-rail .paper{min-height:0;}`;
  document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);
  const el = document.createElement('div'); el.id = 'lab'; if (LAB.min) el.classList.add('min');
  document.body.appendChild(el);
  const tag = document.createElement('div'); tag.id = 'lab-tag'; document.body.appendChild(tag);

  const opt = (v, t, c) => `<option value="${v}"${String(v) === String(c) ? ' selected' : ''}>${t}</option>`;
  const ck = (k, l, d) => `<div class="row wide${d ? ' dis' : ''}"><label style="grid-column:1/3"><input type="checkbox" data-k="${k}"${L[k] ? ' checked' : ''}> ${l}</label></div>`;
  const sl = (k, l, a, b, st, d) => `<div class="row${d ? ' dis' : ''}"><label>${l}</label><input type="range" data-k="${k}" min="${a}" max="${b}" step="${st}" value="${L[k]}"><span class="val">${L[k]}</span></div>`;
  const sel = (k, l, opts) => `<div class="row wide"><label>${l}</label><select data-k="${k}">${opts.map(o => opt(o[0], o[1], L[k])).join('')}</select></div>`;

  function build() {
    const today = LAB.look === 'today', D = today;
    const pl = state().players;
    if (PINNED) {
      el.innerHTML = `<h1 id="lab-h"><span>▦ BOARD LAYOUT LAB</span><span style="font:600 10px Inter;color:#8f8aa8">${LAB.min ? 'show' : 'hide'} (H)</span></h1>
      <div class="lab-body">
        <div class="note" style="color:#bfe3bf;font-size:12px;margin:8px 0">The locked look is now built into the game (board v0.8.0). This page shows the real board on the saved game; the switches are retired.</div>
        <div class="row wide"><label>Players</label><select data-lab="players">${[2, 3, 4, 5, 6].map(n => opt(n, n, LAB.players)).join('')}</select></div>
        <div class="row wide"><label>Whose turn</label><select data-lab="current">${pl.map((p, i) => opt(i, p.name, LAB.current)).join('')}</select></div>
        <div class="row wide"><label>Phase</label><select data-lab="phase">${[['shop', 'Shop'], ['roll', 'Roll'], ['resolve:landing', 'Choose landing'], ['resolve:claim', 'Claim tile'], ['resolve:battle', 'Battle preview'], ['setup', 'Setup']].map(o => opt(o[0], o[1], LAB.phase)).join('')}</select></div>
        <div class="note">Locked settings: CLAUDE_v2.md / claude/LABS.md.</div>
      </div>`;
      tag.textContent = 'BOARD LAYOUT LAB v3.0 · GAME PREVIEW (board v0.8.0) · saved game, no server';
      return;
    }
    el.innerHTML = `<h1 id="lab-h"><span>▦ BOARD LAYOUT LAB</span><span style="font:600 10px Inter;color:#8f8aa8">${LAB.min ? 'show' : 'hide'} (H)</span></h1>
    <div class="lab-body">
      <div class="btns"><button id="lb-lab" class="${today ? '' : 'on'}">New look</button><button id="lb-today" class="${today ? 'on' : ''}">Game today (A/B: Space)</button></div>
      <div class="row wide" style="margin-top:6px"><label>Players</label><select data-lab="players">${[2, 3, 4, 5, 6].map(n => opt(n, n, LAB.players)).join('')}</select></div>
      <div class="row wide"><label>Whose turn</label><select data-lab="current">${pl.map((p, i) => opt(i, p.name, LAB.current)).join('')}</select></div>
      <div class="row wide"><label>Phase</label><select data-lab="phase">${[['shop', 'Shop'], ['roll', 'Roll'], ['resolve:landing', 'Choose landing'], ['resolve:claim', 'Claim tile'], ['resolve:battle', 'Battle preview'], ['setup', 'Setup']].map(o => opt(o[0], o[1], LAB.phase)).join('')}</select></div>
      ${today ? '<div class="note">Showing the board exactly as the game draws it today. Switch to New look to edit.</div>' : ''}

      <h2>Top bar</h2>
      ${ck('version', 'Version text (Board · v0.7.25 srv …)', D)}
      ${ck('topName', "Current player's name", D)}${sl('topNameSize', 'Name size', 20, 48, 1, D || !L.topName)}
      ${ck('topPhase', 'Phase under the name', D)}
      ${ck('lastRoll', '"Last Roll" slot', D)}
      <div class="${D ? 'dis' : ''}">${sel('round', 'Round shows in', [['adventurers', 'Top of Adventurers panel'], ['both', 'Top bar + tile panel'], ['top', 'Top bar only'], ['panel', 'Tile panel only'], ['off', 'Nowhere']])}</div>
      ${sl('roundSize', 'Round text size', 9, 22, 1, D || L.round !== 'adventurers')}

      <h2>Board centre</h2>
      ${ck('centreDie', 'Idle die', D)}${ck('centreTitle', '"Summoners Gambit" title', D)}${ck('topTitle', '"Summoners Gambit" in the top bar', D)}${sl('topTitleSize', 'Top title size', 14, 34, 1, D || !L.topTitle)}
      <div class="${D ? 'dis' : ''}">${sel('centreSub', 'Line under it', [['name+phase', 'Name — phase'], ['name', 'Name only'], ['phase', 'Phase only'], ['off', 'Nothing']])}</div>

      <h2>Centre dial (look only)</h2>
      ${ck('dial', 'Dial behind the die (img/game/dial.svg)', D)}
      ${sl('dialSize', 'Dial size', 300, 720, 10, D || !L.dial)}${sl('dialOpacity', 'Dial opacity', 0.2, 1, 0.05, D || !L.dial)}
      <div class="${D || !L.dial ? 'dis' : ''}">${sel('dialColour', 'Dial colour', [['white', 'White'], ['player', "Current player's colour"], ['gold', 'Board gold'], ['ink', 'Dark ink']])}</div>
      <div class="${D || !L.dial ? 'dis' : ''}">${sel('dialAim', 'Points at', [['player', "Current player's token"], ['fixed', 'Fixed angle (slider)']])}</div>
      ${sl('dialTurn', 'Fixed angle', 0, 359, 1, D || !L.dial || L.dialAim !== 'fixed')}

      <h2>Adventurers</h2>
      <div class="${D ? 'dis' : ''}">${sel('chipStyle', 'Row details', [['full', 'Full (tiles · hand · W/L)'], ['compact', 'Compact (tiles only, rest on hover)']])}</div>
      ${ck('advLabel', '"Adventurers" label', D)}${ck('chipTile', '"· Tile N" after every name', D)}${ck('chipPhase', '"· Phase" on the current player\'s row', D)}
      ${ck('playerFrame', "Player frame in each player's colour", D)}
      <div class="${D ? 'dis' : ''}">${sel('leaderFrame', 'Leader', [['crown', 'Crown on the frame'], ['gold', 'Gold leader frame (v1.8)'], ['player', "Leader frame in their colour (v1.8)"], ['off', 'Nothing']])}</div>
      ${sl('crownSize', 'Crown size', 18, 44, 1, D || L.leaderFrame !== 'crown')}${sl('crownLight', 'Crown lightness', 0, 1, 0.05, D || L.leaderFrame !== 'crown')}
      ${ck('leaderCrown', '👑 before the leader\'s name', D)}${ck('chipArrow', '◄ after the active name', D)}
      <div class="${D ? 'dis' : ''}">${sel('chipActive', 'Active row', [['default', 'Game today (light)'], ['purple', 'Purple'], ['lilac', 'Light purple'], ['player', "Player's colour"]])}</div>
      ${sl('chipNameSize', 'Name size', 10, 20, 1, D)}${sl('chipSubSize', 'Detail size', 8, 14, 1, D)}${sl('chipManaSize', 'Mana size', 14, 30, 1, D)}

      <h2>Tile panel header</h2>
      ${ck('panelHead', 'Show the header', D)}${ck('panelName', 'Player name in it', D || !L.panelHead)}

      <h2>Tiles and tokens</h2>
      ${ck('cardWedge', 'Summon cards as wedges (tapered)', D)}${sl('cardWidth', 'Summon card width', 44, 66, 1, D || !L.cardWedge)}
      ${ck('keystone', 'Element tiles as wedges (v2.7)', D)}${sl('keyGap', 'Gap between tiles', 0, 8, 0.5, D || !L.keystone)}${sl('keyFrame', 'Frame round the art', 0, 8, 0.5, D || !L.keystone)}
      ${ck('colourTokens', "Tokens in each player's colour (from Blank.svg)", D)}${ck('tokenBase', 'Token base in their colour too', D || !L.colourTokens)}
      ${sl('tokenScale', 'Banner size', 0.5, 1.2, 0.05, D)}${sl('tokenOpacity', 'Banner opacity', 0.3, 1, 0.05, D)}
      ${ck('hpNum', 'HP numbers on summons', D)}${sl('hpNumSize', 'HP number size', 6, 14, 1, D || !L.hpNum)}
      ${ck('elemLabel', 'Element label on tiles (BEAST…)', D)}
      <div class="${D ? 'dis' : ''}">${sel('ownTint', "Claimed tiles", [['off', 'Element colour (game today)'], ['frame', "Tile frame in owner's colour"], ['tint', "Owner's colour wash"], ['color', 'Recolour the art'], ['glow', 'Glow from the edges']])}</div>
      ${ck('freeGrey', 'Unclaimed tiles: grey frame', D)}${sl('freeDesat', 'Unclaimed art desaturation', 0, 1, 0.05, D)}
      ${sl('ownTintAmt', 'Colour strength', 0.1, 0.9, 0.05, D || L.ownTint === 'off')}

      <h2>Settings</h2>
      <div class="btns"><button id="lb-lean">Reset to locked look</button><button id="lb-reset">Match game today</button><button class="go" id="lb-copy">Copy settings</button></div>
      <textarea id="lab-out" readonly></textarea>
      <div class="note">Lab only: the game is unchanged. Adjust, press Copy settings and paste it to Claude to plan the rebuild. Settings are remembered in this browser. Keys: Space = A/B with the game today, H = hide this panel.</div>
    </div>`;
    out();
    tag.textContent = `BOARD LAYOUT LAB v3.0 · ${today ? 'GAME TODAY' : 'NEW LOOK'} · saved game, no server`;
  }
  function out() { const t = document.getElementById('lab-out'); if (t) t.value = JSON.stringify({ boardLayout: L }, null, 1); }
  function refresh() { save(); build(); still(); }

  el.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.k) { const k = t.dataset.k; L[k] = t.type === 'checkbox' ? t.checked : (t.type === 'range' ? Number(t.value) : t.value); if (t.type === 'range') { t.nextElementSibling.textContent = t.value; save(); out(); still(); } else refresh(); }
    else if (t.dataset.lab) { LAB[t.dataset.lab] = t.value; if (t.dataset.lab === 'players' && Number(LAB.current) >= Number(LAB.players)) LAB.current = 0; refresh(); }
  });
  el.addEventListener('click', e => {
    const id = e.target.id || (e.target.closest('h1') && 'lab-h');
    if (id === 'lab-h') { LAB.min = !LAB.min; el.classList.toggle('min', LAB.min); save(); build(); still(); }
    else if (id === 'lb-lab') { LAB.look = 'lab'; refresh(); }
    else if (id === 'lb-today') { LAB.look = 'today'; refresh(); }
    else if (id === 'lb-lean') { Object.assign(L, LOCKED); refresh(); }
    else if (id === 'lb-reset') { Object.assign(L, TODAY); refresh(); }
    else if (id === 'lb-copy') { const t = document.getElementById('lab-out'); t.select(); try { navigator.clipboard.writeText(t.value); } catch (er) { document.execCommand('copy'); } e.target.textContent = 'Copied ✓'; setTimeout(() => { e.target.textContent = 'Copy settings'; }, 1200); }
  });
  window.addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test((e.target.tagName || ''))) return;
    if (e.code === 'Space') { e.preventDefault(); LAB.look = LAB.look === 'today' ? 'lab' : 'today'; refresh(); }
    else if (e.key === 'h' || e.key === 'H') { LAB.min = !LAB.min; el.classList.toggle('min', LAB.min); save(); build(); still(); }
  }, true);

  build();
  setTimeout(still, 150);
  window.addEventListener('resize', () => setTimeout(still, 200));
})();
