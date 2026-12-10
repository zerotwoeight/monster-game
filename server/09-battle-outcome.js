// Summoner's Gambit server · 09-battle-outcome.js · Shared helpers and battle-outcome helpers
// Loaded in order by server.js (v1.0.139, L2 split). All parts share one global scope, like <script> tags.
'use strict';

// ─── SHARED HELPERS ───────────────────────────────────────────────────────────

function _updatePeakTiles(playerIdx) {
  const p = G.players[playerIdx];
  if (!p) return;
  const cur = G.board.filter(t => t.ownerId === playerIdx).length;
  if (cur > p.peakTiles) p.peakTiles = cur;
}

function _trackBattleMana(player, delta) {
  if (!player) return;
  if (delta > 0) player.lastTurnBattleManaGain += delta;
  else if (delta < 0) player.lastTurnBattleManaLoss += Math.abs(delta);
}

// ─── v1.0.93: battle-outcome helpers ─────────────────────────────────────────
function _fmtMana(d) { return d >= 0 ? `+${d}` : `−${-d}`; }

// Standard battle mana swing. Negative deltas clamp at 0; tracking records nominal delta.
function _battleMana(attPlayer, attDelta, defPlayer, defDelta) {
  for (const [p, d] of [[attPlayer, attDelta], [defPlayer, defDelta]]) {
    p.mana = d < 0 ? Math.max(0, p.mana + d) : p.mana + d;
    if (d > 0 && p.totalManaEarned != null) p.totalManaEarned += d;   // v1.0.144: battle Mana counts toward Earned
    _trackBattleMana(p, d);
  }
  log(`✦ Battle mana: ${attPlayer.name} ${_fmtMana(attDelta)}✦  ${defPlayer.name} ${_fmtMana(defDelta)}✦`);
}

// Steal up to `amt` Mana (Nightshard Soul Siphon, Succubus Mana Drain)
function _stealMana(thief, victim, amt) {
  const stolen = Math.min(victim.mana, amt);
  victim.mana -= stolen;
  thief.mana += stolen;
  if (thief.totalManaEarned != null) thief.totalManaEarned += stolen;   // v1.0.144
  _trackBattleMana(thief, +stolen);
  _trackBattleMana(victim, -stolen);
  // v1.0.235: a steal can be what takes the victim to 0✦ (it runs after the battle's own 0✦ check) — Sanction them now
  if (stolen > 0 && victim.mana <= 0 && victim.idx != null) checkManaElimination(victim.idx);
  return stolen;
}

function _clearTile(tile) {
  tile.ownerId = null; tile.summonId = null; tile.summonInstance = null;
}

// Per-monster stacks that fire whenever a monster WINS a battle (attacking or defending)
function _onBattleWin(m, ctx) {
  const ad = m.abilityData;
  const side = ctx === 'attack' ? 'att' : 'def';
  if (m.id === 'dawn_striker') {                       // Soulmend
    const healed = Math.min(BV(8, 15), m.maxHp - m.hp);
    m.hp = Math.min(m.maxHp, m.hp + BV(8, 15));
    log(`🌅 Soulmend: Dawn Striker heals ${healed} HP on ${ctx} win (now ${m.hp}/${m.maxHp})`);
    fx(side, 'Soulmend', `Healed ${healed} HP after winning`, `+${healed} HP`, 'good');
  }
  if (m.id === 'void_reaper' && ad) {                  // Void Hunger
    ad.voidHungerBonus = (ad.voidHungerBonus || 0) + 2;
    const _vh = _stk(2), _vhT = _stk(ad.voidHungerBonus);   // v1.0.211: show the real v3 amount (stacks ×0.25)
    log(`👁️ Void Hunger: Void Reaper ATK stack +${_vh} on ${ctx} win (total bonus: +${_vhT})`);
    fx(side, 'Void Hunger', `+${_vh} ATK permanently (total +${_vhT})`, `+${_vh} ATK`, 'good');
  }
  if (m.id === 'sorcerer' && ad) {                     // Arcane Ascent
    ad.sorcererAtkBonus = (ad.sorcererAtkBonus || 0) + 1;
    ad.sorcererGenBonus = (ad.sorcererGenBonus || 0) + 1;
    const _aa = _stk(1), _aaT = _stk(ad.sorcererAtkBonus);   // v1.0.211: real v3 ATK (stacks ×0.25); Gen stays +1
    log(`✨ Arcane Ascent: Sorcerer permanently gains +${_aa} ATK +1 Gen on ${ctx} win (total: +${_aaT} ATK, +${ad.sorcererGenBonus} Gen)`);
    fx(side, 'Arcane Ascent', `+${_aa} ATK and +1 Gen permanently (total +${_aaT})`, `+${_aa}/+1`, 'good');
  }
  if (m.id === 'razorclaw' && ad) {                    // Apex Predator
    ad.apexPredatorBattleWins = (ad.apexPredatorBattleWins || 0) + 1;
    log(`🦁 Apex Predator: Razorclaw battle wins: ${ad.apexPredatorBattleWins}`);
    fx(side, 'Apex Predator', `+${_stk(1)} ATK per win (${ad.apexPredatorBattleWins} wins)`, `+${_stk(1)} ATK`, 'good');
  }
}

