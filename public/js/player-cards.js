// Card detail matchup hint (Battle v3). v0.5.88: type badges read Strong / Weak.
const _typeHint = s => s ? '(+3 ATK)' : '(−3 ATK)';
// player-cards.js: split from the inline page script (L2). Loaded in order by player.html; all files share one global scope.
// v0.5.65: renderCard() + WC_DISARM_SVG moved to the shared /js/card.js (board uses it too).

// ─── SIGIL ─────────────────────────────────────────────────────────────────
function sigilShape(idx, cx, cy, r, color) {
  const sw = `stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" fill="none"`;
  switch(idx % 6) {
    case 0: return `<circle ${sw} cx="${cx}" cy="${cy}" r="${r}"/>`;
    case 1: return `<polygon ${sw} points="${cx},${cy-r} ${cx+r},${cy} ${cx},${cy+r} ${cx-r},${cy}"/>`;
    case 2: return `<polygon ${sw} points="${cx},${cy-r} ${cx+r*.87},${cy+r*.5} ${cx-r*.87},${cy+r*.5}"/>`;
    case 3: { const a=2*Math.PI/5; const pts=Array.from({length:5},(_,i)=>{const t=-Math.PI/2+i*a;return`${cx+r*Math.cos(t)},${cy+r*Math.sin(t)}`;}).join(' '); return`<polygon ${sw} points="${pts}"/>`; }
    case 4: return `<line ${sw} x1="${cx}" y1="${cy-r}" x2="${cx}" y2="${cy+r}"/><line ${sw} x1="${cx-r}" y1="${cy}" x2="${cx+r}" y2="${cy}"/>`;
    case 5: { const pts=[0,1,2,3,4,5].map(i=>{const t=-Math.PI/2+i*Math.PI/3;const rr=i%2===0?r*.5:r;return`${cx+rr*Math.cos(t)},${cy+rr*Math.sin(t)}`;}).join(' ');return`<polygon ${sw} points="${pts}"/>`; }
    default: return `<circle ${sw} cx="${cx}" cy="${cy}" r="${r}"/>`;
  }
}

// ─── MINI BOARD ─────────────────────────────────────────────────────────────

// ─── TILE CARD (player-view) ─────────────────────────────────────────────────

// ─── TYPE EFFECTIVENESS ─────────────────────────────────────────────────────
// atkMon can be a monster object (with optional .type2) or a plain type string.
// defType is always a plain type string (we only check defender's primary type, matching server logic).
function typeEff(atkMon, defType) {
  const t1 = (typeof atkMon === 'string') ? atkMon : atkMon.type;
  const t2 = (typeof atkMon === 'object' && atkMon.type2) ? atkMon.type2 : null;
  const mod1 = TYPE_STRONG[t1]===defType ? 2 : TYPE_WEAK[t1]===defType ? 0.5 : 1;
  const mod2 = t2 ? (TYPE_STRONG[t2]===defType ? 2 : TYPE_WEAK[t2]===defType ? 0.5 : 1) : mod1;
  const best = Math.max(mod1, mod2); // mirrors server typeMultiplier Math.max() logic
  if (best >= 2)   return {label:'Strong', cls:'strong'};
  if (best <= 0.5) return {label:'Weak',   cls:'weak'};
  return {label:'Neutral', cls:'neutral'};   // v0.6.03: was '1× Neutral' (v1 wording)
}

// ─── TOAST ──────────────────────────────────────────────────────────────────
function showToast(msg) {
  const t = document.createElement('div');
  t.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);background:#1c1e2b;border:1px solid #3f424d;border-radius:8px;padding:10px 16px;font-size:13px;color:#e9e9ed;z-index:9999;pointer-events:none;max-width:300px;text-align:center';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

// ─── TILE SYNERGY HELPERS ────────────────────────────────────────────────────
function getMyBonusRuns() {
  if (!G || !G.bonusRuns || myIdx === null) return [];
  return G.bonusRuns.filter(r => r.playerIdx === myIdx);
}

function synergyBannerHTML() {
  const runs = getMyBonusRuns();
  const monoBonus = G && G.monoElementBonus ? G.monoElementBonus.find(r => r.playerIdx === myIdx) : null;
  if (!runs.length && !monoBonus) return '';
  let html = '';
  if (runs.length) {
    const labels = runs.map(r => {
      const c = TYPE_COLOR[r.element] || 'var(--gold-glow)';
      return `<span style="color:${c};font-weight:700;">${r.element}</span>`;
    }).join(', ');
    html += `<div class="synergy-banner">
      <span class="synergy-banner-icon">🔥</span>
      <div class="synergy-banner-body">
        <div class="synergy-banner-title">Tile Synergy Active!</div>
        <div class="synergy-banner-desc">${labels} chain — +3 HP/round · +20% counter-damage</div>
      </div>
    </div>`;
  }
  if (monoBonus) {
    const c = TYPE_COLOR[monoBonus.element] || 'var(--gold-glow)';
    html += `<div class="synergy-banner" style="border-color:rgba(255,215,0,.45);background:rgba(255,215,0,.07);">
      <span class="synergy-banner-icon">⭐</span>
      <div class="synergy-banner-body">
        <div class="synergy-banner-title" style="color:#ffd700;">Mono-Element Mastery!</div>
        <div class="synergy-banner-desc"><span style="color:${c};font-weight:700;">${monoBonus.element}</span> — +3 HP/round · +20% counter-damage</div>
      </div>
    </div>`;
  }
  return html;
}

// ─── STATUS BAR ─────────────────────────────────────────────────────────────
function updateStatusBar(showIt = true) {
  const sb = document.getElementById('status-bar');
  _syncMenuFab(showIt);
  if (!showIt || !G || myIdx === null) { sb.style.display = 'none'; return; }
  sb.style.display = 'flex';
  const me = G.players[myIdx];
  if (!me) return;
  const isMyTurn = G.currentPlayer === myIdx;
  document.getElementById('sb-name').textContent = me.name;
  // one line, always: whose turn first, then where you stand (the turn counter went: the round is on the board)
  document.getElementById('sb-turn-info').innerHTML = (me.sanctioned ? '<b class="sx">⛓ Sanctioned</b> · ' : isMyTurn ? '<b>Your turn</b> · ' : '') + `Tile ${me.position}`;
  sb.classList.toggle('my-turn', isMyTurn);
  document.getElementById('sb-mana-val').textContent = me.mana;
  document.getElementById('sb-sigil-svg').innerHTML = sigilShape(myIdx, 15, 15, 6, me.color);
  // v0.5.38: summary recall button sits left of ☰
  const _sb = document.getElementById('sb-sum-btn'), _avail = _summaryRecallAvailable();
  _sb.style.display = _avail ? 'flex' : 'none';
  document.getElementById('sb-menu-btn').style.marginLeft = _avail ? '6px' : '';
  _refreshSummaryRecall();
  _poolBtnSync();   // v0.6.47
}

