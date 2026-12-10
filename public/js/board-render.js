// board-render.js v0.8.23 (2026-12-04: afterRender(fn) hooks; lobby label from SG_BOARD_VERSION) (v0.8.22 2026-12-04: previews redraw only their own parts — previewUpdate(kind), _bsAttSlot; server v1.0.232 sends them as {type:'preview'}) (v0.8.21 2026-12-04: label bump; Rules recap keep-1✦ line, board-rules.js v0.8.21) (v0.8.20 2026-12-04: element ring under the dial, js/board-ring.js v1.0 + img/game/center-ring.svg; label bump) (v0.8.19 2026-12-04: Treasure Chest card on the board uses the Potion / Warp SVG icons, U+E008 / U+E009 via icons.js v1.10) (v0.8.18 2026-12-03: Discord button same height and line as the Rounds / Setup buttons) (v0.8.17 2026-12-03: QR back to 110px; Join our Discord moved to the options row under the panels, with a Community label) (v0.8.16 2026-12-03: lobby QR 110 → 80px, one-line hint, reverted in v0.8.17) (v0.8.15 2026-12-03: lobby fit — Play Solo moved under Discord in the left panel, slim news strip, player label v0.6.20) (v0.8.14 2026-12-03: label only; tilepanel.css v1.3 pulse under mini cards) (v0.8.13 2026-12-03: Battle Rules lobby toggle removed — v3 locked in) (v0.8.12 2026-12-03: lobby Play Solo button) (v0.8.11 2026-11-30: version label only; Desktop Mode embed hides full screen + FPS) (v0.8.10 2026-11-28: type ±3, Strong / Weak wording) (v0.8.9 2026-11-28: real damage numbers with OVERKILL!) (v0.8.8 2026-11-28: version bump for Battle v3 tuning — type ±2 ATK, OVERKILL!) (v0.8.7 2026-11-28: lobby Battle Rules v1 / v3 toggle replaces Battle Dice On / Off) (v0.8.6 2026-11-27: lobby splash idle loop video) (v0.8.5 2026-11-26: perf — light redraw for token hops, player rows reused when unchanged, animated monster art kept alive across redraws) (v0.8.0 2026-11-21: board layout from board-layout-lab v2.9 — see CLAUDE_v2.md): split from the inline page script (L2). Loaded in order by board.html; all files share one global scope.
// ─── Render entry ───────────────────────────────────────────────────────────────────────────
let _tsExiting = false; // guard to prevent re-entry during exit animation
let _tssKey = null, _tssH = null, _tssBusy = false, _tssBusyT = null;   // v0.6.92: centre-stage turn summary (board-summary.js)
// v0.6.55 (live log): render timing + stall reports go to the server's game log
const _perfRenders = { n: 0, skipped: 0, slow: 0 };
function _perfReport(kind, ms, extra) {
  try { if (typeof ws !== 'undefined' && ws && ws.readyState === 1) ws.send(JSON.stringify({ action: 'client_perf', kind, ms: Math.round(ms), phase: (G && G.phase) || '', extra: extra || '' })); } catch (_) {}
}
let _roundCalloutTriggered = null; // tracks which callout has been fired (prevents double-fire)
let _goFanfareTriggered = false;   // tracks whether game-over fanfare has fired this session

// v0.8.23: things that must run after every full redraw (dial, ring) register here instead of wrapping render()
const _afterRender = [];
function afterRender(fn) { if (typeof fn === 'function') _afterRender.push(fn); }
function render() {
  _renderMain.apply(this, arguments);
  for (const fn of _afterRender) { try { fn(); } catch (e) { console.warn('afterRender', e); } }
}
function _renderMain(){
  const app = document.getElementById('app');
  if (window.SGNews) SGNews.setContext(!G || G.phase === 'lobby' ? 'lobby' : 'game');   // v0.6.44: news banner only in the lobby

  // Exit animation interception: if .ts-callout is present but phase has moved on, animate it out first
  if (!_tsExiting && G && G.phase !== 'resolve:turn_summary') {
    const existingOv = app.querySelector('.ts-callout');
    if (existingOv && !existingOv.classList.contains('ts-callout-exit')) {
      _tsExiting = true;
      existingOv.classList.add('ts-callout-exit');
      setTimeout(() => {
        _tsExiting = false;
        render();
      }, 370);
      return;
    }
  }
  // v0.6.92: same for the centre-stage summary card — let it leave before the next phase is drawn
  if (!_tsExiting && _tssH && !_tssBusy && G && G.phase !== 'resolve:turn_summary') {
    _tsExiting = true;
    try { _tssH.close(); } catch (e) {}
    _tssH = null;
    setTimeout(() => { _tsExiting = false; render(); }, 290);
    return;
  }
  _tsExiting = false;

  // v0.6.55: while the income tally plays, don't rebuild the board — a rebuild threw the tally away and showed
  // the summary on top. The tally's own onDone calls render() with the newest state.
  if (_tallyRunning || _tssBusy) { _perfRenders.skipped++; return; }   // v0.6.92: also while the summary card is counting up

  try { _bsCachePreview(); } catch (e) {}   // v0.6.88: remember where the battle preview cards are before the redraw
  const _liveArt = _artCollect(app);   // v0.8.5: animated monster loops already on screen (reused below, no re-decode)
  app.innerHTML = '';
  updateDisconnectOverlay();
  if (!G) { renderConnecting(app); return; }
  if (G.phase === 'lobby') { renderLobby(app); _fxPrev = null; return; }
  _fxDiff();
  // v0.6.37: during a Sacrifice reveal, draw the tile as it was until the card lands
  const _th = window.BoardFX && BoardFX.sxTileHold && BoardFX.sxTileHold();
  if (_th && G.board[_th.pos]) { const real = G.board[_th.pos]; G.board[_th.pos] = _th.tile; try { renderGame(app); } finally { G.board[_th.pos] = real; } }
  else renderGame(app);
  _artReuse(app, _liveArt);
  _rLastG = G;   // v0.8.5: the state the board was last fully drawn from (boardHopRender checks it)
  _wctSync();   // v0.6.26: after renderGame so the wheel centre exists to measure
  _sxSync();    // v0.6.33
  try { if (typeof TempleFX !== 'undefined') TempleFX.sync(G); } catch (e) { console.warn('temple', e); }   // v0.6.84: Temple v2 centre card
  _fxPump();
}

// ─── v0.8.5 perf: keep animated monster art alive across redraws ───────────────────────────
// render() rebuilds the page; every animated WebP (1–3 MB each) then loaded and decoded again from frame 1 on the
// main thread, which is what stuttered the dice, hops and battles. Now a new <img> with the same animated src
// is swapped for the one already playing (its attributes copied over), so the loop just carries on.
let _rLastG = null;
function _artCollect(app) {
  const m = new Map();
  try { app.querySelectorAll('img[src*="/anim/"]').forEach(im => { const k = im.getAttribute('src'); if (!m.has(k)) m.set(k, []); m.get(k).push(im); }); } catch (e) {}
  return m;
}
function _artReuse(app, m) {
  if (!m || !m.size) return;
  try {
    app.querySelectorAll('img[src*="/anim/"]').forEach(nu => {
      const list = m.get(nu.getAttribute('src')); if (!list) return;
      if (list.includes(nu)) return;                          // already the live one (a kept element, e.g. tile panel)
      const i = list.findIndex(o => !o.isConnected); if (i < 0) return;
      const old = list.splice(i, 1)[0];
      for (const a of [...old.attributes]) if (a.name !== 'src' && !nu.hasAttribute(a.name)) old.removeAttribute(a.name);
      for (const a of [...nu.attributes]) if (a.name !== 'src' && old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value);
      nu.replaceWith(old);
    });
  } catch (e) { console.warn('art reuse', e); }
}

// ─── v0.8.5 perf: light redraw for each token hop ────────────────────────────────────────────
// A hop only moves a token and the tile highlights, but each step used to rebuild the whole page (right panel,
// tile panel, icon scan, dial re-attach). If nothing else changed since the last full draw, just redo the tokens,
// the tile classes and the "· Tile N" in the player rows. Returns false → caller does a full render().
function boardHopRender() {
  try {
    if (!G || G !== _rLastG || _tallyRunning || _tssBusy || _tsExiting) return false;
    const layer = document.getElementById('wheel-token-layer');
    if (!layer || !layer.isConnected || tileElCache.size < 28) return false;
    const effPos = G.players.map((p, pi) => getEffectivePosition(pi));
    const bonus = new Set((G.bonusRuns || []).flatMap(r => r.tiles));
    for (let i = 0; i < G.board.length; i++) {
      const c = tileElCache.get(i); if (!c) return false;
      const animHere = boardTokenAnim && boardTokenAnim.path[boardTokenAnim.step] === i;
      const settledHere = G.players.some((p, pi) => effPos[pi] === i && !(boardTokenAnim && boardTokenAnim.playerIdx === pi));
      const cls = 'tile' + (selectedTile === i ? ' selected' : '') + (effPos[G.currentPlayer] === i ? ' active-tile' : '')
        + (animHere ? ' is-visiting' : '') + (settledHere ? ' is-settled' : '') + (bonus.has(i) ? ' bonus-tile' : '');
      if (c.el.className !== cls) c.el.className = cls;
    }
    layer.innerHTML = '';
    _buildTokens(layer, effPos);
    G.players.forEach((p, pi) => {
      const t = document.querySelector(`.player-chip[data-pidx="${p.idx}"] .chip-tile`);
      if (t) t.textContent = ` · Tile ${effPos[pi]}`;
    });
    return true;
  } catch (e) { console.warn('hop render', e); return false; }
}

