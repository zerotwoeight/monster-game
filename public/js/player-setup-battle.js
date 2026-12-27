// v0.6.14 (2026-12-03): two-tap Retreat restored (lost when an older copy was saved over v0.6.12); keeps the setup-waiting status bar.
// v0.5.90 (2026-11-28): battle picker banner reads STRONG / WEAK / NEUTRAL (no multiplier).
// player-setup-battle.js: split from the inline page script (L2). Loaded in order by player.html; all files share one global scope.
// ─── SETUP PHASE ─────────────────────────────────────────────────────────────

function renderSetupInstructions(isMyTurn) {
  updateStatusBar(isMyTurn);
  updateHandStrip(false);
  document.getElementById('main-content').classList.add('no-hand');
  document.getElementById('action-bar').classList.remove('visible');

  // Build a real board-accurate demo tile (Light / tile #7)
  const _demoEl   = 'Light';
  const _demoCol  = TYPE_COLOR[_demoEl];                         // '#e0c07a'
  const _demoBg   = `linear-gradient(160deg,color-mix(in srgb,${_demoCol} 62%,#10111e 38%),color-mix(in srgb,${_demoCol} 40%,#0c0d1a 60%))`;
  const _demoBdr  = `1px solid ${_demoCol}cc`;
  const _demoImg  = TILE_IMG[_demoEl];                           // '/img/tiles/tile-light.png'
  const _demoArt  = _demoImg
    ? `<div style="display:flex;align-items:center;justify-content:center;width:100%;flex:1;min-height:0;"><img src="${_demoImg}" style="width:100%;height:100%;object-fit:contain;display:block;" alt=""></div>`
    : `<div style="display:flex;align-items:center;justify-content:center;width:100%;flex:1;min-height:0;font-size:20px;line-height:1;text-shadow:0 0 8px currentColor;color:#fff;">${TYPE_ICON[_demoEl]||'✦'}</div>`;
  const _demoTile = `<div style="position:relative;display:inline-flex;flex-direction:column;align-items:center;flex-shrink:0;margin-top:20px;">
    <span style="position:absolute;top:-16px;left:50%;transform:translateX(-50%);font-size:10px;color:rgba(255,255,255,.85);line-height:1;white-space:nowrap;font-family:'Inter',system-ui,sans-serif;">7</span>
    <div style="width:70px;height:102px;border-radius:6px;border:${_demoBdr};background:${_demoBg};overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;padding:4px 3px 4px;">
      ${_demoArt}
      <span style="font-size:9px;font-weight:500;letter-spacing:.03em;text-transform:uppercase;text-align:center;line-height:1.2;margin-top:3px;color:${_demoCol};">${_demoEl}</span>
    </div>
  </div>`;

  const PANELS = [
    // Panel 0 — How to Play
    `<div class="setup-instr-title">How to Play</div>
     <div class="setup-instr-body">
       <p>This game runs on two screens: the Board View (the big screen everyone watches) and your Player View (what you're looking at now).</p>
       <p>The board shows every tile, who owns what, and where all the action is happening.</p>
       <div class="instr-tile-row">
         ${_demoTile}
         <div class="instr-tile-caption">Every tile has a number. Use it to find the tiles you can pick on your phone.</div>
       </div>
     </div>`,

    // Panel 1 — Setup & Game Play
    `<div class="setup-instr-title">Setup &amp; Game Play</div>
     <div class="setup-instr-body">
       <p>Before the first roll, each player stations up to 3 summons on unclaimed elemental tiles, for free.</p>
       <p>After setup, you roll each turn and choose one of 3 tiles to land on. Landing on a free tile lets you claim it. A gold glow on a card means it gets a home boost on that tile. Red means weak ground. Landing on an enemy tile starts a fight.</p>
     </div>`,

    // Panel 2 — The Game
    `<div class="setup-instr-title">The Game</div>
     <div class="setup-instr-body">
       <p>You start with <strong>40✦ Mana</strong>. It's both your life force and your money. It buys summons, heals fighters and pays to claim tiles.</p>
       <p>If your Mana hits zero, you're <strong>Sanctioned</strong>: no income, but you still get a Sanction turn, and once per game you can pay to Redeem and come back. Lose all your tiles and you're out. The last summoner standing wins outright.</p>
       <p>If the round limit runs out, the player with the most tiles takes the crown.</p>
       <p>Open the <strong>☰</strong> menu and tap <strong>How to Play</strong> any time to see the full rules and the element wheel.</p>
     </div>`
  ];

  const isLast = _setupPanelIdx === PANELS.length - 1;
  const dots = PANELS.map((_, i) =>
    `<div class="setup-instr-dot${i === _setupPanelIdx ? ' active' : ''}"></div>`
  ).join('');

  document.getElementById('main-content').innerHTML = `
    <div class="setup-instr-wrap">
      <div class="setup-instr-card">
        <div class="setup-instr-dots">${dots}</div>
        ${PANELS[_setupPanelIdx]}
        <button class="setup-instr-btn" onclick="${isLast ? 'dismissSetupInstructions()' : 'nextSetupPanel()'}">
          ${isLast ? "Let's Play" : 'Next'}
        </button>
      </div>
    </div>`;
}

function nextSetupPanel() {
  _setupPanelIdx++;
  render();
}

function dismissSetupInstructions() {
  _setupPanelIdx = 0;
  _setupClaimSeen = true;
  render();
}

let _tpSetupKey = null;   // v0.5.73: last setup_preview sent
// v0.6.25: smart default for the setup ring — the same scoring as the server's planAutoSetup()
// (server/07-sanction.js; keep the two in step), except finishing a 3-tile same-element run with a summon of that
// element is the best pick here (Tile Synergy); Auto Setup avoids giving anyone a whole run.
const _SETUP_ARCH = { guardian: 0, vanguard: 1, assailant: 2 };
function _setupScorer() {
  const n = G.board.length, mine = [];
  G.board.forEach((t, i) => { if (t.ownerId === myIdx) mine.push(i); });
  const runs = [];
  for (let i = 0; i < n; i++) {
    const a = G.board[i], b = G.board[(i + 1) % n], c = G.board[(i + 2) % n];
    if ([a, b, c].every(t => t.kind === 'element') && a.element === b.element && b.element === c.element) runs.push([i, (i + 1) % n, (i + 2) % n]);
  }
  const dist = (x, y) => { const d = Math.abs(x - y) % n; return Math.min(d, n - d); };
  const match = (m, el) => { const h = homeField(m, el); return h === 'boost' ? 0 : h === 'weak' ? 2 : 1; };
  return (m, pos) => {
    const mt = match(m, G.board[pos].element);
    const completes = mt === 0 && runs.some(r => r.includes(pos) && r.every(q => q === pos || mine.includes(q)));
    const spread = mine.length ? Math.min(...mine.map(q => dist(q, pos))) : 14;
    return (completes ? -10000 : 0) + mt * 100 - spread;
  };
}
const _setupHand = () => myHand.filter(m => m.hp > 0 && (m.canUse ?? true));
const _runFirst = x => x.sc < -5000 ? 0 : 1;   // finishing a run beats the Guardian → Vanguard → Assailant order
const _byArch = (a, b) => _runFirst(a) - _runFirst(b) || (_SETUP_ARCH[a.m.arch] ?? 3) - (_SETUP_ARCH[b.m.arch] ?? 3) || a.sc - b.sc;
function _setupBestPick() {        // { pos, iid } for the whole ring, or null
  const hand = _setupHand(), free = G.board.map((t, i) => i).filter(_isFreeTile);
  if (!hand.length || !free.length) return null;
  const score = _setupScorer();
  const c = hand.map(m => { const pos = free.reduce((b, p) => score(m, p) < score(m, b) ? p : b, free[0]); return { m, pos, sc: score(m, pos) }; }).sort(_byArch)[0];
  return { pos: c.pos, iid: c.m.iid };
}
function _setupBestFor(pos) {      // best summon for one tile (the one you're looking at)
  const hand = _setupHand(); if (!hand.length || !_isFreeTile(pos)) return null;
  const score = _setupScorer();
  const c = hand.map(m => ({ m, sc: score(m, pos) })).sort((a, b) => a.sc - b.sc || _byArch(a, b))[0];
  return { iid: c.m.iid };
}

function renderSetup() {
  const me = G.players[myIdx];
  // v0.5.12: ring-based setup — pick an open tile on the ring, then a summon from the hand strip
  updateStatusBar(true);
  const setupTurnKey = `${G.round}-${G.setupRound||1}-${G.setupTurnIdx||0}`;
  playSoundOnce('setupTurn', setupTurnKey, '/audio/Player-turn.mp3');
  // open on an empty tile at the start of each setup turn.
  // v0.6.25: on the tile Auto Setup would pick for your hand (home ground first, completing a run is best)
  if (_setupClaimTurnKey !== setupTurnKey) {
    _setupClaimTurnKey = setupTurnKey;
    const bp = _setupBestPick();
    if (bp) _setupCarouselIdx = bp.pos;
    else if (!_isFreeTile(_setupCarouselIdx)) _setupCarouselIdx = _nextFreeTile(_setupCarouselIdx, 1);
  }
  const sel = _setupCarouselIdx;
  const free = _isFreeTile(sel);
  // v0.5.73: the board's tile panel follows the open tile you're on
  const _tpKey = `${setupTurnKey}|${free ? sel : '-'}`;
  if (_tpSetupKey !== _tpKey) { _tpSetupKey = _tpKey; send('setup_preview', { tilePos: free ? sel : null }); }
  const el = G.board[sel] && G.board[sel].element;

  const _hintOn = typeof SGTour !== 'undefined' && !SGTour.isDone('setuphint');
  const _bestIid = (free && _hintOn) ? (_setupBestFor(sel) || {}).iid : null;
  updateHandStrip(true, {
    label: !myHand.length ? 'Your Hand' : free
      ? `Pick a summon for <b>Tile ${sel}</b> · <span style="color:${TYPE_COLOR[el]}">${el}</span>`
      : 'Pick an open tile first',
    tap: 'openSetupClaimDetail',
    opts: (m) => {
      if (!free) return { dim: true };
      const hf = homeField(m, el);
      // v0.6.25: while the setup hints are on, the best summon for this tile pulses gold
      const best = _bestIid != null && m.iid === _bestIid;
      return { typeAdvantage: hf === 'boost', typeWeak: hf === 'weak', best };
    },
  });
  document.getElementById('main-content').classList.remove('no-hand');
  document.body.classList.add('setup-compact');   // v0.5.13: tighter layout so the full ring fits on phones

  document.getElementById('main-content').innerHTML = `
    <div class="wc-wrap">
      <div class="wt-line wt-setup"><span class="wt-dot" style="--p:${me ? me.color : 'var(--gold)'}"></span><b>Your turn</b><span class="wt-doing">· place a summon</span><span class="wt-chip">Setup ${G.setupRound || 1}/3</span></div>
      ${buildBoardRing(sel, true, true)}
      ${!myHand.length ? '<div style="text-align:center;padding:12px 16px;color:var(--text-mute);font-size:13px;">No summons in hand — you must pass.</div>' : ''}
    </div>`;
  attachBoardRing();

  selectedIid = null;
  _pickerBar(free && myHand.length ? 'Tap a summon below to <b>claim</b>' : 'Tap the ring to pick an open tile',
    `<button class="action-btn secondary" onclick="doSetupPass()">Pass</button>`);
}

