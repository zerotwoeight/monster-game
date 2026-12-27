// Summoner's Gambit — shared client helpers (common.js v0.2.2)
// v0.2.2 (2026-12-27): inkAt can turn a drawing (rot)
// v0.2.1 (2026-12-26): ink effects are on (user locked them in)
// v0.2.0 (2026-12-26): ink effects (INKFX, inkAt): little board effects, shield block, OVERKILL blast
// v0.1.9 (2026-12-26): hits by card art are the game's hits, all white (user's pick)
// v0.1.8 (2026-12-26): hits by card art (HITFX, HIT_BY_ART, drawHit), off by default: ?hits=art / ?hits=color, or the Battle Lab
// v0.1.7 (2026-12-25): SGAudio + SgSound — effects play through Web Audio, so they also play on iPad / iPhone
// v0.1.6 (2026-12-21): mini monster art is WebP (PNG masters in archive/png-masters-2026-12-21)
// v0.1.5 (2026-12-21): hitAnimSource() — the three battle hit effects are loaded once and kept, not fetched on every strike
// v0.1.4 (2026-12-11): tile art is WebP (PNG masters archived)
// v0.1.3: monsterStillSrc() + sgArtAnim(); summonImg() returns frame-1 stills when window.SG_STILL_ART is set (phone)
// v0.1.2: SX_TIMING — Sanction reveal beats shared by the board animation and the phone
// Loaded by board.html AND player.html before their inline scripts.
// Anything here must be IDENTICAL for both views — page-specific variants stay in the page.

// ── Element tables ────────────────────────────────────────────────────────────
const TYPE_COLOR  = {Light:'#e0c07a',Dark:'#6b6b7a',Arcane:'#7f92e8',Undead:'#5fb3a4',Beast:'#d98a5a',Nature:'#3aaa5c',Support:'#9aabbc'};
const TYPE_STRONG = {Light:'Undead',Dark:'Beast',Arcane:'Dark',Undead:'Arcane',Beast:'Nature',Nature:'Light'};
const SPECIAL_ICONS = {start:'✦',temple:'❖',chest:'❖',heal:'❖',healing:'❖',mana:'❖','mana well':'❖',well:'❖'};
const TILE_IMG = {
  Light:'/img/tiles/tile-light.webp', Dark:'/img/tiles/tile-dark.webp',
  Arcane:'/img/tiles/tile-arcane.webp', Undead:'/img/tiles/tile-undead.webp',
  Beast:'/img/tiles/tile-beast.webp', Nature:'/img/tiles/tile-nature.webp',
  chest:'/img/tiles/tile-chest.webp', heal:'/img/tiles/tile-heal.webp',
  healing:'/img/tiles/tile-heal.webp', temple:'/img/tiles/tile-temple.webp',
  start:'/img/tiles/tile-well.webp', well:'/img/tiles/tile-well.webp',
  mana:'/img/tiles/tile-well.webp', 'mana well':'/img/tiles/tile-well.webp'
};

// ── Unique ids for inline SVG defs (prefix keeps board/player ids distinct) ────
const _UID_PREFIX = /player/.test(location.pathname) ? 'u' : 'b';
let _uid = 0;
function uid() { return _UID_PREFIX + (++_uid); }

