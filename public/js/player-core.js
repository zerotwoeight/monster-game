// player-core.js: split from the inline page script (L2). Loaded in order by player.html; all files share one global scope.

// ─── CONSTANTS ─────────────────────────────────────────────────────────────
const TYPE_WEAK   = {Light:'Nature',Dark:'Arcane',Arcane:'Undead',Undead:'Light',Beast:'Dark',Nature:'Beast'};
const TYPE_ICON   = {Light:'\uE004',Dark:'\uE005',Arcane:'\uE006' /* v0.7.20 / v0.5.79: Light / Dark / Arcane icons via icons.js (were ✦ ◉ ✶; ✦ is Mana) */,Undead:'\uE002' /* v0.7.18 / v0.5.77: Undead icon via icons.js (was ☠) */,Beast:'\uE001' /* v0.7.17 / v0.5.76: claw icon via icons.js (was ⚔) */,Nature:'\uE003' /* Nature icon via icons.js (was ❧) */};
const PLAYER_COLORS = ['#e05252','#5ca8e0','#5dc97d','#e0b050','#c07fd8','#60cdc0'];

// ─── AUDIO SETTINGS (v0.5.16) — per-phone, saved in this browser ─────────────
const AUD = (() => {
  const d = { music: 1, sfx: 1, musicMute: false, sfxMute: false };
  try { Object.assign(d, JSON.parse(localStorage.getItem('sg_audio_player') || '{}')); } catch(e) {}
  return d;
})();
function _saveAud() { try { localStorage.setItem('sg_audio_player', JSON.stringify(AUD)); } catch(e) {} }
function _musicLvl() { return AUD.musicMute ? 0 : Math.max(0, Math.min(1, +AUD.music || 0)); }
function _sfxLvl()   { return AUD.sfxMute   ? 0 : Math.max(0, Math.min(1, +AUD.sfx   || 0)); }