// v0.6.47: Shop pool view — gold pouch button in the status bar (left of the summary button), any time, also while Sanctioned / out
const POOL_ROWS = [['Light','\uE004'],['Dark','\uE005'],['Arcane','\uE006'],['Undead','\uE002'],['Beast','\uE001'],['Nature','\uE003']];
function _poolBtnSync() {
  const ref = document.getElementById('sb-sum-btn'); if (!ref || !ref.parentNode) return;
  let b = document.getElementById('sb-pool-btn');
  if (!b) {
    b = document.createElement('button');
    b.id = 'sb-pool-btn'; b.className = ref.className; b.setAttribute('aria-label', 'Shop pool');
    b.onclick = (e) => { e.stopPropagation(); openPoolView(); };
    b.innerHTML = `<i style="display:block;width:17px;height:17px;background:#e8c983;-webkit-mask:url('/img/icons/Pouch.svg') center/contain no-repeat;mask:url('/img/icons/Pouch.svg') center/contain no-repeat"></i>`;
    b.style.cssText = 'width:32px;height:32px;border-radius:50%;border:1.5px solid #c9a05a;background:#2a2410;padding:0;align-items:center;justify-content:center;margin-right:6px;flex-shrink:0;cursor:pointer';
    ref.parentNode.insertBefore(b, ref);
  }
  b.style.display = G && G.poolGroups ? 'flex' : 'none';
  _refreshPoolView();
}
function openPoolView() {
  if (!G || !G.poolGroups) return;
  let ov = document.getElementById('pool-view');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'pool-view';
    ov.style.cssText = 'position:fixed;inset:0;z-index:900;background:rgba(5,6,12,.6);display:flex;flex-direction:column;justify-content:flex-end;';
    ov.onclick = (e) => { if (e.target === ov) closePoolView(); };
    document.body.appendChild(ov);
  }
  _refreshPoolView();
}
function closePoolView() { const ov = document.getElementById('pool-view'); if (ov) ov.remove(); }
function _refreshPoolView() {
  const ov = document.getElementById('pool-view'); if (!ov) return;
  const g = G && G.poolGroups; if (!g) { closePoolView(); return; }
  const bar = (l, t, c) => `<div style="flex:1;height:6px;background:#23253a;border-radius:3px"><div style="width:${t ? Math.min(100, l / t * 100) : 0}%;height:6px;border-radius:3px;background:${c}"></div></div>`;
  const row = (name, ico, c, d, sep) => { if (!d) return ''; const low = d.start && d.left / d.start <= .25;
    return `<div style="display:flex;align-items:center;gap:10px;padding:7px 0;${sep ? 'border-top:1px solid #2b2e45;margin-top:4px;padding-top:10px' : ''}">${ico}<span style="font-size:14px;width:62px">${name}</span>${bar(d.left, d.start, c)}<span style="font-size:13px;min-width:54px;text-align:right;color:${low ? '#e86a6a' : '#a9a6bd'}">${d.left} of ${d.start}</span></div>`; };
  const el = (ch, c) => `<span style="font-size:19px;color:${c};width:20px;text-align:center">${ch}</span>`;
  const msk = (svg, c) => `<i style="display:block;width:19px;height:19px;background:${c};-webkit-mask:url('/img/icons/${svg}') center/contain no-repeat;mask:url('/img/icons/${svg}') center/contain no-repeat"></i>`;
  const tc = (t) => (typeof TYPE_COLOR !== 'undefined' && TYPE_COLOR[t]) || '#a9a6bd';
  const total = G.poolTotal ?? 0, start = G.poolStartTotal || total;
  const rows = POOL_ROWS.map(([t, ch]) => row(t, el(ch, tc(t)), tc(t), g[t])).join('')
    + row('Rare', msk('Crown.svg', '#e0a8c0'), '#e0a8c0', g.rare, true) + row('Support', msk('Shield.svg', '#a9a6bd'), '#a9a6bd', g.support);
  const tem = g.temple || [], left = tem.filter(a => !a.taken).length;
  const asc = tem.map(a => { const c = a.taken ? '#55536a' : tc(a.type), ch = (POOL_ROWS.find(r => r[0] === a.type) || [])[1] || '';
    return `<div style="display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;color:${c}"><span style="width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;border:1.5px solid ${a.taken ? '#3a3d52' : c};background:${a.taken ? '#1b1d30' : 'transparent'}">${ch}</span><span>${a.taken ? 'Claimed' : a.type}</span></div>`; }).join('');
  ov.innerHTML = `<div role="dialog" aria-label="Shop pool" style="background:#12142a;border-top:1px solid #9184d9;border-radius:18px 18px 0 0;color:#e8e6f0;padding:10px 18px 16px;max-height:88vh;overflow-y:auto">
    <div style="width:44px;height:5px;border-radius:3px;background:#3a3d52;margin:0 auto 12px"></div>
    <div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-family:Cinzel,serif;letter-spacing:.08em;font-size:16px;color:#e8c983">SHOP POOL</span><span style="font-size:13px;color:#a9a6bd">${total} of ${start} left</span></div>
    <div style="margin:8px 0 10px;display:flex">${bar(total, start, '#c9a05a')}</div>
    ${rows}
    <div style="border-top:1px solid #2b2e45;margin-top:8px;padding-top:10px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px"><span style="font-family:Cinzel,serif;letter-spacing:.08em;font-size:13px;color:#c9c6dc">TEMPLE</span><span style="font-size:13px;color:#a9a6bd">${left} of ${tem.length} left</span></div>
      <div style="display:flex;justify-content:space-between">${asc}</div>
    </div>
    <div style="font-size:11px;color:#7b7892;margin-top:12px;text-align:center">Sold cards go back. Destroyed cards are gone.</div>
  </div>`;
}

