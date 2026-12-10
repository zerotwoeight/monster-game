// Summoner's Gambit server · 03-combat.js · Combat: tile effects, strikes, battle resolution, effect recorder, tile synergy, mono-element
// Loaded in order by server.js (v1.0.139, L2 split). All parts share one global scope, like <script> tags.
'use strict';

// ─── COMBAT ──────────────────────────────────────────────────────────────────

function tileEffectOnDefender(tile, defender) {
  if (!tile.element || !defender) return 1;
  const defTypes = [defender.type, ...(defender.type2 ? [defender.type2] : [])];
  // Bonus: tile element matches any of the defender's types
  if (defTypes.includes(tile.element)) return 1.15;
  // Debuff: only for single-element monsters where tile beats the one type
  if (!defender.type2 && TYPE_STRONG[tile.element] === defender.type) return 0.85;
  // Dual-element: mutual weakness coverage means no debuff
  return 1;
}

function _singleTypeMod(atkType, defType) {
  if (TYPE_STRONG[atkType] === defType) return 2;
  if (TYPE_WEAK[atkType]   === defType) return 0.5;
  return 1;
}

function typeMultiplier(attacker, defender, nullify = false) {
  if (nullify) return 1;
  // Dual-element attacker: take the best modifier from either element
  if (attacker.type2) {
    return Math.max(
      _singleTypeMod(attacker.type,  defender.type),
      _singleTypeMod(attacker.type2, defender.type)
    );
  }
  return _singleTypeMod(attacker.type, defender.type);
}

// v1.0.128: homeAtk = this strike is by the stationed defender (counter-strike / Stormtalon first strike).
// On its own element tile it hits with +15% ATK, on top of the +15% DEF it already gets there.
const HOME_ATK_BONUS = 1.15;
// v1.0.159: BATTLE DICE (host lobby toggle, on by default). Each player rolls a black die (the hit they deal) and a
// white die (the hit they take). First strike / Flurry = attacker black × defender white; counter-strike and
// Stormtalon's first strike = defender black × attacker white. Replaces the flat +0 to 3 roll. A 6 stacks with
// Battle Charm, Ambush and the rest. Tables tuned in /battle-tester.html; set while a battle resolves.
const DICE_BLACK = [0.5, 0.9, 1.0, 1.1, 1.2, 1.5];     // roll 1 Glancing … 6 Critical
const DICE_WHITE = [1.25, 1.1, 1.0, 0.9, 0.8, 0.6];    // roll 1 Exposed … 6 Braced (damage taken)
const BATTLE_DICE_MS = { auto: 12000, show: 1700, bot: 900, wait: 8000, step: 10000, reveal: 4500, land: 2400, ack: 60000, botView: 6000 };   // v1.0.257: botView = result hold when no human is in the fight   // v1.0.247: ack = longest wait for both Got it taps   // v1.0.246: land = beat after a round's last die before the board strikes (phone tumble 1.15 s + total)   // v1.0.239: reveal = longest wait for the board to land round 1's dice   // v1.0.238: step = staggered tap window per die   // tap window · pause to show the dice before the fight (no board) · bot / absent players roll after · v1.0.161: longest wait for the board's "dice settled"
let _strikeRec = null, _lastCalc = null;   // v1.0.240: _lastCalc = the last v3 strike's {atk, def, dmg} formula amounts   // v1.0.239: [{by:'att'|'def', dmg, attHp, defHp, flurry?}] — each strike of the battle being resolved (staggered reveal)
let _battleDice = null;   // { ab, aw, db, dw } for the battle being resolved, else null (flat roll)
function doStrike(attacker, defender, tile, nullify = false, bonusRun = false, monoBuff = false, homeAtk = false) {
  // v1.0.129: homeAtk = the defender is striking, so the one being hit is the visiting attacker —
  // the tile is not its home, so the tile's DEF bonus / penalty never applies to it.
  const tileEffect = homeAtk ? 1 : tileEffectOnDefender(tile, defender);
  if (isV3()) return _doStrikeV3(attacker, defender, tile, nullify, bonusRun, monoBuff, homeAtk, tileEffect);   // v1.0.178
  const defStat = Math.round(defender.def * tileEffect);
  let atkStat = attacker.atk;
  if (homeAtk && tileEffectOnDefender(tile, attacker) > 1) {
    atkStat = Math.round(attacker.atk * HOME_ATK_BONUS);
    fxM(attacker, 'Home Ground', `${attacker.name} fights on its own element: +15% ATK`, '+15% ATK', 'good');
  }
  const baseDmg = Math.max(1, atkStat - defStat);
  const typeMod = typeMultiplier(attacker, defender, nullify);
  const roll    = _battleDice ? 0 : rand(0, 3);
  let dmg = Math.round(baseDmg * typeMod) + roll;
  if (_battleDice) {   // v1.0.159: homeAtk = the defender is striking
    const b = homeAtk ? _battleDice.db : _battleDice.ab, w = homeAtk ? _battleDice.aw : _battleDice.dw;
    const d0 = dmg; dmg = Math.round(dmg * DICE_BLACK[b - 1] * DICE_WHITE[w - 1]);
    log(`🎲 ${attacker.name}: ⚫${b} ×${DICE_BLACK[b - 1]} · ⚪${w} ×${DICE_WHITE[w - 1]} → ${d0} becomes ${dmg}`);
  }
  if (attacker.charm) {
    dmg = Math.round(dmg * 1.25);
    attacker.charm = false;
    log(`⚡ Battle Charm activated on ${attacker.name}! +25% damage`);
    fxM(attacker, 'Battle Charm', `${attacker.name} strikes with +25% damage`, '+25%', 'good');
  }
  if (attacker._ambush) { dmg = Math.round(dmg * 1.40); attacker._ambush = false; log(`🃏 Ambush! +40% damage`); fxM(attacker, 'Ambush (Wild Card)', 'Strike deals +40% damage', '+40%', 'good'); }
  if (bonusRun) {
    dmg = Math.round(dmg * 1.20);
    log(`🔥 Tile Synergy! ${attacker.name} strikes for +20% damage`);
    fxM(attacker, 'Tile Synergy', '3-tile element run: +20% damage', '+20%', 'good');
  }
  if (attacker._kindled && !attacker._kindledUsed) {   // v1.0.119: Kindled Blade — next strike +20%
    dmg = Math.round(dmg * 1.20); attacker._kindledUsed = true;
    fxM(attacker, 'Kindled Blade (Omen)', 'Strike deals +20% damage', '+20%', 'good');
  }
  if (attacker._shackled) {   // v1.0.119: Shackled Will — counter-strike at half damage
    dmg = Math.round(dmg * 0.5);
    fxM(attacker, 'Shackled Will (Omen)', 'Counter-strike deals half damage', '½ dmg', 'bad');
  }
  if (attacker._fortuneCounter) {   // v1.0.117: Radiance / Exaltation counter-strike bonus
    const fc = attacker._fortuneCounter;
    dmg = Math.round(dmg * (1 + fc.pct));
    fxM(attacker, `${fc.name} counter`, `Counter-strike +${Math.round(fc.pct * 100)}%`, `+${Math.round(fc.pct * 100)}%`, 'good');
  }
  if (monoBuff) {
    dmg = Math.round(dmg * 1.20);
    log(`⭐ Mono-Element Mastery! ${attacker.name} strikes for +20% damage`);
    fxM(attacker, 'Mono-Element Mastery', 'All one element: +20% damage', '+20%', 'good');
  }
  return Math.max(1, dmg);
}