function _setupClaimAction(m) {
  const pos = _setupCarouselIdx;
  if (!_isFreeTile(pos)) return { label:'Claim', kind:'claim', disabled:true, reason:'Pick an open tile on the board first' };
  if (m.canUse === false) return { label:`Claim Tile ${pos}`, kind:'claim', disabled:true, reason:`🔒 Locked${m.conditionDesc ? ' — ' + m.conditionDesc : ''}` };
  return { label:`Claim Tile ${pos} · Free`, kind:'claim', run: (mm) => doSetupClaimTile(pos, mm.iid) };
}
// v0.5.44: shared Home / Weak / Neutral ground banner + highlighted card — setup, claim and swap all use it
function _groundBanner(m, el) {
  const hf = homeField(m, el);
  return hf === 'boost'
    ? `<div class="mu-banner strong"><span class="mu-big">▲ HOME BOOST</span><span class="mu-sub">${el} tile · +15% ATK &amp; DEF defending</span></div>`
    : hf === 'weak'
    ? `<div class="mu-banner weak"><span class="mu-big">▼ WEAK GROUND</span><span class="mu-sub">${el} tile · −15% DEF defending</span></div>`
    : `<div class="mu-banner neutral"><span class="mu-big" style="font-size:15px">NEUTRAL GROUND</span><span class="mu-sub">${el || ''} tile · no modifier</span></div>`;
}
function _groundSlide(m, el) {
  const hf = homeField(m, el);
  const body = _cardDetailBody(m).replace(renderCard(m, {size:'full', showCost:true}),
    renderCard(m, {size:'full', showCost:true, typeAdvantage: hf === 'boost', typeWeak: hf === 'weak'}));
  return _groundBanner(m, el) + body;
}
function _groundOpts(m, el) { const hf = homeField(m, el); return { typeAdvantage: hf === 'boost', typeWeak: hf === 'weak' }; }
function _setupClaimSlide(m) {
  const el = G.board[_setupCarouselIdx]?.element;
  if (!_isFreeTile(_setupCarouselIdx)) return _cardDetailBody(m);
  return _groundSlide(m, el);
}
function openSetupClaimDetail(i) {
  if (!_isFreeTile(_setupCarouselIdx)) return;   // hand is greyed until an open tile is picked
  openDetailSheet(myHand, i, _setupClaimAction, { title:`Claim Tile ${_setupCarouselIdx}`, renderItem: _setupClaimSlide,
    // v0.5.73: the board's tile panel shows the summon you're looking at on that tile
    onChange: m => send('setup_preview', { tilePos: _setupCarouselIdx, iid: m.iid }),
    onClose: () => { if (G && G.phase === 'setup' && G.currentPlayer === myIdx && _isFreeTile(_setupCarouselIdx)) send('setup_preview', { tilePos: _setupCarouselIdx }); } });
}
function doSetupClaimTile(pos, iid) {
  SFX.claim && SFX.claim();
  send('setup_claim', { iid, tilePos: pos });
  selectedIid = null;
}

function renderSetupWaiting() {
  const cp = G.players[G.currentPlayer];
  updateStatusBar(true);   // v0.6.12: status bar back on the setup waiting screen
  updateHandStrip(true);
  document.getElementById('main-content').classList.remove('no-hand');
  document.getElementById('action-bar').classList.remove('visible');

  // v0.5.11: ring follows the newest claim during setup until the viewer browses
  { const t = _ringFollowTarget(true); if (_ringFollow && t != null) _setupCarouselIdx = t; }

  document.getElementById('main-content').innerHTML = `
    <div class="wc-wrap">
      <div class="wt-line wt-setup">${_ringFollow
        ? `<span class="wt-dot" style="--p:${cp?.color}"></span><b style="color:${cp?.color}">${cp?.name || '?'}</b><span class="wt-doing">· ${G.autoSetupRunning ? 'auto setup' : 'placing'}</span>`
        : `<button class="wt-back" onclick="ringSetFollow(true)">Looking around · <b style="color:${cp?.color}">follow ${cp?.name || ''}</b></button>`}<span class="wt-chip">Setup ${G.setupRound || 1}/3</span></div>
      ${buildBoardRing(_setupCarouselIdx, true, false, true)}
    </div>`;
  attachBoardRing();
}


function doSetupPass() {
  send('setup_pass');
  selectedIid = null;
}

const _fk = (tag) => tag + ':' + G.round + ':' + G.turnCount + ':' + G.currentPlayer;   // v0.6.04: compact fan focus key per visit
function _hfCard(m, opts, badge) { return renderCard(m, Object.assign({ size:'full', showCost:false }, opts)) + (badge || ''); }
function _hfFee(m, me) { const fee = m.claimFee ?? m.cost; return `<span class="sf-badge ${!canSpend(fee) ? 'short' : 'price'}">${!canSpend(fee) ? 'short ' + shortBy(fee) : fee}✦</span>`; }

function renderClaim() {
  const me = G.players[myIdx];
  updateStatusBar(true);
  updateHandStrip(false);   // v0.5.09: picker row already shows the hand
  document.getElementById('main-content').classList.add('no-hand');

  const tile = G.board[me.position];
  // v0.6.04: compact fan instead of the scrolling row. v0.6.24: one-line title like the Shop (the backdrop shows the element)
  document.getElementById('main-content').innerHTML = `<div class="hf-wrap">
    <div class="sf-title"><h2>Claim</h2><span>Tile ${me.position} · station a summon</span></div>
    ${myHand.length ? fanHTML('hf-claim') : ''}</div>`;
  fanMount(_fk('claim'), 'hf-claim', myHand, {
    card: (m) => _hfCard(m, { dim: !canSpend(m.claimFee ?? m.cost) || !(m.canUse ?? true), ..._groundOpts(m, tile && tile.element) }, _hfFee(m, me)),
    onFront: (i) => openClaimDetail(i),
    onFocus: (i) => { _claimBgHint(myHand[i], tile && tile.element); selectedIid = myHand[i] ? myHand[i].iid : null; _clmBtn(); },
  });
  _claimBg(tile && tile.element);   // v0.6.06: tile art as the backdrop behind the fan
  _claimBgHint(myHand[fanFocusIndex(_fk('claim')) || 0], tile && tile.element);
  const _f = myHand[fanFocusIndex(_fk('claim')) || 0];
  selectedIid = _f ? _f.iid : null;
  // v0.6.24: quick Claim beside Skip, acts on the card in front (same as Shop Buy / battle Attack)
  _pickerBar(myHand.length ? '' : 'No summons in hand',
    `<button class="action-btn secondary hf-btn sf-skip" onclick="send('skip_claim')">Skip</button>` +
    (myHand.length ? `<button class="action-btn primary hf-btn sf-buy" id="hf-claim-btn" onclick="_quickClaim()"></button>` : ''));
  _clmBtn();
}
// v0.6.24: label / state of the quick Claim button for the card in front
function _clmState(m) {
  const me = G.players[myIdx], fee = m ? (m.claimFee ?? m.cost) : 0;
  if (!m) return { ok:false, t:'Claim' };
  if (m.hp <= 0) return { ok:false, t:'Out' };
  if (!(m.canUse ?? true)) return { ok:false, t:'Locked' };
  if (!canSpend(fee)) return { ok:false, t:`Short ${shortBy(fee)}✦` };
  return { ok:true, t:`Claim · ${fee}✦` };
}
function _clmBtn() {
  const b = document.getElementById('hf-claim-btn'); if (!b) return;
  const s = _clmState(myHand.find(x => x.iid === selectedIid));
  b.disabled = !s.ok; b.textContent = s.t;
}
function _quickClaim() {
  const m = myHand.find(x => x.iid === selectedIid);
  if (!_clmState(m).ok) return;
  doClaim();
}

// v0.6.06: Claim backdrop — the tile's art behind the fan (CLAIM_BG tuned in shop-lab v1.4).
// The frame glows gold on home ground / red on weak ground for the card in front.
const CLAIM_BG = { hint:true, bw:0.95, bh:0.93, by:0, br:0.85, sat:1, blur:0, fade:0.55, glow:0.8 };   // v0.6.07: shop-lab v1.6 values; Own tile shares them
function _claimBg(el, stageId, note) {
  const st = document.getElementById(stageId || 'hf-claim'); if (!st || !el || !TILE_IMG[el]) return;
  const B = CLAIM_BG, d = document.createElement('div');
  d.id = 'hf-tbg'; d.className = 'hf-tbg';
  d.style.cssText = `--tc:${TYPE_COLOR[el]};width:${B.bw*100}%;height:${B.bh*100}%;margin-top:${B.by}px;--br:${B.br};--sat:${B.sat};--blur:${B.blur};--fade:${B.fade};--glow:${B.glow}`;
  d.innerHTML = `<div class="art" style="background-image:url('${TILE_IMG[el]}')"></div><div class="fade"></div><div class="hint"></div><div class="tl">${String(el).toUpperCase()}${note || ''}</div>`;
  st.insertBefore(d, st.firstChild);
}
function _claimBgHint(m, el) {
  const t = document.getElementById('hf-tbg'); if (!t || !CLAIM_BG.hint) return;
  const g = m ? homeField(m, el) : null;
  t.classList.toggle('home', g === 'boost'); t.classList.toggle('weak', g === 'weak');
  t.querySelector('.hint').textContent = g === 'boost' ? 'HOME GROUND · +15% DEF / ATK' : g === 'weak' ? 'WEAK GROUND · −15% DEF' : '';
}

// ─── PICKER CONTEXTS ON THE SHARED SHEET (v0.5.08) ──────────────────────────
function _pickerBar(hintHtml, buttonsHtml) {
  const ab = document.getElementById('action-bar');
  ab.classList.add('visible');
  ab.innerHTML = `<div class="shop-tap-hint">${hintHtml}</div>${buttonsHtml}`;
}

// CLAIM
function _claimAction(m) {
  const me = G.players[myIdx];
  const fee = m.claimFee ?? m.cost;   // v0.5.63: Claim fee (deploy), not the buy price
  const label = `Claim · ${fee} ✦`;
  if (m.canUse === false) return { label, kind:'claim', disabled:true, reason:`🔒 Locked${m.conditionDesc ? ' — ' + m.conditionDesc : ''}` };
  if (!canSpend(fee)) return { label, kind:'claim', disabled:true, reason:`Need ${shortBy(fee)} more ✦ (keep 1✦ · you have ${me.mana})` };
  const t = G.board[me.position];
  return { label, kind:'claim', hint: t && t.element ? `Station on Tile ${me.position} · ${t.element}` : '', run: (mm) => { selectedIid = mm.iid; doClaim(); } };
}
function openClaimDetail(i) { const t = G.board[G.players[myIdx].position]; openDetailSheet(myHand, i, _claimAction, { title:'Claim Tile', renderItem: m => _groundSlide(m, t && t.element) }); }   // v0.5.44

// BATTLE — viewing a card previews it on the board; dismissing clears the preview
function _battleDefender() { const me = G.players[myIdx]; const t = G.board[me.position]; return t ? t.summon : null; }
function _battleAction(m) {
  const d = _battleDefender();
  let hint = '';
  if (d) { const e = typeEff(m, d.type); hint = `${e.label} vs ${d.name} (${d.hp}/${d.maxHp} HP)`; }
  return { label:'Attack!', kind:'battle', hint, run: (mm) => { selectedIid = mm.iid; doAttack(); } };
}
function _battleSlide(m) {
  const d = _battleDefender();
  if (!d) return _cardDetailBody(m);
  const e = typeEff(m, d.type);
  const banner = e.cls === 'strong'
    ? `<div class="mu-banner strong"><span class="mu-big">▲ STRONG</span><span class="mu-sub">vs ${d.name} (${d.type})</span></div>`
    : e.cls === 'weak'
    ? `<div class="mu-banner weak"><span class="mu-big">▼ WEAK</span><span class="mu-sub">vs ${d.name} (${d.type})</span></div>`
    : `<div class="mu-banner neutral"><span class="mu-big" style="font-size:15px">NEUTRAL</span><span class="mu-sub">vs ${d.name} (${d.type})</span></div>`;
  // swap the plain card for one carrying the glow / tint
  const body = _cardDetailBody(m).replace(renderCard(m, {size:'full', showCost:true}),
    renderCard(m, {size:'full', showCost:true, typeAdvantage: e.cls==='strong', typeWeak: e.cls==='weak'}));
  return banner + body;
}
function openBattleDetail(i) {
  openDetailSheet(myHand, i, _battleAction, {
    title:'Choose Attacker',
    renderItem: _battleSlide,
    onChange: (m) => { selectedIid = m.iid; send('preview_attacker', { iid: m.iid }); },
    onClose:  () => {   // v0.6.04: the attacker is the fan's front card — bring the card last viewed to the front
      if (G && G.phase === 'resolve:battle' && G.currentPlayer === myIdx) {
        const i = myHand.findIndex(m => m.iid === selectedIid);
        if (i >= 0 && _hf[_fk('battle')]) _hf[_fk('battle')].focus = i;
        setTimeout(render, 0);
      }
    },
  });
}