// ─── v0.6.10: Tier 2 board effects — state diff → queued BoardFX calls ────────────────
// Effects wait (queue) while the die / token animation is running, then play once it settles.
let _fxPrev = null, _fxQ = [];
let _battleOv = null;   // v0.6.64: {key, el, at} — the battle overlay survives redraws
// v0.6.26: Wild Card table state sync (grey / live / picked / passed / hidden under overlays)
let _wctInstant = false;
function _wctSync() {
  if (!window.BoardFX || !BoardFX.wcTable || !G) return;
  const inst = _wctInstant; _wctInstant = false;
  try { BoardFX.wcTable(G.wcTable, G.phase, { instant: inst, sfx: _wctSfx }); } catch (e) { console.warn('wct', e); }
}
const _wctSfx = { deal: i => SFX.wildCardDeal(i), live: () => SFX.wildCardLive(), reveal: t => SFX.wildCardReveal(t), skip: () => SFX.wildCardPass() };   // v0.6.26
function _fxBusy() { return !!(boardTokenAnim || boardRollAnimating || boardShowIdleDie || (window.BoardFX && BoardFX.sxBusy && BoardFX.sxBusy()) || (window.BoardFX && BoardFX.curseBusy && BoardFX.curseBusy())); }   // v0.6.50: + curse moment
function _fxTile(pos) { const c = tileElCache.get(pos); return c ? c.el.querySelector('.tile-inner') : null; }
function _fxChip(idx) { return document.querySelector(`.player-chip[data-pidx="${idx}"] .chip-mana-val`); }
function _fxPl(idx) { return G && G.players.find(p => p.idx === idx); }
function _fxChipEl(idx) { return document.querySelector(`.player-chip[data-pidx="${idx}"]`); }
// v0.6.77: the crown follows the game-over ranking — active players before Sanctioned, then most tiles, then most Mana.
// (v0.6.20 used tiles only and let a tied leader keep it, so a rival level on tiles with more Mana never took the crown.)
// A dead heat on tiles AND Mana keeps the current holder if they're in it, else nobody.
let _leaderIdx = null;
function _computeLeader() {
  if (!G || G.phase === 'lobby' || G.phase === 'setup') return null;
  const alive = G.players.filter(p => !p.eliminated);
  if (!alive.length) return null;
  const key = p => [p.sanctioned ? 0 : 1, p.tileCount || 0, p.mana || 0];
  const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; };
  const best = alive.slice().sort(cmp)[0];
  if ((best.tileCount || 0) <= 0) return null;
  const c = alive.filter(p => cmp(p, best) === 0);
  if (c.length === 1) return c[0].idx;
  return c.some(p => p.idx === _leaderIdx) ? _leaderIdx : null;
}
// v0.6.86: battle result hold — the side panel (Mana, tiles, W/L, crown) and the Mana floats wait until the battle
// overlay shows its outcome, so the chips no longer give the result away before the first strike lands.
// Released by runBattleAnimation (outcome text or tap-to-skip) → _battleReveal(); watchdog 4.5 s; ends with the phase.
let _bhKey = null, _bhShown = null, _bhTimer = null;
const _bhDeferred = [], _chipLast = {};
function _bhKeyOf() {
  const lb = G && G.lastBattle;
  if (!G || G.phase !== 'resolve:battle_result' || !lb) return null;
  return [G.turnCount, lb.attackerIdx, lb.defOwnerIdx, lb.attM && lb.attM.iid, lb.defM && lb.defM.iid, lb.atkDmg, lb.defDmg, lb.outcome].join('|');
}
function _battleHold() {
  const k = _bhKeyOf();
  if (!k || k === _bhShown) return false;
  // v0.8.39: a staggered fight runs much longer than 4.5 s — keep holding (Mana, tiles, W/L) until its rounds are done and the board shows the outcome
  if (_bhKey !== k) { _bhKey = k; clearTimeout(_bhTimer); _bhTimer = setTimeout(function wd() { if (G && G.battleReveal && !G.battleReveal.done) { _bhTimer = setTimeout(wd, 1000); return; } _battleReveal(k); }, 4500); }
  return true;
}
function _battleReveal(k) {
  k = k || _bhKey;
  if (!k || _bhShown === k) return;
  _bhShown = k; clearTimeout(_bhTimer);
  // v0.6.90: the outcome chord plays with the outcome (was at the start of the battle, in board-core's message handler)
  try {
    const oc = G && G.phase === 'resolve:battle_result' && G.lastBattle && G.lastBattle.outcome;
    // v0.6.93: Rivalry sounds — Revenge replaces the outcome sound; Denied / streak lines follow it
    const rv = (oc && G.lastBattle.rivalry) || {}, sm = typeof sfxSample === 'function';
    if (sm && rv.denied) setTimeout(() => sfxSample('denied'), 450);
    if (sm && rv.streakEnded) setTimeout(() => sfxSample('streakEnded'), rv.revenge ? 700 : 450);
    else if (sm && rv.streak && rv.streak.n >= 3) setTimeout(() => sfxSample('streak'), rv.denied ? 900 : 450);
    if (sm && rv.revenge) sfxSample('revenge');
    else if (oc === 'attacker_wins') SFX.battleWin();
    else if (oc === 'defender_wins') SFX.battleLose();
    else if (oc === 'mutual')        SFX.battleMutual();
    else if (oc === 'stalemate')     SFX.battleStalemate();
  } catch (e) {}
  setTimeout(() => { try { render(); } catch (e) {} }, 0);
}
function _fxDiff() {
  if (!window.BoardFX || !G) return;
  const snap = {
    phase: G.phase, lb: G.lastBattle || null, chest: G.pendingChest || null,
    mana: G.players.map(p => p.mana),
    cp: G.currentPlayer, own: G.board.map(t => t.ownerId), el: G.board.map(t => t.element),   // v0.6.92: for the own-tile and retreat sounds
    wc: G.lastWildCard ? G.lastWildCard.seq : 0,
    wct: G.wcTable ? G.wcTable.seq : 0,          // v0.6.26: doubles → Wild Card table
    voice: G.lastVoice ? G.lastVoice.seq : 0,   // v0.6.22
    elim: G.players.map(p => !!p.eliminated),
    sanc: G.players.map(p => !!p.sanctioned && !p.eliminated),   // v0.6.33
    wheel: G.lastWheel ? G.lastWheel.seq : 0,                     // v0.6.35
    phx: G.lastPhoenix ? G.lastPhoenix.seq : 0,                   // v0.6.77: Phoenix Pact
    hp: G.board.map(t => (t.summon && t.ownerId != null) ? { o: t.ownerId, id: t.summon.iid ?? t.summon.id, hp: t.summon.hp } : null),
  };
  const P = _fxPrev; _fxPrev = snap;
  const newLeader = _computeLeader();
  if (!P) { _leaderIdx = newLeader; _wctInstant = true; return; }        // first state after (re)connect: baseline only
  // 👑 leader change (v0.6.86: not while a battle result is held — picked up on the render after the reveal)
  if (newLeader !== _leaderIdx && !_battleHold() && snap.phase !== 'resolve:battle_result') {   // v0.6.92: and not while the battle overlay is up (the fanfare landed 65 ms after the outcome)
    const was = _leaderIdx; _leaderIdx = newLeader;
    if (newLeader != null && P.phase !== 'setup') {
      const L = _fxPl(newLeader);
      _fxQ.push(() => { BoardFX.crown(_fxChipEl(newLeader), { name: L ? L.name : '', color: L ? L.color : '#ffd77a' }); SFX.crownFanfare(); });
    }
  }
  // ☠ eliminations / leaves
  G.players.forEach((p, i) => {
    if (snap.elim[i] && P.elim[i] === false) {
      _fxQ.push(() => { BoardFX.eliminated(_fxChipEl(p.idx), { name: p.name, color: p.color, left: !!p.forfeited }); p.forfeited ? SFX.playerLeft() : SFX.playerFallen(); });
    }
  });
  // 🎡 Wheel of Fortune flip (v0.6.35)
  // v0.6.36: the Wheel is revealed by the Sanction card table (BoardFX.sxTable) — no separate flip
  // ⛓ Sanctioned / ✨ Redeemed (v0.6.33 — simple banner; full moments come later)
  G.players.forEach((p, i) => {
    if (!P.sanc) return;
    if (snap.sanc[i] && P.sanc[i] === false) {   // v0.6.40: chip holds its old look until the card lands
      _sxChipHold[p.idx] = false;
      if (_sxBattleShowing(snap.phase)) _sxAfterBattle.push(p.idx);   // v0.6.42: not until the battle has played out
      else _fxQ.push(() => _sxMoment('sanc', p));
    }
    else if (!snap.sanc[i] && P.sanc[i] === true && !snap.elim[i]) { _sxChipHold[p.idx] = true; _fxQ.push(() => _sxMoment('redeem', p)); }
  });
  // 🔥 v0.6.77: Phoenix Pact fired — the Sanctioned card bursts into the Phoenix (after any battle has played out)
  if (snap.phx && snap.phx !== P.phx && G.lastPhoenix) {
    const pl = _fxPl(G.lastPhoenix.idx);
    if (pl) { if (_sxBattleShowing(snap.phase)) _phxAfterBattle.push(pl.idx); else _fxQ.push(() => _sxMoment('phoenix', pl)); }
  }
  if (_phxAfterBattle.length && !_sxBattleShowing(snap.phase)) {
    const ids = _phxAfterBattle; _phxAfterBattle = [];
    _fxQ.push(() => setTimeout(() => ids.forEach(idx => { const pl = _fxPl(idx); if (pl) _sxMoment('phoenix', pl); }), SX_AFTER_BATTLE_MS));
  }
  // v0.6.42: battle over → now play the Sanctioned moments it caused (after the takeover / held effect)
  if (_sxAfterBattle.length && !_sxBattleShowing(snap.phase)) {
    const ids = _sxAfterBattle; _sxAfterBattle = [];
    _fxQ.push(() => setTimeout(() => ids.forEach(idx => { const pl = _fxPl(idx); if (pl && pl.sanctioned && !pl.eliminated) _sxMoment('sanc', pl); else { delete _sxChipHold[idx]; render(); } }), SX_AFTER_BATTLE_MS));
  }
  // 🃏 wild card played
  if (snap.wc && snap.wc !== P.wc && G.lastWildCard) {
    const wc = G.lastWildCard, caster = _fxPl(wc.casterIdx), tgt = wc.targetIdx != null ? _fxPl(wc.targetIdx) : null;
    const ownedTiles = (idx) => G.board.map((t, i) => (t.ownerId === idx && t.summon) ? i : -1).filter(i => i >= 0);
    _fxPend++; setTimeout(() => { _fxPend = 0; }, 12000);   // v0.7.3: hold from the moment it is queued (watchdog: never for good)
    _fxQ.push(() => {
      _fxPend = Math.max(0, _fxPend - 1);
      const from = _fxChipEl(wc.casterIdx);
      let targets = [], onImpact = null;
      if (['mend', 'keen_edge', 'parry', 'aegis', 'disarm', 'sever'].includes(wc.id) && wc.tilePos != null) targets = [_fxTile(wc.tilePos)];   // v0.6.77 / v0.6.77
      else if (wc.id === 'bane_ground' && wc.tilePos != null) {   // v0.6.77: the tile turns to its bane element
        targets = [_fxTile(wc.tilePos)];
        onImpact = () => { try { sfxSample('baneGround'); } catch (e) {} try { BoardFX.tileBanner(_fxTile(wc.tilePos), `${wc.from} → ${wc.to}`, TYPE_COLOR[wc.to] || '#e07a7a'); } catch (e) {} };
      }
      else if (wc.id === 'coup' && wc.tilePos != null) {
        targets = [_fxTile(wc.tilePos)];
        onImpact = () => { BoardFX.takeover(_fxTile(wc.tilePos), { from: tgt ? tgt.color : '#9397ab', to: caster ? caster.color : '#e05252', name: caster ? caster.name : '' }); SFX.takeover(); };
      } else if (wc.id === 'shatter' && Array.isArray(wc.picks)) {
        targets = wc.picks.map(_fxTile);
        onImpact = () => { wc.picks.forEach((pos, j) => setTimeout(() => BoardFX.shatterTile(_fxTile(pos)), j * 150)); SFX.shatterBurst(); };
      } else if (tgt) {
        targets = [_fxChipEl(tgt.idx)];
        if (wc.id === 'plague') { const tiles = ownedTiles(tgt.idx); targets = targets.concat(tiles.map(_fxTile));
          onImpact = () => tiles.forEach((pos, j) => setTimeout(() => BoardFX.plague(_fxTile(pos)), j * 90)); }
        if (wc.id === 'poach' && !wc.failed) onImpact = () => { BoardFX.flow(_fxChipEl(tgt.idx), from, { color: '#c07fd8', n: 5 }); SFX.wildCardDeal(0); setTimeout(() => SFX.wildCardDeal(1), 260); };   // v0.6.30: card flick as the summon is stolen
      } else targets = [from];                       // self cards: Ambush / Fortify / Windfall
      // v0.6.26: if the card is face-up on the Wild Card table, fly it from the centre instead
      const go = (ft) => { SFX.wildCardFly(); return BoardFX.wildCard(wc, from, targets, { onReveal: () => SFX.wildCardReveal(wc.tier), onImpact, fromTable: !!ft, fromRect: ft && ft.rect }); };   // v0.7.7: the table card's real rect
      _fxHold((BoardFX.wcTableConsume ? BoardFX.wcTableConsume(wc).then(go) : go(false)), 500);   // v0.6.51 (U6): the next tally waits for the card
    });
  }
  // 🎲 v0.6.26: doubles — deal three face-down Wild Cards once the dice and token have settled
  if (snap.wct && snap.wct !== P.wct && BoardFX.wcTable) {
    _fxQ.push(() => BoardFX.wcTable(G.wcTable, G.phase, { deal: true, sfx: _wctSfx }));
  }
  // 🗣 v0.6.22: summon voice — after the claim / temple / chest effect has started
  if (snap.voice && snap.voice !== P.voice && G.lastVoice && G.phase !== 'setup') {
    const v = G.lastVoice, delay = (v.moment === 'temple' || v.moment === 'chest') ? 900 : 650;
    _fxQ.push(() => setTimeout(() => _playVoice(v.id, v.moment), delay));
  }
  // 🗣 v0.6.23: battle start — attacker's voice as the clash begins (stalemate re-fights included)
  if (snap.phase === 'resolve:battle_result' && P.phase !== 'resolve:battle_result' && G.lastBattle && G.lastBattle.attM) {
    const aid = G.lastBattle.attM.id;
    _fxQ.push(() => setTimeout(() => _playVoice(aid, 'battle_start'), 300));
  }
  // v0.6.92: own-tile actions and retreat had no sound
  if (typeof sfxSample === 'function' && P.own && P.cp != null && G.players[P.cp]) {
    const pos0 = G.players[P.cp].position, me = G.players[P.cp].idx;
    if (P.phase === 'resolve:own' && pos0 != null) {
      if (P.own[pos0] === me && snap.own[pos0] == null) _fxQ.push(() => sfxSample('sacrifice'));
      else if (P.el[pos0] && snap.el[pos0] && P.el[pos0] !== snap.el[pos0]) _fxQ.push(() => sfxSample('changeElement'));
    }
    if (P.phase === 'resolve:battle' && snap.phase !== 'resolve:battle' && snap.phase !== 'resolve:battle_result' && snap.phase !== 'game_over') _fxQ.push(() => sfxSample('retreat'));
  }
  const cur = _fxPl(G.currentPlayer);
  if (snap.phase !== P.phase) {
    if (snap.phase === 'resolve:battle' && cur) {
      const pos = cur.position, def = _fxPl(G.board[pos]?.ownerId);
      _fxQ.push(() => { BoardFX.challenge(_fxTile(pos), { att: cur.color, def: def ? def.color : '#9397ab', attName: cur.name, defName: def ? def.name : '' }); });
    }
    if (snap.phase === 'resolve:heal_tile' && cur) { const pos = cur.position; _fxQ.push(() => { BoardFX.heal(_fxTile(pos), 0); SFX.healChime(); }); }
    if (snap.phase === 'resolve:well') _fxQ.push(() => { BoardFX.well(_fxTile(0), 40); SFX.wellFountain(); _fxHold(null, 2000); });   // v0.6.51 (U6)
    if (snap.phase === 'resolve:temple' && cur) { const pos = cur.position; _fxQ.push(() => { BoardFX.temple(_fxTile(pos)); SFX.templeChoir(); }); }
    if (snap.phase === 'resolve:chest' && snap.chest) {
      const ch = snap.chest, pos = ch.tilePos ?? (cur ? cur.position : 7);
      const RC = { Common: '#9aabbc', Uncommon: '#5dc97d', Rare: '#c07fd8' };
      const info = ch.kind === 'potion' ? { icon: '\uE008', title: `${ch.tier} Potion` } /* v0.8.19: Potion.svg via icons.js */
        : ch.kind === 'charm' ? { icon: '\uE007', title: 'Battle Charm' } /* v0.7.21 charm icon */
        : ch.kind === 'warp' ? { icon: '\uE009', title: 'Warp' } /* v0.8.19: Warp.svg via icons.js */
        : { icon: '🎁', title: ch.summon ? `Free Summon · ${ch.summon.name}` : 'Free Summon' };
      // v0.8.3: the chest card holds the next turn summary — pending from the moment it is queued (like Wild Cards), then until it has faded
      _fxPend++; setTimeout(() => { _fxPend = 0; }, 12000);   // watchdog: never for good
      _fxQ.push(() => {
        _fxPend = Math.max(0, _fxPend - 1);
        _fxHold(BoardFX.chest(_fxTile(pos), { ...info, sub: ch.rarity || '', color: RC[ch.rarity] || '#c9a05a' }), 250);
        SFX.chestOpen();
      });
    }
    if (P.phase === 'resolve:battle_result' && P.lb) {
      const lb = P.lb, att = _fxPl(lb.attackerIdx), def = _fxPl(lb.defOwnerIdx);
      const pos = att ? att.position : null;
      if (pos != null) _fxQ.push(() => setTimeout(() => {
        const ti = _fxTile(pos);
        const ac = att ? att.color : '#e05252', dc = def ? def.color : '#5ca8e0';
        if (lb.outcome === 'attacker_wins') { BoardFX.takeover(ti, { from: dc, to: ac, name: att ? att.name : '' }); SFX.takeover(); }
        else if (lb.outcome === 'defender_wins') { BoardFX.held(ti, { color: dc, name: def ? def.name : '' }); SFX.shieldHeld();
          if (lb.defM && lb.defM.id) setTimeout(() => _playVoice(lb.defM.id, 'battle_won'), 450); }   // v0.6.23: defender held — its voice
        else if (lb.outcome === 'mutual') { BoardFX.clash(ti, { a: ac, b: dc, text: 'DOUBLE KO' }); SFX.takeover(); }
        else BoardFX.clash(ti, { a: ac, b: dc, text: 'STALEMATE' });
      }, 250));
    }
  }
  // Mana changes → floating deltas + coin flow from the biggest loser to the biggest gainer
  const deltas = G.players.map((p, i) => ({ idx: p.idx, d: (P.mana[i] != null ? p.mana - P.mana[i] : 0) })).filter(x => x.d);
  const _bhOn = _battleHold();   // v0.6.86
  if (!_bhOn && _bhDeferred.length) _fxQ.push(..._bhDeferred.splice(0));
  if (deltas.length) (_bhOn ? _bhDeferred : _fxQ).push(() => {
    deltas.forEach(x => BoardFX.manaFloat(_fxChip(x.idx), x.d));
    // v0.6.92: Mana floats were silent. Not at the turn start (the income sweep has its own sound).
    if (snap.phase !== 'resolve:turn_summary' && typeof sfxSample === 'function') {
      if (deltas.some(x => x.d > 0)) sfxSample('manaGain', { gap: 400 });
      if (deltas.some(x => x.d < 0)) setTimeout(() => sfxSample('manaLoss', { gap: 400 }), deltas.some(x => x.d > 0) ? 180 : 0);
    }
    const lo = deltas.reduce((a, b) => (b.d < a.d ? b : a)), hi = deltas.reduce((a, b) => (b.d > a.d ? b : a));
    if (lo.d < 0 && hi.d > 0) BoardFX.flow(_fxChip(lo.idx), _fxChip(hi.idx));
  });
  // HP gains on stationed summons (Healing Spring, potions, regen, Lay on Hands…)
  if (snap.phase !== 'resolve:battle_result') {
    const heals = [];
    snap.hp.forEach((t, i) => { const o = P.hp[i]; if (t && o && t.o === o.o && t.id === o.id && t.hp > o.hp) heals.push([i, t.hp - o.hp]); });
    if (heals.length) _fxQ.push(() => { heals.forEach(([i, n], j) => setTimeout(() => BoardFX.heal(_fxTile(i), n), j * 90)); SFX.healChime(); });
  }
}
// v0.6.51 (U6): effects that keep playing after the server has moved on (Wild Card flight, Mana Well burst)
// hold the next player's income tally until they finish. _fxHold(promise, extraMs) or _fxHold(null, ms).
let _fxHolding = 0, _fxHoldUntil = 0, _fxHoldTimer = null;
function _fxHold(promise, extraMs = 0) {
  if (!promise || typeof promise.then !== 'function') { _fxHoldUntil = Math.max(_fxHoldUntil, Date.now() + extraMs); return; }
  _fxHolding++;
  let released = false;
  const release = () => { if (released) return; released = true; _fxHolding = Math.max(0, _fxHolding - 1); _fxHoldUntil = Math.max(_fxHoldUntil, Date.now() + extraMs); };
  promise.then(release, release);
  setTimeout(release, 9000);   // watchdog — never hold the tally forever
}
let _fxPend = 0;   // v0.7.3: Wild Card flights queued but not started yet — they hold the next summary / game over too
function _templeBusy() { try { return typeof TempleFX !== 'undefined' && TempleFX.pending && TempleFX.pending(G); } catch (e) { return false; } }
function _fxHeld() { return _fxHolding > 0 || _fxPend > 0 || Date.now() < _fxHoldUntil || _fxBusy() || _templeBusy() || !!(window.BoardFX && BoardFX.wctHeld && BoardFX.wctHeld()); }   // v0.6.55: queued-but-not-started effects no longer hold the tally
// v0.6.55: poll the hold cheaply and redraw ONCE when it clears (v0.6.51 redrew the whole board every 250 ms while waiting)
function _fxRetryRender() {
  if (_fxHoldTimer) return;
  const t0 = Date.now();
  _fxHoldTimer = setInterval(() => {
    if (_fxQ.length && !_fxBusy()) _fxPump();
    if (!_fxHeld() || Date.now() - t0 > 10000) { clearInterval(_fxHoldTimer); _fxHoldTimer = null; render(); }
  }, 200);
}