// ─── SFX (Web Audio API — procedural, no external files) ────────────────────
const SFX = (() => {
  let _ctx = null;
  function ctx() {
    if (!_ctx) _ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (_ctx.state === 'suspended') _ctx.resume().catch(()=>{});
    return _ctx;
  }
  document.addEventListener('click',      () => ctx(), {once:true, capture:true});
  document.addEventListener('touchstart', () => ctx(), {once:true, capture:true});

  function tone(freq, type='sine', vol=0.15, dur=0.12, attack=0.005, rel=0.1, delay=0) {
    const L = _sfxLvl(); if (L <= 0) return; vol = Math.max(0.0012, vol * L);
    try {
      const c = ctx(), now = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.connect(g); g.connect(c.destination);
      o.type = type; o.frequency.setValueAtTime(freq, now + delay);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(vol, now + delay + attack);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      o.start(now + delay); o.stop(now + delay + dur + 0.02);
    } catch(e){}
  }
  function noise(vol=0.08, dur=0.1, delay=0, hipass=0) {
    const L = _sfxLvl(); if (L <= 0) return; vol = Math.max(0.0012, vol * L);
    try {
      const c = ctx(), now = c.currentTime;
      const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i=0;i<d.length;i++) d[i] = Math.random()*2-1;
      const src = c.createBufferSource(); src.buffer = buf;
      const g = c.createGain();
      if (hipass) {
        const f = c.createBiquadFilter(); f.type='highpass'; f.frequency.value=hipass;
        src.connect(f); f.connect(g);
      } else { src.connect(g); }
      g.connect(c.destination);
      g.gain.setValueAtTime(vol, now + delay);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      src.start(now + delay); src.stop(now + delay + dur + 0.02);
    } catch(e){}
  }

  return {
    // Die cycling tick — wooden rattle
    dieTick() {
      noise(0.06, 0.035, 0, 800);
      tone(180, 'square', 0.035, 0.035, 0.001, 0.03);
    },
    // Die lands — thud, scales with roll value
    dieLand(val=3) {
      noise(0.18, 0.18);
      tone(55 + val*10, 'sine', 0.28, 0.35, 0.002, 0.32);
      tone(110 + val*18, 'triangle', 0.12, 0.22, 0.002, 0.20);
    },
    // Buy from shop — coin clink
    buy() {
      tone(440, 'sine',  0.12, 0.14, 0.003, 0.12);
      tone(660, 'sine',  0.09, 0.20, 0.003, 0.18, 0.10);
    },
    // Sell — reversed coin
    sell() {
      tone(660, 'sine',  0.10, 0.12, 0.003, 0.10);
      tone(440, 'sine',  0.08, 0.18, 0.003, 0.16, 0.10);
    },
    // Claim tile — place-down thud + chime
    claim() {
      noise(0.08, 0.12, 0, 200);
      tone(480, 'sine',  0.10, 0.18, 0.003, 0.15);
      tone(720, 'sine',  0.065,0.14, 0.002, 0.12, 0.10);
    },
    // Attack — weapon swing
    attack() {
      noise(0.12, 0.18);
      tone(120, 'sawtooth', 0.16, 0.25, 0.002, 0.22);
      tone(240, 'square',   0.08, 0.20, 0.002, 0.18, 0.08);
    },
    // Heal — soft restorative chime
    heal() {
      tone(528,  'sine', 0.13, 0.30, 0.010, 0.28);
      tone(792,  'sine', 0.09, 0.25, 0.008, 0.22, 0.08);
      tone(1056, 'sine', 0.055,0.20, 0.005, 0.18, 0.16);
    },
    // Chest / reward reveal — ascending sparkle
    chest() {
      tone(400,  'sine', 0.10, 0.10, 0.004, 0.09);
      tone(600,  'sine', 0.12, 0.12, 0.004, 0.10, 0.10);
      tone(800,  'sine', 0.14, 0.30, 0.004, 0.27, 0.22);
    },
    // Temple trade — magical exchange
    temple() {
      noise(0.07, 0.20);
      tone(280,  'sine',     0.10, 0.18, 0.010, 0.16);
      tone(420,  'triangle', 0.12, 0.25, 0.008, 0.22, 0.10);
      tone(560,  'sine',     0.09, 0.30, 0.006, 0.27, 0.20);
    },
    // Potion applied
    potion() {
      tone(500,  'sine', 0.12, 0.22, 0.006, 0.20);
      tone(750,  'sine', 0.09, 0.18, 0.005, 0.16, 0.12);
    },
    // Battle charm assigned
    charm() {
      noise(0.05, 0.10);
      tone(360,  'triangle', 0.10, 0.18, 0.004, 0.16);
      tone(540,  'triangle', 0.08, 0.22, 0.004, 0.20, 0.10);
    },
    // Retreat / skip — muted click
    retreat() {
      noise(0.05, 0.08, 0, 400);
      tone(200, 'sine', 0.07, 0.12, 0.003, 0.10);
    },
  };
})();

// ─── LOCAL STATE ───────────────────────────────────────────────────────────
let G = null;         // server game state
let myIdx = null;     // my player index
let myHand = [];      // my hand from server
let selectedIid = null; // currently selected card iid
let tradeIid = null;    // temple sacrifice iid
let setupTileStr = '';
let _setupClaimTurnKey = null; // v0.5.12: open on an empty tile once per setup turn  // typed tile number during setup phase

// Join form values (pre-fill code from last session if available)
let joinCode = (() => { try { return localStorage.getItem('sg_last_code') || ''; } catch(e){ return ''; } })();
let joinName = (() => { try { return localStorage.getItem('sg_last_name') || 'Player'; } catch(e){ return 'Player'; } })();
let joinSet = 'C';
let joinError = '';
let desktopMode = false; // desktop mode — splits view into board iframe (left) + player controls (right)
// v0.6.13: Play Solo — /player?solo=CODE from the board lobby: Desktop Mode, code filled in, host board in the WATCH panel
const soloCode = (() => { const s = new URLSearchParams(location.search).get('solo') || ''; return /^[A-Za-z0-9]{4}$/.test(s) ? s.toUpperCase() : null; })();
if (soloCode) { joinCode = soloCode; desktopMode = true; }