// v0.5.12: optional mode → { label, tap:'fnName' (called with hand index), opts:(m)=>renderCard opts }
function updateHandStrip(show = true, mode = null) {
  const ha = document.getElementById('hand-area');
  const hs = document.getElementById('hand-scroll');
  const lbl = document.getElementById('hand-label');
  if (lbl) { lbl.innerHTML = mode ? mode.label : 'Your Hand'; lbl.classList.toggle('hand-label-cta', !!mode); }
  if (!show || !myHand.length) { ha.classList.remove('visible'); return; }
  ha.classList.add('visible');
  // v0.6.16: held hand (shop-lab v1.8 option A) — mini art in an overlapping row with a gentle arc; every card always fits
  const html = `<div class="hh-row" id="hh-row">${myHand.map((m, i) => {
    const o = mode && mode.opts ? mode.opts(m) : {};
    const cls = ['hh-card', o.typeAdvantage ? 'home' : '', o.typeWeak ? 'weak' : '', (o.dim || m.canUse === false) ? 'dim' : '', o.best ? 'best' : ''].join(' ');   // v0.6.25: best = setup hint pick
    const tap = mode ? `${mode.tap}(${i})` : `showCardDetail(${m.iid})`;
    const hpPct = m.maxHp ? Math.max(0, Math.min(100, Math.round(m.hp / m.maxHp * 100))) : 100;
    return `<div class="${cls}" onclick="${tap}" style="--c:${TYPE_COLOR[m.type] || '#8a8aa0'}"><img src="${monsterMiniSrc(m.id)}" alt="" onerror="this.style.visibility='hidden'">${hpPct < 100 ? `<div class="hh-hp"><i style="width:${hpPct}%"></i></div>` : ''}<div class="hh-band"></div></div>`;
  }).join('')}</div>`;
  // v0.6.17: only rebuild when the hand actually changed — rebuilding on every render() re-created the images and
  // replayed the transform transition, so the strip flickered on each tap
  if (hs._hhHtml === html && document.getElementById('hh-row')) { _hhLayout(); return; }   // same hand: just re-fit (no flicker, no transition)
  hs._hhHtml = html;
  hs.innerHTML = html;
  _hhLayout();
  if (!updateHandStrip._ro) { try { updateHandStrip._ro = new ResizeObserver(() => _hhLayout()); updateHandStrip._ro.observe(hs); } catch (e) {} }
}
const HAND_STRIP = { w:78, gap:-10, arc:4, drop:6 };   // v0.6.16: tuned in shop-lab v1.8
function _hhLayout() {
  const row = document.getElementById('hh-row'); if (!row) return;
  const cards = row.querySelectorAll('.hh-card'), n = cards.length, S = HAND_STRIP;
  const W = row.clientWidth; if (!W || !n) return;
  const cw = Math.min(S.w, W / Math.max(1, n * 0.6)), ch = cw * 268 / 184;
  const gap = n > 1 ? Math.min(S.gap, (W - cw * n) / (n - 1)) : 0, total = cw * n + gap * (n - 1), x0 = (W - total) / 2;
  row.style.height = (ch + S.drop + 8) + 'px';
  cards.forEach((c, i) => {
    const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
    c.style.width = cw + 'px'; c.style.left = (x0 + i * (cw + gap)) + 'px'; c.style.zIndex = 10 + i;
    c.style.transform = `translateY(${t * t * S.drop}px) rotate(${t * S.arc}deg)`;
  });
}

// v0.5.12: home-field effect of a tile element on a summon (defender boost/debuff rule)
function homeField(m, el) {
  if (!m || !el || m.rarity === 'support' || !m.type) return 'neutral';
  const types = [m.type, m.type2].filter(Boolean);
  if (types.includes(el)) return 'boost';
  if (!m.type2 && TYPE_STRONG[el] === m.type) return 'weak';   // mirrors server tileEffectOnDefender (no debuff for dual-element)
  return 'neutral';
}