// Per-monster stacks that fire whenever a STATIONED/fighting monster SURVIVES (defense win or stalemate)
function _onSurvive(m, ctx, side) {
  if (m.id === 'cursed_revenant' && m.abilityData) {   // Undead Resilience
    m.abilityData.cursedRevenantSurvivals = (m.abilityData.cursedRevenantSurvivals || 0) + 1;
    log(`💀 Undead Resilience: Cursed Revenant survives ${ctx} — +${_stk(2)} DEF (survivals: ${m.abilityData.cursedRevenantSurvivals})`);
    fx(side, 'Undead Resilience', `Survived: +${_stk(2)} DEF permanently (${m.abilityData.cursedRevenantSurvivals} survivals)`, `+${_stk(2)} DEF`, 'good');
  }
  if (m.id === 'iron_hide') {                          // Hardened Shell
    m.maxHp += BV(3, 8); m.hp += BV(3, 8);
    log(`🦏 Hardened Shell: Iron Hide survives ${ctx}! +${BV(3, 8)} maxHp permanently (now ${m.hp}/${m.maxHp})`);
    fx(side, 'Hardened Shell', `Survived: +${BV(3, 8)} max HP permanently (now ${m.maxHp})`, `+${BV(3, 8)} max HP`, 'good');
  }
}

// Death Rattle / Thorn Burst: on-death damage to the winner. If it kills the winner,
// the tile goes unclaimed and the win/loss credits flip.
function _deathEffectDamage(winnerM, winnerP, loserP, tile, tilePos, dmg, label, winnerSide, abilityName, sourceName) {
  winnerM.hp -= dmg;
  fx(winnerSide, abilityName, `Took ${dmg} damage from ${sourceName} as it died`, `−${dmg} HP`, 'bad');
  if (winnerM.hp <= 0) {
    _clearTile(tile);
    winnerP.battlesWon--; loserP.battlesLost--;   // reverse the win credits
    winnerP.battlesLost++; winnerP.destroyedCount++;
    log(`${label}: ${winnerM.name} killed! Tile ${tilePos} goes unclaimed.`);
    fx(winnerSide, abilityName, `${winnerM.name} was killed — tile ${tilePos} goes unclaimed`, 'KO', 'bad');
  }
}

// v1.0.158: Rivalry — grudges / Revenge / Denied (games of 3+ players) and win streaks. Callouts only: no Mana, no rules.
// A grudge starts when a player beats you (any tile, attacking or defending). Your next win over them is Revenge and
// clears it; losing to them again is Denied and the count goes up. A Revenge loss does not start a new grudge.
// Wins and losses are read from the battlesWon / battlesLost counters, so a Death Rattle that flips the result is respected.
function _rivalrySnap(a, d) { return [a.battlesWon, a.battlesLost, d.battlesWon, d.battlesLost]; }
function _rivalryApply(snap, att, def) {
  const out = {};
  const real = pl => !!pl && pl.idx != null;
  const aWon = att.battlesWon > snap[0], aLost = att.battlesLost > snap[1], dWon = def.battlesWon > snap[2], dLost = def.battlesLost > snap[3];
  const W = aWon ? att : dWon ? def : null, L = W ? (W === att ? def : att) : null;
  [[att, aWon, aLost], [def, dWon, dLost]].forEach(([pl, won, lost]) => {
    if (!real(pl)) return;
    if (won) { pl.streak = (pl.streak || 0) + 1; out.streak = { idx: pl.idx, n: pl.streak }; }
    else if (lost) { if ((pl.streak || 0) >= 3 && real(W)) out.streakEnded = { idx: pl.idx, n: pl.streak, by: W.idx }; pl.streak = 0; }
  });
  if (real(W) && real(L) && G.players.length >= 3) {
    W.grudges = W.grudges || {}; L.grudges = L.grudges || {};
    if (W.grudges[L.idx] > 0) { out.revenge = { idx: W.idx, on: L.idx, n: W.grudges[L.idx] }; delete W.grudges[L.idx]; log(`⚔ Revenge: ${W.name} settles the score with ${L.name}`); }
    else { const was = L.grudges[W.idx] || 0; L.grudges[W.idx] = was + 1; if (was > 0) out.denied = { idx: W.idx, on: L.idx, n: was + 1 }; }
  }
  return out;
}
function _rivalryClear(idx) {   // a player leaves or is eliminated: their grudges go, and so do grudges against them
  G.players.forEach(pl => { if (pl.grudges) delete pl.grudges[idx]; });
  const p = G.players[idx]; if (p) { p.grudges = {}; p.streak = 0; }
}