// TEMPLE v2 (v0.5.69): offer a summon → its element's Ascendant. Rares, Support and Ascendants can't be offered.
function _templeCanOffer(m) { return !!(m && m.type && !m.isSpecial && m.rarity !== 'rare' && m.rarity !== 'support' && G.pendingTemple && G.pendingTemple.ascendants && G.pendingTemple.ascendants[m.type]); }
function _templeOfferable() { return myHand.filter(_templeCanOffer); }
// v0.6.46: one of each Ascendant — a claimed one is still shown, greyed with "Claimed", and can't be offered
function _templeClaimed(m) { const a = m && G.pendingTemple && G.pendingTemple.ascendants && G.pendingTemple.ascendants[m.type]; return !!(a && a.taken); }
function _templeSlide(m) {
  const asc = G.pendingTemple.ascendants[m.type];
  const me = G.players[myIdx], cost = G.pendingTemple.cost, left = me.mana - cost;
  const cond = asc.canUse
    ? `<div class="tp-cond ok">✅ Unlocked: ${asc.conditionDesc || 'ready to use'}</div>`
    : `<div class="tp-cond no">❌ Not yet: ${asc.conditionDesc}. You can still take it; it stays locked until then.</div>`;
  if (_templeClaimed(m)) return `<div class="tp-slide">
    <div class="tp-q">${asc.name} is claimed</div>
    <div class="tp-trade"><div class="tp-give">${renderCard(m, {size:'full'})}</div><div class="tp-arrow">➜</div><div class="tp-get" style="position:relative">${renderCard(asc, {size:'full', dim:true})}<span class="sf-badge short" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:14px">Claimed</span></div></div>
    <div class="tp-info">The Temple holds one of each Ascendant. It comes back if ${asc.name} is destroyed.</div>
  </div>`;
  const tally = !canSpend(cost)
    ? `<div class="tp-tally bad"><span>${me.mana}✦</span><span class="op">−</span><span class="c">${cost}✦</span><span class="op">=</span><span>short ${shortBy(cost)}✦</span></div>`
    : `<div class="tp-tally"><span>${me.mana}✦</span><span class="op">−</span><span class="c">${cost}✦</span><span class="op">=</span><span>${left}✦</span></div>`;
  return `<div class="tp-slide">
    <div class="tp-q">Offer ${m.name}?</div>
    <div class="tp-trade"><div class="tp-give">${renderCard(m, {size:'full'})}</div><div class="tp-arrow">➜</div><div class="tp-get">${renderCard(asc, {size:'full'})}</div></div>
    <div class="tp-info"><span class="tp-ab">${asc.special || asc.name}</span> · ${asc.specialDesc || ''}${cond}</div>
    ${tally}
  </div>`;
}
function _templeAction(m) {
  const me = G.players[myIdx], cost = G.pendingTemple.cost;
  const label = `Offer · ${cost} ✦`;
  const alt = { label:'Leave Temple', run: () => doTempleLeave() };
  if (_templeClaimed(m)) return { label:'Claimed', kind:'gold', disabled:true, reason:'This Ascendant is already claimed', alt };
  if (!canSpend(cost)) return { label, kind:'gold', disabled:true, reason:`Need ${shortBy(cost)} more ✦ (keep 1✦ · you have ${me.mana})`, alt };
  return { label, kind:'gold', alt, run: (mm) => doTempleOffer(mm.iid) };
}
function openTempleOfferDetail(i) {
  openDetailSheet(_templeOfferable(), i, _templeAction, { title:'Temple Offering', renderItem:_templeSlide,
    onChange: m => send('temple_preview', { iid: m.iid }),          // the board mirrors the card being looked at
    onClose: () => send('temple_preview', { iid: null }) });
}