// ─── MONSTER LORE ───────────────────────────────────────────────────────────
// v0.5.27: fallback unlock text (server sends conditionDesc for hand cards; this covers any view that doesn't)
const ASCENDANT_CONDITIONS = {
  'Ardent Saint':'Healed 2+ summons this game',
  'Succubus':'Have at least 40✦ Mana',
  'Arcane Arbiter':'Changed 1+ tile to Arcane element this game',
  'Demon Lord':'Had 2+ summons destroyed in battle this game',
  'Red Dragon':'Have 3+ summons stationed on board',
  'World Tree':'Own 2+ Nature tiles currently',
};
const MONSTER_LORE = {
  // ── LIGHT ──
  'Solar Knight':   { role:'Assailant',lore:'A warrior wreathed in living sunfire, the Solar Knight charges into battle with reckless brilliance. Their armor blazes so brightly that enemies are blinded before the blade even lands — but the intensity that makes them lethal also burns through their endurance fast.', ability:'Radiant Strike — on claim or battle win, tile converts to Light element.' },
  'Dawnguard':      { role:'Guardian',lore:'The Dawnguard were founded to hold the line at the world\'s edge, and they have done so for a thousand years. Slow but unyielding, a Dawnguard unit doesn\'t retreat. Ever. Their shields are blessed to turn aside blows that would fell lesser warriors, and their patience outlasts nearly any assault.', ability:'Bulwark Aura — grants +2 DEF to the friendly summon on each adjacent tile.' },
  'High Paladin':   { role:'Vanguard',lore:'Chosen from among the bravest and most disciplined of the Light orders, the High Paladin combines martial skill with divine judgment. They are neither the fastest nor the most powerful, but their balance of offense and defense makes them reliable in almost any engagement.', ability:'Lay on Hands — once per game, heals itself for 40 HP when HP drops below 30%.' },
  'Ardent Saint':   { role:'Ascendant · Temple Only',lore:'Legends say the Ardent Saint ascended to the Light after taking a wound that should have been fatal — and stood back up anyway. Now she radiates a gentle healing aura that sustains all friendly summons on the field, turning attrition into advantage over a long game.', ability:'Aura of Renewal — heals all your stationed summons 10 HP each turn.' },

  // ── DARK ──
  'Nightshard':     { role:'Assailant',lore:'Crystallized shadow given lethal purpose, the Nightshard moves like a rumor and hits like a verdict. What they lack in durability they make up for in aggression — a summon that lives or dies in the opening exchange.', ability:'Soul Siphon — on kill, steals 4✦ from the defeated monster\'s owner.' },
  'Void Sentinel':  { role:'Guardian',lore:'The Void Sentinel was carved from the space between stars and set to guard a gateway that no longer exists. It protects tiles with the same impassive resolve regardless of what crosses its path, drawing on an endless reservoir of shadow to endure.', ability:'Last Darkness — when HP drops below 30%, ATK surges to 9.' },
  'Shadow Paladin': { role:'Vanguard',lore:'Where Light Paladins serve order, Shadow Paladins serve inevitability. They have studied every fighting style and countered every tactic, making them adaptable soldiers who can hold ground or push forward depending on what the moment demands.', ability:'Dark Pact — gains +0.5 ATK per friendly Dark summon currently stationed on tiles.' },
  'Succubus':       { role:'Ascendant · Temple Only',lore:'Beautiful, ruthless, and economically devastating. The Succubus doesn\'t just win battles — she taxes them. Every victory drains the loser\'s treasury, turning combat into a Mana siphon that compounds with every fight.', ability:'Mana Drain — when it attacks and wins or stalemates, steal 10✦ from the defending player.' },

  // ── ARCANE ──
  'Sorcerer':       { role:'Assailant',lore:'Pure channeled spellfire in a mortal frame. The Sorcerer can disintegrate enemies in seconds, but maintaining those output levels leaves almost nothing for self-defense. High risk, high reward — one wrong trade ends them.', ability:'Arcane Ascent — on win, permanently gains +0.25 ATK and +1 Gen (stacks).' },
  'Rune Priestess': { role:'Guardian',lore:'She inscribed every ward she knows onto her own body, and now each rune absorbs a measure of incoming force. Attacking a Rune Priestess is an exercise in frustration — the damage just keeps getting absorbed, layer by layer.', ability:'Runic Amplification — Gen is doubled while stationed on an Arcane tile.' },
  'Arch Mage':      { role:'Vanguard',lore:'The Arch Mage has spent decades mastering not just destruction, but efficiency. Every spell is precisely calibrated for the situation. Not flashy, but rarely caught off-guard, and never wasteful.', ability:'Mana Infusion — generates +2✦ bonus income per turn while stationed.' },
  'Arcane Arbiter': { role:'Ascendant · Temple Only',lore:'Once a judge in the Great Arcane Courts, the Arbiter discovered that type advantages were being exploited as legal loopholes. They devised a countermeasure: a field-disruption technique that collapses elemental affinities to neutral, leveling any fight.', ability:'Chaos Flux — after any battle or stalemate against it, one random attacker-owned tile changes to a random element.' },

  // ── UNDEAD ──
  'Bone Wraith':    { role:'Assailant',lore:'What it lacks in flesh it makes up for in fury. The Bone Wraith is animated by spite and propelled by the memory of every grievance it suffered in life. It hits hard and disintegrates fast — exactly as planned.', ability:'Death Rattle — on death, deals 40 damage to the monster that killed it.' },
  'Death Knight':   { role:'Guardian',lore:'A paladin who refused to die and cut a deal to keep going. The Death Knight\'s oath binds them to the tile they guard with unnatural persistence. Killing them once isn\'t always enough — they have a way of not staying down.', ability:'Death Sentence — 20% chance to instantly kill on any damage dealt (attack or counter-strike).' },
  'Shade Walker':   { role:'Vanguard',lore:'The Shade Walker exists between states — partially corporeal, partially not. This makes them genuinely hard to read in combat: they can absorb a blow or dodge it depending on their angle. Versatile survivors of the Undead roster.', ability:'Cursed Touch — after a stalemate, the opposing monster loses 15 HP per turn for 2 turns (follows the monster, can\'t kill, does not stack).' },
  'Demon Lord':     { role:'Ascendant · Temple Only',lore:'The Demon Lord has died so many times that death simply stopped sticking. Once per game, when their HP drops to zero, they stabilize at 30 and keep fighting — a nightmare to put down permanently.', ability:'Last Rite — survives fatal damage once per game, continuing at 30 HP.' },

  // ── BEAST ──
  'Razorclaw':      { role:'Assailant',lore:'Part predator, part projectile. The Razorclaw doesn\'t have a defensive strategy because it has never needed one — it closes the distance so fast that the opponent rarely gets to counterattack. Fragile in a prolonged fight, lethal in a short one.', ability:'Apex Predator — gains +0.25 ATK per tile currently owned and +0.25 ATK per battle won (both stack cumulatively).' },
  'Iron Hide':      { role:'Guardian',lore:'An ancient creature armored by centuries of scar tissue. The Iron Hide has survived things that should have ended it a dozen times, and each survival made it harder. A reliable defensive anchor that enemies learn to respect or route around.', ability:'Hardened Shell — permanently gains +8 max HP each time it survives a battle (stacks).' },
  'Pack Hunter':    { role:'Vanguard',lore:'The Pack Hunter is most dangerous when it feels like a fair fight — because that means you\'re not watching the flanks. Even alone it applies pressure from multiple angles, feinting and circling rather than committing to a straight exchange.', ability:'Pack Tactics — gains +1 ATK per other Beast summon currently stationed on tiles.' },
  'Red Dragon':     { role:'Ascendant · Temple Only',lore:'A dragon that has claimed a territory burns that claim into the land itself. Neighboring tile owners feel the heat every time someone new tries to stake a claim — the Red Dragon\'s intimidating presence costs them Mana even before the battle starts.', ability:'Intimidate — at the start of each affected player\'s turn, they pay 5✦ per stationed summon adjacent to the Red Dragon.' },

  // ── NATURE ──
  'Thornling':      { role:'Assailant',lore:'A creature made of compressed briar and thorns, launched at problems. The Thornling explodes with violent speed from a standing position, impaling anything in range before the target has time to react. Its fragility is the cost of being mostly made of spikes.', ability:'Thorn Burst — while stationed on a tile: if she is destroyed, the attacker loses 30 HP and the tile converts to Nature element. Does not trigger when she attacks.' },
  'Ancient Oak':    { role:'Guardian',lore:'Older than the kingdom it now defends, the Ancient Oak moves slowly and doesn\'t need to move quickly. Its roots stabilize in every tile it stands on, making it extraordinarily difficult to dislodge. It has simply outlasted everything that has ever challenged it.', ability:'Overgrowth — every 3 turns stationed without being attacked, permanently gains +0.75 ATK and +1.5 DEF (resets on attack).' },
  'Grove Warden':   { role:'Vanguard',lore:'The Grove Warden tends the living battlefield with as much care as it fights on it. Neither the most aggressive nor the most defensive of the Nature roster, but adaptable — capable of holding tiles or applying pressure depending on what the board demands.', ability:'Nature\'s Bulwark — grants +2 DEF to all friendly Nature-type summons stationed anywhere on the board.' },
  'World Tree':     { role:'Ascendant · Temple Only',lore:'The World Tree\'s roots run under every Nature tile on the board. The more Nature territory your team controls, the faster it grows — feeding Mana back into your reserves with every passing round through the network it maintains beneath the surface.', ability:'Deep Roots — generates +1 bonus Mana Gen for each Nature tile you currently own, and +1 for each Nature-type summon you have stationed.' },

  // ── LIGHT (new) ──
  'Dawn Striker':   { role:'Assailant',lore:'The Dawn Striker hits before the enemy even sees the light. Trained to attack the moment the sun breaks the horizon, this warrior combines celestial timing with brutal force — high attack, low armour, built for the decisive first blow.', ability:'Soulmend — heals itself for 25 HP each time it wins a battle.' },
  'Radiant Lancer': { role:'Vanguard',lore:'Carrying a spear infused with concentrated sunlight, the Radiant Lancer punches through shields and shadows alike. Steady and adaptable, it holds tiles reliably while threatening enemies who stray too close to its extended reach.', ability:'Piercing Light — ignores 15% of the target\'s DEF on every strike it makes (attack and counter-strike).' },
  'Sunfire Herald': { role:'Vanguard',lore:'The Sunfire Herald moves across the board like a slow burn — patient, inevitable. It prioritises endurance over aggression, trusting that the longer a battle drags on, the more its radiant resilience tips the scales in its favour.', ability:'Battle Cry — grants +2 ATK to the friendly summon on each adjacent tile.' },

  // ── DARK (new) ──
  'Void Reaper':    { role:'Assailant',lore:'The Void Reaper tears through enemy lines with terrifying speed, leaving nothing but silence. Extremely fragile, but hits with an attack stat most summons at double the cost cannot match. It exists to delete one thing, then disappear.', ability:'Void Hunger — gains +0.5 ATK permanently each time it wins a battle (stacks).' },
  'Dusk Blade':     { role:'Vanguard',lore:'Half shadow, half blade — the Dusk Blade occupies the space between an assassin and a soldier. It trades blows with most opponents on even footing while always looking for the moment to strike something decisive with its slightly elevated attack.', ability:'Hemorrhage — on win, the target\'s Mana income next turn is reduced by 4✦.' },
  'Umbral Stalker': { role:'Vanguard',lore:'The Umbral Stalker watches from the dark and waits for the right time. Tougher than most balanced units, it absorbs punishment while wearing opponents down — less about explosive damage and more about outlasting the thing standing in its way.', ability:'Umbral Aura — adjacent enemy stationed monsters lose 1 DEF (active aura, while stationed).' },

  // ── ARCANE (new) ──
  'Spell Wraith':   { role:'Assailant',lore:'A barely-contained burst of arcane energy given a body just long enough to fight. The Spell Wraith collapses its own existence into a single devastating strike. Impressive attack, practically no armour, and a lifespan measured in battles rather than rounds.', ability:'Mana Siphon — adjacent enemy stationed monsters lose their base Gen from their owner\'s income each turn, and you gain it.' },
  'Runic Duelist':  { role:'Vanguard',lore:'The Runic Duelist inscribes battle equations into the air mid-fight, calculating angles and energy output on the fly. It leans slightly toward aggression, finding combat solutions faster than opponents can adapt their defences.', ability:'Arcane Pact — gains +0.5 ATK per friendly Arcane summon currently stationed (recalculated each battle).' },
  'Mana Weaver':    { role:'Vanguard',lore:'The Mana Weaver treats the battlefield like a loom, threading magical currents through everything it touches. A durable generalist with exceptional defensive depth, it holds positions long enough for the board to shift in your favour.', ability:'Mana Web — all other friendly stationed monsters gain +1✦ Gen per turn.' },

  // ── UNDEAD (new) ──
  'Grave Specter':  { role:'Assailant',lore:'The Grave Specter phases through solid matter and hits from angles that shouldn\'t be possible. Its attack power is exceptional, its survivability almost nonexistent — a creature that decided dying was optional as long as it killed you first.', ability:'Necrotic Claim — on winning a battle, the tile converts to Undead element.' },
  'Cursed Revenant':{ role:'Vanguard',lore:'Bound to the battlefield by a curse it cannot lift, the Cursed Revenant fights with the weight of unfinished business behind every strike. Slightly attack-forward, it applies steady pressure and is difficult to ignore even when other threats demand attention.', ability:'Undead Resilience — gains +1 DEF permanently each time it survives a battle (stacks).' },
  'Plague Herald':  { role:'Vanguard',lore:'The Plague Herald doesn\'t fight clean. It layers debilitating pressure over time, weathering damage while making the fight increasingly miserable for whoever stands against it. Among the more durable Undead balanced units.', ability:'Pestilence — adjacent enemy stationed monsters lose 8 HP per turn (can\'t reduce them below 1 HP).' },

  // ── BEAST (new) ──
  'Feral Striker':  { role:'Assailant',lore:'Raw instinct weaponised. The Feral Striker doesn\'t strategise — it charges, claws, and hopes its ferocity lands before anything can hit back. Extremely high attack, a body that can barely absorb punishment, and zero regard for personal safety.', ability:'Territorial — gains +0.5 ATK per tile currently owned (recalculated each battle).' },
  'Stormtalon':     { role:'Vanguard',lore:'Part eagle, part lion — built to strike from height and shred what it lands on. The Stormtalon dives hard and fast, trading finesse for raw aggression. Defenders rarely get a second pass to adjust.', ability:'Lightning Strike — always strikes first, even when defending; if that first strike kills, no counter-strike occurs.' },
  'Stoneback':      { role:'Vanguard',lore:'The Stoneback\'s hide has fossilised over decades of taking hits. Slower and tougher than most Beast units, it doesn\'t chase opponents — it stands in their way. Exceptional defensive stats for the archetype, trades raw damage for staying power.', ability:'Granite Hide — gains +1 DEF per tile you currently own (recalculated each battle).' },

  // ── NATURE (new) ──
  'Briar Sprite':   { role:'Assailant',lore:'A knot of razor thorns compressed into something almost the size of a small animal. The Briar Sprite launches itself at opponents with unnerving speed, shredding at the point of impact before anything can react. It doesn\'t survive long, but it doesn\'t need to.', ability:'Nature\'s Fury — grants +2 ATK to all friendly Nature-type summons stationed anywhere on the board.' },
  'Vine Stalker':   { role:'Vanguard',lore:'The Vine Stalker moves through terrain like water through cracks, arriving exactly where it\'s least expected. Attack-forward for a Nature unit, it combines mobility with enough toughness to hold what it takes.', ability:'Verdant Surge — after 5 rounds stationed, permanently grants +1 ATK to all friendly stationed summons (clock resets if redeployed).' },
  'Moss Golem':     { role:'Vanguard',lore:'Built from centuries of accumulated forest material, the Moss Golem is slow but deeply difficult to remove from a tile it has claimed. Prioritises defensive durability above all — the kind of unit that is still standing long after the board around it has changed completely.', ability:'Stone Skin — after 5 rounds stationed, permanently grants +2 DEF to all friendly stationed summons (clock resets if redeployed).' },

  // ── DUAL-ELEMENT RARES ──
  'Luminar Operative': { role:'Rare · Light / Arcane', lore:'The Luminar Operative exists at the intersection of divine radiance and arcane precision — a being that channels both orders of power without contradiction. Its Light unravels Undead bindings while its Arcane precision dismantles Dark sorcery. Enemies on either front find it an equally punishing opponent, with no easy angle of attack in return.', ability:'Dual Element: Strong vs Undead & Dark. Mutual weaknesses cancel — no weak side.\nLuminary Field — all friendly summons stationed on a Light or Arcane tile gain +1 ATK and +1 DEF.' },
  'Hex Stalker':     { role:'Rare · Undead / Beast', lore:'When a predator dies cursed, something worse comes back. The Hex Stalker retains the feral hunting instincts of the creature it was, now fused with the relentless persistence of the undead. It haunts the edges of the board — its Undead essence dismantles Arcane constructs while its Beast fury tears through Nature\'s endurance, indifferent to everything else.', ability:'Dual Element: Strong vs Arcane & Nature. Mutual weaknesses cancel — no weak side.\nHex Dominion — all friendly summons stationed on an Undead or Beast tile gain +1 ATK and +1 DEF.' },
  'Verdant Sorcerer':{ role:'Rare · Arcane / Nature', lore:'A practitioner who stopped drawing the line between learned magic and wild magic a long time ago. The Verdant Sorcerer has grown roots into both traditions deep enough that neither feels like a compromise. It dismantles Dark sorcery with arcane counter-magic and devours Light with nature\'s hunger — a pairing most opponents never see coming.', ability:'Dual Element: Strong vs Dark & Light. Mutual weaknesses cancel — no weak side.\nVerdant Surge — all friendly summons stationed on an Arcane or Nature tile gain +1 ATK and +1 DEF.' },
};