function _applyBattleOutcome(outcome, attPlayer, attM, defPlayer, defM, tile, tilePos) {
  if (outcome === 'attacker_wins') {
    attPlayer.hand = attPlayer.hand.filter(m => m.iid !== attM.iid);
    tile.ownerId = attPlayer.idx;
    tile.summonId = attM.iid;
    tile.summonInstance = attM;
    tile.neverOwned = false;
    attPlayer.battlesWon++;
    defPlayer.battlesLost++;
    defPlayer.destroyedCount++;
    _updatePeakTiles(attPlayer.idx);
    log(`🏆 ${attPlayer.name} wins! ${defM.name} destroyed, ${tile.pos} claimed`);
    _battleMana(attPlayer, +4, defPlayer, -4);
    checkManaElimination(defPlayer.idx);

    _onBattleWin(attM, 'attack');

    // Attacker on-kill effects
    if (attM.id === 'solar_knight') {                  // Radiant Strike
      _convertTile(tile, 'Light', 'Radiant Strike');
      log(`☀️ Radiant Strike: Solar Knight converts tile to Light element on battle win!`);
      fx('att', 'Radiant Strike', `Tile ${tilePos} became Light`, '→ Light', 'good');
    }
    if (attM.id === 'nightshard') {                    // Soul Siphon
      const stolen = _stealMana(attPlayer, defPlayer, 4);
      log(`🌑 Soul Siphon: Nightshard steals ${stolen}✦ from ${defPlayer.name} on kill`);
      fx('att', 'Soul Siphon', `Stole ${stolen}✦ from ${defPlayer.name}`, `+${stolen}✦`, 'good');
      fx('def', 'Soul Siphon', `${attPlayer.name}\'s Nightshard stole ${stolen}✦`, `−${stolen}✦`, 'bad');
    }
    if (attM.id === 'dusk_blade') {                    // Hemorrhage (income cut)
      defPlayer._hemorrhageIncomeReduction = (defPlayer._hemorrhageIncomeReduction || 0) + 4;
      log(`🗡️ Hemorrhage: Dusk Blade reduces ${defPlayer.name}'s Mana income by 4✦ next turn`);
      fx('att', 'Hemorrhage', `${defPlayer.name}\'s income −4✦ next turn`, '−4✦', 'good');
      fx('def', 'Hemorrhage', 'Your Mana income is −4✦ next turn', '−4✦', 'bad');
    }
    if (attM.id === 'grave_specter') {                 // Necrotic Claim
      _convertTile(tile, 'Undead', 'Necrotic Claim');
      fx('att', 'Necrotic Claim', `Tile ${tilePos} became Undead`, '→ Undead', 'good');
      log(`👻 Necrotic Claim: Grave Specter converts tile ${tilePos} to Undead element!`);
    }

    // Defender on-death effects (hit the attacker)
    if (defM.id === 'bone_wraith') {                   // Death Rattle
      log(`💀 Death Rattle: Bone Wraith's death deals ${BV(12, 25)} damage to ${attM.name} (now ${attM.hp - BV(12, 25)}/${attM.maxHp})`);
      fx('def', 'Death Rattle', `Dealt ${BV(12, 25)} damage to ${attM.name} on death`, `${BV(12, 25)} dmg`, 'good');
      _deathEffectDamage(attM, attPlayer, defPlayer, tile, tilePos, BV(12, 25), '💀 Death Rattle', 'att', 'Death Rattle', defM.name);
    }
    if (defM.id === 'thornling') {                     // Thorn Burst
      _convertTile(tile, 'Nature', 'Thorn Burst');
      fx('def', 'Thorn Burst', `Tile ${tilePos} became Nature`, '→ Nature', 'good');
      log(`🌿 Thorn Burst: Thornling's death deals ${BV(8, 15)} damage to ${attM.name} and tile ${tilePos} becomes Nature!`);
      fx('def', 'Thorn Burst', `Dealt ${BV(8, 15)} damage to ${attM.name} on death`, `${BV(8, 15)} dmg`, 'good');
      _deathEffectDamage(attM, attPlayer, defPlayer, tile, tilePos, BV(8, 15), '🌿 Thorn Burst', 'att', 'Thorn Burst', defM.name);
    }

    if (attM.id === 'succubus') {                      // Mana Drain
      const stolen = _stealMana(attPlayer, defPlayer, 10);
      log(`🧛 Mana Drain: ${attPlayer.name} steals ${stolen}✦ from ${defPlayer.name}`);
      fx('att', 'Mana Drain', `Stole ${stolen}✦ from ${defPlayer.name}`, `+${stolen}✦`, 'good');
      fx('def', 'Mana Drain', `${attPlayer.name}\'s Succubus stole ${stolen}✦`, `−${stolen}✦`, 'bad');
    }
  } else if (outcome === 'defender_wins') {
    attPlayer.hand = attPlayer.hand.filter(m => m.iid !== attM.iid);
    attPlayer.battlesLost++;
    defPlayer.battlesWon++;
    attPlayer.destroyedCount++;
    log(`🛡️ ${defPlayer.name} defends! ${attM.name} destroyed`);
    _battleMana(attPlayer, -8, defPlayer, +4);
    checkManaElimination(attPlayer.idx);

    // Survival + win stacks fire before Death Rattle (e.g. Iron Hide +3 HP lands first)
    _onSurvive(defM, 'battle', 'def');
    _onBattleWin(defM, 'defense');


    if (attM.id === 'bone_wraith') {                   // Death Rattle hits the defender
      log(`💀 Death Rattle: Bone Wraith's death deals ${BV(12, 25)} damage to ${defM.name} (now ${defM.hp - BV(12, 25)}/${defM.maxHp})`);
      fx('att', 'Death Rattle', `Dealt ${BV(12, 25)} damage to ${defM.name} on death`, `${BV(12, 25)} dmg`, 'good');
      _deathEffectDamage(defM, defPlayer, attPlayer, tile, tilePos, BV(12, 25), '💀 Death Rattle', 'def', 'Death Rattle', attM.name);
    }
  } else if (outcome === 'mutual') {
    attPlayer.hand = attPlayer.hand.filter(m => m.iid !== attM.iid);
    attPlayer.battlesLost++;
    defPlayer.battlesLost++;
    attPlayer.destroyedCount++;
    defPlayer.destroyedCount++;
    _clearTile(tile);
    log(`💥 Mutual destruction! Tile ${tilePos} unclaimed`);
    _battleMana(attPlayer, -8, defPlayer, +4);
    checkManaElimination(attPlayer.idx);
  } else if (outcome === 'stalemate') {
    log(`🤝 Stalemate! Both survive`);
    _battleMana(attPlayer, -4, defPlayer, +4);
    checkManaElimination(attPlayer.idx);

    _onSurvive(attM, 'stalemate', 'att');
    _onSurvive(defM, 'stalemate', 'def');

    // v1.0.98: Shade Walker — Cursed Touch. Stalemate is the only outcome where the
    // opponent survives, so this is where the curse lands. Doesn't stack/refresh.
    const _curse = (victim, side, victimSide) => {
      victim.abilityData = victim.abilityData || {};
      if (victim.abilityData.shadeWalkerCurse > 0) return;
      victim.abilityData.shadeWalkerCurse = 2;
      victim.abilityData.shadeWalkerCurseAmt = BV(5, 10);
      log(`🌑 Cursed Touch: Shade Walker curses ${victim.name} — ${BV(5, 10)} HP per turn for 2 turns (follows the monster)`);
      fx(side, 'Cursed Touch', `Cursed ${victim.name}: ${BV(5, 10)} HP per turn for 2 turns`, 'curse', 'good');
      fx(victimSide, 'Cursed Touch', `${victim.name} is cursed: −${BV(5, 10)} HP per turn for 2 turns`, 'curse', 'bad');
    };
    if (attM.id === 'shade_walker') _curse(defM, 'att', 'def');
    if (defM.id === 'shade_walker') _curse(attM, 'def', 'att');

    if (attM.id === 'succubus') {                      // Mana Drain (stalemate too)
      const stolen = _stealMana(attPlayer, defPlayer, 10);
      log(`🧛 Mana Drain: ${attPlayer.name} steals ${stolen}✦ from ${defPlayer.name} (stalemate)`);
      fx('att', 'Mana Drain', `Stole ${stolen}✦ from ${defPlayer.name}`, `+${stolen}✦`, 'good');
      fx('def', 'Mana Drain', `${attPlayer.name}\'s Succubus stole ${stolen}✦`, `−${stolen}✦`, 'bad');
    }
  } else {
    return;
  }

  // Arcane Arbiter — Chaos Flux: defender-only, fires after ANY outcome against it
  // (scrambles one attacker-owned tile). Always the final effect.
  if (defM.id === 'arcane_arbiter') _applyChaosFlux(attPlayer);
}