// ── Element background art ────────────────────────────────────────────────────
function svgLight(c,w,h){const id=uid(),cx=w/2,cy=h*.43;const rays=Array.from({length:8},(_,i)=>{const a=i*45*Math.PI/180,sp=.055,L=w*1.5;return`<polygon points="${cx},${cy} ${cx+Math.cos(a-sp)*L},${cy+Math.sin(a-sp)*L} ${cx+Math.cos(a+sp)*L},${cy+Math.sin(a+sp)*L}" fill="${c}" opacity=".065"/>`;}).join('');return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="b${id}" cx="50%" cy="43%" r="80%"><stop offset="0%" stop-color="#221c4a"/><stop offset="100%" stop-color="#0c0a1e"/></radialGradient><radialGradient id="g${id}" cx="50%" cy="43%" r="44%"><stop offset="0%" stop-color="${c}" stop-opacity=".5"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient><filter id="f${id}"><feGaussianBlur stdDeviation="2.5"/></filter></defs><rect width="${w}" height="${h}" fill="url(#b${id})"/>${rays}<ellipse cx="${cx}" cy="${cy}" rx="${w*.38}" ry="${h*.3}" fill="url(#g${id})"/><circle cx="${cx}" cy="${cy}" r="${w*.23}" fill="none" stroke="${c}" stroke-width=".8" opacity=".3"/><circle cx="${cx}" cy="${cy}" r="${w*.12}" fill="none" stroke="${c}" stroke-width="1.2" opacity=".5"/><g filter="url(#f${id})" fill="${c}" opacity=".55"><ellipse cx="${cx}" cy="${cy-h*.16}" rx="5.5" ry="6"/><rect x="${cx-6}" y="${cy-h*.09}" width="12" height="${h*.32}" rx="2"/><polygon points="${cx-6},${cy-h*.05} ${cx-12},${cy+h*.2} ${cx-8},${cy+h*.2}"/><polygon points="${cx+6},${cy-h*.05} ${cx+12},${cy+h*.2} ${cx+8},${cy+h*.2}"/></g><g fill="${c}" opacity=".8"><ellipse cx="${cx}" cy="${cy-h*.16}" rx="4" ry="4.5"/><rect x="${cx-5}" y="${cy-h*.09}" width="10" height="${h*.32}" rx="1.5"/><rect x="${cx-8}" y="${cy-h*.02}" width="16" height="3.5" rx="1" opacity=".85"/><polygon points="${cx-5},${cy-h*.05} ${cx-10},${cy+h*.2} ${cx-7},${cy+h*.2}"/><polygon points="${cx+5},${cy-h*.05} ${cx+10},${cy+h*.2} ${cx+7},${cy+h*.2}"/></g></svg>`;}
function svgDark(c,w,h){const id=uid(),cx=w/2,cy=h*.45;const tendrils=Array.from({length:6},(_,i)=>{const a=i*60*Math.PI/180,L=w*(.5+i*.06);const sx=cx+Math.cos(a)*7,sy=cy+Math.sin(a)*7;const ex=cx+Math.cos(a)*L,ey=cy+Math.sin(a)*L;const mx=(sx+ex)/2+Math.cos(a+Math.PI/2)*9,my=(sy+ey)/2+Math.sin(a+Math.PI/2)*9;return`<path d="M${sx},${sy} Q${mx},${my} ${ex},${ey}" stroke="${c}" stroke-width="${1.3-i*.08}" fill="none" opacity="${.55-i*.06}"/>`;}).join('');return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="b${id}" cx="40%" cy="60%" r="80%"><stop offset="0%" stop-color="#1e0a2e"/><stop offset="100%" stop-color="#07060e"/></radialGradient><radialGradient id="v${id}" cx="50%" cy="48%" r="38%"><stop offset="0%" stop-color="#080510" stop-opacity=".92"/><stop offset="100%" stop-color="${c}" stop-opacity=".14"/></radialGradient><filter id="f${id}"><feGaussianBlur stdDeviation="2"/></filter></defs><rect width="${w}" height="${h}" fill="url(#b${id})"/><ellipse cx="${cx}" cy="${cy}" rx="${w*.4}" ry="${h*.38}" fill="url(#v${id})"/>${tendrils}<g fill="${c}" opacity=".6" filter="url(#f${id})"><ellipse cx="${cx}" cy="${cy-h*.16}" rx="5" ry="5.5"/><path d="M${cx-5},${cy-h*.09} Q${cx-16},${cy-h*.04} ${cx-18},${cy+h*.12} Q${cx-10},${cy+h*.07} ${cx-4},${cy+h*.2} L${cx+4},${cy+h*.2} Q${cx+10},${cy+h*.07} ${cx+18},${cy+h*.12} Q${cx+16},${cy-h*.04} ${cx+5},${cy-h*.09} Z"/><path d="M${cx-5},${cy-h*.09} Q${cx-20},${cy-h*.18} ${cx-22},${cy} Q${cx-14},${cy-h*.07} ${cx-5},${cy+h*.02}" opacity=".5"/><path d="M${cx+5},${cy-h*.09} Q${cx+20},${cy-h*.18} ${cx+22},${cy} Q${cx+14},${cy-h*.07} ${cx+5},${cy+h*.02}" opacity=".5"/></g><g fill="${c}" opacity=".85"><ellipse cx="${cx}" cy="${cy-h*.16}" rx="3.5" ry="4"/><path d="M${cx-4},${cy-h*.09} Q${cx-14},${cy-h*.04} ${cx-15},${cy+h*.1} Q${cx-9},${cy+h*.06} ${cx-3},${cy+h*.18} L${cx+3},${cy+h*.18} Q${cx+9},${cy+h*.06} ${cx+15},${cy+h*.1} Q${cx+14},${cy-h*.04} ${cx+4},${cy-h*.09} Z" opacity=".9"/></g></svg>`;}
function svgArcane(c,w,h){const id=uid(),cx=w/2,cy=h*.45;const r1=w*.34,r2=w*.21;const hex=Array.from({length:6},(_,i)=>{const a=i*60*Math.PI/180-Math.PI/2;return[cx+Math.cos(a)*r1,cy+Math.sin(a)*r1];});const tri=Array.from({length:3},(_,i)=>{const a=i*120*Math.PI/180-Math.PI/2;return[cx+Math.cos(a)*r2,cy+Math.sin(a)*r2];});const lines=hex.map((p,i)=>`<line x1="${p[0]}" y1="${p[1]}" x2="${hex[(i+3)%6][0]}" y2="${hex[(i+3)%6][1]}" stroke="${c}" stroke-width=".5" opacity=".38"/>`).join('');const dots=hex.map(p=>`<circle cx="${p[0]}" cy="${p[1]}" r="2.2" fill="${c}" opacity=".7"/>`).join('');return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="b${id}" cx="50%" cy="45%" r="78%"><stop offset="0%" stop-color="#111a42"/><stop offset="100%" stop-color="#080b1e"/></radialGradient><filter id="f${id}"><feGaussianBlur stdDeviation="2"/></filter></defs><rect width="${w}" height="${h}" fill="url(#b${id})"/><polygon points="${hex.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width=".7" opacity=".45"/><polygon points="${tri.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width=".9" opacity=".55"/>${lines}${dots}<circle cx="${cx}" cy="${cy}" r="${w*.1}" fill="none" stroke="${c}" stroke-width="1.4" opacity=".45"/><circle cx="${cx}" cy="${cy}" r="3" fill="${c}" opacity=".8"/><g fill="${c}" filter="url(#f${id})" opacity=".5"><ellipse cx="${cx}" cy="${cy-h*.2}" rx="4" ry="4.5"/><path d="M${cx-4},${cy-h*.14} L${cx-9},${cy+h*.18} L${cx+9},${cy+h*.18} L${cx+4},${cy-h*.14} Z" opacity=".85"/><line x1="${cx+4}" y1="${cy-h*.07}" x2="${cx+14}" y2="${cy+h*.05}" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/><circle cx="${cx+14}" cy="${cy+h*.05}" r="3"/></g><g fill="${c}" opacity=".82"><ellipse cx="${cx}" cy="${cy-h*.2}" rx="3" ry="3.5"/><path d="M${cx-3.5},${cy-h*.14} L${cx-8},${cy+h*.18} L${cx+8},${cy+h*.18} L${cx+3.5},${cy-h*.14} Z" opacity=".85"/><line x1="${cx+3.5}" y1="${cy-h*.07}" x2="${cx+13}" y2="${cy+h*.05}" stroke="${c}" stroke-width="2" stroke-linecap="round"/><circle cx="${cx+13}" cy="${cy+h*.05}" r="2.5"/></g></svg>`;}
function svgUndead(c,w,h){const id=uid(),cx=w/2,cy=h*.35;return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="b${id}" cx="50%" cy="70%" r="80%"><stop offset="0%" stop-color="#0b1e1a"/><stop offset="100%" stop-color="#060c0b"/></radialGradient><radialGradient id="m${id}" cx="50%" cy="85%" r="65%"><stop offset="0%" stop-color="${c}" stop-opacity=".22"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#b${id})"/><ellipse cx="${cx}" cy="${h*.88}" rx="${w*.65}" ry="${h*.3}" fill="url(#m${id})"/>${Array.from({length:5},(_,i)=>{const x=w*(.1+i*.2),y=h*(.58+Math.sin(i*1.9)*.1),rot=i*38;return`<rect x="${x}" y="${y}" width="${5+i%3*2}" height="2.2" rx="1" fill="${c}" opacity="${.28+i*.07}" transform="rotate(${rot} ${x+3} ${y+1})"/>`;}).join('')}<g fill="${c}" opacity=".78"><ellipse cx="${cx}" cy="${cy}" rx="11.5" ry="12.5"/><rect x="${cx-9}" y="${cy+h*.08}" width="18" height="6.5" rx="1.2"/><rect x="${cx-3}" y="${cy+h*.1}" width="2" height="5" rx=".5" fill="#07100e"/><rect x="${cx+1}" y="${cy+h*.1}" width="2" height="5" rx=".5" fill="#07100e"/><ellipse cx="${cx-4.5}" cy="${cy-.5}" rx="3.8" ry="3.8" fill="#07100e"/><ellipse cx="${cx+4.5}" cy="${cy-.5}" rx="3.8" ry="3.8" fill="#07100e"/><ellipse cx="${cx-4.5}" cy="${cy-.5}" rx="2.2" ry="2.2" fill="${c}" opacity=".92"/><ellipse cx="${cx+4.5}" cy="${cy-.5}" rx="2.2" ry="2.2" fill="${c}" opacity=".92"/><path d="M${cx-8},${cy+h*.14} L${cx-11},${cy+h*.42} L${cx+11},${cy+h*.42} L${cx+8},${cy+h*.14} Z" opacity=".7"/>${Array.from({length:3},(_,i)=>`<path d="M${cx-6.5},${cy+h*(.2+i*.06)} Q${cx},${cy+h*(.22+i*.06)} ${cx+6.5},${cy+h*(.2+i*.06)}" stroke="#07100e" stroke-width="1.2" fill="none" opacity=".55"/>`).join('')}</g></svg>`;}
function svgBeast(c,w,h){const id=uid(),cx=w/2,cy=h*.42;return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="b${id}" cx="50%" cy="38%" r="80%"><stop offset="0%" stop-color="#2c1205"/><stop offset="100%" stop-color="#0e0705"/></radialGradient><radialGradient id="fi${id}" cx="50%" cy="82%" r="62%"><stop offset="0%" stop-color="${c}" stop-opacity=".42"/><stop offset="100%" stop-color="#c03010" stop-opacity="0"/></radialGradient><filter id="f${id}"><feGaussianBlur stdDeviation="3"/></filter></defs><rect width="${w}" height="${h}" fill="url(#b${id})"/><ellipse cx="${cx}" cy="${h*.82}" rx="${w*.58}" ry="${h*.28}" fill="url(#fi${id})"/>${Array.from({length:3},(_,i)=>{const xo=(i-1)*8;return`<line x1="${w*.28+xo}" y1="${h*.08}" x2="${w*.62+xo+5}" y2="${h*.72}" stroke="${c}" stroke-width="${2.8-i*.4}" stroke-linecap="round" opacity="${.32+i*.07}"/>`;}).join('')}<g fill="${c}" opacity=".58" filter="url(#f${id})"><ellipse cx="${cx-.06*w}" cy="${cy-.06*h}" rx="15" ry="11"/><ellipse cx="${cx-.16*w}" cy="${cy-.18*h}" rx="6" ry="8"/><polygon points="${cx-.22*w},${cy-.26*h} ${cx-.3*w},${cy-.38*h} ${cx-.24*w},${cy-.24*h}"/><ellipse cx="${cx}" cy="${cy+.1*h}" rx="19" ry="12.5"/></g><g fill="${c}" opacity=".88"><ellipse cx="${cx-.06*w}" cy="${cy-.06*h}" rx="13" ry="9.5"/><ellipse cx="${cx-.16*w}" cy="${cy-.18*h}" rx="5" ry="7"/><polygon points="${cx-.22*w},${cy-.26*h} ${cx-.3*w},${cy-.38*h} ${cx-.24*w},${cy-.24*h}"/></g></svg>`;}
function svgNature(c,w,h){const id=uid(),cx=w/2;const branches=[[cx,h*.52,cx-.18*w,h*.38,cx-.28*w,h*.28],[cx,h*.5,cx+.18*w,h*.36,cx+.28*w,h*.26],[cx,h*.56,cx-.3*w,h*.5,cx-.36*w,h*.5],[cx,h*.56,cx+.3*w,h*.5,cx+.36*w,h*.5]];const leaves=[[cx-.28*w,h*.28],[cx+.28*w,h*.26],[cx-.36*w,h*.5],[cx+.36*w,h*.5],[cx-.18*w,h*.26],[cx+.18*w,h*.24]];return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="b${id}" cx="50%" cy="45%" r="80%"><stop offset="0%" stop-color="#0c1f0b"/><stop offset="100%" stop-color="#060e06"/></radialGradient><radialGradient id="ca${id}" cx="50%" cy="28%" r="55%"><stop offset="0%" stop-color="${c}" stop-opacity=".18"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#b${id})"/><ellipse cx="${cx}" cy="${h*.3}" rx="${w*.55}" ry="${h*.32}" fill="url(#ca${id})"/>${Array.from({length:4},(_,i)=>{const xo=(i-1.5)*w*.1;return`<path d="M${cx},${h*.68} Q${cx+xo},${h*.8} ${cx+xo*1.5},${h}" stroke="${c}" stroke-width="${2-i*.15}" fill="none" opacity="${.48-i*.05}"/>`;}).join('')}<rect x="${cx-4}" y="${h*.45}" width="8" height="${h*.27}" rx="2.5" fill="${c}" opacity=".7"/>${branches.map(([x1,y1,mx,my,x2,y2])=>`<path d="M${x1},${y1} Q${mx},${my} ${x2},${y2}" stroke="${c}" stroke-width="2.5" fill="none" opacity=".62"/>`).join('')}${leaves.map(([lx,ly],i)=>{const ang=Math.atan2(ly-h*.55,lx-cx)*180/Math.PI+90;return`<ellipse cx="${lx}" cy="${ly}" rx="6.5" ry="4.2" fill="${c}" opacity=".68" transform="rotate(${ang} ${lx} ${ly})"/>`;}).join('')}</svg>`;}

// ── Monster art + battle hit animation lookup ─────────────────────────────────
// v0.1.8: two sets of hits. HITFX.set 'art' = a hit picked from each
// summon's card art (the game since v0.1.9; HIT_BY_ART, plan: claude/HIT_FX_PLAN.md); 'classic' = the old three hits by element. Tuned in /battle-lab.html, which writes to HITFX in its frames.
// To compare, open the page with ?hits=color (spells take a color from the art) or ?hits=classic; no parameter = art, all white.
const HITFX = { set: 'art', spellColor: false, scale: 1, speed: 1, heavyAt: 35, heavyScale: 1.25, heavyBurst: true, mirror: true };
window.HITFX = HITFX;
const HIT_BY_ART = {   // id: [file, spell color]; no color = always white
  red_dragon:['Hit_Bite'], feral_striker:['Hit_Bite'], hex_stalker:['Hit_Bite'],
  razorclaw:['Hit_Claw'], iron_hide:['Hit_Claw'], stormtalon:['Hit_Claw'], void_sentinel:['Hit_Claw'], bone_wraith:['Hit_Claw'], grave_specter:['Hit_Claw'],
  dawnguard:['Hit_Slash'], high_paladin:['Hit_Slash'], dawn_striker:['Hit_Slash'], shadow_paladin:['Hit_Slash'], shade_walker:['Hit_Slash'],
  death_knight:['Hit_Slash'], demon_lord:['Hit_Slash'], grove_warden:['Hit_Slash'], briar_sprite:['Hit_Slash'], pack_hunter:['Hit_Slash'],
  nightshard:['Hit_Twin'], solar_knight:['Hit_Twin'], dusk_blade:['Hit_Twin'],
  radiant_lancer:['Hit_Pierce'], thornling:['Hit_Pierce'],
  stoneback:['Hit_Magic'], moss_golem:['Hit_Magic'], cursed_revenant:['Hit_Magic'], ancient_oak:['Hit_Magic'], umbral_stalker:['Hit_Magic'],
  ardent_saint:['Hit_Radiant','#bfe3ff'], sunfire_herald:['Hit_Radiant','#f5cf6a'],
  succubus:['Hit_Wraith','#ff5a86'], void_reaper:['Hit_Wraith','#f0569a'], plague_herald:['Hit_Wraith','#4fc4b4'],
  world_tree:['Hit_Thorn','#b5d94c'], vine_stalker:['Hit_Thorn','#a9c64a'],
  sorcerer:['Hit_Bolt','#6fd0ff'], luminar_operative:['Hit_Bolt','#b57bff'],
  rune_priestess:['Hit_Rune','#c08cff'], arcane_arbiter:['Hit_Rune','#f1e6c8'], runic_duelist:['Hit_Rune','#a873f5'],
  arch_mage:['Hit_Vortex','#a9c4ff'], mana_weaver:['Hit_Vortex','#58b4ff'],
  spell_wraith:['Hit_Flutter','#5cc8ff'], verdant_sorcerer:['Hit_Petal','#e8505a']
};
const HIT_DIR = { Hit_Slash: 1, Hit_Twin: 1, Hit_Pierce: 1, Hit_Thorn: 1, Hit_Claw: -1 };   // which way the drawing travels (1 = left to right); the rest have no direction
const HIT_SOUND = { Hit_Bite: 'Claw', Hit_Claw: 'Claw', Hit_Slash: 'Slash', Hit_Twin: 'Slash', Hit_Pierce: 'Slash' };   // everything else = 'Magic'
function hitSound(file) { return HIT_SOUND[file] || 'Magic'; }
function getHitAnim(monster) {
  if (!monster) return null;
  if (HITFX.set === 'art' && HIT_BY_ART[monster.id]) return HIT_BY_ART[monster.id][0];
  // Rare monster ID overrides
  if (monster.id === 'hex_stalker')      return 'Hit_Claw';
  if (monster.id === 'verdant_sorcerer') return 'Hit_Magic';
  if (monster.id === 'luminar_operative')         return 'Hit_Magic';
  // Element fallback
  const map = { Beast:'Hit_Claw', Nature:'Hit_Claw', Dark:'Hit_Slash', Undead:'Hit_Slash', Light:'Hit_Magic', Arcane:'Hit_Magic' };
  return map[monster.type] || null;
}
// v0.1.5: battle hit effects, fetched once shortly after the page loads and kept as text (lottie changes the data it is given).
// Use: lottie.loadAnimation({ …, ...hitAnimSource(file) }). Not loaded yet or failed → lottie fetches it by path as before.
const _hitAnimJSON = {};
function hitPreload() {   // v0.1.8: only the files the active set uses
  const files = HITFX.set === 'art' ? [...new Set(Object.values(HIT_BY_ART).map(v => v[0]))].concat('FX_Heavy') : ['Hit_Claw', 'Hit_Magic', 'Hit_Slash'];
  if (INKFX.on) files.push(...INK_FILES);
  files.forEach(f => { if (_hitAnimJSON[f]) return;
    try { fetch(`/animations/${f}.json`).then(r => r.ok ? r.text() : null).then(t => { if (t) _hitAnimJSON[f] = t; }).catch(() => {}); } catch (e) {} });
}
try {   // ?hits= on this page, or on the page it sits in (Play Solo / Desktop Mode)
  let q = new URLSearchParams(location.search).get('hits');
  try { if (!q && window.top !== window) q = new URLSearchParams(window.top.location.search).get('hits'); } catch (e) {}
  if (q === 'art' || q === 'color' || q === 'classic') { HITFX.set = q === 'classic' ? 'classic' : 'art'; HITFX.spellColor = q === 'color'; }
} catch (e) {}
setTimeout(hitPreload, 2500);
function hitAnimSource(file) {
  return _hitAnimJSON[file] ? { animationData: JSON.parse(_hitAnimJSON[file]) } : { path: `/animations/${file}.json` };
}
// v0.1.8: draws a hit over a card, for the board and the phones. px = size on that page.
// o = { m: the summon that strikes, dir: 1 strikes to the right / -1 to the left, dmg: the hit (left out = never a big hit),
//       over: OVERKILL, shield: 'aegis' | 'parry' }
function drawHit(cardEl, file, px, o) {
  if (!cardEl || !file || typeof lottie === 'undefined') return;
  o = o || {};
  const art = HITFX.set === 'art', heavy = art && o.dmg >= HITFX.heavyAt, box = document.createElement('div');
  const over = art && o.over && inkOn('overkill'), shield = art && o.shield && inkOn('shield') ? o.shield : null;   // v0.2.0
  const size = Math.round(px * (art ? HITFX.scale : 1));
  box.style.cssText = `position:absolute;width:${size}px;height:${size}px;top:50%;left:50%;transform:translate(-50%,-50%);pointer-events:none;z-index:30;` + (art ? '' : 'filter:brightness(0) invert(1);');
  cardEl.style.position = 'relative';
  cardEl.appendChild(box);
  if (!art) return _inkPlay(box, [{ f: file }], 1);
  const e = o.m && HIT_BY_ART[o.m.id], big = heavy ? HITFX.heavyScale : 1;
  box.className = 'hitfx'; box.style.setProperty('--hit', (HITFX.spellColor && e && e[1]) || '#fff');
  const flip = HITFX.mirror && o.dir && HIT_DIR[file] && o.dir !== HIT_DIR[file];
  const layers = [];
  if (shield) layers.push({ f: 'FX_Shield', k: .8 });
  if (over) layers.push({ f: 'Hit_Overkill', k: INKFX.overkillScale });                         // the blast sits behind the summon's own hit
  if (shield !== 'aegis') layers.push({ f: file, k: big, flip, cut: over || shield });                               // Aegis: nothing gets through, only the shield shows
  if (heavy && HITFX.heavyBurst && !over && !shield) layers.push({ f: 'FX_Heavy', k: big });
  _inkPlay(box, layers, HITFX.speed);
}
function _inkPlay(box, layers, speed) {
  if (!document.getElementById('hitfx-css')) { const s = document.createElement('style'); s.id = 'hitfx-css'; s.textContent = '.hitfx path{fill:var(--hit,#fff)!important}.hitfx>div{position:absolute;inset:0}'; document.head.appendChild(s); }
  let left = layers.length;
  layers.forEach(l => {
    const el = document.createElement('div'), k = l.k || 1;
    if (box.className !== 'hitfx') el.style.cssText = 'width:100%;height:100%';
    if (l.flip || k !== 1) el.style.transform = `scale(${l.flip ? -k : k},${k})`;
    if (l.cut) el.style.mixBlendMode = 'difference';   // white over white turns black: the hit cuts through the shield / blast
    box.appendChild(el);
    const anim = lottie.loadAnimation({ container: el, renderer: 'svg', loop: false, autoplay: true, ...hitAnimSource(l.f) });
    if (speed !== 1) anim.setSpeed(speed);
    const end = () => { anim.destroy(); if (!--left) box.remove(); };
    anim.addEventListener('complete', end); anim.addEventListener('data_failed', end);
  });
}

// ── v0.2.0: ink effects — hand-drawn little effects on the board (board-fx.js), the shield block and the OVERKILL blast ──
// On since v0.2.1; tuned in /battle-lab.html. To compare with the old round sparks: ?ink=off. Plan: claude/HIT_FX_PLAN.md
const INKFX = { on: true, scale: 1, overkillScale: 1.45, land: true, place: true, mana: true, heal: true, chest: true, shield: true, overkill: true };
window.INKFX = INKFX;
const INK_FILES = ['Hit_Overkill', 'FX_Shield', 'FX_Summon', 'FX_Heal', 'FX_Chest', 'FX_Dust', 'FX_Glint'];
function inkOn(k) { return INKFX.on && INKFX[k] !== false && typeof lottie !== 'undefined'; }
// Draws one at a screen point. size = screen px; color defaults to white.
function inkAt(parent, file, x, y, size, color, rot) {   // rot = degrees, to line up with a card on the ring
  const s = size * INKFX.scale, box = document.createElement('div');
  box.className = 'hitfx'; box.style.cssText = `position:absolute;left:${x - s / 2}px;top:${y - s / 2}px;width:${s}px;height:${s}px;pointer-events:none;${rot ? `transform:rotate(${rot}deg);` : ''}`;
  box.style.setProperty('--hit', color || '#fff');
  parent.appendChild(box); _inkPlay(box, [{ f: file }], 1);
}
// The Parry / Aegis a strike ran into, or null. side = who was hit; i = the strike (left out = any)
function strikeShield(lb, side, i) {
  const e = (lb.effects || []).find(e => e && e.side === side && /^(Aegis|Parry) \(/.test(e.name) && (i == null || e.strike == null || e.strike === i));
  return e ? (e.name.startsWith('Aegis') ? 'aegis' : 'parry') : null;
}
try {
  let q = new URLSearchParams(location.search).get('ink');
  try { if (!q && window.top !== window) q = new URLSearchParams(window.top.location.search).get('ink'); } catch (e) {}
  if (q) INKFX.on = q === 'on';
} catch (e) {}
// v1.0.99: monster art lives in img/monsters/{anim,card,mini}/. Animated art is WebP.
function monsterAnimSrc(id){ return `/img/monsters/anim/monster-${id}.webp`; }
function monsterCardSrc(id){ return `/img/monsters/card/monster-${id}.png`; }
function monsterMiniSrc(id){ return `/img/monsters/mini/monster-${id}-mini.webp`; }
// v0.1.3: frame 1 of each loop as a small still (img/monsters/still/, ~30 KB). Same framing as the loop, so starting
// the loop over it doesn't jump. Pages that set window.SG_STILL_ART (the phone) get stills from summonImg and start
// loops only where they want them with sgArtAnim(); the board doesn't set it and keeps its loops.
function monsterStillSrc(id){ return `/img/monsters/still/monster-${id}.webp`; }
function summonImg(id,suffix=''){
  const st='width:100%;height:100%;object-fit:cover;display:block;';
  if (suffix==='-mini') return `<img src="${monsterMiniSrc(id)}" style="${st}" onerror="this.style.display='none'" alt="">`;
  if (window.SG_STILL_ART) return `<img src="${monsterStillSrc(id)}" data-mid="${id}" style="${st}" onerror="this.src='${monsterCardSrc(id)}';this.onerror=function(){this.style.display='none'}" alt="">`;
  return `<img src="${monsterAnimSrc(id)}" style="${st}" onerror="this.src='${monsterCardSrc(id)}';this.onerror=function(){this.style.display='none'}" alt="">`;
}

// v0.1.3: start (on) or stop the loop over a still <img data-mid>. The loop loads in a second <img> on top and only
// fades in once its first frame is decoded, so the card never blanks. delay (ms, default 250) lets quick swipes pass
// without loading anything.
function sgArtAnim(img, on, delay) {
  if (!img || !img.dataset || !img.dataset.mid) return;
  const box = img.parentElement; if (!box) return;
  clearTimeout(img._sgT);
  const cur = box.querySelector(':scope > img.sg-anim');
  if (!on) { if (cur) cur.remove(); return; }
  if (cur) return;
  img._sgT = setTimeout(() => {
    if (!img.isConnected || box.querySelector(':scope > img.sg-anim')) return;
    const a = new Image();
    a.className = 'sg-anim'; a.alt = '';
    a.style.cssText = img.style.cssText + ';position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .2s;pointer-events:none;';
    a.onload = () => { (a.decode ? a.decode() : Promise.resolve()).catch(() => {}).then(() => { a.style.opacity = 1; }); };
    a.onerror = () => a.remove();
    if (getComputedStyle(box).position === 'static') box.style.position = 'relative';
    box.appendChild(a); a.src = monsterAnimSrc(img.dataset.mid);
  }, delay == null ? 250 : delay);
}

// ── v0.1.1: HTML-escape for server/player-supplied text (names, effect lines) ──
function escHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

// ── v0.1.1: battle effect row (board callouts + phone result list share the look) ──
// e = { name, text, value, tone:'good'|'bad' } from G.lastBattle.effects
function battleFxRow(e) {
  return `<div class="bfx ${e.tone === 'bad' ? 'bad' : 'good'}">
    <div class="bfx-main"><div class="bfx-name">${escHtml(e.name)}</div><div class="bfx-text">${escHtml(e.text)}</div></div>
    ${e.value ? `<div class="bfx-val">${escHtml(e.value)}</div>` : ''}
  </div>`;
}

// ── v0.1.2: Sanction turn reveal timing (locked 2026-10-27 in the Wheel Reveal Lab — see claude/SANCTION_REVEAL_SPEC.md)
// ms at 1.0×; real time = ms / SX_TIMING.speed. The board animates with these; the phone waits on the same numbers.
const SX_TIMING = {
  speed: 1.5, cardW: 100, revealScale: 1.5, spread: 120,
  land: 520, fan: 620, turn: 420, gather: 480, fanfare: 1100, flip: 820, result: 1400, settle: 650,
};
function sxMs(beat) { return (SX_TIMING[beat] || 0) / SX_TIMING.speed; }

// ── v0.1.7: sound effects that also play on iPad / iPhone ──
// Safari there refuses any <audio> clip that a tap didn't start, and most sounds here start by themselves (a hit, a card, a bell).
// So every effect plays through one Web Audio context, which only has to be switched on once by a tap anywhere on the page.
// SgSound is a stand-in for `new Audio(src)`: play / pause / volume / currentTime / cloneNode / onended. Music keeps using <audio>.
const SGAudio = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const bufs = new Map(), wanted = new Set(), KEEP = 12;   // KEEP = decoded clips kept that nobody asked to preload (summon voices)
  const stats = { played: 0, blocked: 0, lastBlocked: '' };
  let c = null, tapAt = 0, warming = false;
  const make = () => { if (!c && AC) { try { c = new AC(); } catch (e) {} } return c; };
  const running = () => !!c && c.state === 'running';
  // for the synth sounds: throws when sound is still locked, so notes aren't stored up and all played at the first tap
  function ctx() {
    const x = make(); if (!x) throw new Error('no web audio');
    if (x.state !== 'running') { x.resume().catch(() => {}); if (Date.now() - tapAt > 1500) throw new Error('sound locked'); }
    return x;
  }
  function load(src) {
    const had = bufs.get(src); if (had) { bufs.delete(src); bufs.set(src, had); return had.p; }
    const e = { buf: null };
    e.p = fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(ab => new Promise((ok, no) => { const p = make().decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); }))
      .then(b => { e.buf = b; return b; });
    e.p.catch(() => bufs.delete(src));
    bufs.set(src, e);
    const extra = [...bufs.keys()].filter(k => !wanted.has(k)); if (extra.length > KEEP) bufs.delete(extra[0]);
    return e.p;
  }
  async function warm() {   // one clip at a time, so it never holds up the page
    if (warming) return; warming = true;
    for (const s of [...wanted]) { if (!bufs.has(s)) { try { await load(s); } catch (e) {} } }
    warming = false;
  }
  function unlock(shared) {
    tapAt = Date.now(); const x = make(); if (!x) return;
    if (x.state !== 'running') {
      try { x.resume().catch(() => {}); const s = x.createBufferSource(); s.buffer = x.createBuffer(1, 1, 22050); s.connect(x.destination); s.start(0); } catch (e) {}
    }
    warm();
    if (shared === true) return;
    // Play Solo / Desktop Mode: the board sits in a frame, and a tap on either side should switch on both
    const others = []; try { if (window.parent !== window) others.push(window.parent); } catch (e) {}
    for (let i = 0; i < window.frames.length; i++) others.push(window.frames[i]);
    for (const w of others) { try { if (w.sgAudioUnlock) w.sgAudioUnlock(true); } catch (e) {} }
  }
  window.sgAudioUnlock = unlock;
  // stays on: iPadOS switches sound off again after a call or a trip to another app
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => { if (!running() || Date.now() - tapAt > 5000) unlock(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && c && !running()) c.resume().catch(() => {}); });
  return { ctx, load, unlock, running, make, stats, bufs, want(s) { wanted.add(s); if (running()) warm(); }, state: () => (c ? c.state : 'off'), hasAC: !!AC, onplay: null };
})();
class SgSound {
  constructor(src) { this.src = src || ''; this.paused = true; this.muted = false; this.onended = this.onerror = null; this._v = 1; this._off = 0; this._n = 0; this._node = this._gain = this._html = null; }
  set preload(v) { if (v === 'auto' && this.src) SGAudio.want(this.src); }
  load() { if (this.src) SGAudio.want(this.src); }
  get volume() { return this._v; }
  set volume(v) { this._v = Math.max(0, Math.min(1, +v || 0)); if (this._gain) this._gain.gain.value = this._v; if (this._html) this._html.volume = this._v; }
  get currentTime() { return this._off; }
  set currentTime(t) { this._off = Math.max(0, +t || 0); }
  cloneNode() { const a = new SgSound(this.src); a.volume = this._v; return a; }
  pause() { this._n++; this.paused = true; if (this._node) { this._node.onended = null; try { this._node.stop(); } catch (e) {} } if (this._html) { try { this._html.pause(); } catch (e) {} } this._node = this._gain = this._html = null; }
  _done() { this.paused = true; this._node = this._gain = this._html = null; if (this.onended) this.onended(); }
  _start(buf) {
    const x = SGAudio.make(), s = x.createBufferSource(), g = x.createGain(); s.buffer = buf; g.gain.value = this.muted ? 0 : this._v;
    s.connect(g); g.connect(x.destination); this._node = s; this._gain = g;
    s.onended = () => { if (this._node === s) this._done(); }; s.start(0, Math.min(this._off, buf.duration)); SGAudio.stats.played++;
  }
  _tag() {   // sound not switched on yet (or no Web Audio): try a normal clip, which desktop browsers may allow
    const a = this._html = new Audio(this.src), n = this._n; a.volume = this._v; a.muted = this.muted; if (this._off) a.currentTime = this._off;
    a.onended = () => { if (this._html === a) this._done(); };
    return a.play().then(() => { SGAudio.stats.played++; }, e => {
      if (e && e.name === 'NotAllowedError') { SGAudio.stats.blocked++; SGAudio.stats.lastBlocked = this.src.split('/').pop(); }
      if (n === this._n) { this.paused = true; this._html = null; } throw e; });
  }
  play() {
    this.pause(); this.paused = false; const n = this._n; if (SGAudio.onplay) { try { SGAudio.onplay(this); } catch (e) {} }
    if (!SGAudio.running()) { if (SGAudio.make()) SGAudio.make().resume().catch(() => {}); return this._tag(); }
    const had = SGAudio.bufs.get(this.src); if (had && had.buf) { this._start(had.buf); return Promise.resolve(); }
    const t0 = Date.now();
    return SGAudio.load(this.src).then(b => { if (n !== this._n) return; if (Date.now() - t0 > 1500) return this._done(); this._start(b); }, e => { if (n === this._n) return this._tag(); });
  }
}