// ─── CARD DETAIL OVERLAY ────────────────────────────────────────────────────
// v0.5.06: SHARED DETAIL SHEET — one swipeable detail view for every card picker.
// openDetailSheet(items, startIdx, actionFor, opts)
//   items     : array of monster objects (swipe order)
//   startIdx  : index of the tapped card (sheet opens on it)
//   actionFor : (m) => { label, kind:'primary'|'gold', disabled, reason, hint, run } | null (read-only)
//   opts.title: header label
// Swipe left/right (stops at the ends), arrows for desktop, dots + "n / N" counter,
// next card peeks at the edge. Action taps are ignored for 250ms after a swipe settles.
let _ds = null;
const DS_SLIDE_GAP = 12, DS_PEEK = 22, DS_SWIPE_MS = 260, DS_TAP_LOCK_MS = 250;

function _dsContextKey() {
  return G ? `${G.phase}|${G.currentPlayer}|${G.turnCount}` : '';
}

function _cardDetailBody(m) {
  const isSupport = m.rarity === 'support';
  const SUPC = '#9aabbc';
  const lore = MONSTER_LORE[m.name] || { role: isSupport ? 'Support Card' : (m.archetype || ''), lore: isSupport ? 'A neutral support card with no elemental affiliation. Station it on any tile to activate its passive aura. The effect persists as long as it remains stationed, and stacks with additional copies.' : 'A mysterious creature of unknown origin.', ability: isSupport ? (m.supportDesc || null) : null };
  const elColor = isSupport ? SUPC : (TYPE_COLOR[m.type] || 'var(--accent)');
  const hpPct = Math.round((m.hp / m.maxHp) * 100);
  const strongType = TYPE_STRONG[m.type];
  const weakType   = TYPE_WEAK[m.type];

  return `
      <!-- Large card centered -->
      <div style="display:flex;justify-content:center;margin-bottom:20px;">
        <div style="transform:scale(1.5);transform-origin:top center;margin-bottom:100px;">
          ${renderCard(m, {size:'full', showCost:true})}
        </div>
      </div>

      <!-- Monster info block -->
      <div style="background:var(--surface);border:1px solid ${elColor}44;border-radius:14px;padding:18px;margin-top:8px;">
        <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:4px;">
          <div style="font-family:'Cinzel',serif;font-size:16px;font-weight:700;color:${elColor};">${m.name}</div>
          ${m.isSpecial ? `<div style="font-size:9px;color:var(--gold-glow);font-family:'Cinzel',serif;letter-spacing:.1em;">✦ SPECIAL</div>` : ''}
          ${m.rarity === 'rare' ? `<div style="font-size:9px;color:#c8aaff;font-family:'Cinzel',serif;letter-spacing:.1em;">★ RARE</div>` : ''}
          ${isSupport ? `<div style="font-size:9px;color:${SUPC};font-family:'Cinzel',serif;letter-spacing:.1em;">◈ SUPPORT</div>` : ''}
        </div>
        <div style="font-size:10px;color:var(--text-mute);letter-spacing:.12em;text-transform:uppercase;margin-bottom:14px;">${m.rarity === 'rare' || isSupport ? lore.role : `${lore.role} · <span style="color:${elColor}">${m.type}</span>`}</div>

        <!-- Stat row -->
        <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin-bottom:14px;">
          ${[['⚔','ATK',m.atk],['🛡','DEF',m.def],['✦','GEN',m.gen],['🚩','DEPLOY',m.claimFee ?? m.cost],['💰','BUY',m.cost]].map(([icon,label,val]) => `
            <div style="background:var(--surface2);border-radius:8px;padding:8px 4px;text-align:center;">
              <div style="font-size:14px;line-height:1;">${icon}</div>
              <div style="font-size:16px;font-weight:700;color:var(--text);font-variant-numeric:tabular-nums;">${val ?? '—'}</div>
              <div style="font-size:8px;color:var(--text-mute);letter-spacing:.1em;">${label}</div>
            </div>
          `).join('')}
        </div>

        <!-- HP bar -->
        <div style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;font-size:10px;color:var(--text-mute);margin-bottom:4px;">
            <span>HP</span><span>${m.hp} / ${m.maxHp}</span>
          </div>
          <div style="height:5px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden;">
            <div style="height:100%;width:${hpPct}%;border-radius:3px;background:${hpPct > 50 ? '#4fa355' : hpPct > 25 ? '#c9a028' : '#b84a4a'};transition:width .3s;"></div>
          </div>
        </div>

        <!-- Type matchup / Support Effect -->
        <div style="margin-bottom:14px;padding:10px 12px;background:var(--surface2);border-radius:10px;font-size:11px;line-height:1.6;">
          ${isSupport ? `
          <div style="color:${SUPC};font-size:9px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px;">Support Effect</div>
          <div style="color:${SUPC};font-size:13px;font-weight:600;">${m.supportDesc || '—'}</div>
          <div style="color:var(--text-mute);font-size:10px;margin-top:6px;">Stacks with each additional copy stationed. Destroyed when HP reaches 0 — buff is lost.</div>
          ` : `
          <div style="color:var(--text-mute);font-size:9px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px;">Type Matchup</div>
          ${m.rarity === 'rare' ? (() => {
            const TS = {Light:'Undead',Dark:'Beast',Arcane:'Dark',Undead:'Arcane',Beast:'Nature',Nature:'Light'};
            const TW = {Light:'Nature',Dark:'Arcane',Arcane:'Undead',Undead:'Light',Beast:'Dark',Nature:'Beast'};
            const ALL = ['Light','Dark','Arcane','Undead','Beast','Nature'];
            function singleMod(at, dt) { return TS[at]===dt?2:TW[at]===dt?0.5:1; }
            const strongs=[], weaks=[];
            for (const dt of ALL) {
              const mod1 = singleMod(m.type, dt);
              const mod2 = m.type2 ? singleMod(m.type2, dt) : mod1;
              const best = Math.max(mod1, mod2);
              if (best > 1) strongs.push(dt);
              else if (best < 1) weaks.push(dt);
            }
            return strongs.map(s => `<div><span style="color:${TYPE_COLOR[s]||'#7dba81'}">▲ Strong vs ${s}</span> <span style="color:var(--text-mute);font-size:10px;">${_typeHint(true)}</span></div>`).join('')
              + (weaks.length ? weaks.map(w => `<div><span style="color:#e08080">▼ Weak vs ${w}</span> <span style="color:var(--text-mute);font-size:10px;">${_typeHint(false)}</span></div>`).join('') : `<div style="color:var(--text-mute);font-size:10px;">◆ No weaknesses — dual elements cancel</div>`);
          })() : `
          <div><span style="color:${TYPE_COLOR[strongType] || '#7dba81'}">▲ Strong vs ${strongType || '—'}</span> <span style="color:var(--text-mute);font-size:10px;">${_typeHint(true)}</span></div>
          <div><span style="color:${TYPE_COLOR[weakType] || '#e08080'}">▼ Weak vs ${weakType || '—'}</span> <span style="color:var(--text-mute);font-size:10px;">${_typeHint(false)}</span></div>`}
          `}
        </div>

        ${lore.ability ? `
        <!-- Special/Rare ability -->
        <div style="margin-bottom:14px;padding:10px 12px;background:${m.rarity==='rare'?'rgba(145,132,217,.12)':m.isSpecial?'rgba(169,123,64,.12)':'var(--surface2)'};border:1px solid ${m.rarity==='rare'?'rgba(145,132,217,.3)':m.isSpecial?'rgba(169,123,64,.3)':elColor+'44'};border-radius:10px;">
          <div style="font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:${m.rarity==='rare'?'#c8aaff':m.isSpecial?'var(--gold-glow)':elColor};font-family:'Cinzel',serif;margin-bottom:5px;">${m.rarity==='rare'?'★ Rare Ability':m.isSpecial?'✦ Ascendant Ability':'◆ Ability'}</div>
          <div style="font-size:12px;color:var(--text);line-height:1.5;">${lore.ability}</div>
        </div>` : ''}

        ${m.isSpecial ? (() => {
          // v0.5.27: Ascendant unlock condition on the detail sheet
          const cond = m.conditionDesc || ASCENDANT_CONDITIONS[m.name] || '';
          if (!cond) return '';
          const st = m.canUse === true ? `<span style="color:#7dba81">✓ Met</span>` : m.canUse === false ? `<span style="color:#e08080">🔒 Not met</span>` : '';
          return `<div style="margin-bottom:14px;padding:10px 12px;background:rgba(169,123,64,.08);border:1px dashed rgba(169,123,64,.45);border-radius:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:var(--gold-glow);font-family:'Cinzel',serif;margin-bottom:5px;"><span>⛩ Unlock Condition</span>${st ? `<span style="font-family:inherit;letter-spacing:.08em">${st}</span>` : ''}</div>
            <div style="font-size:12px;color:var(--text);line-height:1.5;">${cond}</div>
            <div style="font-size:10px;color:var(--text-mute);margin-top:4px;">Checked each time you try to station it.</div>
          </div>`;
        })() : ''}

        <!-- Lore text -->
        <div>
          <div style="font-size:9px;letter-spacing:.14em;text-transform:uppercase;color:var(--text-mute);font-family:'Cinzel',serif;margin-bottom:8px;">Lore</div>
          <div style="font-size:12px;color:var(--text-dim);line-height:1.65;font-style:italic;">${lore.lore}</div>
        </div>
      </div>

  `;
}