// Arcane Arbiter — Chaos Flux: scramble one random tile owned by the ATTACKER
// Fires only when the Arbiter is the DEFENDER (stationed on a tile being attacked)
// "After any battle or stalemate against it, one random attacker-owned tile changes to a random element"
function _applyChaosFlux(attackingPlayer) {
  const ownedElemTiles = G.board.filter(t => t.ownerId === attackingPlayer.idx && t.element);
  if (ownedElemTiles.length === 0) return;
  const target = ownedElemTiles[Math.floor(Math.random() * ownedElemTiles.length)];
  const otherTypes = TYPES.filter(t => t !== target.element);
  const newEl = otherTypes[Math.floor(Math.random() * otherTypes.length)];
  const oldEl = target.element;
  _convertTile(target, newEl, 'Chaos Flux');
  target.label = newEl;
  fx('def', 'Chaos Flux', `Scrambled ${attackingPlayer.name}\'s tile ${target.pos}: ${oldEl} → ${newEl}`, 'scramble', 'good');
  fx('att', 'Chaos Flux', `Your tile ${target.pos} changed ${oldEl} → ${newEl}`, `→ ${newEl}`, 'bad');
  log(`🌀 Chaos Flux! ${attackingPlayer.name}'s tile ${target.pos} scrambled: ${oldEl} → ${newEl}`);
}