// v1.0.178: BATTLE V3 strike. power = ATK × black die (× type), guard = DEF × white die (× tile), dmg = 50 × power ÷ guard.
// One-shot when power ≥ HP÷50 × guard. Dice are always rolled in v3 (no flat roll). 0 ATK (Support) deals 0.
function _doStrikeV3(attacker, defender, tile, nullify, bonusRun, monoBuff, homeAtk, tileEffect) {
  let atkStat = attacker.atk;
  if (homeAtk && tileEffectOnDefender(tile, attacker) > 1) {
    atkStat = attacker.atk * HOME_ATK_BONUS;
    fxM(attacker, 'Home Ground', `${attacker.name} fights on its own element: +15% ATK`, '+15% ATK', 'good');
  }
  if (atkStat <= 0) { log(`🎲 ${attacker.name} has no ATK — no damage`); return 0; }
  const typeMod = typeMultiplier(attacker, defender, nullify);
  const atk0 = atkStat; atkStat = v3TypeAtk(atkStat, typeMod);   // v1.0.179: ±2 ATK instead of ×2 / ×0.5
  if (atkStat !== atk0) fxM(attacker, typeMod > 1 ? 'Strong' : 'Weak', `${attacker.name} ${typeMod > 1 ? '+' : '−'}${V3_TYPE_ATK} ATK from the element matchup`, `${typeMod > 1 ? '+' : '−'}${V3_TYPE_ATK} ATK`, typeMod > 1 ? 'good' : 'bad');
  const D = _battleDice || { ab: rand(1, 6), aw: rand(1, 6), db: rand(1, 6), dw: rand(1, 6) };
  const b = homeAtk ? D.db : D.ab, w = homeAtk ? D.aw : D.dw;
  const power = atkStat * b;
  const guard = Math.max(1, defender.def * tileEffect) * w;
  let dmg = Math.round(50 * power / guard);
  log(`🎲 ${attacker.name}: power ${+power.toFixed(2)} (ATK ${+atkStat.toFixed(2)}${atkStat !== atk0 ? ` (${typeMod > 1 ? '+' : '−'}${V3_TYPE_ATK} type)` : ''} × ⚫${b}) ÷ guard ${+guard.toFixed(2)} (DEF ${+defender.def.toFixed(2)}${tileEffect !== 1 ? ` × ${tileEffect}` : ''} × ⚪${w}) → ${dmg}`);
  if (attacker.charm) { dmg = Math.round(dmg * 1.25); attacker.charm = false; log(`⚡ Battle Charm activated on ${attacker.name}! +25% damage`); fxM(attacker, 'Battle Charm', `${attacker.name} strikes with +25% damage`, '+25%', 'good'); }
  if (attacker._ambush) { dmg = Math.round(dmg * 1.40); attacker._ambush = false; log(`🃏 Ambush! +40% damage`); fxM(attacker, 'Ambush (Wild Card)', 'Strike deals +40% damage', '+40%', 'good'); }
  if (bonusRun) { dmg = Math.round(dmg * 1.20); log(`🔥 Tile Synergy! ${attacker.name} strikes for +20% damage`); fxM(attacker, 'Tile Synergy', '3-tile element run: +20% damage', '+20%', 'good'); }
  if (attacker._kindled && !attacker._kindledUsed) { dmg = Math.round(dmg * 1.20); attacker._kindledUsed = true; fxM(attacker, 'Kindled Blade (Omen)', 'Strike deals +20% damage', '+20%', 'good'); }
  if (attacker._shackled) { dmg = Math.round(dmg * 0.5); fxM(attacker, 'Shackled Will (Omen)', 'Counter-strike deals half damage', '½ dmg', 'bad'); }
  if (attacker._fortuneCounter) { const fc = attacker._fortuneCounter; dmg = Math.round(dmg * (1 + fc.pct)); fxM(attacker, `${fc.name} counter`, `Counter-strike +${Math.round(fc.pct * 100)}%`, `+${Math.round(fc.pct * 100)}%`, 'good'); }
  if (monoBuff) { dmg = Math.round(dmg * 1.20); log(`⭐ Mono-Element Mastery! ${attacker.name} strikes for +20% damage`); fxM(attacker, 'Mono-Element Mastery', 'All one element: +20% damage', '+20%', 'good'); }
  // v1.0.240: the formula the phones show — 50 × ATK amount ÷ DEF amount = damage, with every damage buff folded into the ATK amount
  { const fin = Math.max(1, dmg), g = Math.round(guard * 10) / 10 || 1;
    const pw = Math.round(power * 100) / 100;   // no buff changed the hit → the real ATK amount; else the buffs are folded in
    let a = Math.max(1, Math.round(50 * pw / g)) === fin ? pw : Math.round(fin * g / 50 * 10) / 10;
    if (Math.max(1, Math.round(50 * a / g)) !== fin) a = Math.round(fin * g / 50 * 100) / 100;
    _lastCalc = { atk: a, def: g, dmg: fin }; }
  return Math.max(1, dmg);
}