function openDetailSheet(items, startIdx, actionFor, opts = {}) {
  closeCardDetail();
  if (!items || !items.length) return;
  _ds = {
    items, actionFor: actionFor || null,
    idx: Math.max(0, Math.min(startIdx || 0, items.length - 1)),
    title: opts.title || 'Card Detail',
    renderItem: opts.renderItem || _cardDetailBody,
    onChange: opts.onChange || null,
    onClose: opts.onClose || null,
    colorOf: opts.colorOf || (m => (m.rarity === 'support') ? '#9aabbc' : (TYPE_COLOR[m.type] || 'var(--accent)')),
    keyFn: opts.keyFn || _dsContextKey,
    key: (opts.keyFn || _dsContextKey)(),
    lockUntil: 0,
  };

  const overlay = document.createElement('div');
  overlay.id = 'card-detail-overlay';
  overlay.className = 'ds-overlay';
  overlay.innerHTML = `
    <div class="ds-top">
      <div class="ds-title" id="ds-title">${_ds.title}</div>
      <div class="ds-count" id="ds-count"></div>
      <button class="ds-x" onclick="closeCardDetail()" aria-label="Close">✕</button>
    </div>
    <div class="ds-viewport" id="ds-viewport">
      <div class="ds-track" id="ds-track">
        ${items.map(m => `<div class="ds-slide"><div class="ds-slide-inner">${_ds.renderItem(m)}</div></div>`).join('')}
      </div>
      ${items.length > 1 ? `
      <button class="ds-arrow ds-arrow-l" id="ds-arrow-l" onclick="dsGo(-1)" aria-label="Previous">‹</button>
      <button class="ds-arrow ds-arrow-r" id="ds-arrow-r" onclick="dsGo(1)" aria-label="Next">›</button>` : ''}
    </div>
    ${items.length > 1 && items.length <= 12 ? `<div class="ds-dots" id="ds-dots">${items.map((_, i) => `<span class="ds-dot" onclick="dsGoTo(${i})"></span>`).join('')}</div>` : ''}
    ${_ds.actionFor ? `<div class="ds-actions" id="ds-actions"></div>` : ''}
  `;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeCardDetail(); });
  document.body.appendChild(overlay);

  _dsAttachSwipe();
  window.addEventListener('resize', _dsLayout);
  document.addEventListener('keydown', _dsKey);
  _dsLayout(false);
  _dsUpdateChrome();
}