function _fxPump() {
  if (!_fxQ.length || _fxBusy()) return;
  const q = _fxQ; _fxQ = [];
  setTimeout(() => q.forEach(fn => { try { fn(); } catch (e) { console.warn('fx', e); } }), 60);
}

function updateDisconnectOverlay(){
  const ov = document.getElementById('disconnect-overlay');
  if (!ov) return;
  if (!G || !G.pausedFor) { ov.classList.remove('visible'); return; }
  const pf = G.pausedFor;
  ov.querySelector('.dco-title').innerHTML = `<span style="color:${pf.color}">${pf.name}</span> has left`;
  ov.querySelector('.dco-code').textContent = G.roomCode;
  ov.querySelector('.dco-wait span').textContent = `Waiting for ${pf.name} to rejoin…`;
  // v0.5.04: Remove Player (host only — hidden on spectator screens)
  const rb = document.getElementById('dco-remove-btn');
  if (rb) {
    rb.style.display = isSpectator ? 'none' : '';
    if (rb._forIdx !== pf.idx) { rb._forIdx = pf.idx; _dcoDisarm(rb); }
  }
  // QR code pointing to /player
  const playerUrl = `${location.protocol}//${location.host}/player`;
  const qrUrlEl = document.getElementById('dco-qr-url');
  if (qrUrlEl) qrUrlEl.textContent = playerUrl;
  const qrEl = document.getElementById('dco-qr');
  if (qrEl && !qrEl._qrDone) {
    qrEl.innerHTML = '';
    try {
      new QRCode(qrEl, { text: playerUrl, width: 120, height: 120,
        colorDark: '#000000', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
      qrEl._qrDone = true;
    } catch(e) { /* QR lib not ready */ }
  }
  ov.classList.add('visible');
}

// v0.6.33: two-tap host Skip Sanction turn
let _sxSkipArmed = 0;
function sxSkipClick() {
  const b = document.getElementById('sx-skip-btn');
  if (!b || isSpectator) return;
  if (Date.now() - _sxSkipArmed > 4000) {
    _sxSkipArmed = Date.now();
    b.classList.add('armed'); b.textContent = 'Tap again to skip';
    setTimeout(() => { const bb = document.getElementById('sx-skip-btn'); if (bb && Date.now() - _sxSkipArmed >= 4000) { bb.classList.remove('armed'); bb.textContent = 'Skip Sanction turn'; } }, 4100);
    return;
  }
  _sxSkipArmed = 0;
  try { ws.send(JSON.stringify({ action: 'sanction_skip' })); } catch (e) {}
}
// v0.6.33: offered tiles pulse; the picked one glows
let _sxTableSeen = false;   // v0.6.36: first sxTable call after (re)connect builds without the deal
function _fortuneSync() {   // v0.6.35: big glowing Fortune number centred on each tile
  for (let i = 0; i < 28; i++) {
    const c = tileElCache.get(i); const inner = c && c.el.querySelector('.tile-inner');
    if (!inner) continue;
    const hold = window.BoardFX && BoardFX.sxFortuneHold && BoardFX.sxFortuneHold();   // v0.6.36: old value until the card lands
    const f = (hold && hold.pos === i && !hold.omenHold) ? (hold.val || 0) : ((G.board[i] && G.board[i].fortune) || 0);
    let el = inner.querySelector(':scope > .fortune-num');
    inner.classList.toggle('has-fortune', !!f);
    // v0.6.38: Omen pinned on the tile (held back during its own reveal until the card lands)
    const om = (hold && hold.pos === i && hold.omenHold) ? hold.omen : (G.board[i] && G.board[i].omen);
    let pin = inner.querySelector(':scope > .omen-pin');
    if (!om) { if (pin) pin.remove(); }
    else {
      if (!pin) { pin = document.createElement('div'); inner.appendChild(pin); }
      const curse = /withering|hollow|bleeding|shackled|toll|betrayer/.test(om.id);
      pin.className = 'omen-pin ' + (curse ? 'c' : 'b');
      pin.style.backgroundImage = `url('/img/omens/omen-${om.id}.webp')`;
      pin.style.setProperty('--fr', '0deg');   // v0.6.59: pin = the landed Sanction card (50%, tile angle, centred)
    }
    if (!f) { if (el) el.remove(); continue; }
    if (!el) { el = document.createElement('div'); inner.appendChild(el); }
    el.className = `fortune-num ${f > 0 ? 'b' : 'c'} l${Math.abs(f)}`;
    el.style.setProperty('--fr', `${-(i / 28) * 360}deg`);   // stay upright on the wheel
    el.textContent = (f > 0 ? '+' : '−') + Math.abs(f);
  }
}
function _sxSync() {
  if (!G) return;
  _fortuneSync();
  // v0.6.36: the card table itself lives in BoardFX.sxTable (board-fx.js)
  if (window.BoardFX && BoardFX.sxTable) {
    try {
      BoardFX.sxTable(G, {
        instant: !_sxTableSeen, tileEl: _fxTile, onHold: () => setTimeout(render, 0),   // v0.6.37: holds released → redraw tiles
        sfx: k => _sxSfx(k),   // v0.6.39
        onRevealDone: seq => { if (!isSpectator) send('sanction_reveal_done', { seq }); },
      });
    } catch (e) { console.warn('sxTable', e); }
    _sxTableSeen = true;
  }
  const on = G.phase && G.phase.startsWith('sanction:') && G.sanction;
  for (let i = 0; i < 28; i++) {
    const c = tileElCache.get(i); const inner = c && c.el.querySelector('.tile-inner');
    if (!inner) continue;
    inner.classList.toggle('sx-offer', !!(on && G.phase === 'sanction:pick_tile' && G.sanction.offers.includes(i)));
    inner.classList.toggle('sx-picked', !!(on && G.phase !== 'sanction:pick_tile' && G.sanction.pickedPos === i));
  }
}
// v0.6.35: tarot card flips in the board centre — upright (gold) or reversed (red) — then drops onto its tile
function _wheelFlipFX(w) {
  const wcEl = document.querySelector('.wheel-center'); if (!wcEl) return;
  const r = wcEl.getBoundingClientRect();
  const wh = document.querySelector('.wheel'), k = wh ? wh.getBoundingClientRect().width / 720 : 1;   // board scale
  const W = 128 * k, H = W * 532 / 300, cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const reduced = window.BoardFX && BoardFX.level === 'reduced';
  const col = w.upright ? '#ffd77a' : '#ff6b6b';
  const el = document.createElement('div');
  el.className = 'wheel-flip';
  Object.assign(el.style, { left: (cx - W / 2) + 'px', top: (cy - H / 2 - 20 * k) + 'px', width: W + 'px', height: H + 'px' });
  el.innerHTML = `<div class="wf-in"><div class="wf-face" style="background-image:url('/img/omens/omen-back-wheel.webp')"></div>
    <div class="wf-face wf-front" style="background-image:url('/img/omens/omen-wheel-of-fortune.webp');box-shadow:0 0 0 3px ${col},0 0 40px ${col}aa"></div></div>`;
  document.body.appendChild(el);
  const lvl = w.after ? ({1:'Glimmer',2:'Radiance',3:'Exaltation','-1':'Tarnish','-2':'Blight','-3':'Doom'})[w.after] : 'Neutral';
  const cap = document.createElement('div');
  cap.className = 'wheel-flip-cap';
  Object.assign(cap.style, { left: cx + 'px', top: (cy + H / 2 - 4 * k) + 'px', color: col, fontSize: Math.round(22 * k) + 'px', textShadow: `0 0 18px ${col}88, 0 2px 4px #000` });
  cap.innerHTML = w.jackpot ? `JACKPOT +${w.jackpot}✦` : `${w.upright ? 'BLESSING' : 'CURSE'}<div style="font-size:.6em;letter-spacing:.16em;margin-top:4px;color:#f5efe0">Tile ${w.pos} · ${lvl} ${w.after > 0 ? '+' + w.after : w.after}</div>`;
  document.body.appendChild(cap);
  const inner = el.querySelector('.wf-in');
  const endRot = w.upright ? 'rotateY(180deg)' : 'rotateY(180deg) rotateZ(180deg)';
  if (reduced) { inner.style.transform = endRot; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 }); }
  else {
    el.animate([{ transform: 'translateY(-240px) scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 450, easing: 'cubic-bezier(.25,.7,.3,1)' });
    inner.animate([{ transform: 'rotateY(0)' }, { transform: (w.upright ? 'rotateY(90deg)' : 'rotateY(90deg) rotateZ(90deg)') + ' scale(1.15)', offset: .5 }, { transform: endRot }],
      { duration: 900, delay: 450, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' });
  }
  setTimeout(() => {
    cap.style.opacity = '1';
    if (window.BoardFX) {
      try { BoardFX.ring && BoardFX.ring(cx, cy, 130 * k, col, { dur: 800, grow: 2.2, width: 4 }); } catch (e) {}
      if (w.jackpot) { try { BoardFX.sparks && BoardFX.sparks(cx, cy, '#ffd77a', 24, 170 * k, { dur: 900, size: 6 }); } catch (e) {} }
    }
  }, reduced ? 200 : 1300);
  // drop onto the tile
  setTimeout(() => {
    cap.style.opacity = '0';
    const t = typeof _fxTile === 'function' ? _fxTile(w.pos) : null;
    if (t && !reduced) {
      const tr = t.getBoundingClientRect(), dx = tr.left + tr.width / 2 - cx, dy = tr.top + tr.height / 2 - (cy - 20 * k);
      el.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px,${dy}px) scale(.18)`, opacity: .2 }], { duration: 550, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'forwards' });
      setTimeout(() => { try { window.BoardFX && BoardFX.ring && BoardFX.ring(tr.left + tr.width / 2, tr.top + tr.height / 2, 50 * k, col, { dur: 600, grow: 2, width: 3 }); } catch (e) {} }, 520);
    } else el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' });
  }, reduced ? 1800 : 2900);
  setTimeout(() => { el.remove(); cap.remove(); }, reduced ? 2300 : 3600);
}
// v0.6.39: Sanction-turn sound effects (/audio/sx-*.mp3)
const _SX_SFX = { sanctioned: .75, redeem: .7, fanfare: .6, blessing: .6, curse: .65, jackpot: .6, fly: .5 };
const _sxSfxPool = {};
Object.keys(_SX_SFX).forEach(k => { const a = new Audio('/audio/sx-' + k + '.mp3'); a.preload = 'auto'; _sxSfxPool[k] = a; });
function _sxSfx(k) {
  const L = _sfxLvl(), base = _SX_SFX[k]; if (!base || L <= 0) return;
  try { const a = _sxSfxPool[k].cloneNode(); a.volume = Math.min(1, base * L); a.play().catch(() => {}); } catch (e) {}
}
// v0.6.40: tarot Sanctioned / Redeemed moment (BoardFX.sxMoment); placeholder banner kept as a fallback
const _sxChipHold = {};
// v0.6.42: a Sanction caused by a battle waits until the battle overlay is gone, then plays after the tile effect
let _sxAfterBattle = [];
let _phxAfterBattle = [];   // v0.6.77
const SX_AFTER_BATTLE_MS = 1600;
const _sxBattleShowing = (ph) => ph === 'resolve:battle' || ph === 'resolve:battle_result';
function _sxMoment(kind, p) {
  const release = () => { delete _sxChipHold[p.idx]; setTimeout(render, 0); };
  if (window.BoardFX && BoardFX.sxMoment) {
    BoardFX.sxMoment(kind, p, { sfx: k => _sxSfx(k), chipEl: () => _fxChipEl(p.idx), onLand: release, onDone: () => { if (p.idx in _sxChipHold) release(); _fxPump(); } });
    return;
  }
  _sxSfx(kind === 'sanc' ? 'sanctioned' : 'redeem'); release();
  if (kind === 'phoenix') return;   // v0.6.77: no banner fallback for the Phoenix
  const el = document.createElement('div');
  el.className = 'sx-moment ' + kind;
  el.innerHTML = kind === 'sanc' ? `⛓ <span style="color:${p.color}">${p.name.toUpperCase()}</span> IS SANCTIONED` : `✨ <span style="color:${p.color}">${p.name.toUpperCase()}</span> IS REDEEMED`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => el.classList.remove('show'), 2600);
  setTimeout(() => el.remove(), 3100);
}

// v0.5.04: two-tap Remove Player — first tap arms (4s), second tap sends remove_player.
let _dcoArmTimer = null;
function _dcoDisarm(rb){
  clearTimeout(_dcoArmTimer); _dcoArmTimer = null;
  rb.classList.remove('armed');
  const n = (G && G.pausedFor) ? G.pausedFor.name : 'Player';
  rb.textContent = `Remove ${n}`;
}
function dcoRemoveClick(){
  const rb = document.getElementById('dco-remove-btn');
  if (!rb || !G || !G.pausedFor || isSpectator) return;
  if (!rb.classList.contains('armed')) {
    rb.classList.add('armed');
    rb.textContent = `Tap again to remove ${G.pausedFor.name} for good`;
    _dcoArmTimer = setTimeout(() => _dcoDisarm(rb), 4000);
    return;
  }
  const idx = G.pausedFor.idx;
  _dcoDisarm(rb);
  try { ws.send(JSON.stringify({ action: 'remove_player', idx })); } catch(e) {}
}

function renderConnecting(app){
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;';
  d.innerHTML = `<div style="font-family:'Cinzel',serif;font-size:32px;font-weight:700;letter-spacing:.12em;color:#b5abfc;">Summon Board</div>
    <div style="font-size:13px;color:#9397ab;">Waiting for server connection…</div>
    <div style="display:flex;gap:8px;margin-top:4px;">
      <div style="width:8px;height:8px;border-radius:50%;background:#9184d9;animation:bounce 1.2s ease-in-out infinite;"></div>
      <div style="width:8px;height:8px;border-radius:50%;background:#9184d9;animation:bounce 1.2s ease-in-out infinite .2s;"></div>
      <div style="width:8px;height:8px;border-radius:50%;background:#9184d9;animation:bounce 1.2s ease-in-out infinite .4s;"></div>
    </div>`;
  app.appendChild(d);
}

function doStartGame(){
  if(ws && ws.readyState === WebSocket.OPEN){
    _playSfx(_sfxTitle);
    send('start_game', { roundLimit: selectedRoundLimit });
  }
}

// ─── About modal ─────────────────────────────────────────────────────────────
function openAboutModal(showHowToPlay = true) {
  if (document.getElementById('about-modal-backdrop')) return;
  const backdrop = document.createElement('div');
  backdrop.className = 'about-modal-backdrop';
  backdrop.id = 'about-modal-backdrop';

  const howToPlayHTML = showHowToPlay ? `
    <div class="about-modal-section">
      <h3>How to Play</h3>
      <p>One person hosts and screen-shares the board on a video call (Discord, Zoom, whatever you use). Everyone else plays on their phone, with no download needed. Enter the room code and pick a starter set to join.</p>
      <p>The goal of the game is to hold the most tiles when the round limit runs out, or be the last player standing. If you end your turn with no tiles (after round 1), you're eliminated.</p>
      <p>Open ☰ → How to Play on your phone for the full rules.</p>
    </div>` : '';

  backdrop.innerHTML = `
    <div class="about-modal-card">
      <button class="about-modal-close" id="about-modal-close-btn">✕</button>
      <div class="about-modal-eyebrow">About the Game</div>
      <div class="about-modal-title">Summoner's Gambit</div>
      <div class="about-modal-section">
        <p>This game was born out of a few things, and if you clicked the About button, you probably want to know what they are.</p>
        <p>The first was a lack of things I could actually do online with friends and family over Discord or a video call. Quizzes only go so far. The second was board games. It always struck me that a proper board game should just work as a video game, yet every one I came across made it nearly impossible to play with friends. The hardest part of any board game is convincing people to try it, and then everyone has to buy it first. The third was simpler: I've always wanted to make a video game and put it out there, to see if the idea would stick.</p>
        <p>So here it is! My first, and hopefully not my last, board game: Summoner's Gambit. It's a bit of an abomination of video games and board games I've loved, with ideas taken and tweaked into something I hope is a unique and fun afternoon for a crew of friends or family.</p>
      </div>
      ${howToPlayHTML}
      <div class="about-modal-section">
        <h3>Credits</h3>
        <p>This game was vibe coded with Claude. I'm not a developer, I just have ideas, and Claude made them real. The art was all made with AI in ComfyUI using Krea 2, and animated with LTX 2.5 and MiniMax H3. The sound was made with Claude, and with Yue2 in ComfyUI. Without them I couldn't have done any of this.</p>
        <p>I'm not saying I don't need artists, or that I'd replace them with AI. I'm one person with no budget and very little time, and people with skills need to be paid. If I ever ask an artist for help, I want to be able to pay them. Without artists the world would be a pale shade of what it is, so if you find one you like, please support them. It's ruff out there.</p>
        <p>That said, none of that is the point of this game. I just wanted to make something fun and share it. I hope you find some joy in it.</p>
      </div>
      <div class="about-modal-section">
        <h3>Support &amp; Links</h3>
        <div class="about-modal-links">
          <a class="about-modal-link" href="https://ko-fi.com/fortyonethoughts" target="_blank" rel="noopener">☕ Buy me a coffee</a>
        </div>
      </div>
    </div>`;

  document.body.appendChild(backdrop);
  backdrop.addEventListener('click', e => { if (e.target === backdrop) closeAboutModal(); });
  document.getElementById('about-modal-close-btn').addEventListener('click', closeAboutModal);
}

function closeAboutModal() {
  const el = document.getElementById('about-modal-backdrop');
  if (el) el.remove();
}

function renderLobby(app){
  const root = document.createElement('div');
  root.id = 'scale-root';
  scaleRoot(root);

  // Background image
  const bg = document.createElement('div');
  // v0.6.25: new splash art behind the lobby (summoning circle glow pulses beneath the panels)
  bg.style.cssText = `position:absolute;inset:0;background:url(/img/backgrounds/splash.webp) center/cover no-repeat;z-index:0;`;
  root.appendChild(bg);
  // v0.8.6: 10 s idle loop of the splash (MiniMax H3 + Remacri upscale) over the still. One <video> is kept
  //   across lobby redraws so it never restarts; the still stays underneath as the poster / fallback.
  //   Board Effects "Reduced" or the device's reduced-motion setting → still image only.
  const reducedLobby = (window.BoardFX && BoardFX.level === 'reduced')
    || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!reducedLobby) {
    let vid = window._lobbyLoopVid;
    if (!vid) {
      vid = document.createElement('video');
      vid.className = 'lobby-loop';
      vid.muted = true; vid.loop = true; vid.autoplay = true; vid.playsInline = true;
      vid.setAttribute('muted', ''); vid.setAttribute('playsinline', '');
      vid.preload = 'auto';
      vid.poster = '/img/backgrounds/splash.webp';
      for (const [src, type] of [['/img/backgrounds/splash-loop.webm', 'video/webm'], ['/img/backgrounds/splash-loop.mp4', 'video/mp4']]) {
        const so = document.createElement('source'); so.src = src; so.type = type; vid.appendChild(so);
      }
      vid.addEventListener('playing', () => vid.classList.add('on'));
      vid.addEventListener('error', () => vid.remove(), true);
      window._lobbyLoopVid = vid;
    }
    root.appendChild(vid);
    const pr = vid.play(); if (pr && pr.catch) pr.catch(() => {});
  } else if (window._lobbyLoopVid) {
    window._lobbyLoopVid.pause();
  }
  const glow = document.createElement('div');
  glow.className = 'lobby-circle-glow';
  root.appendChild(glow);

  // Overlay: light at the top so the art shows, darker behind the panels
  const ov = document.createElement('div');
  ov.style.cssText = 'position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,6,16,.15) 0%,rgba(8,6,16,.05) 28%,rgba(8,6,16,.55) 55%,rgba(8,6,16,.88) 100%);z-index:1;';
  root.appendChild(ov);

  const splash = document.createElement('div');
  splash.className = 'lobby-splash';

  const playerCount = G.players.length;
  const canStart = playerCount >= 2;
  const code = G.roomCode || '????';
  const playerURL = `${location.protocol}//${location.host}/player`;
  const spectatorURL = `${location.protocol}//${location.host}/spectate`;
const SET_NAMES = {A:'The Cabal',B:'The Warpack',C:'The Order',D:'The Arcane Watch',E:'Divine Guard',F:'Chaos Legion',G:'Dead Covenant',H:'Ancient Guard'};

  // ── Brand
  const brand = document.createElement('div');
  brand.className = 'lobby-brand';
  brand.innerHTML = `
    <img class="lobby-brand-logo" src="/img/logos/logo-main.webp" alt="Summoner's Gambit">
    <div class="lobby-brand-sub"><button class="about-inline-btn" onclick="openAboutModal(true)">About</button> &nbsp;·&nbsp; Host View &nbsp;·&nbsp; Lobby &nbsp;·&nbsp; ${SG_BOARD_VERSION} &nbsp;·&nbsp; srv ${G.serverVersion||'?'} </div>`;  // v0.6.31: Sound Settings moved to the bottom-left row
  splash.appendChild(brand);

  // ── Two panels
  const panels = document.createElement('div');
  panels.className = 'lobby-panels';

  // Left: Join info
  const leftPanel = document.createElement('div');
  leftPanel.className = 'lobby-panel';
  leftPanel.style.cssText = 'width:300px;flex-shrink:0;';
  leftPanel.innerHTML = `
    <div class="lobby-panel-title">Room Code</div>
    <div class="lobby-code-box">
      <div class="lobby-code-value">${code}</div>
      <div class="lobby-code-hint">Share with players</div>
    </div>
    <div style="margin-top:10px;">
      <div class="lobby-url-lbl">Player URL</div>
      <div class="lobby-url-box">${playerURL}</div>
    </div>
    <div style="margin-top:6px;">
      <div class="lobby-url-lbl" style="color:#9b8dc8;">Spectator URL</div>
      <div class="lobby-url-box" style="color:#9b8dc8;border-color:#9b8dc8;">${spectatorURL}</div>
    </div>
    <div class="lobby-qr-wrap">
      <div class="lobby-qr-lbl">Scan to Join</div>
      <div class="lobby-qr-box" id="lobby-qr-btn" role="button" tabindex="0" title="Open the player view in a new window" style="cursor:pointer;transition:transform .15s ease, box-shadow .15s ease"><div id="lobby-qr-canvas"></div></div>
      <div class="lobby-qr-hint">Point your phone camera at this code, or click to open</div>
    </div>
`;   // v0.8.17: Discord moved to the options row   // v0.7.15: Discord replaces the "N / 6 joined" counter
  panels.appendChild(leftPanel);

  // Right: Player roster
  const rightPanel = document.createElement('div');
  rightPanel.className = 'lobby-panel';
  rightPanel.style.cssText = 'flex:1;min-width:0;display:flex;flex-direction:column;';
  rightPanel.innerHTML = `<div class="lobby-panel-title" style="display:flex;justify-content:space-between;align-items:center;"><span>Players</span><span id="lobby-kofi-slot"></span></div>`;   // v0.7.15: Ko-fi top-right of the Players panel

  const grid = document.createElement('div');
  grid.className = 'lobby-slot-grid';

  for(let i = 0; i < 6; i++){
    const p = G.players[i];
    const slot = document.createElement('div');
    slot.className = `lobby-slot ${p ? 'filled' : 'empty'}`;
    if(p){
      const setLabel = p.starterSet ? `Set ${p.starterSet} — ${SET_NAMES[p.starterSet]||''}` : '';
      const dcBadge = p.isConnected === false
        ? `<span style="font-size:9px;color:#e87;letter-spacing:.05em;margin-left:6px;">⚠ reconnecting…</span>` : '';
      slot.style.opacity = p.isConnected === false ? '0.45' : '';
      // v0.6.63: bots; the host can remove them (✕)
      const botTag = '';   // v0.6.64: no bot tag or play style — how a bot plays is for players to discover
      slot.innerHTML = `
        <div style="flex-shrink:0;">${playerSigilSVG(p, 30)}</div>
        <div class="lobby-slot-name" style="color:${p.color};">${p.name}${botTag}${dcBadge}</div>
        <div class="lobby-slot-set">${setLabel}</div>`;
      if (p.isBot && !isSpectator) {
        slot.style.position = 'relative';
        const rm = document.createElement('button');
        rm.title = `Remove ${p.name}`; rm.textContent = '✕';
        rm.style.cssText = 'position:absolute;top:6px;right:6px;width:22px;height:22px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.35);color:#e8dcc0;font-size:11px;cursor:pointer;line-height:1;padding:0;';
        rm.onclick = (e) => { e.stopPropagation(); send('remove_bot', { idx: p.idx }); };
        slot.appendChild(rm);
      }
    } else if (!isSpectator && i === playerCount) {
      // v0.6.63: first open slot = Add Bot (a random bot from the pool joins)
      slot.innerHTML = `
        <div style="width:30px;height:30px;border-radius:50%;border:1px dashed rgba(255,200,64,.5);flex-shrink:0;display:flex;align-items:center;justify-content:center;">
          <span style="font-size:14px;">🤖</span>
        </div>
        <div class="lobby-slot-empty-text" style="color:#ffc840;opacity:.9;">+ Add Bot</div>`;
      slot.style.cursor = 'pointer';
      slot.title = 'Add a bot to this game';
      slot.onclick = () => send('add_bot');
    } else {
      slot.innerHTML = `
        <div style="width:30px;height:30px;border-radius:50%;border:1px dashed rgba(255,255,255,.18);flex-shrink:0;display:flex;align-items:center;justify-content:center;">
          <span style="font-size:14px;color:rgba(255,255,255,.18);">+</span>
        </div>
        <div class="lobby-slot-empty-text">Open Slot</div>`;
    }
    grid.appendChild(slot);
  }

  // Waiting dots if no players yet
  if(playerCount === 0){
    const dots = document.createElement('div');
    dots.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px 0;';
    dots.innerHTML = `<div class="lobby-dot-row"><div class="lobby-dot"></div><div class="lobby-dot"></div><div class="lobby-dot"></div></div>
      <span style="font-size:11px;color:var(--text-mute);">Waiting for players to connect…</span>`;
    rightPanel.appendChild(dots);
  }

  rightPanel.appendChild(grid);

  // v0.6.65: lobby news ticker (filled by news.js) now sits in the empty space under the player slots,
  // so it no longer pushes the Rounds / Setup / Start rows down
  const newsSlot = document.createElement('div');
  newsSlot.id = 'sg-news-ticker';
  newsSlot.style.cssText = 'width:100%;display:flex;justify-content:center;margin-top:auto;padding-top:12px;';
  rightPanel.appendChild(newsSlot);

  // v0.8.12: Play Solo — this tab becomes the player's Desktop Mode, with this board (as host) in the right panel.
  // Host screen only: not on spectators, not on the board embedded in that Desktop Mode.
  // v0.8.15: moved to the left panel under Join our Discord (the Players panel was pushing the toggles off screen).
  if (!isSpectator && !isEmbed && G.roomCode) {
    const soloRow = document.createElement('div');
    soloRow.className = 'lobby-solo-row';
    const soloBtn = document.createElement('button');
    soloBtn.className = 'lobby-solo-btn'; soloBtn.id = 'lobby-solo-btn';
    soloBtn.textContent = '▶ Play Solo';
    soloBtn.title = 'Play from this screen: your controls on the left, this board on the right';
    soloBtn.onclick = () => { location.href = '/player?solo=' + encodeURIComponent(G.roomCode); };
    const soloSub = document.createElement('div');
    soloSub.className = 'lobby-solo-sub'; soloSub.textContent = 'Play against bots';
    soloRow.appendChild(soloBtn); soloRow.appendChild(soloSub);
    leftPanel.appendChild(soloRow);
  }

  panels.appendChild(rightPanel);
  splash.appendChild(panels);

  // ── Ko-fi link — flush under right panel
  const kofiRow = document.createElement('div');
  kofiRow.style.cssText = 'width:100%;max-width:960px;display:flex;justify-content:center;align-items:center;margin-top:4px;';   // v0.7.15: options only, centred
  const sndBtn = document.createElement('button');   // v0.6.31: Sound Settings bottom-left, opposite Ko-fi
  sndBtn.className = 'mute-btn'; sndBtn.id = 'mute-btn'; sndBtn.title = 'Sound settings';
  sndBtn.onclick = openAudioSettings;
  // v0.7.15: icon only, top-right corner just left of full screen
  sndBtn.style.cssText = 'position:fixed;top:16px;right:62px;z-index:50;';
  sndBtn.textContent = (_musicLvl()<=0 && _sfxLvl()<=0 ? '🔇' : '⚙');
  splash.appendChild(sndBtn);
  const fsBtn = document.createElement('button');   // v0.6.43: Full screen
  fsBtn.className = 'mute-btn'; fsBtn.title = 'Full screen (F)'; fsBtn.onclick = toggleFullscreen;
  // v0.6.59: plain ⛶ button in the top-right corner (same as the game top bar), out of the Sound row so Start stays put
  fsBtn.id = 'fs-btn'; fsBtn.textContent = '⛶';
  fsBtn.style.cssText = 'position:fixed;top:16px;right:16px;z-index:50;';
  splash.appendChild(fsBtn);
  const kofiLink = document.createElement('a');
  kofiLink.className = 'kofi-corner';
  kofiLink.href = 'https://ko-fi.com/fortyonethoughts';
  kofiLink.target = '_blank';
  kofiLink.rel = 'noopener';
  kofiLink.textContent = '☕ Buy me a coffee';
  // v0.7.13: Discord invite beside Ko-fi (logo file: /img/icons/discord.svg — falls back to text if missing)
  const linkGroup = document.createElement('div');
  linkGroup.style.cssText = 'display:inline-flex;align-items:center;gap:10px;flex-shrink:0;';
  const discordLink = document.createElement('a');
  discordLink.href = 'https://discord.gg/srFkrEqgSm';
  discordLink.target = '_blank'; discordLink.rel = 'noopener';
  discordLink.title = 'Join the Summoner\'s Gambit Discord';
  // v0.7.16: same look as the ⚙ / ⛶ buttons (.mute-btn), white logo
  discordLink.className = 'mute-btn';
  discordLink.style.cssText = 'width:auto;height:38px;padding:0 14px;gap:8px;display:inline-flex;align-items:center;color:#fff;font:600 13px Inter,sans-serif;text-decoration:none;';
  const dImg = document.createElement('img');
  dImg.src = '/img/icons/discord.svg'; dImg.alt = 'Discord';
  dImg.style.cssText = 'height:18px;width:auto;display:block;filter:brightness(0) invert(1);';   // v0.7.16: white
  dImg.onerror = () => dImg.remove();
  discordLink.appendChild(dImg);
  discordLink.appendChild(document.createTextNode('Join our Discord'));
  // v0.7.15: Discord under the QR code (left panel), Ko-fi in the Players panel header
  rightPanel.querySelector('#lobby-kofi-slot').appendChild(kofiLink);
  splash.appendChild(kofiRow);
  if (window.SGNews) { SGNews.mountTicker(newsSlot); SGNews.refresh(); }

  // ── Round limit selector (host only) — sync to server's current value (handles auto-switch)
  if (G.roundLimit && [10,20,30].includes(G.roundLimit)) selectedRoundLimit = G.roundLimit;
  if (!isSpectator) {
    const rlWrap = document.createElement('div');
    rlWrap.className = 'round-limit-wrap';
    rlWrap.innerHTML = `<div class="round-limit-lbl">Rounds per Player</div>
      <div class="round-limit-btns">
        ${[10,20,30].map(n=>`<button class="round-limit-btn${selectedRoundLimit===n?' selected':''}" data-limit="${n}">${n}</button>`).join('')}
      </div>`;
    rlWrap.querySelectorAll('.round-limit-btn').forEach(btn => {
      btn.onclick = () => {
        selectedRoundLimit = Number(btn.dataset.limit);
        rlWrap.querySelectorAll('.round-limit-btn').forEach(b => b.classList.toggle('selected', Number(b.dataset.limit) === selectedRoundLimit));
      };
    });
    // v0.6.32: Skip setup toggle (host only) — server holds G.skipSetup so phones can show it
    const ssWrap = document.createElement('div');
    ssWrap.className = 'round-limit-wrap';
    ssWrap.innerHTML = `<div class="round-limit-lbl">Setup Phase</div>
      <div class="round-limit-btns">
        <button class="round-limit-btn${!G.skipSetup?' selected':''}" data-skip="0">Normal</button>
        <button class="round-limit-btn${G.skipSetup?' selected':''}" data-skip="1" title="Skip the setup phase: summons are placed automatically">Auto</button>
      </div>`;
    ssWrap.querySelectorAll('.round-limit-btn').forEach(btn => {
      btn.onclick = () => {
        const on = btn.dataset.skip === '1';
        ssWrap.querySelectorAll('.round-limit-btn').forEach(b => b.classList.toggle('selected', b === btn));
        send('set_skip_setup', { on });
      };
    });
    // v0.6.63: Bot speed (host only) — Normal waits for the board's animations, Fast halves the pauses, Instant is for testing
    const bsWrap = document.createElement('div');
    bsWrap.className = 'round-limit-wrap';
    const bs = G.botSpeed || 'normal';
    bsWrap.innerHTML = `<div class="round-limit-lbl">Bot Speed</div>
      <div class="round-limit-btns">
        ${['normal','fast','instant'].map(k=>`<button class="round-limit-btn${bs===k?' selected':''}" data-bs="${k}">${k[0].toUpperCase()+k.slice(1)}</button>`).join('')}
      </div>`;
    bsWrap.querySelectorAll('.round-limit-btn').forEach(btn => {
      btn.onclick = () => {
        bsWrap.querySelectorAll('.round-limit-btn').forEach(b => b.classList.toggle('selected', b === btn));
        send('set_bot_speed', { speed: btn.dataset.bs });
      };
    });
    // v0.6.60: Rounds and Setup side by side on one line so Start sits higher (nothing below the splash art)
    const optRow = document.createElement('div');
    optRow.style.cssText = 'display:flex;justify-content:center;align-items:flex-start;gap:48px;width:100%;max-width:960px;margin-top:8px;';
    rlWrap.style.cssText = 'width:auto;margin-top:0;'; ssWrap.style.cssText = 'width:auto;margin-top:0;';
    optRow.appendChild(rlWrap); optRow.appendChild(ssWrap);
    // v0.8.13: Battle Rules toggle removed — Battle v3 is locked in (server v1.0.211).
    if (G.players.some(pl => pl.isBot)) { bsWrap.style.cssText = 'width:auto;margin-top:0;'; optRow.appendChild(bsWrap); }
    // v0.6.61: options sit in the Sound Settings / Ko-fi row (between them) — one row less under the panels
    optRow.style.cssText = 'display:flex;justify-content:center;align-items:flex-start;gap:40px;width:auto;margin:0;';
    // v0.6.67: with Bot Speed showing, tighten the row so everything stays on one line (no wrapped labels)
    if (bsWrap.parentNode === optRow) { optRow.classList.add('lobby-opts-compact'); optRow.style.gap = '22px'; }
    kofiRow.style.alignItems = 'center';
    kofiRow.appendChild(optRow);   // v0.7.15: the row holds only the options now
  }

  // v0.8.17: Join our Discord sits at the end of the options row (Rounds / Setup), with its own label
  {
    const discWrap = document.createElement('div');
    discWrap.className = 'round-limit-wrap';   // v0.8.18: same label gap as Rounds / Setup
    discWrap.style.cssText = 'width:auto;margin-top:0;';
    discWrap.innerHTML = '<div class="round-limit-lbl">Community</div><div class="round-limit-btns"></div>';
    discordLink.classList.add('lobby-disc-btn');
    discordLink.style.height = '';
    discWrap.lastElementChild.appendChild(discordLink);
    const optRowEl = kofiRow.firstElementChild;
    (optRowEl || kofiRow).appendChild(discWrap);
  }

  // ── Start button (host only) / spectator waiting notice
  const startWrap = document.createElement('div');
  startWrap.className = 'lobby-start-wrap';
  if (isSpectator) {
    startWrap.innerHTML = `<div style="font-family:'Cinzel',serif;font-size:10px;letter-spacing:.25em;color:var(--text-mute);text-transform:uppercase;padding:12px 0;">👁 Watching — waiting for host to start</div>`;
  } else {
    const startBtn = document.createElement('button');
    startBtn.className = 'lobby-start-btn';
    startBtn.disabled = !canStart;
    startBtn.textContent = canStart ? 'Start Game' : 'Waiting for Players…';
    startBtn.onclick = doStartGame;
    startWrap.appendChild(startBtn);
  }
  if (!isSpectator) {
    const hint = document.createElement('div');
    hint.className = 'lobby-start-hint';
    hint.textContent = canStart
      ? `${playerCount} player${playerCount!==1?'s':''} ready — ${selectedRoundLimit} rounds per player`
      : 'Need at least 2 players to start';
    startWrap.appendChild(hint);
  }
  splash.appendChild(startWrap);

  root.appendChild(splash);

  app.appendChild(root);

  // Generate QR code after DOM is ready
  const qrEl = document.getElementById('lobby-qr-canvas');
  if(qrEl && typeof QRCode !== 'undefined'){
    try{
      new QRCode(qrEl, {
        text: playerURL,
        width: 110,
        height: 110,
        colorDark: '#000000',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
    }catch(e){ qrEl.textContent = playerURL; }
  }
  // v0.8.4: the QR code is a button — opens the player view in a new window
  const qrBtn = document.getElementById('lobby-qr-btn');
  if (qrBtn) {
    const openPlayer = () => { try { window.open(playerURL, '_blank', 'noopener'); } catch (e) {} };
    qrBtn.addEventListener('click', openPlayer);
    qrBtn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPlayer(); } });
    qrBtn.addEventListener('mouseenter', () => { qrBtn.style.transform = 'translateY(-2px) scale(1.03)'; qrBtn.style.boxShadow = '0 0 18px rgba(241,198,106,.45)'; });
    qrBtn.addEventListener('mouseleave', () => { qrBtn.style.transform = ''; qrBtn.style.boxShadow = ''; });
  }
}

function _buildTokens(tokLayer, effPos) {   // v0.8.5: was inline in renderGame()
  const N = 28, R = 316, TOKEN_RING_R = R + 20.5;
  G.players.forEach((p, pi) => {
    const tileIdx = effPos[pi];
    const angleRad = (tileIdx / N) * 2 * Math.PI;

    // Spread tokens that share the same tile
    const tokensAtTile = G.players.filter((q, qi) => effPos[qi] === tileIdx);
    const ti = tokensAtTile.findIndex(q => q.idx === p.idx);
    const offsetX = (ti - (tokensAtTile.length - 1) / 2) * 15;

    const isHopping = boardTokenAnim && boardTokenAnim.playerIdx === pi;

    // Token center in wheel coords (360,360 = wheel center) — flag up, pin at art center
    const cx = 360 + TOKEN_RING_R * Math.sin(angleRad) + offsetX;
    const cy = 380 - TOKEN_RING_R * Math.cos(angleRad);

    const tok = document.createElement('div');
    tok.className = 'player-token' + (isHopping ? ' hopping' : '');
    tok.style.cssText = `left:${cx - 70}px;top:${cy - 140}px;`; // anchor BOTTOM of token box to ring (base at cy)
    tok.innerHTML = playerTokenSVG(p, 140)
      + (p.idx === _leaderIdx && !p.eliminated ? (SG_ART.crown   // v0.8.0: the user's Crown.svg, gold
          ? `<div class="tok-crown" style="position:absolute;left:50%;top:4px;transform:translateX(-50%);width:28px;height:28px;color:#ffd77a;filter:drop-shadow(0 0 5px #ffd77a) drop-shadow(0 2px 2px rgba(0,0,0,.7));">${SG_ART.crown}</div>`
          : `<div style="position:absolute;left:50%;top:6px;transform:translateX(-50%);font-size:24px;filter:drop-shadow(0 0 6px #ffd77a) drop-shadow(0 2px 2px rgba(0,0,0,.6));">👑</div>`) : '');
    if (p.eliminated) tok.style.cssText += 'opacity:.28;filter:grayscale(1);';   // v0.6.20
    else if (p.sanctioned) tok.style.cssText += 'opacity:.75;filter:saturate(.5) drop-shadow(0 0 3px #e0565b) drop-shadow(0 0 8px rgba(224,86,91,.8));';   // v0.6.33
    tokLayer.appendChild(tok);
  });
}

function renderGame(app){
  const root = document.createElement('div');
  root.id = 'scale-root';

  const curPlayer = G.players[G.currentPlayer];
  const isSetup = G.phase === 'setup';
  const setupTurnDisplay = G.setupTotalTurns > 0
    ? ` · Turn ${(G.setupTurnIdx || 0) + 1}/${G.setupTotalTurns}`
    : '';
  const phaseLabel = isSetup && G.autoSetupRunning
    ? `Auto Setup — placing summons${setupTurnDisplay}`   // v0.6.32
    : isSetup
    ? `Setup Phase — Round ${G.setupRound || 1} of 3${setupTurnDisplay}`
    : (PHASE_LABELS[G.phase] || G.phase);
  const roundLabel = isSetup
    ? `Setup R${G.setupRound || 1}/3`
    : `Round ${G.round != null ? G.round : Math.floor(G.turnCount / G.players.length) + 1} of ${G.roundLimit || 20}`;   // v0.6.46: real round
  const lastRoll = curPlayer ? curPlayer.lastDiceRoll : null;

  // ── Topbar
  const tb = document.createElement('div');
  tb.className = 'topbar';
  tb.innerHTML = `
    <div class="logo">⚔️</div>
    <div class="room-block">
      <span class="room-lbl">Board <span style="color:var(--text-mute);font-size:8px;letter-spacing:.1em;">· v0.8.14</span> <span style="color:var(--text-mute);font-size:8px;letter-spacing:.05em;">srv ${G.serverVersion||'?'}</span></span>
      <span class="room-code" style="color:var(--accent-lit);">${G.roomCode || '????'}</span>
    </div>
    <div class="tb-title">Summoners Gambit</div><!-- v0.8.0: title centred over the board; name / phase / round / Last Roll moved or removed -->
    <div class="tb-right">
      <button class="mute-btn" id="rules-btn" onclick="openRulesRecap()" title="Rules recap (R)" style="font-family:'Cinzel',serif;font-size:13px;width:auto;padding:0 12px;font-weight:700;letter-spacing:.06em;display:inline-flex;align-items:center"><span style="font-size:18px;line-height:1;margin-right:7px;display:inline-flex">📜</span>Rules</button><!-- v0.7.23 bigger scroll + 7px gap -->
      <div class="vdiv"></div>
      <button class="mute-btn" id="fs-btn" onclick="toggleFullscreen()" title="Full screen (F)">⛶</button>
      <div class="vdiv"></div>
      <button class="mute-btn" id="mute-btn" onclick="openAudioSettings()" title="Sound settings">${_musicLvl()<=0 && _sfxLvl()<=0 ? '🔇' : '⚙'}</button>
      <div class="vdiv"></div>
      ${isSpectator
        ? `<div style="font-family:'Cinzel',serif;font-size:8px;letter-spacing:.22em;color:#9184d9;background:rgba(145,132,217,.14);border:1px solid rgba(145,132,217,.3);border-radius:5px;padding:5px 10px;text-transform:uppercase;">👁 Spectating</div>`
        : `<button class="tb-end-btn" onclick="showEndGameModal()">End Game</button>`}
    </div>`;
  root.appendChild(tb);

  // ── Main
  const main = document.createElement('div');
  main.className = 'main';
  root.appendChild(main);

  // ── Board area
  const boardArea = document.createElement('div');
  boardArea.className = 'board-area';

  // Background image layer
  const boardBg = document.createElement('div');
  boardBg.className = 'board-bg';
  boardBg.style.backgroundImage = `url(${BKG_SRC})`;
  boardArea.appendChild(boardBg);

  main.appendChild(boardArea);

  // ── Wheel
  const wheel = document.createElement('div');
  wheel.className = 'wheel';

  // Board art overlay (the circular board image behind tiles)
  const boardArt = document.createElement('div');
  boardArt.className = 'board-art';
  boardArt.style.backgroundImage = `url(${BKG_SRC})`;
  wheel.appendChild(boardArt);

  const N = 28, R = 316;

  // Pre-compute effective position for every player (accounts for hop animation)
  const effPos = G.players.map((p, pi) => getEffectivePosition(pi));

  // Build set of bonus tile positions for this render pass
  const bonusTilePositions = new Set((G.bonusRuns || []).flatMap(r => r.tiles));

  G.board.forEach((tile, i) => {
    const angleDeg = (i / N) * 360;
    const isBonus = bonusTilePositions.has(i);

    const isSpecial = tile.kind !== 'element';
    const color = isSpecial ? '#c0392b' : (TYPE_COLOR[tile.element] || '#9397ab');
    const label = tile.label || tile.element || tile.kind;
    const bg = isSpecial
      ? 'linear-gradient(160deg,#4a1a1a,#2a0e0e)'
      : `linear-gradient(160deg,color-mix(in srgb,${color} 62%,#10111e 38%),color-mix(in srgb,${color} 40%,#0c0d1a 60%))`;
    let border = `1px solid ${color}cc`;
    // v0.8.0: claimed tile → frame in the owner's colour; unclaimed element tile → grey, art desaturated
    const _tOwner = !isSpecial && tile.ownerId != null && !tile.feral ? G.players.find(p => p.idx === tile.ownerId) : null;
    const _tFree = !isSpecial && tile.ownerId == null && !tile.summon;
    let tileBg = bg, frameCol = color, labelCol = color;
    if (_tOwner) { const oc = _tOwner.color; tileBg = `linear-gradient(160deg,color-mix(in srgb,${oc} 63%,#10111e),color-mix(in srgb,${oc} 41%,#0c0d1a))`; border = `1px solid ${oc}`; frameCol = oc; }
    else if (_tFree) { tileBg = 'linear-gradient(160deg,#5b5d68,#33343d)'; border = '1px solid #8a8c96'; frameCol = '#8a8c96'; labelCol = '#c4c6cf'; }

    // Classify tile state for animation (changes every move)
    const animHere = boardTokenAnim && boardTokenAnim.path[boardTokenAnim.step] === i;
    const settledHere = G.players.some((p, pi) =>
      effPos[pi] === i && !(boardTokenAnim && boardTokenAnim.playerIdx === pi)
    );
    const isActiveTile = effPos[G.currentPlayer] === i;

    // Content key — only changes when tile ownership/summon/HP actually changes.
    // Token moves and animation flags are NOT included so they don't trigger rebuilds.
    const contentKey = `${tile.element}|${tile.kind}|${tile.ownerId}|${tile.summon?.id}|${tile.summon?.hp}|${tile.summon?.charm}|${tile.summon?.shield}|${tile.summon?.disarmed}|${tile.feral}|${isBonus}`;

    const cached = tileElCache.get(i);
    let div;

    if (cached && cached.contentKey === contentKey) {
      // Reuse existing element — img/GIF elements survive, no flicker
      div = cached.el;
    } else {
      // Content changed (or first render) — rebuild this tile
      const imgSrc = isSpecial ? TILE_IMG[tile.kind] : TILE_IMG[tile.element];
      const artHTML = imgSrc
        ? `<div class="tile-art-icon"><img src="${imgSrc}" class="tile-art-img" alt=""${_tFree ? ' style="filter:grayscale(.85)"' : ''}></div>`
        : isSpecial
          ? `<div class="tile-art-special" style="color:${color};">${SPECIAL_ICONS[tile.kind] || '❖'}</div>`
          : `<div class="tile-art-icon" style="color:#fff;">${TYPE_ICON[tile.element] || '✦'}</div>`;

      let badgeHTML = '';
      if (tile.summon && tile.feral) {   // v0.6.77: Sever — a wild monster: grey, desaturated, broken chain
        badgeHTML = `<div class="tile-badge tile-feral" title="Wild ${tile.summon.name}: nobody owns it. Land here to fight it">${tileSummonCard(tile.summon, '#8a8a8a')}<div class="feral-ribbon">WILD</div></div>`;   // v0.6.77: ribbon instead of a tiny chain
      } else if (tile.summon && tile.ownerId !== null && tile.ownerId !== undefined) {
        const owner = G.players.find(p => p.idx === tile.ownerId);
        if (owner) badgeHTML = `<div class="tile-badge">${tileSummonCard(tile.summon, owner.color)}</div>`;
      } else if (tile.ownerId !== null && tile.ownerId !== undefined) {
        const owner = G.players.find(p => p.idx === tile.ownerId);
        if (owner) badgeHTML = `<div class="tile-badge"><svg width="12" height="12" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="${owner.color}55" stroke="${owner.color}" stroke-width="1.5"/></svg></div>`;
      }

      div = document.createElement('div');
      div.style.cssText = `transform:rotate(${angleDeg}deg) translateY(-${R}px);`;
      const synergyBadge = isBonus ? `<span class="tile-synergy-badge">🔥</span>` : '';
      div.innerHTML = `<span class="tile-idx">${i}</span>
      ${badgeHTML}
      <div class="tile-body">
        <div class="tile-inner" style="background:${tileBg};border:${isBonus ? `2px solid ${frameCol}` : border};">
          ${artHTML}
          ${synergyBadge}
          <span class="tile-name" style="color:${labelCol};font-size:9px;">${label}</span>
        </div>
      </div>`;
      div.onclick = () => { selectedTile = selectedTile === i ? null : i; render(); };
      // v0.6.00: claim fanfare — an unowned tile just gained an owner + summon
      if (cached && window.BoardFX && tile.summon && tile.ownerId != null && G.phase !== 'resolve:battle_result') {
        const prevOwner = cached.contentKey.split('|')[2];
        if (prevOwner === 'null' || prevOwner === 'undefined') {
          const owner = G.players.find(p => p.idx === tile.ownerId);
          const elemCol = TYPE_COLOR[tile.summon.type] || TYPE_COLOR[tile.element] || '#c9a05a';
          setTimeout(() => {
            BoardFX.claim(div.querySelector('.tile-inner'), { owner: owner ? owner.color : '#9184d9', elem: elemCol, name: owner ? owner.name : '', badge: div.querySelector('.tile-badge') });
            SFX.claimFanfare();
          }, 40);
        }
      }
      tileElCache.set(i, { el: div, contentKey });
    }

    // Always update classes — these change with every token move
    div.className = 'tile'
      + (selectedTile === i ? ' selected' : '')
      + (isActiveTile ? ' active-tile' : '')
      + (animHere ? ' is-visiting' : '')
      + (settledHere ? ' is-settled' : '')
      + (isBonus ? ' bonus-tile' : '');

    wheel.appendChild(div);
  });

  // Render player tokens — absolute layer INSIDE the wheel (wheel-space coordinates).
  // No getBoundingClientRect needed: the wheel is still being built (not yet in DOM),
  // and scale-root handles all viewport scaling automatically.
  // Art-center ring: tile outer edge = R+51; art center 30.5px inward → R+20.5 = 336.5px.
  // board-area overflow:hidden doesn't clip tile-0 tokens because the wheel is centered
  // with a 50px margin above (topbar=80px → board-area=820px → (820-720)/2 = 50px margin),
  // and the token at tile-0 only reaches 46.5px above the wheel top edge.
  const TOKEN_RING_R = R + 20.5; // 336.5px from wheel center (wheel-space, unscaled)

  // Clean up any old body-level overlay from a prior approach
  const _oldLayer = document.getElementById('board-token-layer');
  if (_oldLayer) _oldLayer.remove();

  const tokLayer = document.createElement('div');
  tokLayer.id = 'wheel-token-layer';
  tokLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:20;overflow:visible;';

  _buildTokens(tokLayer, effPos);   // v0.8.5: shared with boardHopRender()
  wheel.appendChild(tokLayer); // append layer to wheel after tiles

  // Wheel center — idle die or battle overlay
  const wc = document.createElement('div');
  wc.className = 'wheel-center';

  if (G.phase === 'resolve:battle_result' && G.lastBattle) {
    // ── Full-area clash result overlay (appended to boardArea after wheel) ──
    // wc stays as idle die placeholder — actual content goes in a rect overlay
    wc.innerHTML = `<div class="center-idle">
      <div class="arcane-die" id="board-anim-die">
        <div class="die-pip pip-tl"></div><div class="die-pip pip-tr"></div>
        <div class="die-pip pip-bl"></div><div class="die-pip pip-br"></div>
        <div class="die-face" id="board-die-face">⚔</div>
      </div>
    </div>`;
  } else if (G.phase === 'resolve:battle' && !boardShowIdleDie && !boardTokenAnim) {  // v0.6.11: die stays up while the token hops in
    const tile = G.board[curPlayer ? curPlayer.position : 0];
    const defOwner = tile && tile.ownerId != null ? G.players.find(p => p.idx === tile.ownerId) : null;
    const defM = tile ? tile.summon : null;
    const attM = G.pendingAttackerSummon || null;
    const _bsPs = BATTLE_STAGE.mode === 'ring' ? BATTLE_STAGE.previewScale : 1;   // v0.6.88
    const _grudgeOn = !!(curPlayer && defOwner && ((curPlayer.grudges || {})[defOwner.idx] > 0 || (defOwner.grudges || {})[curPlayer.idx] > 0));   // v0.6.91
    const attSlot = _bsAttSlot(attM);
    wc.innerHTML = `<div class="battle-center visible">
      <div class="battle-eyebrow"${_grudgeOn ? ' style="color:#ff8a6a"' : ''}>${_grudgeOn ? 'Grudge Match' : 'Battle Engaged'}</div>
      <div style="display:flex;align-items:center;gap:14px;margin:6px 0;">
        <div style="text-align:center;">
          <div style="font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:var(--text-mute);margin-bottom:5px;font-family:'Cinzel',serif;">Attacker</div>
          <div class="bs-prev-att" style="display:inline-block;vertical-align:top;zoom:${_bsPs}">${attSlot}</div>
          <div style="font-size:10px;color:${curPlayer ? curPlayer.color : 'var(--text-dim)'};margin-top:5px;font-weight:600;">${curPlayer ? curPlayer.name : '?'}</div>
        </div>
        <div class="battle-nums">
          <div class="battle-dmg">⚔</div>
        </div>
        <div style="text-align:center;">
          <div style="font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:var(--text-mute);margin-bottom:5px;font-family:'Cinzel',serif;">Defending</div>
          <div class="bs-prev-def" style="display:inline-block;vertical-align:top;zoom:${_bsPs}">${renderBoardCard(defM)}</div>
          ${defOwner ? `<div style="font-size:10px;color:${defOwner.color};margin-top:5px;font-weight:600;">${defOwner.name}</div>` : ''}
        </div>
      </div>
      <div class="battle-foot">Tile ${curPlayer ? curPlayer.position : '?'}</div>
    </div>`;
  } else if (G.phase && G.phase.startsWith('sanction:') && G.sanction && curPlayer) {   // v0.6.36: centre left clear — BoardFX.sxTable draws the card table
    wc.innerHTML = `<div class="center-idle"></div>`;
  } else {
    wc.innerHTML = `<div class="center-idle">
      <div class="arcane-die" id="board-anim-die" style="position:relative;overflow:visible;">
        <div class="die-pip pip-tl"></div><div class="die-pip pip-tr"></div>
        <div class="die-pip pip-bl"></div><div class="die-pip pip-br"></div>
        <div class="die-face" id="board-die-face">${boardShowIdleDie ? '?' : (lastRoll != null ? lastRoll : '?')}</div>
        <div class="die-hit-lottie" id="board-die-hit-lottie"></div>
      </div>
    </div>`;   // v0.8.0: title moved to the top bar, "name — phase" to the player's row
  }
  // v0.8.2: the dial is now js/board-dial.js (one live dial, animated; re-attaches itself to .wheel-center)
  wheel.appendChild(wc);

  // Game over — full screen winners overlay injected into boardArea after wheel is added

  boardArea.appendChild(wheel);
  processTileFlashes(); // v0.5.03

  // ── Battle result full overlay — 5-beat sequential animation ──
  // v0.6.64: the overlay is kept across redraws — before, every update during a battle rebuilt it and restarted
  // the animation (looked like the battle was glitching, worst with bots on Fast)
  if (G.phase === 'resolve:battle_result' && G.lastBattle) {
    const lb = G.lastBattle;
    const bKey = [G.turnCount, lb.attackerIdx, lb.defOwnerIdx, lb.attM && lb.attM.iid, lb.defM && lb.defM.iid, lb.atkDmg, lb.defDmg, lb.outcome].join('|');
    if (_battleOv && _battleOv.key === bKey) {
      boardArea.appendChild(_battleOv.el);
    } else {
      const attPlayer = G.players[lb.attackerIdx];
      const defPlayer = lb.defOwnerIdx != null ? G.players.find(p => p.idx === lb.defOwnerIdx) : null;
      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:absolute;inset:0;z-index:15;background:rgba(8,8,20,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;';
      boardArea.appendChild(overlay);
      _battleOv = { key: bKey, el: overlay, at: Date.now() };
      runBattleAnimation(lb, attPlayer, defPlayer, overlay);
    }
  } else _battleOv = null;

  // ── v0.6.33: host-only Skip Sanction turn (no timer on Sanction turns)
  if (G.phase && G.phase.startsWith('sanction:') && !isSpectator) {
    const sk = document.createElement('button');
    sk.className = 'sx-skip';
    sk.id = 'sx-skip-btn';
    sk.textContent = 'Skip Sanction turn';
    sk.onclick = sxSkipClick;
    boardArea.appendChild(sk);
  }

  // ── Wild Card banner overlay ──
  if (G.phase && G.phase.startsWith('resolve:wildcard')) {
    const wcBanner = document.createElement('div');
    wcBanner.id = 'wc-banner';   // v0.6.86: sits inside the ring above the cards (was top:16px, over the top tiles and their claim banners)
    wcBanner.style.cssText = 'position:absolute;top:193px;left:50%;transform:translateX(-50%);z-index:20;background:rgba(20,15,40,.92);border:1.5px solid rgba(201,146,42,.6);border-radius:12px;padding:12px 28px;display:flex;align-items:center;gap:12px;box-shadow:0 0 24px rgba(201,146,42,.25);';
    const wcP = G.players[G.currentPlayer];
    const wcPhaseText = { 'resolve:wildcard_cards':'choosing a Wild Card', 'resolve:wildcard_target':'targeting...', 'resolve:wildcard_reveal':'turning over a Wild Card', 'resolve:wildcard_coup_tile':'selecting a tile to seize', 'resolve:wildcard_coup_summon':'deploying a summon', 'resolve:wildcard_shatter':'selecting summons to shatter' };
    const wcMsg = wcPhaseText[G.phase] || 'playing a Wild Card';
    wcBanner.innerHTML = `<span style="font-size:22px">🃏</span><div><div style="font-family:'Cinzel',serif;font-size:12px;letter-spacing:.12em;color:#c9922a;">WILD CARD</div><div style="font-size:11px;color:var(--text-lo);margin-top:2px;"><span style="color:${wcP?.color||'#c9a05a'};font-weight:600">${wcP?.name||'?'}</span> is ${wcMsg}</div></div>`;
    boardArea.appendChild(wcBanner);
  }

  // ── Right rail (must be appended before any early-return so it's visible during tally)
  const rail = document.createElement('div');
  rail.className = 'right-rail';
  rail.appendChild(renderPaper());
  main.appendChild(rail);

  // ── v0.6.92: centre-stage turn summary (board-summary.js). The card goes up first, the income sweep runs inside it,
  //    then it stays (re-attached after each redraw) until the phase moves on. Board Effects "Reduced" or
  //    SUMMARY_STAGE.mode 'classic' → the old tally + small box below.
  const _tssOn = G.phase === 'resolve:turn_summary' && G.turnSummary && typeof SUMMARY_STAGE !== 'undefined' && SUMMARY_STAGE.mode === 'stage'
    && window.BoardSummary && !(window.BoardFX && BoardFX.level === 'reduced');
  if (_tssOn) {
    const ts = G.turnSummary, _rt = ts.roundTally || [];
    const _tKey = `${G.round}|${G.turnCount}|${G.currentPlayer}`;
    if (_tssKey !== _tKey) {
      if (_curseHoldTally()) { scaleRoot(root); app.appendChild(root); return; }
      if (_fxHeld()) { scaleRoot(root); app.appendChild(root); _fxPump(); _fxRetryRender(); return; }
      _tssKey = _tKey; _tallyPlayedFor = _tKey;
      scaleRoot(root); app.appendChild(root);
      if (_tssH) { try { _tssH.el.remove(); } catch (e) {} _tssH = null; }
      // v0.7.3: netEarned is the income BEFORE upkeep (the server takes upkeep separately), so the card showed +24 for a +19 turn
      const net = ts.income != null ? ts.income : ts.netEarned != null ? ts.netEarned - (ts.upkeep || 0)
        : (ts.baseline + ts.summonGen + ts.wellBonus + (ts.battleManaGain||0)) - ts.intimidateLoss - ts.upkeep - (ts.battleManaLoss||0);
      const extras = [];
      // v0.7.4: the server's own breakdown (same lines as the phone), Base and Summons are drawn by the sweep
      if (ts.incomeLines) for (const l of ts.incomeLines) { if (l.k === 'base' || l.k === 'summons' || !l.val) continue; extras.push({ label: l.label, val: (l.val < 0 ? '−' : '+') + Math.abs(l.val), neg: l.val < 0 }); }
      else if (ts.upkeep)            extras.push({ label: `Upkeep (${ts.tileCount} tile${ts.tileCount === 1 ? '' : 's'})`, val: '−' + ts.upkeep, neg: true });   // v0.7.3
      if (!ts.incomeLines && ts.manaRefineryBonus) extras.push({ label: 'Mana Refinery', val: '+' + ts.manaRefineryBonus });
      if (!ts.incomeLines && ts.wellBonus)         extras.push({ label: 'Mana Well', val: '+' + ts.wellBonus });
      if (!ts.incomeLines && ts.intimidateLoss)    extras.push({ label: 'Intimidate', val: '−' + ts.intimidateLoss, neg: true });
      if (!ts.incomeLines && ts.windfallActive)    extras.push({ label: 'Windfall', val: '×3' });
      if (!ts.incomeLines && ts.jinxActive)        extras.push({ label: 'Jinx', val: '×½', neg: true });
      if (!ts.incomeLines && ts.softCapped)        extras.push({ label: 'Soft cap', val: '×½', neg: true });
      const done = () => { clearTimeout(_tssBusyT); if (!_tssBusy) return; _tssBusy = false; if (_rt.length) send('tally_complete'); render(); };
      _tssBusy = true; clearTimeout(_tssBusyT); _tssBusyT = setTimeout(done, 9000);   // watchdog: never block redraws for good
      requestAnimationFrame(() => {
        try {
          _tssH = BoardSummary.play({ playerIdx: ts.playerIdx, playerName: ts.playerName, playerColor: ts.playerColor, round: ts.round, roundLimit: ts.roundLimit,
            roundsRemaining: ts.roundsRemaining, baseline: ts.baseline, summons: ts.summonGen, battleGain: ts.battleManaGain || 0, battleLoss: ts.battleManaLoss || 0, manaBefore: ts.manaAfter - net, manaAfter: ts.manaAfter, net,
            tileCount: ts.tileCount, stationedCount: ts.stationedCount, extras }, _rt, boardArea, done);
        } catch (e) { console.warn('summary', e); done(); }
      });
      return;
    }
    if (_tssH && _tssH.el) boardArea.appendChild(_tssH.el);   // redraw while the card is up: carry it over to the new board
  }

  // ── Round tally animation (fires before turn summary callout)
  if (!_tssOn && G.phase === 'resolve:turn_summary' && G.turnSummary) {
    const _rt = G.turnSummary.roundTally;
    const _tKey = `${G.round}|${G.turnCount}|${G.currentPlayer}`;   // v0.6.55: was the turnSummary object, which is new on every update → the tally replayed
    if (_rt && _rt.length > 0 && _tallyPlayedFor !== _tKey && !_tallyRunning) {
      if (_curseHoldTally()) { scaleRoot(root); app.appendChild(root); return; }   // v0.6.50
      if (_fxHeld()) { scaleRoot(root); app.appendChild(root); _fxPump(); _fxRetryRender(); return; }   // v0.6.51 (U6): let the last turn's effects finish first: Jinx card lands before the income tally
      _tallyPlayedFor = _tKey; // mark immediately — prevents re-trigger on subsequent renders
      scaleRoot(root);       // commit board to DOM before returning — overlay positions against in-tree tiles
      app.appendChild(root); // fix: app.innerHTML='' cleared screen; root was never inserted before tally fired
      requestAnimationFrame(() => runRoundTally(_rt, boardArea, () => { send('tally_complete'); render(); }));
      return; // board is now rendered; tally overlays it; ts-callout shows after
    }
  }

  // ── Turn summary callout (compact — player name + net mana + total)
  if (!_tssOn && G.phase === 'resolve:turn_summary' && G.turnSummary) {
    const ts = G.turnSummary;
    const p = G.players[ts.playerIdx];
    const netMana = ts.income != null ? ts.income : (ts.baseline + ts.summonGen + ts.wellBonus + (ts.battleManaGain||0)) - ts.intimidateLoss - ts.upkeep - (ts.battleManaLoss||0);   // v0.7.4
    const netIsNeg = netMana < 0;
    const netSign = netMana >= 0 ? '+' : '−';
    const netAbs = Math.abs(netMana);
    const roundsRemLabel = ts.roundsRemaining === 1 ? 'Round 1 remaining' : `Round ${ts.round} · ${ts.roundsRemaining} remaining`;
    const dotColor = p ? p.color : '#9184d9';

    const ov = document.createElement('div');
    ov.className = 'ts-callout';
    ov.innerHTML = `<div class="ts-card">
      <div class="ts-player-row">
        <div class="ts-dot" style="background:${dotColor}"></div>
        <div class="ts-name">${ts.playerName}</div>
      </div>
      <div class="ts-divider"></div>
      <div class="ts-net-row">
        <span class="ts-net-sign${netIsNeg?' neg':''}">${netSign}</span>
        <span class="ts-net-val${netIsNeg?' neg':''}">${netAbs}</span>
        <span class="ts-net-unit${netIsNeg?' neg':''}">✦</span>
      </div>
      <div class="ts-total-pill">
        <span class="ts-total-lbl">Total</span>
        <span class="ts-total-val">${ts.manaAfter}</span>
        <span class="ts-total-unit">✦</span>
      </div>
      <div class="ts-round-lbl">${roundsRemLabel}</div>
    </div>`;
    boardArea.appendChild(ov);
  }

  // ── Winners screen (full overlay)
  if (G.phase === 'game_over') {
    const rankings = G.rankings || [...G.players].sort((a,b)=>{
      const ta = G.board.filter(t=>t.ownerId===a.idx).length;
      const tb = G.board.filter(t=>t.ownerId===b.idx).length;
      return tb !== ta ? tb - ta : b.mana - a.mana;
    }).map(p=>({...p, tiles: G.board.filter(t=>t.ownerId===p.idx).length}));

    const champ = rankings[0];

    // Awards: find who has the most of each stat
    const statMax = (fn) => {
      const vals = rankings.map(fn);
      const max = Math.max(...vals);
      return rankings.filter((p,i)=>vals[i]===max).map(p=>p.name);
    };
    const awards = {};
    const addAward = (names, label) => names.forEach(n => { if(!awards[n]) awards[n]=[]; awards[n].push(label); });
    addAward(statMax(p=>p.tiles||p.tileCount||0), '🏆 Most Tiles');
    addAward(statMax(p=>p.mana||0), '💎 Most Mana');
    addAward(statMax(p=>p.battlesWon||0), '⚔ Most Wins');
    addAward(statMax(p=>p.totalManaEarned||0), '✨ Top Earner');
    addAward(statMax(p=>p.peakTiles||0), '📍 Peak Tiles');

    const wo = document.createElement('div');
    wo.className = 'winners-overlay' + ((window._goEnterUntil && Date.now() < window._goEnterUntil) ? ' go-enter' : '');
    wo.style.setProperty('--n', rankings.length);
    wo.style.cssText = 'position:absolute;inset:0;z-index:30;';
    if (window._goWaiting) wo.style.visibility = 'hidden';   // v0.7.3: the standings wait for the Game Over moment's hand-off

    const wasLastStanding = rankings[0]?.wasLastStanding || false;
    const tableRows = rankings.map((p,rank) => {
      const tiles = p.tiles ?? p.tileCount ?? 0;
      const isElim = p.eliminated || false;
      const playerAwards = awards[p.name] || [];
      const awardBadge = playerAwards.length ? `<span class="wt-award">${playerAwards.join(' · ')}</span>` : '';
      const elimBadge = isElim ? `<span class="wt-award" style="color:#e05252">${p.forfeited ? '🏳 Left' : '💀 Eliminated'}</span>` : p.sanctioned ? `<span class="wt-award" style="color:#e0565b">⛓ Sanctioned</span>` : '';   // v0.6.33
      const medal = rank===0 ? '🥇' : rank===1 ? '🥈' : rank===2 ? '🥉' : `${rank+1}.`;
      let rowStyle = isElim ? `color:${p.color};padding-left:16px;opacity:.5;` : `color:${p.color};padding-left:16px;`;
      rowStyle += `--r:${rank};`;
      const rv = `--r:${rank};`;
      return `<div class="wt-cell wt-row-${rank+1}" style="${rowStyle}">${medal} ${p.name}${awardBadge}${elimBadge}</div>
        <div class="wt-cell wt-row-${rank+1}" style="${rv}${isElim?'opacity:.5':''}">${tiles}</div>
        <div class="wt-cell wt-row-${rank+1}" style="${rv}${isElim?'opacity:.5':''}">${p.mana ?? '—'}</div>
        <div class="wt-cell wt-row-${rank+1}" style="${rv}${isElim?'opacity:.5':''}">${p.battlesWon ?? '—'}</div>
        <div class="wt-cell wt-row-${rank+1}" style="${rv}${isElim?'opacity:.5':''}">${p.battlesLost ?? '—'}</div>
        <div class="wt-cell wt-row-${rank+1}" style="${rv}${isElim?'opacity:.5':''}">${p.peakTiles ?? '—'}</div>
        <div class="wt-cell wt-row-${rank+1}" style="${rv}${isElim?'opacity:.5':''}">${p.totalManaEarned ?? '—'}</div>`;
    }).join('');

    wo.innerHTML = `
      <div class="winners-bg-art"></div>
      <img class="winners-logo" src="/img/logos/logo-gameover.webp" alt="Game Over">
      <div class="winners-eyebrow">${wasLastStanding ? '⚔️ Last Player Standing' : 'Final Standings'}</div>
      <div class="winners-title">Champion</div>
      <div class="winners-champion" style="color:${champ?.color||'var(--gold-glow)'}">
        ${champ?.name||'—'}
      </div>
      <div class="winners-champion-sub">${wasLastStanding ? 'All other players eliminated' : champ ? (champ.tiles??champ.tileCount??0) + ' tiles · ' + (champ.mana??0) + ' mana' : ''}</div>
      <div class="winners-table">
        <div class="wt-head" style="text-align:left;padding-left:16px;">Player</div>
        <div class="wt-head">Tiles</div>
        <div class="wt-head">Mana</div>
        <div class="wt-head">Wins</div>
        <div class="wt-head">Losses</div>
        <div class="wt-head">Peak</div>
        <div class="wt-head">Earned</div>
        ${tableRows}
      </div>
      <div class="winners-actions" style="margin-top:24px;display:flex;gap:12px;position:relative;align-items:center;">
        <button onclick="doNewGame()" style="
          font-family:'Cinzel',serif;font-size:13px;letter-spacing:.12em;text-transform:uppercase;
          background:linear-gradient(135deg,#3a2e5e,#2a1e4e);
          color:#c4b5f4;border:1.5px solid #7060b8;border-radius:8px;
          padding:12px 36px;cursor:pointer;
          box-shadow:0 0 18px rgba(145,132,217,.25);transition:all .2s;">
          ⚔ New Game
        </button>
        <button onclick="openAboutModal(false)" style="
          font-family:'Cinzel',serif;font-size:11px;letter-spacing:.18em;text-transform:uppercase;
          background:none;color:var(--text-mute);border:1px solid rgba(255,255,255,.1);border-radius:8px;
          padding:12px 24px;cursor:pointer;transition:all .2s;">
          About
        </button>
      </div>`;
    boardArea.appendChild(wo);
  }

  scaleRoot(root);
  app.appendChild(root);
}

const _chipEls = {};   // v0.8.5: player idx → { key, el }
function renderPaper(){
  const paper = document.createElement('div');
  paper.className = 'paper';
  paper.innerHTML = `<span class="paper-corner corner-tl">✦</span><span class="paper-corner corner-tr">✦</span>
    <span class="paper-corner corner-bl">✦</span><span class="paper-corner corner-br">✦</span>`;

  // v0.8.0: the round, centred between the top ✦ stars (replaces the "Adventurers" label; gone from the top bar and the panel header)
  const pround = document.createElement('div');
  pround.className = 'paper-round';
  pround.textContent = G.phase === 'setup' ? `Setup ${G.setupRound || 1} of 3`
    : `Round ${G.round != null ? G.round : Math.floor(G.turnCount / G.players.length) + 1} of ${G.roundLimit || 20}`;
  paper.appendChild(pround);

  const plist = document.createElement('div');
  plist.className = 'players-list';
  const monoElementPlayers = new Map((G.monoElementBonus||[]).map(r=>[r.playerIdx, r.element]));
  G.players.forEach(p => {
    const isActive = p.idx === G.currentPlayer;
    const isElim = p.eliminated || false;
    // v0.6.86: tiles / hand / W-L hold their pre-battle values until the battle overlay shows the outcome
    const _bh = _battleHold();
    const cs = (_bh && _chipLast[p.idx]) ? _chipLast[p.idx] : (_chipLast[p.idx] = { t: p.tileCount, h: p.handSize ?? 0, w: p.battlesWon ?? 0, l: p.battlesLost ?? 0, s: p.streak || 0, g: p.grudges || {} });
    let chip = document.createElement('div');
    const _frame = !isElim && SG_ART.playerFrame;   // v0.8.0: player-frame.svg in the player's colour
    chip.className = 'player-chip tp-fixed' + (isActive ? ' active' : '') + (_frame ? ' has-frame' : '');   // v0.7.9: fixed 46 px (tile panel)
    chip.dataset.pidx = p.idx;
    if (isElim) chip.style.cssText = 'opacity:.38;filter:grayscale(.7);';
    const isSanc = !isElim && (p.idx in _sxChipHold ? _sxChipHold[p.idx] : !!p.sanctioned);   // v0.6.33 (v0.6.40: held during the moment)
    if (isSanc) chip.classList.add('sanctioned');
    const monoEl = monoElementPlayers.get(p.idx);
    const monoTag = monoEl ? `<span class="chip-mono-badge" title="Mono-Element Mastery: ${monoEl}">⭐</span><span class="chip-mono-label" style="color:${TYPE_COLOR[monoEl]||'#ffc840'}">${monoEl}</span>` : '';
    const _isLead = p.idx === _leaderIdx && !isElim;
    chip.innerHTML = `${_frame ? `<div class="chip-frame" style="color:${p.color}">${SG_ART.playerFrame}</div>` : ''}${_isLead && SG_ART.crown ? `<div class="chip-crown" title="Leading: most tiles, then most Mana" style="color:${p.color}">${SG_ART.crown}</div>` : ''}<div class="chip-dot${isSanc ? ' sanc' : ''}">${isElim ? `<span style="font-size:16px">${p.forfeited ? '🏳' : '💀'}</span>` : playerSigilSVG(p, 18)}</div>
      <div class="chip-info">
        <div class="chip-name" style="color:${isElim ? 'var(--text-mute)' : (isActive ? p.color : 'var(--parch-ink)')}">
          ${_isLead && !SG_ART.crown ? '<span title="Leading: most tiles, then most Mana" style="margin-right:3px">👑</span>' : ''}${p.name}${!isElim ? `<span class="chip-tile"> · Tile ${getEffectivePosition(G.players.indexOf(p))}</span>${isActive ? `<span class="chip-phase"> · ${PHASE_LABELS[G.phase] || G.phase}</span>` : ''}` : ''}${p.wcEffects && p.wcEffects.phoenix && !isElim ? ' <span class="chip-phoenix" title="Phoenix Pact: if their Mana hits 0 they come back at 30✦">🔥</span>' : ''}${!isElim && cs.s >= 2 ? ` <span class="chip-streak" title="${cs.s} battle wins in a row" style="font:700 10px Inter,sans-serif;color:#ff8a1f;white-space:nowrap">🔥×${cs.s}</span>` : ''}${!isElim ? Object.keys(cs.g || {}).filter(k => cs.g[k] > 0).map(k => { const o = G.players.find(q => q.idx === Number(k)); return o ? ` <span class="chip-grudge" title="Grudge against ${o.name}${cs.g[k] > 1 ? ' ×' + cs.g[k] : ''}" style="font:700 10px Inter,sans-serif;color:${o.color};text-shadow:0 0 2px rgba(0,0,0,.5);white-space:nowrap">⚔${cs.g[k] > 1 ? '×' + cs.g[k] : ''}</span>` : ''; }).join('') : ''}${isElim ? ` <span style="font-size:9px;color:#e05252;font-family:Inter,sans-serif">${p.forfeited ? 'LEFT' : 'ELIMINATED'}</span>` : isSanc ? '<span class="chip-sanc-tag">⛓ SANCTIONED</span>' : monoTag}
        </div>
        <div class="chip-sub">${isElim ? 'Out of the game' : `${cs.t} ${cs.t === 1 ? 'tile' : 'tiles'} · ${cs.h} in hand · <span style="color:#5dc97d">⚔${cs.w}W</span> <span style="color:#e05252">${cs.l}L</span>`}</div>
      </div>
      <div class="chip-mana">
        <div class="chip-mana-val">${isElim ? '—' : p.mana}</div>
        <div class="chip-mana-lbl">Mana</div>
      </div>`;
    // v0.8.5 perf: same row as last time → keep the element already on screen (frame / crown SVGs, swapped icons)
    const _ck = chip.className + '|' + chip.style.cssText + '|' + chip.innerHTML.replace(/(class="chip-mana-val">)[^<]*/, '$1'), _cc = _chipEls[p.idx];   // Mana left out: the rolling counter owns it
    if (_cc && _cc.key === _ck) chip = _cc.el; else _chipEls[p.idx] = { key: _ck, el: chip };
    plist.appendChild(chip);
    // v0.6.10: rolling mana counter (holds the old number while the die/token is animating)
    if (window.BoardFX && !isElim) BoardFX.manaRoll(p.idx, chip.querySelector('.chip-mana-val'), (_fxBusy() || _bh || p.idx in _sxChipHold) ? null : p.mana);   // v0.6.41: held during the Sanction moment
  });
  // v0.7.9: always 6 rows — open seats keep the tile panel the same size in every game
  for (let i = G.players.length; i < 6; i++) {
    const open = document.createElement('div');
    open.className = 'player-chip tp-fixed tp-open';
    open.innerHTML = '<div class="chip-dot"><span style="width:14px;height:14px;border-radius:50%;border:1.5px dashed rgba(169,123,64,.45)"></span></div><div class="chip-info"><div class="chip-name">Open seat</div><div class="chip-sub">&nbsp;</div></div>';
    plist.appendChild(open);
  }
  paper.appendChild(plist);

  // v0.7.9: active tile panel (board-tilepanel.js) with Tile / Log tabs — TILE_PANEL_PLAN.md
  const view = _tpView();   // v0.8.0: no header row (round → top of the panel, player + tile → the rows)
  if (_tpTab === 'tile') {
    const holder = document.createElement('div');
    holder.className = 'tp-holder';
    holder.appendChild(_tpBody(view));
    if (view.manual) {
      const cp = G.players[G.currentPlayer];
      const back = document.createElement('button');
      back.className = 'tp-back';
      back.innerHTML = `↩ Back to <b style="color:${cp ? cp.color : '#fff'}">${cp ? escHtml(cp.name) : 'the turn'}</b>`;
      back.onclick = _tpReleaseManual;
      holder.appendChild(back);
    }
    paper.appendChild(holder);
  } else {
    const scroll = document.createElement('div');
    scroll.className = 'paper-scroll';
    if (!G.events || G.events.length === 0) {
      scroll.innerHTML = '<div style="font-size:11px;color:var(--parch-dim);font-style:italic;padding:4px 0;">No events yet.</div>';
    } else {
      G.events.slice(-40).reverse().forEach(ev => {
        const row = document.createElement('div');
        row.className = 'log-row';
        const txt = typeof ev === 'string' ? ev : (ev.text || String(ev));
        row.innerHTML = `<span class="log-icon">·</span><span class="log-text">${txt}</span>`;
        row.style.flexShrink = '0';
        scroll.appendChild(row);
      });
    }
    paper.appendChild(scroll);
  }
  const tabs = document.createElement('div');
  tabs.className = 'tp-tabs';
  tabs.innerHTML = `<button class="${_tpTab === 'tile' ? 'on' : ''}" data-t="tile">Tile</button><button class="${_tpTab === 'log' ? 'on' : ''}" data-t="log">Log</button>`;
  tabs.onclick = e => { const t = e.target.closest('button'); if (t && t.dataset.t !== _tpTab) { _tpTab = t.dataset.t; render(); } };
  paper.appendChild(tabs);
  _tpPulse(view.pos, view.col);
  return paper;
}

// v0.8.22: battle preview attacker slot (also redrawn on its own by previewUpdate)
function _bsAttSlot(attM) {
  return attM
    ? `${renderBoardCard(attM)}`
    : `<div style="width:90px;height:128px;border-radius:8px;border:2px dashed var(--border2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-size:10px;color:var(--text-mute);">
           <span style="font-size:20px;opacity:.4;">⚔</span>choosing…
         </div>`;
}

// v0.8.22: a phone preview arrived as a small {type:'preview'} message (server v1.0.232). G already holds the new
// value (board-core.js); redraw only the parts that show it instead of the whole board. Anything unexpected → one full
// render(), and the next real update repaints everything anyway, so a missed preview can't stick.
const _perfPreview = { n: 0, full: 0 };
function previewUpdate(kind) {
  if (!G) return;
  _perfPreview.n++;
  if (_tallyRunning || _tssBusy || _tsExiting) return;   // render() would skip too; its own redraw afterwards picks it up
  try {
    if (kind === 'landing' || kind === 'setup' || kind === 'sanction') {
      if (_tpTab === 'tile') {
        const holder = document.querySelector('.tp-holder');
        const view = _tpView();
        if (holder && !view.manual) {
          const body = _tpBody(view);
          const cur = holder.querySelector(':scope > .tp-wrap');
          if (cur !== body) { if (cur) cur.replaceWith(body); else holder.prepend(body); }
          _tpPulse(view.pos, view.col);
        } else if (!holder) throw new Error('no tile panel');
      }
      if (kind === 'sanction') _sxSync();
    } else if (kind === 'wildcard') {
      _wctSync();
    } else if (kind === 'temple') {
      if (typeof TempleFX !== 'undefined') TempleFX.sync(G);
    } else if (kind === 'attacker') {
      const slot = document.querySelector('.bs-prev-att');
      if (!slot) { if (G.phase === 'resolve:battle') throw new Error('no attacker slot'); }
      else slot.innerHTML = _bsAttSlot(G.pendingAttackerSummon || null);
    } else throw new Error('unknown preview ' + kind);
    if (window._dialSync) window._dialSync();
  } catch (e) {
    _perfPreview.full++;
    render();
  }
}

// ─── v0.7.9: active tile panel — which tile, header text, cached body, board pulse ───
let _tpTab = 'tile';          // per screen; never switched automatically
let _tpSelKey = null;         // phase key when a tile was clicked — snaps back when it changes
let _tpLast = { pos: null, html: '', el: null, view: null };
function _tpPhaseKey() { return `${G.phase}|${G.currentPlayer}|${G.turnCount}|${G.setupTurnIdx || 0}`; }
function _tpReleaseManual() { selectedTile = null; _tpSelKey = null; render(); }
function _tpView() {
  const cp = G.players[G.currentPlayer] || G.players[0];
  // v0.7.14: short status words; name trims with "…" so the header never wraps
  const name = cp ? `<b style="color:${cp.color};overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto">${escHtml(cp.name)}</b>` : '';
  const L = (txt) => `<span style="display:flex;gap:.3em;min-width:0;overflow:hidden;white-space:nowrap">${name}${txt ? `<span style="flex:0 0 auto">${txt}</span>` : ''}</span>`;
  const isSetup = G.phase === 'setup';
  const right = isSetup ? `Setup ${Math.min((G.setupTurnIdx || 0) + 1, G.setupTotalTurns || 1)} / ${G.setupTotalTurns || '?'}`
                        : (G.round ? `Round ${G.round} / ${G.roundLimit || '?'}` : '');
  const v = { pos: null, opts: { viewerIdx: G.currentPlayer }, col: cp ? cp.color : '#fff', patch: null, hold: false };
  // tile click → that tile until the phase moves on
  if (selectedTile === null) _tpSelKey = null;
  if (selectedTile !== null) {
    const k = _tpPhaseKey();
    if (_tpSelKey === null) _tpSelKey = k;
    if (_tpSelKey === k) {
      v.pos = selectedTile; v.manual = true;
      v.head = `<span>Tile ${selectedTile}</span><button class="tp-follow" onclick="_tpReleaseManual()">Following ${cp ? escHtml(cp.name) : ''} ↩</button>`;
      return v;
    }
    selectedTile = null; _tpSelKey = null;
  }
  let verb = 'Tile';
  if (isSetup) {
    const sp = G.setupPreview, last = G.setupLast;
    if (sp && sp.idx === G.currentPlayer && sp.turn === (G.setupTurnIdx || 0) && sp.pos != null) {
      v.pos = sp.pos; v.opts.setup = true;
      if (sp.mon) v.patch = { summon: sp.mon, ownerId: null };
    } else if (last) {
      const lp = G.players[last.idx];
      if (last.passed) { v.pos = (_tpLast.pos != null ? _tpLast.pos : null); v.opts.passed = lp ? lp.name : ''; v.opts.passedColor = lp && lp.color; }
      else v.pos = last.pos;
      if (lp && last.idx !== G.currentPlayer) { v.col = lp.color; }
    }
    v.head = `${L('· Setup')}<span style="flex:0 0 auto;white-space:nowrap">${right}</span>`;
    if (v.pos == null) v.pos = _tpLast.pos;
    return v;
  }
  if (G.phase === 'resolve:landing' && G.pendingLanding) {
    const pp = G.pendingLanding.previewPos;
    v.pos = pp != null ? pp : cp.position; verb = 'Choosing';
  } else if (G.phase && G.phase.startsWith('sanction:') && G.sanction) {
    const sx = G.sanction;
    v.pos = sx.pickedPos != null ? sx.pickedPos : (sx.previewPos != null ? sx.previewPos : _tpLast.pos);
    verb = 'Sanction';
  } else if (G.phase === 'stalemate' && G.stalemateData) {   // v0.7.11: Contest choice (server v1.0.167)
    v.pos = G.stalemateData.tilePos; verb = 'Contest';
  } else {
    const animating = boardTokenAnim && boardTokenAnim.playerIdx === G.currentPlayer;
    v.pos = animating && _tpLast.pos != null ? _tpLast.pos : getEffectivePosition(G.currentPlayer);
    if (animating) v.hold = true;
  }
  v.head = `${L(v.pos != null ? `· ${verb} ${v.pos}` : '')}<span style="flex:0 0 auto;white-space:nowrap">${right}</span>`;
  return v;
}
function _tpBody(v) {
  // battle outcome not shown yet → keep the panel as it was (owner / summon would give the result away)
  if ((v.hold || _battleHold()) && _tpLast.el) return _tpLast.el;
  let html;
  if (v.pos == null || !G.board[v.pos]) {
    html = '<div class="tp-hero tp-empty"><div class="tp-line">Waiting for a tile…</div></div>';
  } else {
    let g = G;
    if (v.patch) { const board = G.board.slice(); board[v.pos] = Object.assign({}, G.board[v.pos], v.patch); g = Object.assign({}, G, { board }); }
    html = TilePanel.html(g, v.pos, v.opts);
  }
  if (_tpLast.el && _tpLast.html === html) { _tpLast.pos = v.pos; return _tpLast.el; }   // same content → same element (animated art keeps playing)
  const wrap = document.createElement('div');
  wrap.className = 'tp-wrap';
  wrap.innerHTML = html;
  _tpLast = { pos: v.pos, html, el: wrap };
  requestAnimationFrame(() => { try { TilePanel.fit(wrap); } catch (e) {} });
  return wrap;
}
let _tpPulsed = null;
function _tpPulse(pos, col) {
  requestAnimationFrame(() => {
    const el = pos != null ? _fxTile(pos) : null;
    if (_tpPulsed && _tpPulsed !== el) _tpPulsed.classList.remove('tp-pulse', 'tp-static');
    if (el && el.parentElement) el.parentElement.style.setProperty('--tp-col', col || '#fff');   // v0.8.5: the glow layer lives on .tile-body
    if (!el) { _tpPulsed = null; return; }
    el.classList.add('tp-pulse');
    el.classList.toggle('tp-static', !!(window.BoardFX && BoardFX.level === 'reduced'));
    el.style.setProperty('--tp-col', col || '#fff');
    _tpPulsed = el;
  });
}


// ─── v0.6.64: tell the server when the board is busy animating, so bots wait their turn ───
// Busy = dice / token hop / queued or running effects / Wild Card flight / income tally / battle overlay
// (first 7 s) / big moments. The server holds the next bot action until the board reports idle (15 s cap).
let _boardBusySent = null;
function _boardBusyNow() {
  try {
    if (typeof isSpectator !== 'undefined' && isSpectator) return false;
    if (_fxHeld() || _fxQ.length || _tallyRunning) return true;
    if (_battleOv && _battleOv.el.isConnected && Date.now() - _battleOv.at < 7000) return true;
    if (document.getElementById('sg-moment')) return true;
    if (window.BoardFX && BoardFX.wcBusy && BoardFX.wcBusy()) return true;
  } catch (_) {}
  return false;
}
setInterval(() => {
  if (!G || G.phase === 'lobby' || !G.players || !G.players.some(p => p.isBot)) { _boardBusySent = null; return; }
  if (typeof isSpectator !== 'undefined' && isSpectator) return;
  const b = _boardBusyNow();
  if (b !== _boardBusySent) { _boardBusySent = b; try { send('board_busy', { busy: b }); } catch (_) {} }
}, 150);