// Returns { attackerHp, defenderHp, atkDmg, defDmg, outcome }
// outcome: 'attacker_wins' | 'defender_wins' | 'mutual' | 'stalemate'
// ─── v1.0.94: battle effect recorder + tile flash events ─────────────────────
// During an attack, every ability/wild-card effect is recorded here and attached to
// G.lastBattle.effects so the board (callouts) and phones (result list) can show them.
// Entry: { side:'att'|'def', name, text, value, tone:'good'|'bad' } — side = whose monster it happened to/for.
let _fx = null, _fxAttM = null, _fxDefM = null;
let _rattleBy = null;   // v1.0.132: who played the Rattle that's going off in this battle
function fx(side, name, text, value, tone) {
  if (_fx) _fx.push({ side, name, text, value: value == null ? '' : String(value), tone: tone || 'good', strike: _strikeRec ? _strikeRec.length : null });   // v1.0.252: strike = which strike it belongs to (0 = before / during the first; = strikes.length → after the fight)
}
// Record against whichever battle monster `m` is (works inside doStrike/resolveBattle)
function fxM(m, name, text, value, tone) {
  if (!_fx) return;
  fx(m === _fxAttM ? 'att' : 'def', name, text, value, tone);
}
// Ability-driven tile element change → flash event for the board (battle or claim)
function _convertTile(tile, newEl, label) {
  const from = tile.element;
  tile.element = newEl;
  if (from === newEl) return from;
  G.tileFlashSeq = (G.tileFlashSeq || 0) + 1;
  G.tileFlashes = [...(G.tileFlashes || []).slice(-7), { id: G.tileFlashSeq, pos: tile.pos, from, to: newEl, label }];
  return from;
}