// Handle warp landing — position already set, just resolve the tile
function resolveRoll_fromPos(playerIdx, pos) {
  G.players[playerIdx].position = pos;
  G.pendingLanding = null;
  resolveLandingTile(playerIdx);
}

// v1.0.162: the battle-dice timers of each room (kept out of G, which is saved to disk). _diceTimer(code, key, handle) stores a
// handle (clearing any older one); _diceTimer(code, key, null) cancels it.
const _diceTimers = new Map();
function _diceTimer(code, key, handle) {
  const k = code + '|' + key, old = _diceTimers.get(k);
  if (old) clearTimeout(old);
  if (handle) _diceTimers.set(k, handle); else _diceTimers.delete(k);
}
// v1.0.159: BATTLE DICE — roll one side's two dice; when both sides are in, show them for a moment, then fight.
function _battleRollSide(side, auto) {
  const R = G.battleRoll; if (!R || R[side]) return;
  R[side] = { b: rand(1, 6), w: rand(1, 6), auto: !!auto };
  const who = side === 'att' ? G.players[R.attIdx] : (R.defIdx != null ? G.players[R.defIdx] : null);
  log(`🎲 ${who ? who.name : 'Wild monster'} rolled ⚫${R[side].b} ⚪${R[side].w}${auto ? ' (auto)' : ''}`);
  if (R.att && R.def && !R.started) {
    R.started = true;
    _diceTimer(G.roomCode, 'auto', null);   // v1.0.162: both rolled — the 12 s auto-roll is no longer needed
    const seq = R.seq;
    // v1.0.161: the fight waits for the host board to say every die has landed and been read (battle_dice_settled).
    // No host board in the room → the old short pause. Board never answers → start anyway after BATTLE_DICE_MS.wait.
    const board = [...clients.values()].some(c => c.roomCode === G.roomCode && c.isBoard && !c.isSpectator);
    _diceTimer(G.roomCode, 'wait', scheduleRoomAction(G.roomCode, () => _battleDiceStart(seq), board ? BATTLE_DICE_MS.wait : BATTLE_DICE_MS.show));   // v1.0.162: cancelled when the board settles first
  }
}
// v1.0.239: STAGGERED REVEAL (G.diceOrder 'staggered'). On commit every die is rolled (ab aw db dw + fb fw for Flurry) and
// the battle is resolved at once, exactly as today, but nothing is shown: publicState() serves the pre-battle view and the
// timers the battle scheduled (advanceTurn…) are held. Each strike becomes a round of two taps, the side being hit rolls
// its white die first, then the striker its black die. After round 1 the board lands the dice (battle_dice_settled, or
// BATTLE_DICE_MS.reveal) → the real state goes out and the fight starts; the board and phones show one strike per round
// (G.lastBattle.strikes, G.battleReveal.shown). After the last round the held timers run. Players can't tell: the server
// already did the rolling when they tapped. Stormtalon defending strikes first, so its round flips.
const _revealHeld = new Map(), _revealTimers = new Map();   // roomCode → pre-battle publicState() · held [code, fn, ms]
function _revealClear(code) {
  code = code || (G && G.roomCode);
  if (G && G.battleReveal) G.battleReveal = null;
  _revealHeld.delete(code); _revealTimers.delete(code); _diceTimer(code, 'step', null); _diceTimer(code, 'wait', null); _diceTimer(code, 'ack', null);
}
function _revealStart(seq, attIdx, iid) {
  const code = G.roomCode, p = G.players[attIdx], tile = G.board[p.position];
  const defIdx = (tile.ownerId != null && G.players[tile.ownerId]) ? tile.ownerId : null;
  const dice = { ab: rand(1, 6), aw: rand(1, 6), db: rand(1, 6), dw: rand(1, 6), fb: rand(1, 6), fw: rand(1, 6) };
  _revealClear(code);
  G.battleReveal = { seq, attIdx, defIdx, dice, steps: [], step: 0, shown: 0, rounds: 0, released: false, done: false, waitSettle: false, deadline: Date.now() + BATTLE_DICE_MS.step };
  // v1.0.245: no held pre-battle view any more — the fight screen opens at once and waits for each round's dice
  const held = [], orig = scheduleRoomAction, origB = broadcast;
  scheduleRoomAction = (c, fn, ms) => { held.push([c, fn, ms]); return null; };
  broadcast = function () {};   // v1.0.245: nothing goes out until the strikes and the reveal are attached
  _strikeRec = []; _battleDice = dice;
  const sock = { lastError: null, send() {}, readyState: 3 };
  try { handlers._attack_resolve(typeof botSock === 'function' ? botSock() : sock, { playerIdx: attIdx, roomCode: code }, { iid }); }
  finally { scheduleRoomAction = orig; broadcast = origB; _battleDice = null; }
  const rec = _strikeRec || []; _strikeRec = null;
  const R = G.battleReveal;
  if (G.phase === 'resolve:battle' || !G.lastBattle || !R) {   // the fight could not start: nothing to reveal
    _revealClear(code); held.forEach(([c, fn, ms]) => scheduleRoomAction(c, fn, ms)); return false;
  }
  G.lastBattle.strikes = rec; G.lastBattle.reveal = seq;
  G.lastBattle.dice = Object.assign({}, G.lastBattle.dice || {}, { ab: dice.ab, aw: dice.aw, db: dice.db, dw: dice.dw, fb: dice.fb, fw: dice.fw });
  rec.forEach(r => { if (r.by === 'att') R.steps.push({ side: 'def', key: r.flurry ? 'fw' : 'dw' }, { side: 'att', key: r.flurry ? 'fb' : 'ab' });
                     else R.steps.push({ side: 'att', key: 'aw' }, { side: 'def', key: 'db' }); });
  R.rounds = rec.length; R.released = true;   // v1.0.245: straight into the fight screen
  R.calcs = rec.map(r => r.calc || null);   // v1.0.241
  _revealTimers.set(code, held);
  if (!R.rounds) { R.done = true; _revealAdvance(); broadcast(); return true; }
  _revealArm();
  broadcast();
  return true;
}
function _revealTap(side, auto) {
  const R = G.battleReveal; if (!R || R.done) return 'No battle dice to roll';
  const st = R.steps[R.step]; if (!st) return 'No battle dice to roll';
  if (st.side !== side) return 'Not your roll yet';
  if (R.waitSettle && !R.released) return 'Watch the board';
  const who = side === 'att' ? G.players[R.attIdx] : (R.defIdx != null ? G.players[R.defIdx] : null);
  log(`🎲 ${who ? who.name : 'Wild monster'} rolled ${st.key[1] === 'b' ? '⚫' : '⚪'}${R.dice[st.key]}${auto ? ' (auto)' : ''}`);
  R.step++;
  _diceTimer(G.roomCode, 'step', null);
  if (R.step % 2 === 0) {   // a round is complete
    if (!R.released) { R.waitSettle = true; const seq = R.seq;
      _diceTimer(G.roomCode, 'wait', scheduleRoomAction(G.roomCode, () => { if (G.battleReveal && G.battleReveal.seq === seq) { _revealRelease(seq); } }, BATTLE_DICE_MS.reveal)); }
    else {   // v1.0.246: let the phones land the die and show its total before the board strikes
      R.landing = true; const seq = R.seq, step = R.step;
      _diceTimer(G.roomCode, 'wait', scheduleRoomAction(G.roomCode, () => { const Q = G && G.battleReveal;
        if (!Q || Q.seq !== seq || Q.step !== step || !Q.landing) return; Q.landing = false; _revealAdvance(); broadcast(); }, BATTLE_DICE_MS.land));
    }
  } else _revealArm();
  return null;
}
function _revealRelease(seq) {
  const R = G && G.battleReveal; if (!R || R.seq !== seq || R.released) return;
  R.released = true; R.waitSettle = false;
  _revealHeld.delete(G.roomCode); _diceTimer(G.roomCode, 'wait', null);
  _revealAdvance();
  broadcast();
}
function _revealAdvance() {
  const R = G.battleReveal; if (!R) return;
  R.shown = Math.min(R.rounds, Math.floor(R.step / 2));
  if (R.shown >= R.rounds) {
    if (!R.done) { R.done = true; _revealAckArm(); }   // v1.0.247: the result stays up until both players tap Got it
    return;
  }
  R.deadline = Date.now() + BATTLE_DICE_MS.step;
  _revealArm();
}
// v1.0.247: after the last round, hold the result (board + phones) until both fighters tap Got it (battle_ack).
// Bots, the wild monster and disconnected players count as done; a 60 s fallback keeps an idle player from stalling the game.
function _revealAckArm() {
  const R = G.battleReveal; if (!R) return;
  const gone = idx => { const q = idx == null ? null : G.players[idx]; return !q || q.isBot || q.eliminated || q.isConnected === false; };
  R.ack = { att: gone(R.attIdx), def: gone(R.defIdx) };
  R.noHuman = R.ack.att && R.ack.def;   // v1.0.257: bot vs bot / wild — nobody taps Got it, so hold the result long enough to watch
  const seq = R.seq;
  _diceTimer(G.roomCode, 'ack', scheduleRoomAction(G.roomCode, () => { const Q = G && G.battleReveal; if (Q && Q.seq === seq && !Q.acked) { Q.ack = { att: true, def: true }; _revealAckDone(); broadcast(); } }, BATTLE_DICE_MS.ack));
  _revealAckDone();
}
function _revealAckDone() {
  const R = G.battleReveal; if (!R || R.acked || !R.ack || !R.ack.att || !R.ack.def) return;
  R.acked = true; _diceTimer(G.roomCode, 'ack', null);
  const held = _revealTimers.get(G.roomCode) || []; _revealTimers.delete(G.roomCode);
  const beat = R.noHuman ? BATTLE_DICE_MS.botView : 900;   // v1.0.257: no human → 6 s so the last strike + outcome play on the board (playtest MH4M 2026-12-10)
  held.forEach(([c, fn, ms]) => scheduleRoomAction(c, fn, Math.max(Math.min(ms, 900), R.noHuman ? beat : 0)));   // the fight already played: move on after a short beat
}
function _revealAck(side) {
  const R = G.battleReveal; if (!R || !R.done || !R.ack || R.acked) return;
  R.ack[side] = true; _revealAckDone();
}