function _dsSlideW() {
  const vp = document.getElementById('ds-viewport');
  return vp ? vp.clientWidth - DS_PEEK * 2 : 300;
}

function _dsLayout(animate = true, dragPx = 0) {
  const track = document.getElementById('ds-track');
  if (!track || !_ds) return;
  const w = _dsSlideW();
  track.querySelectorAll('.ds-slide').forEach(sl => { sl.style.width = w + 'px'; sl.style.marginRight = DS_SLIDE_GAP + 'px'; });
  const x = DS_PEEK - _ds.idx * (w + DS_SLIDE_GAP) + dragPx;
  track.style.transition = animate ? `transform ${DS_SWIPE_MS}ms cubic-bezier(.2,.8,.2,1)` : 'none';
  track.style.transform = `translateX(${x}px)`;
}

function _dsUpdateChrome() {
  if (!_ds) return;
  const n = _ds.items.length, i = _ds.idx, m = _ds.items[i];
  // v0.6.22: only the card in view plays its loop; the others stay on their frame-1 still
  document.querySelectorAll('#ds-track .ds-slide').forEach((sl, k) =>
    sl.querySelectorAll('.mc-art img[data-mid]').forEach(img => sgArtAnim(img, k === i)));
  const cnt = document.getElementById('ds-count');
  if (cnt) cnt.textContent = n > 1 ? `${i + 1} / ${n}` : '';
  const title = document.getElementById('ds-title');
  if (title) title.style.color = _ds.colorOf(m);
  if (_ds.onChange && _ds._lastChanged !== m) { _ds._lastChanged = m; try { _ds.onChange(m); } catch (e) {} }
  document.querySelectorAll('#ds-dots .ds-dot').forEach((d, k) => d.classList.toggle('on', k === i));
  const l = document.getElementById('ds-arrow-l'), r = document.getElementById('ds-arrow-r');
  if (l) l.classList.toggle('hidden', i === 0);
  if (r) r.classList.toggle('hidden', i === n - 1);
  document.querySelectorAll('#ds-track .ds-slide').forEach((sl, k) => sl.classList.toggle('active', k === i));

  const box = document.getElementById('ds-actions');
  if (box && _ds.actionFor) {
    const act = _ds.actionFor(m);
    if (!act) { box.innerHTML = ''; return; }
    box.innerHTML = `
      ${act.reason ? `<div class="ds-reason">${act.reason}</div>` : act.hint ? `<div class="ds-hint">${act.hint}</div>` : ''}
      <div class="ds-act-row">${act.alt ? `<button class="action-btn secondary ds-act-btn ds-alt-btn" onclick="_dsAlt()">${act.alt.label}</button>` : ''}
      <button class="action-btn ${act.kind === 'gold' ? 'gold-btn' : 'primary'} ds-act-btn ds-k-${act.kind || 'primary'}"
        ${act.disabled ? 'disabled' : ''} onclick="_dsAction()">${act.label}</button></div>`;   // v0.5.69: optional secondary button (act.alt)
  }
}