// v1.0.151: Parry / Aegis — the first battle strike against a shielded summon is halved / blocked. Used up either way.
function _shieldHit(m, dmg) {
  if (!m || !m.shield || dmg <= 0) return dmg;
  const kind = m.shield; m.shield = null;
  if (kind === 'aegis') {
    log(`🛡 Aegis! ${m.name} blocks the strike (${dmg} → 0)`);
    fxM(m, 'Aegis (Wild Card)', `Blocked a ${dmg}-damage strike`, '0 dmg', 'good');
    return 0;
  }
  const half = Math.floor(dmg / 2);
  log(`🛡 Parry! ${m.name} halves the strike (${dmg} → ${half})`);
  fxM(m, 'Parry (Wild Card)', `Halved a ${dmg}-damage strike`, '½ dmg', 'good');
  return half;
}
// v1.0.151: Disarm — this summon's next counter-strike (or Stormtalon's first strike) deals 0. Used up.
function _disarmHit(m, dmg) {
  if (!m || !m.disarmed) return dmg;
  m.disarmed = false;
  log(`🗡 Disarm! ${m.name}'s counter-strike deals 0`);
  fxM(m, 'Disarm (Wild Card)', `${m.name} was disarmed: its strike dealt 0`, '0 dmg', 'bad');
  return 0;
}
function resolveBattle(attackerM, defenderM, tile, rattled = false) {
  const _calcBy = new Map();   // v1.0.240: striker → its latest strike's formula amounts
  const _calcStrike = (a, ...rest) => { _lastCalc = null; const d = doStrike(a, ...rest); _calcBy.set(a, _lastCalc); return d; };
  const _calcOf = m => _calcBy.get(m) || null;
  const nullify = false; // Arcane Arbiter now has Chaos Flux instead of Nullify

  // ── PRE-STRIKE ABILITIES ────────────────────────────────────────────────────

  // Solar Knight — Radiant Strike: on claim, tile converts to Light element (handled in claim/battle outcome, not here)

  // Radiant Lancer — Piercing Light: ignore 30% of defender DEF on every attack
  // Applied by temporarily reducing defenderM.def before doStrike
  let piercingLightActive = false;
  let pierceRestore = 0;
  if (attackerM.id === 'radiant_lancer') {
    piercingLightActive = true;
    pierceRestore = defenderM.def;
    defenderM.def = Math.max(0, isV3() ? +(defenderM.def * 0.85).toFixed(2) : defenderM.def - Math.round(defenderM.def * 0.3));
    log(`🔱 Piercing Light: ${defenderM.name} DEF reduced by ${BV(30, 15)}% for this strike (${pierceRestore} → ${defenderM.def})`);
    fxM(attackerM, 'Piercing Light', `Ignored ${BV(30, 15)}% of ${defenderM.name}\'s DEF`, `−${BV(30, 15)}% DEF`, 'good');
  }

  // Void Sentinel — Last Darkness: reactive ATK boost when HP drops below 30% (checked post-damage)
  // No pre-strike block needed here; handled after damage is applied below

  // Rune Priestess — Runic Amplification: gen doubled on Arcane tile (handled in collectPassiveIncome)
  // Rune Priestess no longer has Runic Barrier one-shot survive

  // Dusk Blade — Hemorrhage: on win, reduces defPlayer mana income next turn by 4✦ (handled in _applyBattleOutcome)
  // No pre-strike ATK boost for Dusk Blade

  // Stormtalon — Lightning Strike: ALWAYS attacks first (even when defending).
  // If defenderM IS Stormtalon, it pre-emptively strikes the attacker BEFORE the attacker strikes.
  // If that pre-emptive strike kills the attacker, attacker cannot attack at all.
  let stormtalonPreemptiveKilled = false;
  let stormtalonPreemptiveDmg = 0;
  if (defenderM.id === 'stormtalon') {
    stormtalonPreemptiveDmg = _calcStrike(defenderM, attackerM, tile, nullify, false, false, true);   // v1.0.128 home ATK
    // v1.0.211: the first strike REPLACES Stormtalon's counter-strike (it used to get both), so Fortify cuts it.
    if (attackerM._fortify) { stormtalonPreemptiveDmg = Math.round(stormtalonPreemptiveDmg * 0.60); attackerM._fortify = false; log(`🃏 Fortify! damage reduced 40%`); fxM(attackerM, 'Fortify (Wild Card)', 'Counter damage reduced 40%', '−40%', 'good'); }
    stormtalonPreemptiveDmg = _shieldHit(attackerM, _disarmHit(defenderM, stormtalonPreemptiveDmg));   // v1.0.151
    attackerM.hp -= stormtalonPreemptiveDmg;
    log(`⚡ Lightning Strike (pre-emptive): Stormtalon strikes first! Deals ${stormtalonPreemptiveDmg} to ${attackerM.name} (now ${attackerM.hp}/${attackerM.maxHp} HP)`);
    fxM(defenderM, 'Lightning Strike', `Struck first for ${stormtalonPreemptiveDmg} damage`, `${stormtalonPreemptiveDmg} dmg`, 'good');
    if (_strikeRec) _strikeRec.push({ calc: _calcOf(defenderM), by: 'def', dmg: stormtalonPreemptiveDmg, attHp: Math.max(0, attackerM.hp), defHp: Math.max(0, defenderM.hp) });   // v1.0.239
    if (attackerM.hp <= 0) {
      stormtalonPreemptiveKilled = true;
      log(`⚡ Lightning Strike: Stormtalon's pre-emptive strike KILLED ${attackerM.name} — attacker cannot retaliate!`);
      fxM(defenderM, 'Lightning Strike', `Killed ${attackerM.name} before it could strike`, 'KO', 'good');
    }
  }

  // Shadow Paladin — Dark Pact: +1 ATK per friendly Dark summon stationed (handled in getEffectiveStats)
  // No pre-strike ATK boost for Shadow Paladin here

  // Arch Mage — Mana Infusion: +2✦/turn while stationed (handled in collectPassiveIncome, not pre-strike)

  // Skip attacker's strike if Stormtalon (defender) pre-emptively killed the attacker
  let atkDmg = 0;
  if (!stormtalonPreemptiveKilled) {
    atkDmg = _calcStrike(attackerM, defenderM, tile, nullify);
  } else {
    // attacker already dead from Stormtalon pre-emptive — no strike
    atkDmg = 0;
  }

  // Restore Piercing Light DEF reduction after attacker's strike
  if (piercingLightActive) defenderM.def = pierceRestore;

  let actualAtkDmg = _shieldHit(defenderM, atkDmg);   // v1.0.151: Parry / Aegis
  defenderM.hp -= actualAtkDmg;

  // Death Knight — Death Sentence: 20% chance (v1.0.152, was 10%) to instantly kill defender on any damage dealt
  if (attackerM.id === 'death_knight' && actualAtkDmg > 0 && defenderM.hp > 0) {
    if (Math.random() < DEATH_SENTENCE_CHANCE) {
      defenderM.hp = 0;
      log(`💀 Death Sentence: Death Knight instant kill triggers! ${defenderM.name} slain!`);
      fxM(attackerM, 'Death Sentence', `Instantly slew ${defenderM.name}`, 'KO', 'good');
    }
  }

  // Void Sentinel — Last Darkness: when HP drops below 30% of maxHp, ATK becomes 36 (reactive)
  if (defenderM.id === 'void_sentinel' && defenderM.maxHp > 0) {
    const threshold30 = Math.floor(defenderM.maxHp * 0.30);
    if (defenderM.hp <= threshold30 && defenderM.hp > 0) {
      defenderM.atk = BV(36, 9);
      log(`🌑 Last Darkness: Void Sentinel HP critical — ATK surges to ${BV(36, 9)}!`);
      fxM(defenderM, 'Last Darkness', `HP critical — ATK surged to ${BV(36, 9)}`, `ATK ${BV(36, 9)}`, 'good');
    }
  }

  // High Paladin — Lay on Hands: once per game, self-heal 15 HP when HP drops below 30%
  if (defenderM.id === 'high_paladin' && defenderM.abilityData && !defenderM.abilityData.layOnHandsUsed && defenderM.maxHp > 0) {
    const threshold30 = Math.floor(defenderM.maxHp * 0.30);
    if (defenderM.hp <= threshold30 && defenderM.hp > 0) {
      const healed = Math.min(BV(15, 30), defenderM.maxHp - defenderM.hp);
      defenderM.hp = Math.min(defenderM.maxHp, defenderM.hp + BV(15, 30));
      defenderM.abilityData.layOnHandsUsed = true;
      log(`✝️ Lay on Hands: High Paladin heals ${healed} HP (triggered below 30% HP, now ${defenderM.hp}/${defenderM.maxHp})`);
      fxM(defenderM, 'Lay on Hands', `Healed ${healed} HP below 30%`, `+${healed} HP`, 'good');
    }
  }
  // High Paladin as attacker — Lay on Hands reactive
  if (attackerM.id === 'high_paladin' && attackerM.abilityData && !attackerM.abilityData.layOnHandsUsed && attackerM.maxHp > 0) {
    const threshold30 = Math.floor(attackerM.maxHp * 0.30);
    if (attackerM.hp <= threshold30 && attackerM.hp > 0) {
      const healed = Math.min(BV(15, 30), attackerM.maxHp - attackerM.hp);
      attackerM.hp = Math.min(attackerM.maxHp, attackerM.hp + BV(15, 30));
      attackerM.abilityData.layOnHandsUsed = true;
      log(`✝️ Lay on Hands: High Paladin heals ${healed} HP (triggered below 30% HP, now ${attackerM.hp}/${attackerM.maxHp})`);
      fxM(attackerM, 'Lay on Hands', `Healed ${healed} HP below 30%`, `+${healed} HP`, 'good');
    }
  }

  // Last Rite check for defender
  if (defenderM.hp <= 0 && defenderM.id === 'demon_lord' && !defenderM.lastRiteUsed) {
    defenderM.hp = BV(15, 30);
    defenderM.lastRiteUsed = true;
    log(`💀 Last Rite triggers! Demon Lord survives at ${BV(15, 30)} HP!`);
    fxM(defenderM, 'Last Rite', `Survived a lethal blow at ${BV(15, 30)} HP`, `${BV(15, 30)} HP`, 'good');
  }

  let defDmg = 0;
  // Stormtalon — Lightning Strike: if defender killed on initial strike, no counter
  const stormtalonKilledDefender = (attackerM.id === 'stormtalon' && defenderM.hp <= 0);
  if (stormtalonKilledDefender) {
    log(`⚡ Lightning Strike: Stormtalon killed ${defenderM.name} — no counter-strike!`);
    fxM(attackerM, 'Lightning Strike', `Killed ${defenderM.name} — no counter-strike`, 'KO', 'good');
  }
  // Nightshard — Soul Siphon: on kill, steal 4✦ from defeated monster's owner (handled in _applyBattleOutcome)
  // No counter skip for Nightshard anymore

  let _countered = false, _flurried = null;   // v1.0.239
  if (_strikeRec && !stormtalonPreemptiveKilled) _strikeRec.push({ calc: _calcOf(attackerM), by: 'att', dmg: actualAtkDmg, attHp: Math.max(0, attackerM.hp), defHp: Math.max(0, defenderM.hp) });   // v1.0.239: first strike (+ its reactive checks)
  if (isV3() && defenderM.hp > 0 && defenderM.atk <= 0) log(`${defenderM.name} has no ATK — no counter-strike`);   // v1.0.178: Support
  if (defenderM.hp > 0 && !stormtalonKilledDefender && !stormtalonPreemptiveKilled && !(isV3() && defenderM.atk <= 0)) {
    const defBonus = bonusTileSet().has(tile.pos);
    const defMonoBuff = monoElementPlayerSet().has(tile.ownerId);

    // v1.0.211: a defending Stormtalon already struck first — that strike replaces its counter-strike
    if (defenderM.id === 'stormtalon') log(`⚡ Lightning Strike: Stormtalon already struck first — no counter-strike`);
    if (defenderM.id !== 'stormtalon') {
    _countered = true;   // v1.0.239
    // Radiant Lancer defending — Piercing Light on counter-strike too (30% of attacker DEF)
    let counterPierceRestore = 0;
    if (defenderM.id === 'radiant_lancer') {
      counterPierceRestore = attackerM.def;
      attackerM.def = Math.max(0, isV3() ? +(attackerM.def * 0.85).toFixed(2) : attackerM.def - Math.round(attackerM.def * 0.3));
      log(`🔱 Piercing Light: ${attackerM.name} DEF reduced by ${BV(30, 15)}% for counter-strike (${counterPierceRestore} → ${attackerM.def})`);
      fxM(defenderM, 'Piercing Light', `Ignored ${BV(30, 15)}% of ${attackerM.name}\'s DEF`, `−${BV(30, 15)}% DEF`, 'good');
    }

    if (rattled) {
      const savedAtk = defenderM.atk;
      defenderM.atk = isV3() ? defenderM.atk * 0.5 : Math.floor(defenderM.atk * 0.5);
      defDmg = _calcStrike(defenderM, attackerM, tile, nullify, defBonus, defMonoBuff, true);   // v1.0.128 home ATK
      defenderM.atk = savedAtk;
      log(`🃏 Rattle! ${defenderM.name} fights at half ATK`);
      fxM(defenderM, 'Rattle (Wild Card)', `${defenderM.name} countered at half ATK${_rattleBy ? ` — courtesy of ${_rattleBy}` : ''}`, '½ ATK', 'bad');
    } else {
      defDmg = _calcStrike(defenderM, attackerM, tile, nullify, defBonus, defMonoBuff, true);   // v1.0.128 home ATK
    }

    // Restore counter Piercing Light
    if (defenderM.id === 'radiant_lancer') attackerM.def = counterPierceRestore;

    // High Paladin defending — no more Divine Retribution; Lay on Hands is reactive above

    // Fortify: reduce damage dealt to the attacker
    if (attackerM._fortify) { defDmg = Math.round(defDmg * 0.60); attackerM._fortify = false; log(`🃏 Fortify! damage reduced 40%`); fxM(attackerM, 'Fortify (Wild Card)', 'Counter damage reduced 40%', '−40%', 'good'); }
    defDmg = _shieldHit(attackerM, _disarmHit(defenderM, defDmg));   // v1.0.151: Disarm on the defender, Parry / Aegis on the attacker
    attackerM.hp -= defDmg;
    }   // v1.0.211: end of the counter-strike (skipped for a defending Stormtalon)

    // Death Knight — Death Sentence on counter-strike: 10% chance to instantly kill attacker
    if (defenderM.id === 'death_knight' && defDmg > 0 && attackerM.hp > 0) {
      if (Math.random() < DEATH_SENTENCE_CHANCE) {
        attackerM.hp = 0;
        log(`💀 Death Sentence: Death Knight counter instant kill triggers! ${attackerM.name} slain!`);
        fxM(defenderM, 'Death Sentence', `Instantly slew ${attackerM.name}`, 'KO', 'good');
      }
    }

    // Void Sentinel — Last Darkness: check post-counter too (if attacker is void_sentinel)
    if (attackerM.id === 'void_sentinel' && attackerM.maxHp > 0) {
      const threshold30 = Math.floor(attackerM.maxHp * 0.30);
      if (attackerM.hp <= threshold30 && attackerM.hp > 0) {
        attackerM.atk = BV(36, 9);
        log(`🌑 Last Darkness: Void Sentinel HP critical — ATK surges to ${BV(36, 9)}!`);
        fxM(attackerM, 'Last Darkness', `HP critical — ATK surged to ${BV(36, 9)}`, `ATK ${BV(36, 9)}`, 'good');
      }
    }

    // High Paladin — Lay on Hands: also check post-counter for attacker
    if (attackerM.id === 'high_paladin' && attackerM.abilityData && !attackerM.abilityData.layOnHandsUsed && attackerM.maxHp > 0) {
      const threshold30 = Math.floor(attackerM.maxHp * 0.30);
      if (attackerM.hp <= threshold30 && attackerM.hp > 0) {
        const healed = Math.min(BV(15, 30), attackerM.maxHp - attackerM.hp);
        attackerM.hp = Math.min(attackerM.maxHp, attackerM.hp + BV(15, 30));
        attackerM.abilityData.layOnHandsUsed = true;
        log(`✝️ Lay on Hands: High Paladin heals ${healed} HP after counter (now ${attackerM.hp}/${attackerM.maxHp})`);
        fxM(attackerM, 'Lay on Hands', `Healed ${healed} HP below 30%`, `+${healed} HP`, 'good');
      }
    }

    if (attackerM.hp <= 0 && attackerM.id === 'demon_lord' && !attackerM.lastRiteUsed) {
      attackerM.hp = BV(15, 30);
      attackerM.lastRiteUsed = true;
      log(`💀 Last Rite triggers! Demon Lord survives at ${BV(15, 30)} HP!`);
      fxM(attackerM, 'Last Rite', `Survived a lethal blow at ${BV(15, 30)} HP`, `${BV(15, 30)} HP`, 'good');
    }

    if (_strikeRec && _countered) _strikeRec.push({ calc: _calcOf(defenderM), by: 'def', dmg: defDmg, attHp: Math.max(0, attackerM.hp), defHp: Math.max(0, defenderM.hp) });   // v1.0.239: counter-strike (+ its reactive checks)
    // v1.0.151: Flurry — the attacker strikes again after the counter, if both are still standing
    if (attackerM._flurry && attackerM.hp > 0 && defenderM.hp > 0) {
      if (attackerM._flurryAmbush) attackerM._ambush = true;   // Ambush boosts both strikes
      const _fd = _battleDice && _battleDice.fb ? { ab: _battleDice.ab, dw: _battleDice.dw } : null;   // v1.0.239: staggered Flurry has its own dice (fb / fw)
      if (_fd) { _battleDice.ab = _battleDice.fb; _battleDice.dw = _battleDice.fw; }
      let extra;
      try { extra = _calcStrike(attackerM, defenderM, tile, nullify); } finally { if (_fd) { _battleDice.ab = _fd.ab; _battleDice.dw = _fd.dw; } }
      extra = _shieldHit(defenderM, extra);
      defenderM.hp -= extra;
      actualAtkDmg += extra;
      log(`⚔️ Flurry! ${attackerM.name} strikes again for ${extra}`);
      _flurried = { dmg: extra };   // v1.0.239
      fxM(attackerM, 'Flurry (Wild Card)', `Struck a second time for ${extra} damage`, `+${extra} dmg`, 'good');
      if (attackerM.id === 'death_knight' && extra > 0 && defenderM.hp > 0 && Math.random() < DEATH_SENTENCE_CHANCE) {
        defenderM.hp = 0;
        log(`💀 Death Sentence: Death Knight instant kill triggers! ${defenderM.name} slain!`);
        fxM(attackerM, 'Death Sentence', `Instantly slew ${defenderM.name}`, 'KO', 'good');
      }
      if (defenderM.id === 'void_sentinel' && defenderM.hp > 0 && defenderM.hp <= Math.floor(defenderM.maxHp * 0.30) && defenderM.atk !== BV(36, 9)) {
        defenderM.atk = BV(36, 9);
        fxM(defenderM, 'Last Darkness', `HP critical — ATK surged to ${BV(36, 9)}`, `ATK ${BV(36, 9)}`, 'good');
      }
      if (defenderM.id === 'high_paladin' && defenderM.abilityData && !defenderM.abilityData.layOnHandsUsed && defenderM.hp > 0 && defenderM.hp <= Math.floor(defenderM.maxHp * 0.30)) {
        const healed = Math.min(BV(15, 30), defenderM.maxHp - defenderM.hp);
        defenderM.hp = Math.min(defenderM.maxHp, defenderM.hp + BV(15, 30));
        defenderM.abilityData.layOnHandsUsed = true;
        fxM(defenderM, 'Lay on Hands', `Healed ${healed} HP below 30%`, `+${healed} HP`, 'good');
      }
      if (defenderM.hp <= 0 && defenderM.id === 'demon_lord' && !defenderM.lastRiteUsed) {
        defenderM.hp = BV(15, 30);
        defenderM.lastRiteUsed = true;
        log(`💀 Last Rite triggers! Demon Lord survives at ${BV(15, 30)} HP!`);
        fxM(defenderM, 'Last Rite', `Survived a lethal blow at ${BV(15, 30)} HP`, `${BV(15, 30)} HP`, 'good');
      }
    }
  }

  if (_strikeRec && _flurried) _strikeRec.push({ calc: _calcOf(attackerM), by: 'att', dmg: _flurried.dmg, attHp: Math.max(0, attackerM.hp), defHp: Math.max(0, defenderM.hp), flurry: true });   // v1.0.239: Flurry (+ its reactive checks)

  // Ancient Oak — Overgrowth: when Ancient Oak is attacked (as defender), reset stationedTurns
  if (defenderM.id === 'ancient_oak' && defenderM.abilityData) {
    defenderM.abilityData.stationedTurns = 0;
    log(`🌳 Overgrowth: Ancient Oak was attacked — stationedTurns reset to 0`);
    fxM(defenderM, 'Overgrowth', 'Growth timer reset by the attack', 'reset', 'bad');
  }

  let outcome;
  if (attackerM.hp <= 0 && defenderM.hp <= 0) outcome = 'mutual';
  else if (attackerM.hp <= 0) outcome = 'defender_wins';
  else if (defenderM.hp <= 0) outcome = 'attacker_wins';
  else outcome = 'stalemate';

  // When Stormtalon pre-emptively killed the attacker, defDmg (counter) is 0 but
  // stormtalonPreemptiveDmg is the real damage Stormtalon dealt — include it so G.lastBattle shows correct UI.
  const finalDefDmg = defDmg + stormtalonPreemptiveDmg;   // v1.0.211: always (it is Stormtalon's only strike back)
  return { atkDmg: actualAtkDmg, defDmg: finalDefDmg, outcome };
}