// arm the die that is up: absent rollers (bots, wild monster, disconnected) go after a beat, everyone else gets step ms
function _revealArm() {
  const R = G.battleReveal; if (!R || R.done || R.step >= R.steps.length) return;
  const seq = R.seq, step = R.step, code = G.roomCode, side = R.steps[step].side;
  const idx = side === 'att' ? R.attIdx : R.defIdx, q = idx == null ? null : G.players[idx];
  const absent = !q || q.isBot || q.eliminated || q.isConnected === false;
  R.deadline = Date.now() + (absent ? BATTLE_DICE_MS.bot + 500 : BATTLE_DICE_MS.step);
  _diceTimer(code, 'step', scheduleRoomAction(code, () => {
    const Q = G && G.battleReveal; if (!Q || Q.seq !== seq || Q.step !== step) return;
    if (!_revealTap(side, true)) broadcast();
  }, absent ? BATTLE_DICE_MS.bot + 500 : BATTLE_DICE_MS.step));
}
// what clients see of the reveal (never the dice still to come)
function _revealPub(R) {
  const revealed = {}, totals = {}; R.steps.slice(0, R.step).forEach((s, i) => { revealed[s.key] = R.dice[s.key];
    const c = R.calcs && R.calcs[Math.floor(i / 2)]; if (c) totals[s.key] = s.key[1] === 'b' ? c.atk : c.def; });   // v1.0.241: total attack / defense for that die's strike
  const t = R.step < R.steps.length && !(R.waitSettle && !R.released) && !R.landing ? R.steps[R.step] : null;
  return { seq: R.seq, attIdx: R.attIdx, defIdx: R.defIdx, step: R.step, total: R.steps.length, rounds: R.rounds, shown: R.shown,
           released: R.released, done: R.done, ack: R.ack || null, acked: !!R.acked, revealed, totals, keys: R.steps.map(s => s.key), sides: R.steps.map(s => s.side),
           turn: t ? { side: t.side, die: t.key[1], key: t.key, round: Math.floor(R.step / 2) + 1 } : null,
           msLeft: Math.max(0, R.deadline - Date.now()), autoMs: BATTLE_DICE_MS.step };
}
// the pre-fight dice view for the board preview (round 1 only), same shape as a staggered G.battleRoll
function _revealRoll(R) {
  const v = _revealPub(R), rv = v.revealed;
  return { seq: R.seq, attIdx: R.attIdx, defIdx: R.defIdx, att: null, def: null, mode: 'staggered', step: R.step,
           turn: v.turn ? { side: v.turn.side, die: v.turn.die } : null,
           parts: { att: { b: rv.ab != null ? rv.ab : null, w: rv.aw != null ? rv.aw : null }, def: { b: rv.db != null ? rv.db : null, w: rv.dw != null ? rv.dw : null } },
           msLeft: v.msLeft, autoMs: v.autoMs };
}