function dsGoTo(i) {
  if (!_ds) return;
  const n = Math.max(0, Math.min(i, _ds.items.length - 1));   // stop at ends, no wrap
  _ds.idx = n;
  _ds.lockUntil = Date.now() + DS_SWIPE_MS + DS_TAP_LOCK_MS;
  _dsLayout(true);
  _dsUpdateChrome();
}
function dsGo(dir) { if (_ds) dsGoTo(_ds.idx + dir); }

function _dsKey(e) {
  if (!_ds) return;
  if (e.key === 'ArrowLeft') dsGo(-1);
  else if (e.key === 'ArrowRight') dsGo(1);
  else if (e.key === 'Escape') closeCardDetail();
}

function _dsAttachSwipe() {
  const vp = document.getElementById('ds-viewport');
  if (!vp) return;
  let sx = 0, sy = 0, axis = null, dx = 0, t0 = 0, active = false;
  vp.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
    axis = null; dx = 0; t0 = Date.now(); active = true;
  }, { passive: true });
  vp.addEventListener('touchmove', (e) => {
    if (!active || !_ds) return;
    const mx = e.touches[0].clientX - sx, my = e.touches[0].clientY - sy;
    if (!axis) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
    }
    if (axis !== 'x') return;
    e.preventDefault();
    dx = mx;
    const atEnd = (_ds.idx === 0 && dx > 0) || (_ds.idx === _ds.items.length - 1 && dx < 0);
    _dsLayout(false, atEnd ? dx * 0.3 : dx);   // rubber-band at the ends
    _ds.lockUntil = Date.now() + 10000;        // block taps mid-drag
  }, { passive: false });
  const end = () => {
    if (!active || !_ds) return;
    active = false;
    if (axis !== 'x') return;
    const fast = Math.abs(dx) > 25 && (Date.now() - t0) < 250;
    if (Math.abs(dx) > _dsSlideW() * 0.22 || fast) dsGoTo(_ds.idx + (dx < 0 ? 1 : -1));
    else dsGoTo(_ds.idx);
  };
  vp.addEventListener('touchend', end);
  vp.addEventListener('touchcancel', end);
}

// v0.5.69: secondary sheet button (e.g. Temple "Leave Temple")
function _dsAlt() {
  if (!_ds || !_ds.actionFor) return;
  const m = _ds.items[_ds.idx];
  const act = _ds.actionFor(m);
  if (!act || !act.alt) return;
  _ds.onClose = null;
  closeCardDetail();
  act.alt.run(m);
}
function _dsAction() {
  if (!_ds || !_ds.actionFor) return;
  if (Date.now() < _ds.lockUntil) return;     // accidental tap right after a swipe
  const m = _ds.items[_ds.idx];
  const act = _ds.actionFor(m);
  if (!act || act.disabled) return;
  _ds.onClose = null;          // acted — not a dismissal
  closeCardDetail();
  act.run(m);
}

// Hand strip tap. During my shop phase it opens in Sell mode; otherwise read-only browse.
function showCardDetail(iid) {
  const i = myHand.findIndex(x => x.iid === iid);
  if (i < 0) return;
  if (G && G.phase === 'shop' && G.currentPlayer === myIdx) { openShopDetail('sell', i); return; }
  openDetailSheet(myHand, i, null, { title: 'Your Hand' });
}

function closeCardDetail() {
  const el = document.getElementById('card-detail-overlay');
  if (el) el.remove();
  if (_ds && _ds.onClose) { const f = _ds.onClose; _ds.onClose = null; try { f(); } catch (e) {} }
  window.removeEventListener('resize', _dsLayout);
  document.removeEventListener('keydown', _dsKey);
  _ds = null;
}

// ─── SHOP DETAIL CONTEXTS (v0.5.06) ─────────────────────────────────────────
function _sellValue(m) { return Math.round(m.cost * (m.hp / m.maxHp)); }

// v0.6.27: a spend you choose must leave at least 1✦ (server canSpend, v1.0.229). Free is always fine.
function canSpend(cost) { const me = G.players[myIdx]; return cost <= 0 || (me && me.mana > cost); }
function shortBy(cost)  { const me = G.players[myIdx]; return cost <= 0 || !me ? 0 : Math.max(0, cost + 1 - me.mana); }

function _shopBuyAction(m) {
  const me = G.players[myIdx];
  const price = m.price ?? m.cost;   // v0.5.60: Levy / Bargain / Patronage
  const label = price === m.cost ? `Buy · ${price} ✦` : `Buy · ${price} ✦ (was ${m.cost})`;
  if (myHand.length >= 5) return { label, kind:'primary', disabled:true, reason:'Hand full (5/5) — sell a summon first' };
  if (!canSpend(price)) return { label, kind:'primary', disabled:true, reason:`Need ${shortBy(price)} more ✦ (keep 1✦ · you have ${me.mana})` };
  return { label, kind:'primary', run: (mm) => { selectedIid = mm.iid; doBuy(); } };
}

function _shopSellAction(m) {
  const sv = _sellValue(m);
  const hint = m.hp < m.maxHp ? `Value scales with HP (${m.hp}/${m.maxHp})` : '';
  return { label: `Sell · +${sv} ✦`, kind:'gold', hint, run: (mm) => { selectedIid = mm.iid; doSell(); } };
}

function openShopDetail(mode, idx) {
  if (mode === 'sell') openDetailSheet(myHand, idx, _shopSellAction, { title: 'Selling from Hand' });
  else openDetailSheet(G.shopOffers, idx, _shopBuyAction, { title: 'Shop' });
}

// ─── SCROLL NAVIGATION HELPERS ──────────────────────────────────────────────