// ─── CONSECUTIVE TILE BONUS ───────────────────────────────────────────────────
// Returns all qualifying runs of 3 consecutive same-element tiles (circular board)
// owned by the same player, each having a stationed monster whose type matches the element.
function getBonusRuns() {
  if (!G || !G.board) return [];
  const n = G.board.length;
  const runs = [];
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    const t0 = G.board[i];
    const t1 = G.board[(i + 1) % n];
    const t2 = G.board[(i + 2) % n];
    if (t0.kind !== 'element' || t1.kind !== 'element' || t2.kind !== 'element') continue;
    if (t0.ownerId == null) continue;
    if (t0.ownerId !== t1.ownerId || t0.ownerId !== t2.ownerId) continue;
    if (t0.element !== t1.element || t0.element !== t2.element) continue;
    if (!t0.summonInstance || t0.summonInstance.type !== t0.element) continue;
    if (!t1.summonInstance || t1.summonInstance.type !== t1.element) continue;
    if (!t2.summonInstance || t2.summonInstance.type !== t2.element) continue;
    const key = [i, (i + 1) % n, (i + 2) % n].sort((a, b) => a - b).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    runs.push({ playerIdx: t0.ownerId, element: t0.element, tiles: [i, (i + 1) % n, (i + 2) % n] });
  }
  return runs;
}