// ─── NOTIFICATION OVERLAY ────────────────────────────────────────────────────
function renderNotification(notif) {
  if (notif && notif.kind === 'omen') { renderOmenNotification(notif); return; }   // v0.5.38
  updateStatusBar(false);
  updateHandStrip(false);
  document.getElementById('main-content').classList.add('no-hand');
  document.getElementById('action-bar').classList.remove('visible');

  const ts = TIER_STYLE[notif.tier] || TIER_STYLE.low;
  const wcSvg = WILD_CARD_ART[notif.cardId] || '';
  const wcPng = `/img/wildcards/wc-${String(notif.cardId).replace(/_/g,"-")}.webp`;

  document.getElementById('main-content').innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;padding:22px 20px 28px;gap:16px;text-align:center">
      <div style="font-size:10px;letter-spacing:.22em;text-transform:uppercase;color:var(--text-mute);font-family:'Cinzel',serif">🃏 Wild Card</div>
      <div style="font-size:13px;color:var(--text-mute)">
        Targeted by <span style="color:${notif.castByColor||ts.color};font-weight:700">${notif.castByName}</span>
      </div>

      <div onclick="_dismissNotif()"
        style="position:relative;width:160px;height:224px;border-radius:12px;border:2px solid ${ts.color};
               background:linear-gradient(160deg,${ts.color}28,${ts.color}08);
               overflow:hidden;cursor:pointer;box-shadow:0 0 28px ${ts.glow},0 4px 24px rgba(0,0,0,.5);
               flex-shrink:0;-webkit-tap-highlight-color:transparent">
        <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;opacity:.85">${wcSvg}</div>
        <img src="${wcPng}" onerror="this.style.display='none'"
          style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block">
        <div style="position:absolute;bottom:0;left:0;right:0;
                    background:linear-gradient(to top,rgba(8,8,18,.96) 55%,transparent);
                    padding:10px 10px 12px;text-align:center">
          <div style="font-size:13px;font-family:'Cinzel',serif;font-weight:700;color:${ts.color};margin-bottom:3px">${notif.cardName}</div>
          <div style="font-size:9px;letter-spacing:.14em;color:${ts.color};opacity:.65;text-transform:uppercase">${ts.label}</div>
        </div>
        <div style="position:absolute;top:8px;right:9px;font-size:8px;letter-spacing:.1em;color:${ts.color};opacity:.55;text-transform:uppercase;font-family:'Cinzel',serif"></div>
      </div>

      <div style="background:var(--surface);border:1px solid ${ts.color}44;border-radius:10px;
                  padding:13px 18px;max-width:280px;width:100%;font-size:13px;color:var(--text);line-height:1.65;text-align:center">
        ${notif.cardDesc}
      </div>
      <button id="notif-dismiss-btn" onclick="_dismissNotif()"
        style="width:100%;max-width:280px;min-height:52px;border-radius:12px;border:1px solid ${ts.color};
               background:linear-gradient(135deg,${ts.color}38,${ts.color}14);color:var(--text);
               font-family:'Cinzel',serif;font-size:15px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;
               cursor:pointer;box-shadow:0 0 18px ${ts.glow};-webkit-tap-highlight-color:transparent">Dismiss</button>
    </div>`;
}
// v0.5.15: explicit Dismiss button (card tap still works); guard against double-send
function _dismissNotif() {
  const b = document.getElementById('notif-dismiss-btn');
  if (b) { if (b.disabled) return; b.disabled = true; b.style.opacity = '.5'; b.textContent = 'Dismissing…'; }
  send('dismiss_notification');
}

// ─── BATTLE RESULT CLASH ─────────────────────────────────────────────────────
let _setupClaimSeen        = false; // true after player dismisses setup instructions (resets each new game)
let _setupPanelIdx         = 0;    // which panel of the setup walkthrough is showing (0/1/2)
let _elimWarnSeen          = false; // true after player acknowledges elimination warning this turn
let _elimWarnTurn          = -1;    // tracks which turnCount the warning was shown for
let _battleResultTimer     = null;
let _battleResultLbId      = null;
const _rvWatchDone = {}; let _rvWatchTimer = null;   // v0.6.43: watcher hold during staggered fights
let _battleResultDismissed = false;
let _battleResultPending   = false; // true = personal result is showing; hold render() until dismissed

// ─── BATTLE MUSIC ────────────────────────────────────────────────────────────
const _battleAudio = new Audio('/audio/battle.mp3');
_battleAudio.loop = false;
const BATTLE_MUSIC_BASE = 0.55;
_battleAudio.volume = BATTLE_MUSIC_BASE * _musicLvl();
let _battleMusicKey = null; // tracks which battle we played music for (prevent re-trigger on rebroadcast)
// v0.5.39: phones (iOS especially) only let an <audio> start from a socket message if it was started once inside a tap.
// Prime the battle track silently on the first tap so it can play when the battle screen opens.
(() => {
  const prime = () => {
    if (!_battleAudio.paused) return;
    _battleAudio.muted = true;
    const p = _battleAudio.play();
    const done = () => { _battleAudio.pause(); _battleAudio.currentTime = 0; _battleAudio.muted = false; };
    if (p && p.then) p.then(done).catch(() => { _battleAudio.muted = false; }); else done();
  };
  document.addEventListener('click', prime, { once: true, capture: true });
})();

function _tryPlayBattleMusic() {
  if (!G || myIdx === null) return;
  if (G.phase !== 'resolve:battle') return;
  if (G.currentPlayer !== myIdx) return; // only the attacker hears it
  const key = `${G.currentPlayer}-${G.turnCount}`;
  if (_battleMusicKey === key) return;  // already played for this attack
  _battleMusicKey = key;
  if (_musicLvl() <= 0) return;
  _battleAudio.volume = BATTLE_MUSIC_BASE * _musicLvl();
  _battleAudio.currentTime = 0;
  _battleAudio.play().catch(() => {});
}

function _stopBattleMusic() {
  if (_battleAudio.paused) return;
  // Fade out over 1200ms then stop
  const startVol = _battleAudio.volume;
  const step = 50; // ms per tick
  const ticks = 1200 / step;
  let n = 0;   // v0.6.59: count the ticks. iPad / iPhone ignore a page's volume, so waiting for it to reach 0 never ended
  const fade = setInterval(() => {
    if (_battleAudio.paused) { clearInterval(fade); return; }
    if (++n >= ticks) {
      _battleAudio.volume = 0;
      _battleAudio.pause();
      _battleAudio.currentTime = 0;
      _battleAudio.volume = startVol; // restore for next play
      clearInterval(fade);
    } else {
      _battleAudio.volume = startVol * (1 - n / ticks);
    }
  }, step);
}

// ─── Lottie hit animation helpers (battle clash, player view) ────────────────

function playCardHitAnim(cardEl, animFile, o) { drawHit(cardEl, animFile, 260, o); }   // v0.6.61: drawHit is shared with the board (common.js)

let _battleAnimLbId = null;
// v0.6.23: battle cards play their loops (user: "a fun spot to see the animations"). Runs after the caller has drawn.
function _btAnimSoon(sel) { setTimeout(() => document.querySelectorAll(sel + ' .mc-art img[data-mid]').forEach(img => sgArtAnim(img, true, 0)), 0); }
function renderBattleResult() {
  _btAnimSoon('#main-content');
  _stopBattleMusic(); // cut battle music as clash animation begins
  updateStatusBar(false);
  updateHandStrip(false);
  document.getElementById('main-content').classList.add('no-hand');
  document.getElementById('action-bar').classList.remove('visible');

  const lb = G.lastBattle;
  if (!lb) { render(); return; }

  // v0.6.43: a phone NOT in a staggered fight used to play the whole result at once — HP drained and "Victory!" while the
  // board was on round 1 (playtest MH4M 2026-12-10). Hold a plain screen while the rounds play; the result follows
  // 2.5 s after the board's last strike.
  const _RV = G.battleReveal;
  if (_RV && myIdx !== _RV.attIdx && myIdx !== _RV.defIdx) {
    const doneAt = _RV.done ? (_rvWatchDone[_RV.seq] || (_rvWatchDone[_RV.seq] = Date.now())) : 0;
    if (!doneAt || Date.now() - doneAt < 2500) {
      clearTimeout(_rvWatchTimer); _rvWatchTimer = setTimeout(() => { try { if (G && G.phase === 'resolve:battle_result') renderBattleResult(); } catch (e) {} }, 400);
      // v0.6.65: built once per fight; between strikes only the "Round N" line changes (rebuilding made both cards fade out and in)
      const mc0 = document.getElementById('main-content');
      const rnTxt = _RV.done ? 'Final strike' : 'Round ' + Math.min((_RV.shown || 0) + 1, _RV.rounds || 1);
      const hold = mc0 && mc0.querySelector(':scope > .rv-hold');
      if (hold && hold.dataset.k === 'w' + _RV.seq) { const r = hold.querySelector('.rv-rn'); if (r && r.textContent !== rnTxt) r.textContent = rnTxt; return; }
      const aP = G.players[lb.attackerIdx], dP = lb.defOwnerIdx != null ? G.players.find(p => p.idx === lb.defOwnerIdx) : null;
      const aH = lb.attHpBefore != null ? lb.attHpBefore : lb.attM.hp, dH = lb.defHpBefore != null ? lb.defHpBefore : lb.defM.hp;
      mc0.innerHTML = `
    <div class="p-clash-wrap rv-hold" data-k="w${_RV.seq}">
      <div style="font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--text-mute);font-family:'Cinzel',serif;">⚔ Battle</div>
      <div class="p-clash-arena">
        <div class="p-clash-side left"><div class="p-clash-label">Attacker</div><div class="p-clash-name" style="color:${aP?.color||'var(--text)'}">${aP?.name||'?'}</div>
          <div class="p-clash-hit">${renderCard({...lb.attM, hp:aH},{size:'full',showCost:false})}</div></div>
        <div class="p-clash-mid"><div class="p-clash-vs">VS</div>
          <div style="font:600 11px Inter,sans-serif;color:var(--text-mute);text-align:center;margin-top:8px;line-height:1.4"><span class="rv-rn">${rnTxt}</span><br>watch the board</div></div>
        <div class="p-clash-side right"><div class="p-clash-label">Defender</div><div class="p-clash-name" style="color:${dP?.color||'var(--text-dim)'}">${dP?.name||'?'}</div>
          <div class="p-clash-hit">${renderCard({...lb.defM, hp:dH},{size:'full',showCost:false})}</div></div>
      </div>
    </div>`;
      return;
    }
  }

  // Guard: don't reset the animation if the same battle is already playing or dismissed
  const lbId = `${lb.attackerIdx}-${lb.defOwnerIdx}-${lb.outcome}-${lb.atkDmg}-${lb.defDmg}`;
  if (_battleResultLbId === lbId) {
    // v0.5.23: already dismissed but the server is still on battle_result — show the waiting
    // screen instead of returning early (that left the old result on screen, so "Got it"
    // looked like it did nothing and had to be tapped again and again).
    if (_battleResultDismissed) { renderWaiting(); return; }
    if (_battleResultTimer !== null) return;
    if (_battleAnimLbId === lbId && document.querySelector('#main-content .p-clash-wrap')) return;   // v0.5.51: watchers — don't restart the sequence on every update
  }
  if (_battleResultLbId !== lbId) { _battleResultDismissed = false; _battleResultPending = false; }
  _battleResultLbId = lbId; _battleAnimLbId = lbId;
  if (_battleResultTimer) { clearTimeout(_battleResultTimer); _battleResultTimer = null; }

  const attPlayer = G.players[lb.attackerIdx];
  const defPlayer = lb.defOwnerIdx != null ? G.players.find(p => p.idx === lb.defOwnerIdx) : null;
  const eff = lb.attM && lb.defM ? typeEff(lb.attM, lb.defM.type) : null;
  const isAttacker = myIdx === lb.attackerIdx;
  const isDefender = myIdx === lb.defOwnerIdx;
  // v0.5.51: start both cards at their pre-battle HP (server v1.0.138 sends it; older servers → estimate)
  const _attHp0 = lb.attHpBefore != null ? lb.attHpBefore : Math.min(lb.attM.maxHp, lb.attM.hp + (lb.defDmg||0));
  const _defHp0 = lb.defHpBefore != null ? lb.defHpBefore : Math.min(lb.defM.maxHp, lb.defM.hp + (lb.atkDmg||0));

  // Phase 1: always show the clash animation for everyone
  const outcomeLabel = { attacker_wins:'Victory!', defender_wins:'Defender wins!', mutual:'Mutual!', stalemate:'Stalemate' }[lb.outcome] || lb.outcome;
  const outcomeColor = { attacker_wins:'#5dc97d', defender_wins:'#7f92e8', mutual:'#e0b050', stalemate:'#9184d9' }[lb.outcome] || 'var(--gold-glow)';
  // v0.6.65: a watcher already has both cards on screen — carry them over, so the result follows without a fade or an art reload
  const _held = _RV ? [...document.querySelectorAll(`#main-content > .rv-hold[data-k="w${_RV.seq}"] .p-clash-hit`)].map(h => [...h.children]) : [];
  document.getElementById('main-content').innerHTML = `
    <div class="p-clash-wrap${_held.length === 2 ? ' no-in' : ''}">
      <div style="font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--text-mute);font-family:'Cinzel',serif;">⚔ Battle Result</div>
      <div class="p-clash-arena">
        <div class="p-clash-side left">
          <div class="p-clash-label">Attacker</div>
          <div class="p-clash-name" style="color:${attPlayer?.color||'var(--text)'}">${attPlayer?.name||'?'}</div>
          <div class="p-clash-hit">${renderCard({...lb.attM, hp:_attHp0},{size:'full',showCost:false})}</div>
          ${lb.defDmg > 0 ? `<div class="p-clash-dmg">-${lb.defDmgRaw != null ? lb.defDmgRaw : lb.defDmg}${lb.overkill && lb.overkill.def ? ' OVERKILL!' : ''}</div>` : `<div class="p-clash-dmg zero">—</div>`}
        </div>
        <div class="p-clash-mid">
          <div class="p-clash-proj atk">⚔ ${lb.atkDmgRaw != null ? lb.atkDmgRaw : lb.atkDmg}${lb.overkill && lb.overkill.att ? ' · OVERKILL!' : ''}</div>
          <div class="p-clash-vs">VS</div>
          <div class="p-clash-proj def-proj">🛡 ${lb.defDmg}</div>
          ${eff ? `<div class="p-clash-eff">${eff.label}</div>` : ''}
          <div class="p-clash-outcome" style="color:${outcomeColor}">${outcomeLabel}</div>
        </div>
        <div class="p-clash-side right">
          <div class="p-clash-label">Defender</div>
          <div class="p-clash-name" style="color:${defPlayer?.color||'var(--text-dim)'}">${defPlayer?.name||'?'}</div>
          <div class="p-clash-hit">${renderCard({...lb.defM, hp:_defHp0},{size:'full',showCost:false})}</div>
          ${lb.atkDmg > 0 ? `<div class="p-clash-dmg">-${lb.atkDmg}</div>` : `<div class="p-clash-dmg zero">—</div>`}
        </div>
      </div>
    </div>`;

  if (_held.length === 2) document.querySelectorAll('#main-content .p-clash-hit').forEach((h, i) => h.replaceChildren(..._held[i]));

  // ── v0.5.51: strike sequence — attacker hits → defender HP drains → counter → attacker HP drains → outcome ──
  // (Stormtalon defending strikes first.) Each strike: projectile, Lottie hit, shake, damage pop, HP tween.
  const mc = document.getElementById('main-content');
  const stormtalonDefending = lb.defM && lb.defM.id === 'stormtalon';
  const sideEl = side => mc && mc.querySelector(`.p-clash-side.${side}`);
  const tweenHp = (side, m, from, to) => {
    const el = sideEl(side); if (!el) return;
    const fill = el.querySelector('.mc-hp-fill'), num = el.querySelector('.mc-hp-num');
    const pct = v => Math.max(0, Math.min(100, Math.round(v / m.maxHp * 100)));
    if (fill) { fill.style.width = pct(to) + '%'; if (to / m.maxHp < .35) fill.style.background = '#b05050'; }
    if (num) {
      const t0 = performance.now(), dur = 700;
      const step = now => {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        num.textContent = `${Math.max(0, Math.round(from + (to - from) * e))}/${m.maxHp}`;
        if (k < 1 && num.isConnected) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  };
  // strike(by): 'att' hits the right card, 'def' hits the left card
  const strike = by => {
    if (!mc || !mc.isConnected) return;
    const target = by === 'att' ? 'right' : 'left';
    const dmg    = by === 'att' ? lb.atkDmg : lb.defDmg;
    const proj = mc.querySelector(by === 'att' ? '.p-clash-proj.atk' : '.p-clash-proj.def-proj');
    if (proj) proj.classList.add('go');
    setTimeout(() => {
      const el = sideEl(target); if (!el || !el.isConnected) return;
      const hit = el.querySelector('.p-clash-hit');
      const anim = typeof lottie !== 'undefined' ? getHitAnim(by === 'att' ? lb.attM : lb.defM) : null;
      if (hit) { if (anim && dmg > 0) playCardHitAnim(hit, anim, { m: by === 'att' ? lb.attM : lb.defM, dir: by === 'att' ? 1 : -1, dmg, over: lb.overkill && lb.overkill[by], shield: strikeShield(lb, by === 'att' ? 'def' : 'att') }); hit.classList.remove('go'); void hit.offsetWidth; hit.classList.add('go'); }
      const pop = el.querySelector('.p-clash-dmg'); if (pop) pop.classList.add('go');
      if (by === 'att') tweenHp('right', lb.defM, _defHp0, lb.defM.hp);
      else              tweenHp('left',  lb.attM, _attHp0, lb.attM.hp);
    }, 350);
  };
  const first  = stormtalonDefending ? 'def' : 'att';
  const second = stormtalonDefending ? 'att' : 'def';
  const secondHappens = stormtalonDefending ? lb.atkDmg > 0 : lb.defDmg > 0;
  const T1 = 900, T2 = 2100, tOut = secondHappens ? 3200 : 2200;
  setTimeout(() => strike(first), T1);
  if (secondHappens) setTimeout(() => strike(second), T2);
  setTimeout(() => { const o = mc && mc.querySelector('.p-clash-outcome'); if (o) o.classList.add('go'); }, tOut);

  // Phase 2: attacker/defender get a personal result screen after the outcome lands
  if (isAttacker || isDefender) {
    _battleResultPending = true; // block render() immediately so phase change can't skip us
    _battleResultTimer = setTimeout(() => {
      _battleResultTimer = null;
      _renderPersonalBattleResult(lb, isAttacker);
    }, tOut + 1400);
  }
}

// v0.6.35: one damage formula line per strike, as the user wrote it — "50 × ATK amount ÷ DEF amount = Dmg Given / Taken".
// From server lastBattle.strikes[i].calc (v1.0.240; damage buffs folded into the ATK amount). Given = my summon struck.
function _battleFormulaLine(rec, mySide) {
  if (!rec || !rec.calc) return '';
  const c = rec.calc, given = rec.by === mySide, col = given ? '#ffd77a' : '#ff8a7a';
  const after = rec.dmg !== c.dmg ? ` <span style="color:var(--text-mute)">→ ${rec.dmg}</span>` : '';
  const mine = v => `<span style="color:#fff;font-size:18px;font-weight:800">${v}</span>`;   // v0.6.37: the number my die made — white, bigger
  return `<div style="font:600 14px Inter,sans-serif;color:${col};white-space:nowrap">${rec.flurry ? 'Flurry · ' : ''}50 × ${given ? mine(c.atk) : c.atk} ÷ ${given ? c.def : mine(c.def)} = ${c.dmg}${after} <span style="font-weight:700">Dmg ${given ? 'Given' : 'Taken'}</span></div>`;
}

function _renderPersonalBattleResult(lb, isAttacker) {
  _btAnimSoon('#main-content');   // v0.6.23
  const mc = document.getElementById('main-content');
  if (!mc) return; // _battleResultPending already blocks render(), so phase check is unnecessary
  if (!G || !G.players || !lb) { _battleResultPending = false; return; } // v0.5.89: state not back yet after a rejoin — skip the result, next state renders normally

  const attPlayer = G.players[lb.attackerIdx];
  const defPlayer = lb.defOwnerIdx != null ? G.players.find(p => p.idx === lb.defOwnerIdx) : null;
  const eff       = lb.attM && lb.defM ? typeEff(lb.attM, lb.defM.type) : null;
  const myMonster    = isAttacker ? lb.attM : lb.defM;
  const theirMonster = isAttacker ? lb.defM : lb.attM;
  const opponent     = isAttacker ? defPlayer : attPlayer;
  const myDmgTaken   = isAttacker ? lb.defDmg : lb.atkDmg;
  const theirDmgTaken= isAttacker ? lb.atkDmg : lb.defDmg;

  let personalOutcome;
  if      (lb.outcome === 'stalemate')     personalOutcome = 'stalemate';
  else if (lb.outcome === 'mutual')        personalOutcome = 'mutual';
  else if (lb.outcome === 'attacker_wins') personalOutcome = isAttacker ? 'win' : 'loss';
  else                                     personalOutcome = isAttacker ? 'loss' : 'win';

  const cfg = {
    win:       { icon:'🏆', headline:'Victory!',  accent:'#5dc97d', glow:'rgba(93,201,125,0.15)',  sub:'You won the battle!' },
    loss:      { icon:'💀', headline:'Defeated!', accent:'#e05252', glow:'rgba(224,82,82,0.15)',   sub: isAttacker ? 'Your summon was destroyed. You can contest the tile next turn.' : 'Your summon was destroyed.' },
    stalemate: { icon:'⚔️', headline:'Stalemate', accent:'#9184d9', glow:'rgba(145,132,217,0.15)', sub: isAttacker ? 'Both summons survived. You can contest the tile next turn.' : 'Both summons survived.' },
    mutual:    { icon:'💥', headline:'Mutual!',   accent:'#e0b050', glow:'rgba(224,176,80,0.15)',  sub:'Both summons were destroyed.' },
  }[personalOutcome];

  // v0.5.05: effects that happened to/for MY side (my abilities + things done to me)
  const mySide = isAttacker ? 'att' : 'def';
  const myFx = (Array.isArray(lb.effects) ? lb.effects : []).filter(e => e.side === mySide);
  const fxHtml = myFx.length ? `<div class="bfx-list"><div class="bfx-list-title">Abilities triggered</div>${myFx.map(battleFxRow).join('')}</div>` : '';
  const _cb = lb.bounty && lb.bounty.idx === myIdx ? lb.bounty : null;   // v0.6.57: Crown Bounty, counted into the Mana on the outcome line
  const _mana0 = isAttacker ? (lb.attManaDelta ?? null) : (lb.defManaDelta ?? null);
  const myManaDelta = _mana0 == null ? null : _mana0 + (_cb ? _cb.mana : 0);
  const cbHtml = _cb ? `<div class="crown-bounty" style="font:700 14px Inter,sans-serif;color:#ffd77a;margin-top:-8px">${_CROWN_I} Crown Bounty: +${_cb.mana}✦ included</div>` : '';
  const manaLine = myManaDelta == null ? '' : (() => {
    const sign = myManaDelta >= 0 ? '+' : '';
    const col  = myManaDelta > 0 ? '#5dc97d' : myManaDelta < 0 ? '#e05252' : 'var(--text-mute)';
    return `<span style="font:700 16px Inter,sans-serif;color:${col};margin-left:8px">· Mana ${sign}${myManaDelta}</span>`;   // v0.6.35: on the outcome line
  })();

  // Fade out, swap content, fade in
  mc.style.transition = 'opacity .28s ease';
  mc.style.opacity = '0';
  setTimeout(() => {
    if (!mc.isConnected) return;
    mc.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;padding:18px 16px;gap:14px;text-align:center">
        <div style="font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--text-mute);font-family:'Cinzel',serif;">⚔ Battle Result</div>
        <div style="display:flex;align-items:baseline;justify-content:center;flex-wrap:wrap"><span style="font-size:26px;font-family:'Cinzel',serif;font-weight:700;color:${cfg.accent}">${cfg.headline}</span>${manaLine}</div>
        ${cbHtml}
        <div style="display:flex;gap:12px;align-items:flex-start;justify-content:center;width:100%">
          <div style="display:flex;flex-direction:column;align-items:center;gap:5px">
            <div style="font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--text-mute)">You</div>
            ${myMonster ? renderCard(myMonster,{size:'full',showCost:false}) : ''}
            ${myDmgTaken > 0 ? `<div style="font-size:13px;color:#e05252;font-weight:700">-${myDmgTaken} HP</div>` : `<div style="font-size:11px;color:var(--text-mute)">No damage</div>`}
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding-top:55px;gap:5px">
            <div style="font-size:16px;color:var(--text-dim)">VS</div>
            ${eff ? `<div class="type-eff-badge ${eff.cls}" style="font-size:9px">${eff.label}</div>` : ''}
          </div>
          <div style="display:flex;flex-direction:column;align-items:center;gap:5px">
            <div style="font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:${opponent?.color||'var(--text-mute)'}">${opponent?.name||'Opponent'}</div>
            ${theirMonster ? renderCard(theirMonster,{size:'full',showCost:false}) : ''}
            ${theirDmgTaken > 0 ? `<div style="font-size:13px;color:#e05252;font-weight:700">-${theirDmgTaken} HP</div>` : `<div style="font-size:11px;color:var(--text-mute)">No damage</div>`}
          </div>
        </div>
        ${fxHtml}
        <button class="action-btn primary" style="min-width:180px;margin-top:4px"
          onclick="dismissBattleResult()">Got it</button>
      </div>`;
    mc.style.opacity = '1';
  }, 280);
}

function dismissBattleResult() {
  try { if (G && G.battleReveal && typeof send === 'function') send('battle_ack', { seq: G.battleReveal.seq }); } catch (e) {}   // v0.6.39: staggered fights wait for both Got its
  _battleResultDismissed = true;
  _battleResultPending   = false;
  if (_battleResultTimer) { clearTimeout(_battleResultTimer); _battleResultTimer = null; }
  // Fade out, then let render() route to whatever phase the server is already in
  const mc = document.getElementById('main-content');
  if (mc) {
    mc.style.transition = 'opacity .2s ease';
    mc.style.opacity = '0';
    setTimeout(() => { mc.style.opacity = ''; mc.style.transition = ''; render(); }, 200);
  } else {
    render();
  }
}

// ─── BATTLE ──────────────────────────────────────────────────────────────────
// v0.6.58: Double Stakes (server v1.0.279) — battle Mana ×2 in the last two rounds, no retreat in the final one
function _stk() { return (G && G.stakes) || { mult: 1, retreat: 8, noRetreat: false }; }
function _stakesLine(canFight) {
  const s = _stk(); if (s.mult < 2) return '';
  const me = G.players[myIdx], safe = !!(me && me.wcEffects && me.wcEffects.phoenix), risk = canFight && me && me.mana <= 8 * s.mult && !safe;
  return `<div class="stakes-line" style="font:700 13px/1.45 Inter,sans-serif;color:#ff9a5c;margin-top:4px">Double Stakes: win +${4 * s.mult}✦, lose −${8 * s.mult}✦${risk ? `<br><span style="color:#ff6b6b">You have ${me.mana}✦. Losing gets you Sanctioned.</span>` : ''}</div>`;
}
// v0.6.57: Crown Bounty (server v1.0.278) — is the owner of this tile the leader, and is the bounty running?
const _CROWN_I = '<i style="display:inline-block;width:1.15em;height:1.15em;vertical-align:-.2em;background:currentColor;-webkit-mask:url(/img/icons/Crown.svg) center/contain no-repeat;mask:url(/img/icons/Crown.svg) center/contain no-repeat"></i>';
function _crownBountyOn(tile) { return !!(G.crownBounty && tile && tile.ownerId != null && tile.ownerId === G.crownIdx && tile.ownerId !== myIdx); }
function renderBattle() {
  // v0.6.65: after Attack, leave the picker as it is until the fight opens and only swap the buttons (it used to be rebuilt)
  if (_attackPending && Date.now() - _attackPending < 4000 && document.querySelector('#main-content > .hf-battle')) {
    updateStatusBar(true);
    if (!document.getElementById('hf-attacking')) { _pickerBar('', _ATTACKING_BTN); setTimeout(() => { if (G && G.phase === 'resolve:battle') render(); }, 4050); }
    return;
  }
  _btAnimSoon('.battle-matchup');   // v0.6.23: Defending + Your Attacker cards animate
  _tryPlayBattleMusic(); // play battle music for the attacker only
  const me = G.players[myIdx];
  updateStatusBar(true);
  updateHandStrip(false);   // v0.5.09: picker row already shows the hand
  document.getElementById('main-content').classList.add('no-hand');

  const tile = G.board[me.position];
  const defM = tile?.summon;
  const defOwner = tile ? G.players[tile.ownerId] : null;
  // v0.6.04: the front card of the fan is your attacker
  const _bk = _fk('battle');
  if (myHand.length) { const fi = fanFocusIndex(_bk); const pick = myHand[fi != null ? Math.min(fi, myHand.length - 1) : Math.floor((myHand.length - 1) / 2)]; if (!myHand.some(m => m.iid === selectedIid) && pick) { selectedIid = pick.iid; send('preview_attacker', { iid: pick.iid }); } }
  const selM = myHand.find(m => m.iid === selectedIid);

  let effBadge = '';
  if (selM && defM) {
    const eff = typeEff(selM, defM.type);
    effBadge = `<div style="text-align:center;padding-bottom:8px"><span class="type-eff-badge ${eff.cls}">${eff.label}</span></div>`;
  }

  const _mustFight = _stk().noRetreat && myHand.some(m => m.hp > 0);   // v0.6.58: final round
  document.getElementById('main-content').innerHTML = `<div class="hf-wrap hf-battle">
    <div class="resolve-banner battle">
      <span class="resolve-icon">⚔️</span>
      <div>
        <div class="resolve-title">Enemy Tile!</div>
        <div class="resolve-sub">Owned by <span style="color:${defOwner?.color}">${defOwner?.name || '?'}</span> ${_mustFight ? '· No retreat: pick your fighter.' : ` — fight or retreat (−${_stk().retreat} ✦ penalty).`}</div>
        ${_stakesLine(!!myHand.length)}
        ${_crownBountyOn(tile) ? `<div class="crown-bounty" style="font:700 13px Inter,sans-serif;color:#ffd77a;margin-top:4px">${_CROWN_I} Crown Bounty: win for an extra +${G.crownBounty}✦</div>` : ''}
      </div>
    </div>
    ${defM ? `<div class="battle-matchup">
      <div class="battle-slot"><div class="battle-slot-label">Defending</div>${renderCard(defM,{size:'full',showCost:false})}</div>
      <div class="vs-badge">VS</div>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px" id="hf-atk-slot"><div class="battle-slot-label">Your Attacker</div>${selM ? renderCard(selM,{size:'full',showCost:false, typeAdvantage: typeEff(selM, defM.type).cls==='strong', typeWeak: typeEff(selM, defM.type).cls==='weak'}) : `<div style="width:130px;height:186px;border-radius:10px;border:2px dashed var(--border2);display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--text-mute);text-align:center;padding:8px">Tap a card below</div>`}</div>
    </div>
    <div id="hf-eff">${effBadge}</div>` : ''}
    <div class="picker-label hf-label">Choose your attacker</div>
    ${myHand.length ? fanHTML('hf-battle') : ''}</div>`;
  const _effOf = (m) => defM ? typeEff(m, defM.type).cls : '';
  fanMount(_bk, 'hf-battle', myHand, {
    focus: Math.max(0, myHand.findIndex(m => m.iid === selectedIid)),
    card: (m) => _hfCard(m, { typeAdvantage: _effOf(m) === 'strong', typeWeak: _effOf(m) === 'weak' }),
    onFront: (i) => openBattleDetail(i),
    onFocus: (i) => {   // swap the attacker slot in place (no full re-render, so the fan keeps animating)
      const m = myHand[i]; if (!m) return;
      selectedIid = m.iid; send('preview_attacker', { iid: m.iid }); _atkBtn();
      const slot = document.getElementById('hf-atk-slot');
      if (slot && defM) { const e = _effOf(m); slot.innerHTML = `<div class="battle-slot-label">Your Attacker</div>${renderCard(m, {size:'full', showCost:false, typeAdvantage: e === 'strong', typeWeak: e === 'weak'})}`; _btAnimSoon('#hf-atk-slot');
        const eb = document.getElementById('hf-eff'); if (eb) { const ef = typeEff(m, defM.type); eb.innerHTML = `<div style="text-align:center;padding-bottom:8px"><span class="type-eff-badge ${ef.cls}">${ef.label}</span></div>`; } }
    },
  });

  // v0.6.20: after Attack the battle screen redraws for a moment before the fight opens; show a quiet
  // "Attacking…" instead of flashing the Retreat button (falls back after 4 s if the server says no)
  const _atk = ((typeof _attackPending !== 'undefined') && _attackPending && Date.now() - _attackPending < 4000);   // the fight is committed once the dice open
  if (_atk) setTimeout(() => { if (G && G.phase === 'resolve:battle') render(); }, 4050);
  _pickerBar(myHand.length ? '' : 'No summons in hand', _atk
    ? _ATTACKING_BTN
    : (_mustFight ? '' : `<button class="action-btn danger-btn hf-btn bt-retreat" id="retreat-btn" onclick="_retreatTap(this)">${_retreatLabel()}</button>`) +
      (myHand.some(m => m.hp > 0) ? `<button class="action-btn primary ds-k-battle hf-btn bt-attack" id="hf-attack" onclick="_quickAttack()"></button>` : ''));
  _atkBtn();
}
const _ATTACKING_BTN = `<button class="action-btn secondary hf-btn" id="hf-attacking" disabled style="opacity:.6">Attacking…</button>`;
// v0.6.21: quick Attack beside Retreat — fights with the card in front, no detail sheet needed
function _atkBtn() {
  const b = document.getElementById('hf-attack'); if (!b) return;
  const m = myHand.find(x => x.iid === selectedIid);
  b.disabled = !m || m.hp <= 0;
  b.textContent = '⚔️ Attack';   // the name is already under the fan; keeps it on one line on small phones
}
function _quickAttack() {
  const m = myHand.find(x => x.iid === selectedIid); if (!m || m.hp <= 0) return;
  doAttack();
}

// ─── OWN TILE ────────────────────────────────────────────────────────────────
// v0.6.07: Own tile redesign (shop-lab v1.6) — the stationed summon on the tile backdrop, four buttons
// (Heal / Swap / Sacrifice / Element) that stay on every view and double as cancel, the element wheel round the card.
let _own = { key:null, mode:'', pick:'', sac:0 };
const OWN_BIG = 1.3, OWN_SIDE = 0.42, OWN_WHEEL = ['Light','Undead','Arcane','Dark','Beast','Nature'], CHANGE_COST = 18;
function _ownTap(a) {
  const me = G.players[myIdx], tile = G.board[me.position], st = tile && tile.summon; if (!st) return;
  if (a !== 'sac') _own.sac = 0;
  if (a === 'heal') { _own.mode = ''; _own.pick = ''; if (st.hp < st.maxHp && canSpend(5)) doHeal(); else renderOwn(); return; }
  if (a === 'swap') { if (!myHand.length) return; _own.mode = _own.mode === 'swap' ? '' : 'swap'; _own.pick = ''; }
  if (a === 'el')   { if (!canSpend(CHANGE_COST)) return; _own.mode = _own.mode === 'el' ? '' : 'el'; _own.pick = ''; }
  if (a === 'sac')  {
    _own.mode = ''; _own.pick = '';
    if (_own.sac && Date.now() - _own.sac < 3000) { _own.sac = 0; SFX.claim && SFX.claim(); send('sacrifice_tile'); return; }
    _own.sac = Date.now(); setTimeout(() => { if (_own.sac && Date.now() - _own.sac >= 2900) { _own.sac = 0; if (G && G.phase === 'resolve:own') renderOwn(); } }, 3000);
  }
  renderOwn();
}
function _ownPickEl(el) {
  const tile = G.board[G.players[myIdx].position];
  _own.pick = (el === tile.element || el === _own.pick) ? '' : el;
  renderOwn();
}
function renderOwn() {
  const me = G.players[myIdx];
  updateStatusBar(true);
  updateHandStrip(false);
  const mc = document.getElementById('main-content');
  mc.classList.add('no-hand');

  const tile = G.board[me.position];
  const st = tile?.summon;
  const k = _fk('own'); if (_own.key !== k) _own = { key:k, mode:'', pick:'', sac:0 };
  if (!st) _own.mode = '';
  const healAmt = 40;
  const missing = st ? st.maxHp - st.hp : 0;
  const canHeal = st && missing > 0 && canSpend(5);
  const canEl = canSpend(CHANGE_COST);
  const myTiles = G.board.filter(t => t.ownerId === myIdx).length;
  const sacArm = _own.sac && Date.now() - _own.sac < 3000;
  const viewEl = (_own.mode === 'el' && _own.pick) || tile.element;

  const healSub = !st ? '' : missing <= 0 ? 'Full HP' : !canSpend(5) ? `short ${shortBy(5)}✦` : `+${Math.min(healAmt, missing)} HP · 5✦`;
  const acts = st ? `<div class="own-acts">
      <button class="own-ab${canHeal ? '' : ' off'}" onclick="_ownTap('heal')"><i>♥</i><b>Heal</b><small class="${canHeal ? 'g' : ''}">${healSub}</small></button>
      <button class="own-ab${myHand.length ? '' : ' off'}${_own.mode === 'swap' ? ' on' : ''}" onclick="_ownTap('swap')"><i>⇄</i><b>Swap</b><small>${myHand.length ? 'deploy fee' : 'hand empty'}</small></button>
      <button class="own-ab${sacArm ? ' arm' : ''}" onclick="_ownTap('sac')"><i>☠</i><b>${sacArm ? 'Sure?' : 'Sacrifice'}</b><small class="r">${sacArm && myTiles <= 1 ? 'last tile!' : '+15✦'}</small></button>
      <button class="own-ab${canEl ? '' : ' off'}${_own.mode === 'el' ? ' on' : ''}" onclick="_ownTap('el')"><i>◈</i><b>Element</b><small>${canEl ? CHANGE_COST + '✦' : `short ${shortBy(CHANGE_COST)}✦`}</small></button>
    </div>` : '';

  let count = '';
  if (!st) count = 'No summon stationed';
  else if (_own.mode === 'el') count = _own.pick ? `Preview · ${st.name} on <b style="color:${TYPE_COLOR[_own.pick]}">${_own.pick}</b>` : `Tap an element to preview it · ${CHANGE_COST}✦`;
  else if (sacArm) count = myTiles <= 1 ? '<b style="color:#ff8f8a">Your last tile</b> · sacrificing it may knock you out' : `Tap again to sacrifice <b>${st.name}</b> · tile goes neutral`;
  else if (_own.mode !== 'swap') count = `<b>${st.name}</b> · stationed here`;

  const stage = _own.mode === 'swap' ? fanHTML('hf-own') : `<div class="hf-stage own-stage" id="own-stage"></div><div class="sf-count hf-count">${count}</div>`;
  mc.innerHTML = `<div class="hf-wrap own-wrap"><div class="own-title">YOUR TILE</div>${stage}${acts}</div>`;

  if (_own.mode === 'swap') {
    fanMount(_fk('own'), 'hf-own', myHand, {
      card: (m) => _hfCard(m, { dim: !canSpend(m.claimFee ?? m.cost) || !(m.canUse ?? true), ..._groundOpts(m, tile.element) }, _hfFee(m, me)),
      onFront: (i) => openSwapDetail(i),
      onFocus: (i) => _claimBgHint(myHand[i], tile.element),
    });
    _claimBg(tile.element, 'hf-own');
    _claimBgHint(myHand[fanFocusIndex(_fk('own')) || 0], tile.element);
    const c = document.getElementById('hf-own-count'); if (c) c.innerHTML += ` · ${st.name} returns to hand`;
  } else if (st) {
    _claimBg(viewEl, 'own-stage', viewEl !== tile.element ? ' · PREVIEW' : '');
    const sg = document.getElementById('own-stage');
    sg.insertAdjacentHTML('beforeend', `<div class="sf-card own-solo" onclick="openOwnStationedDetail()">${_hfCard(st, {})}</div>`);
    if (_own.mode === 'el') {
      sg.insertAdjacentHTML('beforeend', `<svg class="own-ringsvg"></svg>` + OWN_WHEEL.map(e =>
        `<button class="own-wb${e === tile.element ? ' cur' : ''}${e === _own.pick ? ' on' : ''}" style="--c:${TYPE_COLOR[e]}" onclick="event.stopPropagation();_ownPickEl('${e}')"><span>${e}</span>${e === tile.element ? '<em>now</em>' : ''}</button>`).join(''));
      document.getElementById('hf-tbg')?.classList.add('ring');
    }
    _claimBgHint(st, viewEl);
    _ownLayout();
    try { new ResizeObserver(() => { if (sg.isConnected) _ownLayout(); }).observe(sg); } catch (e) {}
  }

  selectedIid = null;
  const foot = (_own.mode === 'el' && _own.pick)
    ? `<button class="action-btn primary hf-btn" onclick="doChangeElement('${_own.pick}')">Change to ${_own.pick} · ${CHANGE_COST}✦</button>`
    : `<button class="action-btn secondary hf-btn" onclick="send('skip_own')">Leave</button>`;
  _pickerBar('', foot);
}
function openOwnStationedDetail() {
  const t = G.board[G.players[myIdx].position]; if (!t || !t.summon) return;
  openDetailSheet([t.summon], 0, null, { title:'Stationed here', renderItem: m => _groundSlide(m, t.element) });
}
function _ownLayout() {
  const sg = document.getElementById('own-stage'); if (!sg) return;
  const W = sg.clientWidth, H = sg.clientHeight, F = HAND_FAN, B = CLAIM_BG;
  const card = sg.querySelector('.own-solo'); if (!card) return;
  const cw = Math.max(70, Math.min(F.cw, W * F.cwPct, (H - 16) / (268 / 184) / 1.06 / (OWN_BIG * 1.15))) * OWN_BIG;
  card.style.setProperty('--sfz', cw / _SF_BASE_W);
  card.style.transform = `translate(-50%,-50%) translateY(${B.by}px)`;
  const ring = sg.querySelectorAll('.own-wb'); if (!ring.length) return;
  const bW = W * B.bw, bH = H * B.bh, bs = Math.min(60, bW * 0.19), rx = Math.min(W / 2 - bs / 2 - 2, Math.max(bW / 2 - bs / 2 - 6, cw / 2 + bs / 2 + 2)), ry = bH / 2 - bs / 2 - 6, cx = W / 2, cy = H / 2 + B.by;
  const cH = cw * 1.43, ryTB = Math.min(ry, cH / 2 + bs / 2 + 14);
  const pts = OWN_WHEEL.map((e, i) => { const a = (-90 + i * 60) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ((i % 3) === 0 ? ryTB * Math.sin(a) : Math.sign(Math.sin(a)) * ryTB * OWN_SIDE)]; });
  ring.forEach((b, i) => { b.style.width = b.style.height = bs + 'px'; b.style.left = (pts[i][0] - bs / 2) + 'px'; b.style.top = (pts[i][1] - bs / 2) + 'px'; });
  const sv = sg.querySelector('.own-ringsvg'); sv.setAttribute('width', W); sv.setAttribute('height', H);
  sv.innerHTML = OWN_WHEEL.map((e, i) => { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % 6], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, g = bs / 2 + 4;
    const ax = x1 + ux * g, ay = y1 + uy * g, bx = x2 - ux * (g + 8), by = y2 - uy * (g + 8), c = TYPE_COLOR[e];
    return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${c}" stroke-width="2.5" opacity=".85"/><polygon points="${bx + ux * 8},${by + uy * 8} ${bx - uy * 5},${by + ux * 5} ${bx + uy * 5},${by - ux * 5}" fill="${c}"/>`; }).join('');
}

// v0.5.09: own-tile swap on the shared sheet
function _swapAction(m) {
  const me = G.players[myIdx];
  const t = G.board[me.position];
  const st = t && t.summon;
  const fee = m.claimFee ?? m.cost;   // v0.5.63: Claim fee (deploy), not the buy price
  const label = `Swap in · ${fee} ✦`;
  if (m.canUse === false) return { label, kind:'primary', disabled:true, reason:`🔒 Locked${m.conditionDesc ? ' — ' + m.conditionDesc : ''}` };
  if (!canSpend(fee)) return { label, kind:'primary', disabled:true, reason:`Need ${shortBy(fee)} more ✦ (keep 1✦ · you have ${me.mana})` };
  return { label, kind:'primary', hint: st ? `${st.name} returns to your hand (${st.hp}/${st.maxHp} HP)` : '', run: (mm) => { selectedIid = mm.iid; doSwap(); } };
}
function openSwapDetail(i) { const t = G.board[G.players[myIdx].position]; openDetailSheet(myHand, i, _swapAction, { title:'Swap Summon', renderItem: m => _groundSlide(m, t && t.element) }); }   // v0.5.44


// ─── CHEST ───────────────────────────────────────────────────────────────────
// v0.6.08: Treasure Chest redesign (shop-lab v1.7) — the reward large on the chest tile backdrop with gold rays;
// Potion / Charm → "Choose a summon" → fan of your summons (hand + stationed) → one gold button.
let _chest = { key:null, step:0 };
const CHEST_ICON = { potion:'Potion', charm:'BattleCharm', warp:'Warp' };
function _chestTargets(kind) {
  const out = myHand.map(m => ({ m, where:'hand' }));
  G.board.filter(t => t.ownerId === myIdx && t.summon).forEach(t => out.push({ m:t.summon, where:`Tile ${t.pos}`, tilePos:t.pos }));
  return kind === 'potion' ? out.filter(o => o.m.hp < o.m.maxHp) : out.filter(o => !o.m.charm);
}
function _chestHealAmt(chest, m) {
  const missing = m.maxHp - m.hp;
  return chest.tier === 'Minor' ? Math.min(missing, 30) : chest.tier === 'Major' ? Math.floor(missing * 0.5) : missing;
}
function _chestDo() {
  const chest = G.pendingChest; if (!chest) return;
  const list = _chestTargets(chest.kind), o = list[fanFocusIndex(_chest.key) || 0]; if (!o) return;
  if (chest.kind === 'potion') { SFX.potion && SFX.potion(); send('chest_apply_potion', { iid: o.m.iid }); }
  else { SFX.charm && SFX.charm(); send('chest_assign_charm', o.tilePos != null ? { tilePos: o.tilePos } : { iid: o.m.iid }); }
}
function _chestBtn() {
  const chest = G.pendingChest, b = document.getElementById('chest-do'); if (!chest || !b) return;
  const o = _chestTargets(chest.kind)[fanFocusIndex(_chest.key) || 0]; if (!o) return;
  b.textContent = chest.kind === 'potion' ? `Heal ${o.m.name} · +${_chestHealAmt(chest, o.m)} HP` : `Charm ${o.m.name}`;
}
function renderChest() {
  const me = G.players[myIdx];
  const chest = G.pendingChest;
  if (!chest) return;
  if (!renderChest._played || renderChest._lastPhase !== G.phase) { SFX.chest(); renderChest._played = true; renderChest._lastPhase = G.phase; }

  updateStatusBar(true);
  updateHandStrip(false);
  const mc = document.getElementById('main-content');
  mc.classList.add('no-hand');
  const k = _fk('chest'); if (_chest.key !== k) _chest = { key:k, step:0 };

  const POTION_MANA = { Minor: 3, Major: 6, Full: 10 };
  const convertMana = POTION_MANA[chest.tier] || 3;
  const targets = (chest.kind === 'potion' || chest.kind === 'charm') ? _chestTargets(chest.kind) : [];
  const handFull = chest.kind === 'free_monster' && !chest.summon;   // the server only snapshots the summon when it fit in the hand
  if (!targets.length) _chest.step = 0;

  const potionTxt = chest.tier === 'Minor' ? `Heal one summon +30 HP` : chest.tier === 'Major' ? 'Heal one summon by half its missing HP' : 'Fully heal one summon';
  const info = {
    potion: [`${chest.tier} Potion`, targets.length ? potionTxt : `Everyone is at full HP · take +${convertMana}✦ instead`],
    charm:  ['Battle Charm', targets.length ? "+25% damage on one summon's next strike" : 'No summon can take it'],
    warp:   ['Warp', 'Jump to a random tile and resolve it, or stay put'],
    free_monster: ['Free Summon', handFull ? 'Hand full · the reward is lost' : `${chest.summon ? chest.summon.name : 'A summon'} joins your hand`],
  }[chest.kind] || [chest.kind, ''];

  const bg = _specialBg('chest', 'CHEST');

  if (_chest.step === 1) {
    mc.innerHTML = `<div class="hf-wrap own-wrap"><div class="own-title">TREASURE CHEST</div>${fanHTML('hf-chest')}</div>`;
    fanMount(_chest.key, 'hf-chest', targets.map(o => o.m), {
      card: (m, i) => _hfCard(m, {}) + (chest.kind === 'potion'
        ? `<span class="sf-badge short">−${m.maxHp - m.hp} HP</span>` : `<span class="sf-badge price">${targets[i].where}</span>`),
      onFront: (i) => _chestDo(),
      onFocus: () => _chestBtn(),
    });
    document.getElementById('hf-chest').insertAdjacentHTML('afterbegin', bg);
    _pickerBar('', `<button class="action-btn secondary hf-btn" style="flex:0 0 auto;padding:0 16px" onclick="send('chest_skip')">${chest.kind === 'potion' ? `+${convertMana}✦` : 'Skip'}</button><button class="action-btn primary hf-btn" id="chest-do" onclick="_chestDo()"></button>`);
    _chestBtn();
    return;
  }

  const card = chest.kind === 'free_monster' && chest.summon
    ? `<div class="ch-mon${handFull ? ' lost' : ''}">${renderCard(chest.summon, { size:'full', showCost:false })}</div>${handFull ? '<div class="ch-stamp">HAND FULL</div>' : ''}`
    : handFull ? `<div class="ch-item lost"></div><div class="ch-stamp">HAND FULL</div>`
    : `<div class="ch-item"><i class="ch-ico" style="--ico:url('/img/icons/${CHEST_ICON[chest.kind] || 'Potion'}.svg')"></i><b>${info[0]}</b><small>${info[1]}</small></div>`;
  mc.innerHTML = `<div class="hf-wrap own-wrap"><div class="own-title">TREASURE CHEST</div>
    <div class="hf-stage ch-stage" id="ch-stage">${bg}<div class="ch-rays"></div><div class="ch-rw">${card}</div></div>
    <div class="sf-count hf-count"><b>${info[0]}</b> · ${info[1]}</div></div>`;
  const st = document.getElementById('ch-stage');
  const fit = () => { if (!st.isConnected) return; const W = st.clientWidth, H = st.clientHeight, rw = Math.min(W * 0.5, (H - 40) / 1.46, 210); st.style.setProperty('--rw', rw + 'px'); const mon = st.querySelector('.ch-mon'); if (mon) mon.style.setProperty('--sfz', rw / _SF_BASE_W); };
  fit(); try { new ResizeObserver(fit).observe(st); } catch (e) {}

  let foot;
  if (chest.kind === 'potion') foot = targets.length
    ? `<button class="action-btn secondary hf-btn" style="flex:0 0 auto;padding:0 16px" onclick="send('chest_skip')">+${convertMana}✦</button><button class="action-btn primary hf-btn" onclick="_chest.step=1;renderChest()">Choose a summon</button>`
    : `<button class="action-btn primary hf-btn" onclick="send('chest_skip')">Take +${convertMana}✦</button>`;
  else if (chest.kind === 'charm') foot = targets.length
    ? `<button class="action-btn secondary hf-btn" style="flex:0 0 auto;padding:0 16px" onclick="send('chest_skip')">Skip</button><button class="action-btn primary hf-btn" onclick="_chest.step=1;renderChest()">Choose a summon</button>`
    : `<button class="action-btn primary hf-btn" onclick="send('chest_skip')">Continue</button>`;
  else if (chest.kind === 'warp') foot = `<button class="action-btn secondary hf-btn" onclick="send('chest_discard')">Stay put</button><button class="action-btn primary hf-btn" onclick="send('chest_warp')">Warp</button>`;
  else foot = `<button class="action-btn primary hf-btn" onclick="send('chest_skip')">Continue</button>`;
  _pickerBar('', foot);
}

// ─── TEMPLE (v2, v0.5.69) ────────────────────────────────────────────────────
function renderTemple() {
  if (!G.pendingTemple) return;
  updateStatusBar(true);
  updateHandStrip(false);
  document.getElementById('main-content').classList.add('no-hand');
  const list = _templeOfferable();
  const banner = `
    <div class="resolve-banner temple">
      <span class="resolve-icon">🏛</span>
      <div>
        <div class="resolve-title">The Temple</div>
        <div class="resolve-sub">Offer a summon. The Temple answers with its element's Ascendant.</div>
      </div>
    </div>`;
  if (!list.length) {
    document.getElementById('main-content').innerHTML = banner + `
      <div class="tp-empty">You have no summon the Temple will accept.<br><span>Rares, Support cards and Ascendants can't be offered.</span></div>`;
    _pickerBar('', `<button class="action-btn secondary hf-btn" onclick="doTempleLeave()">Leave Temple</button>`);
    return;
  }
  document.getElementById('main-content').innerHTML = `<div class="hf-wrap">` + banner + `
    <div class="picker-label hf-label">${(() => { const n = list.filter(m => !_templeClaimed(m)).length; return n ? `${n} summon${n > 1 ? 's' : ''} you can offer` : 'Every Ascendant you could get is claimed'; })()}</div>
    ${fanHTML('hf-temple')}</div>`;
  fanMount(_fk('temple'), 'hf-temple', list, { card: (m) => _templeClaimed(m) ? _hfCard(m, { dim:true }, `<span class="sf-badge short">Claimed</span>`) : _hfCard(m, {}), onFront: (i) => openTempleOfferDetail(i) });
  _pickerBar('', `<button class="action-btn secondary hf-btn" onclick="doTempleLeave()">Leave Temple</button>`);
}

// ─── SPECIAL TILE BACKDROP ───────────────────────────────────────────────────
// v0.6.53: the Own tile / Chest backdrop for the special tiles (Healing Spring, Mana Well)
function _specialBg(kind, label, col) {
  const B = CLAIM_BG;
  return `<div class="hf-tbg" id="hf-tbg" style="--tc:${col || '#c9a05a'};width:${B.bw*100}%;height:${B.bh*100}%;--br:${B.br};--sat:${B.sat};--blur:${B.blur};--fade:${B.fade};--glow:${B.glow}"><div class="art" style="background-image:url('${TILE_IMG[kind] || ''}')"></div><div class="fade"></div><div class="hint"></div><div class="tl">${label}</div></div>`;
}

// ─── HEALING SPRING ──────────────────────────────────────────────────────────
// v0.6.53: rebuilt to match Own Tile and Chest. Every summon is a small card with its HP bar; the green part is what the
// Spring gives back. After Heal all the bars fill one after the other and "+N" floats off each summon
// (the server holds 2.6 s before the turn moves on).
const SPRING_COST = 10, SPRING_HEAL = 25;   // = server heal_tile_apply
let _spring = { key: null, before: null, sent: 0, played: false };
function _springList() {
  const out = G.board.filter(t => t.ownerId === myIdx && t.summon).map(t => ({ m: t.summon, where: `Tile ${t.pos}` }));
  return out.concat((myHand || []).map(m => ({ m, where: 'Hand' })));
}
function _springGo() {
  if (_spring.sent && Date.now() - _spring.sent < 3000) return;
  _spring.before = {}; _springList().forEach(o => { _spring.before[o.m.iid] = o.m.hp; });
  _spring.sent = Date.now();
  send('heal_tile_apply', {});
  renderHealTile();
}
function renderHealTile() {
  updateStatusBar(true);
  updateHandStrip(false);
  const mc = document.getElementById('main-content');
  mc.classList.add('no-hand');
  const k = _fk('spring'); if (_spring.key !== k) _spring = { key: k, before: null, sent: 0, played: false };
  if (_spring.played && document.getElementById('sp-grid')) return;   // the payoff is running
  const all = _springList(), B = _spring.before;
  const healed = !!B && all.some(o => B[o.m.iid] != null && o.m.hp > B[o.m.iid]);
  const hpOf = m => healed && B[m.iid] != null ? B[m.iid] : m.hp;
  const gain = m => healed ? Math.max(0, m.hp - hpOf(m)) : Math.min(SPRING_HEAL, m.maxHp - m.hp);
  all.sort((a, b) => (gain(b.m) > 0) - (gain(a.m) > 0) || (hpOf(a.m) / a.m.maxHp) - (hpOf(b.m) / b.m.maxHp));   // most hurt first (same order while the bars fill)
  const hurt = all.filter(o => gain(o.m) > 0).length, total = all.reduce((n, o) => n + gain(o.m), 0);
  const can = canSpend(SPRING_COST), busy = healed || (_spring.sent && Date.now() - _spring.sent < 3000);

  const cards = all.map((o, i) => {
    const m = o.m, g = gain(m), a = hpOf(m) / m.maxHp * 100, b = (hpOf(m) + g) / m.maxHp * 100;
    return `<div class="sp-card${g ? '' : ' full'}" style="--c:${TYPE_COLOR[m.type] || '#9aabbc'};--i:${i}">
      <div class="sp-art">${summonImg(m.id, '-mini')}</div>${g ? `<span class="sp-gain">+${g}</span>` : ''}
      <div class="sp-bar"><i class="to" style="width:${b}%"></i><i class="now" style="width:${a}%" data-to="${b}"></i></div>
      <div class="sp-hp"><b data-a="${hpOf(m)}" data-b="${hpOf(m) + g}">${hpOf(m)}</b>/${m.maxHp}</div><div class="sp-w">${o.where}</div></div>`; }).join('');
  const line = !all.length ? 'You have no summons to heal'
    : healed ? `<b>${hurt} summon${hurt === 1 ? '' : 's'}</b> healed · +${total} HP`
    : !hurt ? 'Everyone is at full HP'
    : `<b>${hurt} summon${hurt === 1 ? '' : 's'}</b> heal${hurt === 1 ? 's' : ''} up to +${SPRING_HEAL} HP`;
  mc.innerHTML = `<div class="hf-wrap own-wrap"><div class="own-title">HEALING SPRING</div>
    <div class="hf-stage ch-stage sp-stage${healed ? ' healed' : ''}">${_specialBg('heal', 'HEALING SPRING', '#5fb36a')}<div class="ch-rays sp-rays"></div><div class="sp-grid" id="sp-grid">${cards}</div></div>
    <div class="sf-count hf-count">${line}</div></div>`;
  _springFit();
  if (healed) { _spring.played = true; _springPlay(); _pickerBar('', `<button class="action-btn primary hf-btn" disabled>Healed +${total} HP</button>`); return; }
  const ok = can && hurt && !busy;
  _pickerBar('', `<button class="action-btn secondary hf-btn" onclick="send('heal_tile_skip')">Leave</button>` + (hurt
    ? `<button class="action-btn primary hf-btn"${ok ? '' : ' disabled'} onclick="_springGo()">${can ? `Heal all · ${SPRING_COST}✦` : `short ${shortBy(SPRING_COST)}✦`}</button>` : ''));
  _springFit(); requestAnimationFrame(_springFit);   // again once the buttons have taken their space
}
// biggest cards that still fit the space (small phones, long lists); below 46 px the list scrolls
function _springFit() {
  const g = document.getElementById('sp-grid'); if (!g) return;
  const H = g.parentElement.clientHeight * .86;
  let w = Math.min(96, g.parentElement.clientWidth * .27);
  for (; w > 46; w -= 5) { g.style.setProperty('--w', w + 'px'); if (g.scrollHeight <= H) break; }
  g.classList.toggle('many', g.scrollHeight > H);
}
function _springPlay() {
  if (SFX.heal) SFX.heal();
  const red = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('#sp-grid .sp-card:not(.full)').forEach((c, i, L) => {
    setTimeout(() => {
      if (!c.isConnected) return;
      c.classList.add('go');
      const bar = c.querySelector('.now'); bar.style.width = bar.dataset.to + '%';
      const n = c.querySelector('.sp-hp b'), a = +n.dataset.a, b = +n.dataset.b, t0 = performance.now();
      (function step(now) { const u = red ? 1 : Math.max(0, Math.min(1, (now - t0) / 650)); n.textContent = Math.round(a + (b - a) * u); if (u < 1 && n.isConnected) requestAnimationFrame(step); })(t0);
    }, 200 + i * Math.min(110, 800 / L.length));
  });
}

// ─── ASCENDANT PAYOFF ────────────────────────────────────────────────────────
// v0.6.53: after a Temple offer the phone went straight to the waiting screen. Now the offered card turns over into the
// Ascendant, full screen, in step with the board's reveal. Tap or 9 s closes it; the game goes on underneath.
let _tpSeen = null;
function _templePayoffCheck() {
  const r = G && G.templeResult, seq = r ? r.seq : 0;
  if (_tpSeen === null || seq < _tpSeen) { _tpSeen = seq; return; }   // never replay an old one after a refresh
  if (seq === _tpSeen) return;
  _tpSeen = seq;
  if (r.ascendant && r.playerIdx === myIdx) _templePayoff(r);
}
function _templePayoff(r) {
  document.getElementById('asc-ov')?.remove();
  const a = r.ascendant, lore = MONSTER_LORE[a.name] || {}, col = TYPE_COLOR[a.type] || '#f0c75e';
  const mine = (myHand || []).find(m => m.id === a.id) || a;
  const red = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ov = document.createElement('div');
  ov.id = 'asc-ov'; ov.className = 'asc-ov'; ov.style.setProperty('--c', col);
  ov.innerHTML = `<div class="ch-rays"></div><div class="asc-top">THE TEMPLE ANSWERS</div>
    <div class="asc-scene"><div class="asc-glow"></div><div class="asc-flip" id="asc-flip"><div class="asc-f">${renderCard(r.offered, { size: 'full', showCost: false })}</div></div></div>
    <div class="asc-info"><div class="asc-name">${a.name}</div>${lore.ability ? `<div class="asc-ab">${lore.ability}</div>` : ''}
      ${mine.canUse === false && mine.conditionDesc ? `<div class="asc-lock">🔒 To station it: ${mine.conditionDesc}</div>` : ''}
      <button class="action-btn primary hf-btn">Continue</button></div>`;
  document.body.appendChild(ov);
  const fit = () => { const h = ov.clientHeight || innerHeight, w = ov.clientWidth || innerWidth; ov.style.setProperty('--sfz', Math.min(w * .62, (h - 330) / 1.46, 250) / _SF_BASE_W); };
  fit();
  const close = () => { if (!ov.isConnected || ov._x) return; ov._x = 1; ov.classList.add('out'); setTimeout(() => ov.remove(), 260); };
  ov.onclick = () => { if (ov.classList.contains('open')) close(); };
  const f = ov.querySelector('#asc-flip');
  const open = () => { f.innerHTML = `<div class="asc-f">${renderCard(mine, { size: 'full', showCost: false })}</div>`; ov.classList.add('open'); sgArtAnim(f.querySelector('img[data-mid]'), true, 300); setTimeout(close, 9000); };
  if (red) { open(); return; }
  f.animate([{ transform: 'scale(.86) rotateY(0deg)', opacity: 0 }, { transform: 'scale(.9) rotateY(0deg)', opacity: 1, offset: .35 }, { transform: 'scale(1) rotateY(0deg)', opacity: 1 }], { duration: 700, easing: 'ease-out', fill: 'forwards' }).finished
    .then(() => f.animate([{ transform: 'scale(1) rotateY(0deg)' }, { transform: 'scale(1.05) rotateY(90deg)' }], { duration: 320, easing: 'ease-in', fill: 'forwards' }).finished)
    .then(() => { open(); if (SFX.chest) SFX.chest(); return f.animate([{ transform: 'scale(1.05) rotateY(-90deg)' }, { transform: 'scale(1) rotateY(0deg)' }], { duration: 460, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'forwards' }).finished; })
    .catch(() => { if (!ov.classList.contains('open')) open(); });
}

// ─── ELIMINATION WARNING ─────────────────────────────────────────────────────
function renderEliminationWarning() {
  updateStatusBar(true);
  updateHandStrip(false);
  document.getElementById('main-content').classList.add('no-hand');
  document.getElementById('main-content').innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:24px;gap:20px;text-align:center;">
      <div style="font-size:52px;animation:pulseRed 1.2s ease-in-out infinite">⚠️</div>
      <div style="font-family:'Cinzel',serif;font-size:18px;letter-spacing:.1em;color:#e05252;text-transform:uppercase;">Danger Zone</div>
      <div style="font-size:13px;line-height:1.6;color:var(--text-dim);max-width:280px">
        You own <strong style="color:#e05252">no tiles</strong>.<br>
        Claim a tile this turn or you'll be <strong style="color:#e05252">eliminated</strong> when your turn ends.
      </div>
      <div style="font-size:11px;color:var(--text-mute);max-width:260px;line-height:1.5">
        You still have your shop phase and your roll — use them wisely.
      </div>
    </div>`;
  const ab = document.getElementById('action-bar');
  ab.classList.add('visible');
  ab.innerHTML = `<button class="action-btn primary" style="background:#e05252;border-color:#e05252"
    onclick="_elimWarnSeen=true;render()">Continue to Shop →</button>`;
}

// ─── ELIMINATED SPECTATOR SCREEN ─────────────────────────────────────────────
function renderEliminated() {
  updateStatusBar(false);
  document.getElementById('hand-area').classList.remove('visible');
  document.getElementById('action-bar').classList.remove('visible');
  document.getElementById('main-content').classList.add('no-hand');

  const me = G.players[myIdx];
  const activePlayers = G.players.filter(p => !p.eliminated);
  const currentP = G.players[G.currentPlayer];

  document.getElementById('main-content').innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:24px;gap:18px;text-align:center;">
      <div style="font-size:44px">💀</div>
      <div style="font-family:'Cinzel',serif;font-size:16px;letter-spacing:.1em;color:#e05252;text-transform:uppercase;">Eliminated</div>
      <div style="font-size:12px;color:var(--text-mute)">You owned 0 tiles at the end of your turn.</div>
      <div style="width:100%;background:var(--surface2);border-radius:12px;padding:16px;">
        <div style="font-family:'Cinzel',serif;font-size:10px;letter-spacing:.12em;color:var(--text-mute);text-transform:uppercase;margin-bottom:10px;">Still Playing</div>
        ${activePlayers.map(p => `
          <div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--border2);">
            <svg width="20" height="20" viewBox="0 0 20 20">${sigilShape(p.idx,10,10,5,p.color)}</svg>
            <div style="flex:1;text-align:left;font-size:12px;color:${p.color};font-family:'Cinzel',serif">${p.name}</div>
            <div style="font-size:11px;color:var(--text-mute)">${G.board.filter(t=>t.ownerId===p.idx).length} tiles</div>
          </div>`).join('')}
      </div>
      <div style="font-size:11px;color:var(--text-mute)">
        ${currentP ? `${currentP.name}'s turn` : 'Watching game…'}
      </div>
    </div>`;
}

// ─── ROUND CALLOUT ────────────────────────────────────────────────────────────
// v0.6.53: the board's own art and wording (One Round Left / Final Round), phone-sized copies of the logos
// the callout art is fetched and decoded early, so it doesn't pop in late
window._rcArt = [];
setTimeout(() => { for (const n of ['penultimate', 'finalround']) { const i = new Image(); i.src = `/img/logos/logo-${n}-sm.webp`; if (i.decode) i.decode().catch(() => {}); _rcArt.push(i); } }, 12000);
function renderRoundCallout() {
  updateStatusBar(false);
  document.getElementById('hand-area').classList.remove('visible');
  document.getElementById('action-bar').classList.remove('visible');
  const mc = document.getElementById('main-content');
  mc.classList.add('no-hand');
  const fin = G.roundCallout === 'final', key = G.turnCount + (fin ? 'f' : 'p');
  if (mc.querySelector(`.rc-wrap[data-k="${key}"]`)) return;
  mc.innerHTML = `<div class="rc-wrap${fin ? ' fin' : ''}" data-k="${key}"><div class="ch-rays"></div>
    <img class="rc-logo" src="/img/logos/logo-${fin ? 'finalround' : 'penultimate'}-sm.webp" alt="${fin ? 'Final Round' : 'One Round Left'}">
    <div class="rc-sub">${fin ? 'Double Stakes · No Retreat' : 'Double Stakes'}</div>
    <div class="rc-note" style="position:relative;z-index:2;font:500 14px/1.5 Inter,sans-serif;color:#c9c3dd;text-align:center;max-width:300px">${fin ? 'Battle Mana counts double. Land on a rival and you fight. Hit 0✦ now and you finish behind everyone still in.' : 'Battle Mana counts double from here, wins and losses. Retreating costs 16✦.'}</div></div>`;
}

// ─── GAME OVER ────────────────────────────────────────────────────────────────
function renderGameOver() {
  updateStatusBar(false);
  document.getElementById('hand-area').classList.remove('visible');
  document.getElementById('action-bar').classList.remove('visible');
  document.getElementById('main-content').classList.add('no-hand');

  // v0.6.52: the board tells the ending first — the winner shows here when its standings do (or after 16 s if no board answers)
  if (!G.standingsShown) {
    const k = G.roomCode + '|' + G.turnCount;
    if (!window._goHold || window._goHold.k !== k) { window._goHold = { k, at: Date.now() }; setTimeout(() => { if (G && G.phase === 'game_over') render(); }, 16100); }
    if (Date.now() - window._goHold.at < 16000) {
      document.getElementById('main-content').innerHTML = `
        <div class="gameover-hero" style="justify-content:center;min-height:60vh;display:flex;flex-direction:column;align-items:center">
          <div class="gameover-winner">Game Over</div>
          <div class="gameover-sub">Final standings on the board…</div>
          <div style="margin-top:18px;display:flex;gap:6px"><div class="wait-dot"></div><div class="wait-dot" style="animation-delay:.2s"></div><div class="wait-dot" style="animation-delay:.4s"></div></div>
        </div>`;
      return;
    }
  }

  const rankings = G.rankings || G.players.map(p => ({...p, tiles: G.board.filter(t=>t.ownerId===p.idx).length}))
    .sort((a,b) => b.tiles - a.tiles || b.mana - a.mana);
  const winner = rankings[0];
  const wasLastStanding = winner && rankings[0].wasLastStanding;

  const rows = rankings.map((p,i) => `
    <div class="standing-row${i===0?' winner':''}">
      <div class="standing-rank${i===0?' first':''}">${['🥇','🥈','🥉'][i]||i+1}</div>
      <svg width="24" height="24" viewBox="0 0 24 24">${sigilShape(p.idx,12,12,6,p.color)}</svg>
      <div class="standing-info">
        <div class="standing-name" style="color:${p.color}">
          ${p.name}${p.idx===myIdx?' (you)':''}
          ${p.eliminated ? `<span style="font-size:9px;color:#e05252;margin-left:4px;font-family:Inter,sans-serif">${p.forfeited ? '🏳 left' : '💀 eliminated'}</span>` : ''}
        </div>
        <div class="standing-stats">${p.tiles} tiles · ${p.mana} ✦</div>
      </div>
    </div>`).join('');

  document.getElementById('main-content').innerHTML = `
    <div class="gameover-hero">
      <div class="trophy-icon">${wasLastStanding ? '⚔️' : '🏆'}</div>
      <div class="gameover-winner">${winner.name} Wins!</div>
      <div class="gameover-sub">${wasLastStanding ? 'Last Player Standing' : `${winner.tiles} tiles · ${winner.mana} ✦ Mana`}</div>
    </div>
    <div class="standings-list">${rows}</div>
    <div style="padding:24px 16px 48px;text-align:center;color:var(--muted);font-size:12px">Game over — check the board for final results!</div>`;
}

// ─── Help overlay ────────────────────────────────────────────────────────────
// ─── TWO-TAP RETREAT (v0.6.12, restored v0.6.14) ─────────────────────────────
// First tap arms the button ("Sure? −8 ✦") for 3 s, the second retreats. During a Contest it reads "Back out".
var _contestTurn = (typeof _contestTurn !== "undefined") ? _contestTurn : null;
let _retreatArmed = 0;
function _retreatLabel() {
  const contest = (typeof _contestTurn !== 'undefined') && G && _contestTurn === G.turnCount;
  return `${contest ? 'Back out' : 'Retreat'} (−${_stk().retreat} ✦)`;
}
function _retreatTap(btn) {
  if (Date.now() - _retreatArmed < 3000) { _retreatArmed = 0; doRetreat(); return; }
  _retreatArmed = Date.now();
  if (btn) btn.textContent = `Sure? −${_stk().retreat} ✦`;
  setTimeout(() => {
    if (Date.now() - _retreatArmed >= 2990) { _retreatArmed = 0; const b = document.getElementById('retreat-btn'); if (b) b.textContent = _retreatLabel(); }
  }, 3000);
}