const SG_PLAYER_VERSION = 'v0.6.45';   // v0.6.45: tiles + Wild Card art are WebP. v0.6.44: 'together' dice tray removed (player-battledice3d v1.9). v0.6.43: phones not in the fight wait for the board (holding screen while the rounds play, result 2.5 s after the last one). v0.6.42: single die tossed in from a side (player-battledice3d v1.8). v0.6.41: round screen shows the strike's abilities (player-battledice3d v1.7). v0.6.40: dice callouts show totals, not % (player-battledice3d v1.6). v0.6.39: Got it on the battle result sends battle_ack. v0.6.38: result screen drops the formula lines (they stay on the round screens). v0.6.37: formula line — the number your die made is white and larger. v0.6.36: staggered rounds show TOTAL ATTACK / DEFENSE after each die (player-battledice3d v1.5). v0.6.35: battle result — outcome + Mana on one line, damage formula per strike (player-setup-battle.js, player-battledice3d v1.4). v0.6.34: staggered reveal screen (player-battledice3d v1.3). v0.6.33: staggered battle dice (player-battledice3d v1.2). v0.6.32: Shop tap guard + one-tap Contest bar. v0.6.31: the one player version to bump (title, labels, error reports read it)
try { document.title = 'Summoners Gambit — Player ' + SG_PLAYER_VERSION; } catch (_) {}
// Session key for reconnection (persisted to localStorage so refresh auto-rejoins)
let mySessionKey = (() => { try { return localStorage.getItem('sg_session_key') || null; } catch(e){ return null; } })();

// Roll animation state
let rollAnimating = false;
let pendingGameState = null;
let pendingRollValue = null;
let rollShowCallback = null;
let _tallyComplete = false; // gate: player summary waits for board tally_complete signal
let _tallyGateKey = null, _tallyGateAt = 0;   // v0.5.50: which summary the gate belongs to, and when it closed
// v0.5.03: play a sound once per (slot, key) — replaces per-sound _xxxPlayedFor flags
const _soundPlayedFor = {};
function playSoundOnce(slot, key, src) {
  if (_soundPlayedFor[slot] === key) return;
  _soundPlayedFor[slot] = key;
  const L = _sfxLvl(); if (L <= 0) return;
  try { const a = new Audio(src); a.volume = L; a.play().catch(()=>{}); } catch(e) {}
}
let _waitCarouselIdx = 0;  // center tile index for regular waiting screen carousel
let _setupCarouselIdx = 0; // center tile index for setup waiting screen carousel