// Set of tile positions currently inside any bonus run
function bonusTileSet() {
  const s = new Set();
  for (const r of getBonusRuns()) r.tiles.forEach(t => s.add(t));
  return s;
}

// ─── MONO-ELEMENT MASTERY ─────────────────────────────────────────────────────
// A player qualifies if ALL summons share exactly one element:
//   • every monster in their hand (dual-type rares disqualify)
//   • every monster stationed on the board by them (dual-type rares disqualify)
// Must own at least 1 elemental tile (strategic gate) AND have at least 1 monster.
// Tile elements are NOT checked — only summons in hand + stationed matter.
function getMonoElementBonus() {
  if (!G || !G.board || !G.players) return [];
  const result = [];
  for (const p of G.players) {
    // Gather element tags from summons only; null = dual-type (instant disqualify)
    // Support cards (rarity:'support') are neutral — skip them entirely
    const tags = [];
    for (const m of p.hand) {
      if (m.rarity === 'support') continue;
      tags.push(m.type2 ? null : m.type);
    }
    for (const t of G.board) {
      if (t.ownerId !== p.idx || !t.summonInstance) continue;
      const mi = t.summonInstance;
      if (mi.rarity === 'support') continue;
      tags.push(mi.type2 ? null : mi.type);
    }
    const ownedElemTiles = G.board.filter(t => t.ownerId === p.idx && t.kind === 'element');
    // Must have at least 1 monster AND own at least 1 elemental tile
    if (tags.length === 0 || ownedElemTiles.length === 0) continue;
    // Dual-type disqualifies
    if (tags.includes(null)) continue;
    // All summons must share exactly one element
    const unique = new Set(tags);
    if (unique.size !== 1) continue;
    const monoEl = [...unique][0];
    // Tile gate: must own at least 1 element tile whose element matches the mono element
    // (attackers can target that tile to break mastery)
    if (!ownedElemTiles.some(t => t.element === monoEl)) continue;
    result.push({ playerIdx: p.idx, element: monoEl });
  }
  return result;
}

// Set of playerIdx values currently holding Mono-Element Mastery
function monoElementPlayerSet() {
  const s = new Set();
  for (const r of getMonoElementBonus()) s.add(r.playerIdx);
  return s;
}