// v1.0.161: start the fight for roll `seq` (once: the board's "settled" and the fallback timer both call this)
function _battleDiceStart(seq) {
      const Q = G && G.battleRoll; if (!Q || Q.seq !== seq || !Q.att || !Q.def || Q.go || G.phase !== 'resolve:battle') return;
      Q.go = true;
      _diceTimer(G.roomCode, 'wait', null); _diceTimer(G.roomCode, 'auto', null); _diceTimer(G.roomCode, 'step', null);   // v1.0.162: nothing left to fire for this roll
      _battleDice = { ab: Q.att.b, aw: Q.att.w, db: Q.def.b, dw: Q.def.w };
      G.battleRoll = null;
      const sock = { lastError: null, send() {}, readyState: 3 };
      try { handlers._attack_resolve(typeof botSock === 'function' ? botSock() : sock, { playerIdx: Q.attIdx, roomCode: G.roomCode }, { iid: Q.iid }); }
      finally { _battleDice = null; }
      if (G.phase === 'resolve:battle') broadcast();   // the fight could not start (summon gone): the attacker picks again
}

// v1.0.211: a per-monster stack as players actually get it (v3 scales stacks by V3_STACK_SCALE)
function _stk(n) { return +((n || 0) * V3_STACK_SCALE).toFixed(2); }