// ─── WEBSOCKET ─────────────────────────────────────────────────────────────
const WS_URL = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}`;
let ws = null;

function connect() {
  ws = new WebSocket(WS_URL);
  ws.onopen = () => {
    if (!mySessionKey) _offline(false);   // v0.6.29: not in a seat yet (join screen) — nothing to wait for
    document.getElementById('conn-status').className = 'connected';
    document.getElementById('conn-status').textContent = '●  Live';
    setTimeout(()=>{ const cs=document.getElementById('conn-status'); if (cs.className==='connected') cs.style.opacity='0'; }, 2000); // v0.5.19: hide once live (sat under the ☰ button)
    // Rejoin handled in the 'ready' message handler
  };
  ws.onclose = () => {
    _offline(true);   // v0.6.29
    document.getElementById('conn-status').className = 'disconnected';
    document.getElementById('conn-status').textContent = '●  Reconnecting…';
    document.getElementById('conn-status').style.opacity = '1';
    setTimeout(connect, 2000);
  };
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    _hb.lastMsgAt = Date.now();   // v0.6.28: any message = the connection is alive
    if (msg.type === 'hb') { _hbOnBeat(msg.seq); return; }
    if (msg.type === 'state' && typeof msg.seq === 'number') { _hb.seq = msg.seq; _hb.lastStateAt = Date.now(); _hb.behindSince = 0; _hbSwapDone(); }
    if (msg.type === 'state' && msg.myIdx !== undefined) { _offline(false); _flushHeldTap(msg.game); try { if (msg.game && msg.game.roomCode) localStorage.setItem('sg_last_room', msg.game.roomCode); } catch (_) {} }   // v0.6.29: back in our seat — buttons live, send a tap made while offline
    if (msg.type === 'news') { if (window.SGNews) SGNews.set(msg.news); return; }   // v0.5.41: lobby news
    if (msg.type === 'ready') {
      // Server ready — rejoin if we have a session key, otherwise show join screen
      if (mySessionKey) { send('rejoin', { sessionKey: mySessionKey, roomCode: (G && G.roomCode) || (function () { try { return localStorage.getItem('sg_last_room') || ''; } catch (_) { return ''; } })() }); }   // v0.6.30: room hint → server looks there first
      else { renderJoin(); }
      return;
    } else if (msg.type === 'session') {
      mySessionKey = msg.sessionKey;
      try { localStorage.setItem('sg_session_key', mySessionKey); } catch(e){}
    } else if (msg.type === 'nudge') {   // v0.5.45 (G3): host nudge
      _showNudge(msg);
      return;
    } else if (msg.type === 'left_game') {
      _onLeftGame(!!msg.removed);   // v0.5.45: removed by the host
      return;
    } else if (msg.type === 'tally_complete') {
      // Board finished the pre-round tally animation — now show our turn summary
      _tallyComplete = true;
      render();
      return;
    } else if (msg.type === 'state') {
      // v0.5.23 / v0.6.12: a deploy restarted the server with a new version — reload once so this
      // device runs the new code (session key / room code bring it straight back into the game).
      if (msg.game && msg.game.serverVersion) {
        if (window._sgSrv && window._sgSrv !== msg.game.serverVersion) { location.reload(); return; }
        window._sgSrv = msg.game.serverVersion;
      }
      // If we're entering turn_summary with a tally, reset the gate so we wait for tally_complete.
      // v0.5.50: only when a NEW summary starts (round / turn / player change). It used to reset on every update,
      // so an update mid-summary (a notice dismissed) left the phone waiting for a tally that had already finished.
      if (msg.game && msg.game.phase === 'resolve:turn_summary' &&
          msg.game.turnSummary && msg.game.turnSummary.roundTally && msg.game.turnSummary.roundTally.length > 0) {
        const _k = `${msg.game.round}|${msg.game.turnCount}|${msg.game.currentPlayer}`;
        if (_k !== _tallyGateKey) { _tallyGateKey = _k; _tallyComplete = false; _tallyGateAt = Date.now(); }
      }
      if (msg.mySummary !== undefined) mySummary = msg.mySummary;   // v0.5.38
      if (rollAnimating) {
        const ng = msg.game, ni = msg.myIdx !== undefined ? msg.myIdx : myIdx, nh = msg.hand !== undefined ? msg.hand : myHand;
        pendingGameState = { game: ng, myIdx: ni, hand: nh };
        const roller = ng.players[ni];
        const rv = roller != null ? roller.lastDiceRoll : null;
        if (rv != null) {
          if (rollShowCallback) { const cb = rollShowCallback; rollShowCallback = null; cb(rv); }
          else pendingRollValue = rv;
        }
      } else {
        // v0.6.13: solo — a saved session from another room doesn't count; show the solo join screen instead
        if (soloCode && msg.game && msg.game.roomCode && msg.game.roomCode !== soloCode && myIdx === null && msg.myIdx !== undefined && msg.myIdx !== null) {
          mySessionKey = null; try { localStorage.removeItem('sg_session_key'); } catch(e){}
          G = null; myIdx = null; renderJoin(); return;
        }
        G = msg.game;
        if (msg.myIdx !== undefined) myIdx = msg.myIdx;
        if (msg.hand !== undefined) myHand = msg.hand;
        render();
      }
    } else if (msg.type === 'error') {
      if (msg.message === 'Invalid room code') {
        joinError = 'Invalid room code — check with your host';
        renderJoin();
      } else if (msg.message === 'Session expired — please rejoin') {
        mySessionKey = null;
        try { localStorage.removeItem('sg_session_key'); } catch(e){}
        myIdx = null;
        G = null;
        renderJoin();
      } else {
        showToast('⚠ ' + msg.message);
      }
    }
  };
}

// ─── v0.6.28: CONNECTION WATCH ───────────────────────────────────────────────
// The server sends {type:'hb', seq} every 4 s (v1.0.230). If those stop while the page is on screen, or the
// phone's last game update is older than the server's, open a NEW connection and rejoin, then let the server
// close the old one (v1.0.211) — no disconnect, no pause on the board. Also unsticks a frozen roll animation
// and a screen that missed a phase change, and reports any of it to the server log (client_perf).
const _hb = { lastMsgAt: Date.now(), lastStateAt: 0, seq: 0, behindSince: 0, swapping: null, rollSince: 0, phaseSince: 0, lastPhase: null, beats: false };
function _hbReport(kind, x) { x = x || {}; const ex = Object.keys(x).filter(k => k !== 'ms').map(k => k + ' ' + x[k]).join(', '); try { send('client_perf', { kind, ms: x.ms || 0, extra: ex, phase: (G && G.phase) || '' }); } catch (_) {} }
function _hbOnBeat(seq) {
  _hb.beats = true;
  if (typeof seq !== 'number' || seq <= _hb.seq) { _hb.behindSince = 0; return; }
  if (!_hb.behindSince) { _hb.behindSince = Date.now(); return; }
  if (Date.now() - _hb.behindSince > 3500) { _hbReport('missed updates', { have: _hb.seq, server: seq }); _hbReconnect('missed updates'); }
}
function _hbReconnect(why) {
  if (_hb.swapping || !mySessionKey) return;
  const old = ws;
  _hb.swapping = { old, at: Date.now(), why };
  _hb.behindSince = 0;
  _offline(true);   // v0.6.29
  try { const cs = document.getElementById('conn-status'); cs.className = 'disconnected'; cs.textContent = '●  Reconnecting…'; cs.style.opacity = '1'; } catch (_) {}
  if (old) { old.onclose = null; old.onmessage = null; old.onerror = null; }   // the old socket must not trigger its own reconnect or render
  connect();   // new socket → 'ready' → rejoin with the session key (same path as a refresh)
}
function _hbSwapDone() {   // the new socket got a state: the swap worked, drop the old one (the server already closed it on rejoin)
  const sw = _hb.swapping; if (!sw) return;
  _hb.swapping = null;
  try { if (sw.old && sw.old !== ws) sw.old.close(); } catch (_) {}
  _hbReport('reconnected', { why: sw.why, ms: Date.now() - sw.at });
}
setInterval(() => {
  const now = Date.now();
  if (_hb.swapping && now - _hb.swapping.at > 8000) { const sw = _hb.swapping; _hb.swapping = null; try { if (sw.old && sw.old !== ws) sw.old.close(); } catch (_) {} }   // give up waiting; the new socket's own onclose retries
  if (document.hidden || myIdx === null || !G) return;
  // 1. heartbeats stopped (only once we've seen the server send them, so an older server never triggers this)
  if (_hb.beats && now - _hb.lastMsgAt > 12000 && ws && ws.readyState === WebSocket.OPEN) { _hbReport('silent connection', { s: Math.round((now - _hb.lastMsgAt) / 1000) }); _hb.lastMsgAt = now; _hbReconnect('silent connection'); return; }
  // 2. roll animation stuck (its own 8 s guard only covers "no answer from the server")
  if (rollAnimating) { if (!_hb.rollSince) _hb.rollSince = now; else if (now - _hb.rollSince > 12000) {
    _hb.rollSince = 0; rollAnimating = false; rollShowCallback = null;
    if (pendingGameState) { G = pendingGameState.game; myIdx = pendingGameState.myIdx; myHand = pendingGameState.hand; pendingGameState = null; }
    _hbReport('roll animation stuck'); render(); return; } } else _hb.rollSince = 0;
  // 3. the screen never caught up with a phase change (battle result / notices are allowed to hold it)
  const me = G.players && G.players[myIdx];
  const held = rollAnimating || (typeof _battleResultPending !== 'undefined' && _battleResultPending) || (me && me.notification);
  if (G.phase !== render._lastPhase && !held) {
    if (!_hb.phaseSince || _hb.lastPhase !== G.phase) { _hb.phaseSince = now; _hb.lastPhase = G.phase; }
    else if (now - _hb.phaseSince > 5000) { _hb.phaseSince = 0; _hbReport('screen behind', { shown: render._lastPhase || '' }); try { render(); } catch (_) {} }
  } else _hb.phaseSince = 0;
}, 2000);
document.addEventListener('visibilitychange', () => {   // back on screen after a lock: if nothing arrived for a while, swap now
  if (!document.hidden && _hb.beats && myIdx !== null && Date.now() - _hb.lastMsgAt > 12000) { _hb.lastMsgAt = Date.now(); _hbReconnect('back on screen'); }
});

// v0.6.29: taps made while the connection is down. The last one is held and sent after the rejoin, but only if the
// screen it was made on is still current (same phase, turn and current player) and it is under 10 s old; otherwise
// it is dropped with a short notice. Previews, logs and joins are never held. Buttons grey out while offline.
const _NO_HOLD = /^(client_|rejoin$|join$|spectate_connect$|board_connect$|.*_preview$|preview_attacker$|leave_lobby$)/;
let _heldTap = null;
function _offline(on) {
  try { document.documentElement.classList.toggle('sg-offline', !!on); } catch (_) {}
}
(function () {   // greyed buttons while offline (one small style block, no player.css change)
  try {
    const st = document.createElement('style');
    st.textContent = 'html.sg-offline button:not(.gm-item):not(#menu-btn),html.sg-offline .action-btn,html.sg-offline .sf-buy,html.sg-offline .sf-skip{opacity:.45 !important;filter:grayscale(.6);pointer-events:none !important}' +
      '.sg-tapnote{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:10060;background:rgba(20,16,28,.94);color:#f3e6c8;border:1px solid #6b62b8;border-radius:10px;padding:8px 14px;font-size:13px;box-shadow:0 6px 20px rgba(0,0,0,.5);pointer-events:none;transition:opacity .3s}';
    document.head.appendChild(st);
  } catch (_) {}
})();
function _tapNote(text) {
  try {
    const el = document.createElement('div'); el.className = 'sg-tapnote'; el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 350); }, 2600);
  } catch (_) {}
}
function _flushHeldTap(game) {
  const h = _heldTap; if (!h) return;
  _heldTap = null;
  const same = game && game.phase === h.phase && game.turnCount === h.turn && game.currentPlayer === h.cur;
  if (same && Date.now() - h.at < 10000 && ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ action: h.action, ...h.data }));
    try { send('client_perf', { kind: 'held tap sent', ms: Date.now() - h.at, extra: h.action, phase: h.phase }); } catch (_) {}
  } else {
    _tapNote('Connection dropped, tap again');
    try { send('client_perf', { kind: 'held tap dropped', ms: Date.now() - h.at, extra: h.action, phase: (game && game.phase) || '' }); } catch (_) {}
  }
}
function send(action, data = {}) {
  // v0.6.30: stamp game actions with the turn this screen shows; the server refuses a tap from an earlier turn
  if (G && G.phase !== 'lobby' && typeof G.turnCount === 'number' && !_NO_HOLD.test(action) && !('turn' in data)) data = Object.assign({}, data, { turn: G.turnCount });
  if (ws && ws.readyState === WebSocket.OPEN && !_hb.swapping) {
    ws.send(JSON.stringify({ action, ...data }));
    return;
  }
  // v0.6.29: not connected (or mid-swap to a new socket) — hold the last real tap for after the rejoin
  if (ws && ws.readyState === WebSocket.OPEN && _hb.swapping && _NO_HOLD.test(action)) { ws.send(JSON.stringify({ action, ...data })); return; }
  if (_NO_HOLD.test(action) || !G || myIdx === null) return;
  _heldTap = { action, data, at: Date.now(), phase: G.phase, turn: G.turnCount, cur: G.currentPlayer };
  _offline(true);
}

// ─── SVG ART ───────────────────────────────────────────────────────────────







function artSVG(type, w, h) {
  const c = TYPE_COLOR[type] || '#9184d9';
  const fns = {Light:svgLight,Dark:svgDark,Arcane:svgArcane,Undead:svgUndead,Beast:svgBeast,Nature:svgNature};
  return (fns[type] || svgLight)(c, w, h);
}

