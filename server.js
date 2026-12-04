// ─── Summon Board Game — Local Multiplayer Server ────────────────────────────
// Run: node server.js
// Players connect to http://<your-ip>:3000/player
// Board view:  http://<your-ip>:3000/board
// ─────────────────────────────────────────────────────────────────────────────

// v1.0.139 (L2): the server code now lives in server/ in ten files, loaded in order below.
// They share one global scope (like <script> tags in a page), so everything behaves exactly as when it was one file.
// Version bumps still go here.

'use strict';

globalThis.SERVER_VERSION = 'v1.0.230';   // v1.0.230: phone heartbeat {type:'hb', seq} every 4 s + state seq (10-network.js); player v0.6.28 reconnects itself on silence / missed updates. Was: v1.0.229: v1.0.229: full upkeep taken after income (no free upkeep at low Mana); voluntary spends must leave 1✦ (canSpend) — buy, claim, swap, heal, element, Temple, Healing Spring, Wild Cards; player v0.6.27 / board v0.8.21. Was: v1.0.228: v1.0.228: bump for player v0.6.26 (Contest card no longer redraws; animated). Was: v1.0.227: v1.0.227: bump for board v0.8.20 (element ring under the dial, js/board-ring.js). Was: v1.0.226: v1.0.226: bump for player v0.6.25 (smart setup default tile); comment in 07-sanction.js planAutoSetup. Was: v1.0.225: v1.0.225: bump for player v0.6.24 (Claim quick button + one-line title). Was: v1.0.224: v1.0.224: bump for player v0.6.23 (battle cards animate again). Was: v1.0.223: v1.0.223: bump for player v0.6.22 (phone cards use frame-1 stills from img/monsters/still/; loops only on the front / viewed card). Was: v1.0.222: v1.0.222: chest Potion / Warp icons are U+E008 / U+E009 (Potion.svg / Warp.svg via icons.js v1.10) in the chest data and the potion / warp log lines; board v0.8.19. Was: v1.0.221: v1.0.221: bump for player v0.6.21 (battle quick Attack button). Was: v1.0.220: v1.0.220: bump for board v0.8.18 (Discord button lined up). Was: v1.0.219: v1.0.219: bump for board v0.8.17 (QR restored, Discord in the options row). Was: v1.0.218: v1.0.218: bump for board v0.8.16 (smaller lobby QR). Was: v1.0.217: v1.0.217: bump for board v0.8.15 (lobby fit: Play Solo under Discord, slim news strip). Was: v1.0.216: v1.0.216: bump for player v0.6.20 (no Retreat flash after Attack). Was: v1.0.215: v1.0.215: bump for player v0.6.19 (Shop quick Buy / Sell button). Was: v1.0.214: v1.0.214: end_game clears phone seats; a socket only marks its own seat (session key) disconnected, never a bot; leave_lobby by session key. Was: v1.0.213: v1.0.213: bump for player v0.6.18 (Contest screen redesign). Was: v1.0.212: v1.0.212: bump for board v0.8.14 (tile panel follow-pulse under the mini cards). Was: v1.0.211: v1.0.211: Battle v3 locked in (v1 retired); defending Stormtalon's first strike replaces its counter (Fortify cuts it); v3 amounts in stack logs; older player sockets closed on join / rejoin; board v0.8.13. Was: v1.0.210: v1.0.210: bump for player v0.6.17 (hand strip flicker fix). Was: v1.0.209: v1.0.209: bump for player v0.6.16 (held hand strip). Was: v1.0.208: v1.0.208: bump for player v0.6.15 ("Your Iron Card" title case). Was: v1.0.207: v1.0.207: bump for player v0.6.14 (Play Solo files restored after an older copy was saved over them; two-tap Retreat restored; setup-waiting status bar kept). Was: v1.0.206: v1.0.206: leave_lobby (Play Solo Cancel); board v0.8.12 / player v0.6.13 Play Solo. Was: v1.0.205: v1.0.205: version bump only (player v0.6.12: two-tap Retreat, Contest 'Back out'). Was: v1.0.204: v1.0.204: version bump only (player v0.6.11: compact landing choice, setup header). Was: v1.0.203: v1.0.203: version bump only (player v0.6.10: fan first-layout fix). Was: v1.0.202: v1.0.202: version bump only (player v0.6.09: simpler waiting screen + standings). Was: v1.0.201: v1.0.201: version bump only (player v0.6.08: Treasure Chest redesign). Was: v1.0.200: v1.0.200: version bump only (player v0.6.07: Own tile redesign). Was: v1.0.199: v1.0.199: version bump only (player v0.6.06: Claim tile backdrop). Was: v1.0.198: v1.0.198: version bump only (player v0.6.05: compact hand fan on Claim / Own tile / Temple / Battle). Was: v1.0.197: v1.0.197: version bump only (player v0.6.04: Shop fan wraps round, new SHOP_FAN). Was: v1.0.196: v1.0.196: version bump only (player v0.6.03: one button system). Was: v1.0.195: v1.0.195: version bump only (player v0.6.02: Shop redesign). Was: v1.0.194: v1.0.194: version bump only (player v0.6.01: setup hand hint dims the rest). Was: v1.0.193: v1.0.193: version bump only (player v0.6.00: setup ring hint dims the rest). Was: v1.0.192: v1.0.192: version bump only (player v0.5.99: Setup hints replace the Setup tours). Was: v1.0.191: v1.0.191: version bump only (player v0.5.98: Setup tours A + B). Was: v1.0.190: v1.0.190: version bump only (player v0.5.97: darker tour dim, covers the side margins). Was: v1.0.189: v1.0.189: version bump only (player v0.5.96: Desktop Mode tour + first-turn hint). Was: v1.0.188: v1.0.188: version bump only (player v0.5.95: Desktop Mode PLAY panel on the left). Was: v1.0.187: version bump only (player v0.5.94: Desktop Mode 1920x1200, no stray scroll bars). Was: v1.0.186: version bump only (player v0.5.93: Desktop Mode locked aspect, scales as one piece). Was: v1.0.185: version bump only (player v0.5.92: Desktop Mode overlays stay in the PLAY panel). Was: v1.0.184: version bump only (player v0.5.91 Desktop Mode WATCH / PLAY panels; board v0.8.11 embed hides full screen + FPS). Was: v1.0.183: version bump only (player v0.5.90: Strong / Weak wording in the battle picker + card detail). Was: v1.0.182:   // v1.0.182: stale socket close no longer marks a reconnected phone disconnected / pauses the game. Was: v1.0.181: v1.0.181: v3 type shift ±3 ATK (was ±2). Was: v1.0.180:   // v1.0.180: version bump only (board v0.8.9 / player v0.5.87 show real damage numbers). Was: v1.0.179:   // v1.0.179: v3 type = ±2 ATK (not ×2), Guardians 150 HP, Piercing Light 15%, overkill-capped damage display. Was: v1.0.178:   // v1.0.178: BATTLE V3 (lobby Battle Rules v1 / v3, default v3) — stat-ratio dice combat, new ATK/DEF/HP, retuned flat effects. Plan: claude/BATTLE_V3_PLAN.md. Was:   // v1.0.177: .webm/.mp4 MIME + byte-range video serving (lobby splash idle loop, board v0.8.6). Was:   // v1.0.176: bump only — icons.js v1.8 (chain, judgement, shop, chest; 🏗 🏭 → pouch), board v0.8.1 / player v0.5.84.
// prev v1.0.175: bump only — icons.js v1.7 (card 🃏🎴, 📋 → open scroll), board v0.7.25 / player v0.5.83.
// prev v1.0.174: bump only — icons.js v1.6 (heal, home, stalemate, bot, counter), board v0.7.24 / player v0.5.82.
// prev v1.0.173: bump only — icons.js v1.5 (deploy 🚩), board v0.7.22 / player v0.5.81.
// prev v1.0.172: icons.js v1.4 (network, charm, lightning, open scroll, hourglass); chest charm icon = U+E007 (04-abilities-income.js); board v0.7.21 / player v0.5.80.
// prev v1.0.171: bump only — icons.js v1.3 (light, dark, arcane, temple), board v0.7.20 / player v0.5.79.
// prev v1.0.170: bump only — icons.js v1.2 (scroll, trophy, pouch), board v0.7.19 / player v0.5.78.
// prev v1.0.169: bump only — icons.js v1.1 (undead, nature, shield; ☠ → skull), board v0.7.18 / player v0.5.77.
// prev v1.0.168: version bump only — board v0.7.17 / player v0.5.76 custom SVG icons (js/icons.js), so clients reload.
// prev:   // v1.0.167: Contest — start your turn on a tile holding someone else's summon (lost, stalemated, or taken from under you) → Contest free or Skip free; replaces Fight again / Walk away (06-turns, 08-handlers, 11-bots). Was v1.0.166: v1.0.166: tile panel previews — landing_preview, setup_preview, setupLast (08-handlers, 07-sanction, 05-state, 10-network). Was v1.0.165: v1.0.165: Levy text says skipping or selling the shop uses it up (01-data, 08-handlers, 04). Was v1.0.164: v1.0.164: turn summary sends incomeLines + income so board and phone show the same breakdown (04-abilities-income.js). Was v1.0.163: v1.0.163: one pending stalemate per player (a later stalemate no longer wipes yours) + skipped if the tile is no longer an enemy's (06-turns, 08-handlers, 05, 07, 02). Was v1.0.162: battle-dice timers (12 s auto-roll, 8 s fallback) are cancelled once they are no longer needed (02-rooms-log.js, 08-handlers.js, 09-battle-outcome.js). Was v1.0.161: the fight waits for the board's battle_dice_settled (all dice landed + hold), 8 s fallback (09-battle-outcome.js, 08-handlers.js, 03-combat.js). Was v1.0.160: Healing Spring heal + skip no longer ends the next player's turn (08-handlers.js, 11-bots.js). Was v1.0.159: battle dice (black / white, lobby toggle, 12 s auto-roll) — 03-combat.js, 08-handlers.js attack → _attack_resolve, 09-battle-outcome.js. Was v1.0.158: Rivalry.
// prev: v1.0.151;   // v1.0.151: Wild Cards v2 batch 2 — Parry, Aegis, Disarm, Flurry
// prev: v1.0.150;   // v1.0.150: Wild Cards v2 batch 1 — Levy, Keen Edge, Wellspring, Bane Ground, Bargain, Patronage
// prev: v1.0.149;   // v1.0.149: no refund once a Wild Card is face-up — Back only before the reveal, Discard (Mana lost) on the target screens
// prev: v1.0.148;   // v1.0.148: blind Wild Card buy — pay first (resolve:wildcard_reveal), tap to turn over (wildcard_reveal); drawn cards hidden from clients; unusable card → refund
// prev: v1.0.147;   // v1.0.147: Iron Wild Cards 5✦; wildcard_preview (board follows the phone's swipe); wildcard_back (full refund before a card resolves); Coup/Shatter checks before payment
// prev: v1.0.146;   // v1.0.146: Mend → Convert to Mana (+10✦)
// prev: v1.0.145;   // v1.0.145: Poach can't be bought with a full hand; empty-hand refund ends the turn
// prev: v1.0.144;   // v1.0.144: Earned (game-over) now counts income, Mana Well, battle Mana, steals, Sacrifice, potion Mana
// prev: v1.0.143;   // v1.0.143: bots wait for the board's animations (board_busy), keep the attacker they showed, style hidden from screens
// prev: v1.0.142;   // v1.0.142: bots — server-side seats with 12 named personalities (server/11-bots.js), Add/Remove Bot + Bot speed in the lobby
// prev: v1.0.141;   // v1.0.141: HP buff for 3 Ascendants + 3 Rares. v1.0.140: L1 — every entry point runs inside inRoom(code); G is null between calls; stale-room broadcasts refused
// v1.0.139: L2 — server split into server/01…10 (no behaviour change)
// prev: v1.0.125;   // v1.0.125: Lobby news — /admin News editor, news.json on DATA_DIR, live push to boards + phones
// prev: v1.0.124;   // v1.0.124: Omen draws always include 1 Blessing + 1 Curse (third random)
// prev: v1.0.138;   // v1.0.138: lastBattle carries attHpBefore/defHpBefore (phone HP animation); join sting on board
// // v1.0.137: turn summary remembers the tally finished (turnSummary.tallyDone) so a phone that gets an update mid-summary doesn't wait forever
// prev: v1.0.136;   // v1.0.136: Jinx / Delay / Stumble can't target a Sanctioned player (no income, shop or roll to affect); board tally plays all at once
// prev: v1.0.135;   // v1.0.135: live game log (terminal + logs/game-<date>.log): every action with timing and update size, timers, connects, page stalls/slow renders from clients; second server on a busy port now exits
// prev: v1.0.134;   // v1.0.134: crash reporting (action trail per room, phone/board errors reported to the server, crash-log.txt) + ADMIN_KEY fallback
// prev: v1.0.133;   // v1.0.133: S7 — only real actions run, join needs a real room code, room creation capped (one per board screen, 100 total)
// prev: v1.0.132;   // v1.0.132: Wild Card curses announce when they land (U5) — G.wcTriggers {seq, id, idx, byIdx, byName, …}, caster remembered in p.wcBy
// prev: v1.0.131;   // v1.0.131: host tools (G3) — Nudge any player, Skip the current turn, Remove connected players
// prev: v1.0.130;   // v1.0.130: old timers can't fire into a reset room (S5); host key kept through End/New game; WebSocket messages capped at 64 KB (S6)
// prev: v1.0.129;   // v1.0.129: tile element only affects the stationed defender (no tile DEF change on the attacker during counter-strikes)
// prev: v1.0.128;   // v1.0.128: home tile gives the defender +15% ATK as well as +15% DEF
// prev: v1.0.127;   // v1.0.127: real round counter (G.round) — eliminated seats no longer stretch the game or shift the round callouts (G2)
// prev: v1.0.126;   // v1.0.126: hardening — bad URLs can't crash the server (S1), admin needs ADMIN_KEY + POST (S2), host key + no room-code leaks (S3), timer errors contained (S4)
// prev: v1.0.122;   // v1.0.122: version bump — clients reload for board v0.6.42 / player v0.5.39 (Sanction moment + notice wait for the battle to finish; phone battle music primed)
// prev: v1.0.121;   // v1.0.121: Omen notices on the target's phone; turn summary gets Omens, per-summon Gen/heal, recallable per player (mySummary)
// prev: v1.0.120;   // v1.0.120: version bump — clients reload for board v0.6.41 / board-fx v0.6.35 / battle-tester v1.0.104 (Sanction SFX + tarot moments)
// prev: v1.0.119;   // v1.0.119: Omens — 12 one-round Blessings/Curses a Sanctioned player places on a rival's tile
// prev: v1.0.118;   // v1.0.118: sanction:reveal phase — the turn holds while the board reveals the result (card-game flow)
// prev: v1.0.117;   // v1.0.117: Wheel of Fortune — tile Fortune meter, battle effects, bounties, jackpot, Doom
// prev: v1.0.116;   // v1.0.116: sanction_preview — board mirrors the tile the Sanctioned player is looking at
// prev: v1.0.115;   // v1.0.115: Sanction turn — pick 1 of 3 claimed tiles → own: Sacrifice / Redeem / pass; opponent: Omen (pass only until Omens land)
// prev: v1.0.114;   // v1.0.114: Redeem refunds a 5✦ base (card shows 15✦, net cost 10✦)
// prev: v1.0.113;   // v1.0.113: Sanctioned (Mana 0 no longer eliminates) — rules only
// prev: v1.0.112;   // v1.0.112: Skip Setup lobby toggle (G.skipSetup) + autoSetup()
// prev: v1.0.111;   // v1.0.111: players[].lastStumble for the phone dice tray (player v0.5.30)
// prev: v1.0.110;   // v1.0.110: Wild Cards trigger on rolling doubles (replaces passing the Mana Well) + board wild-card table signals
// prev: v1.0.109;   // v1.0.109: randomised starter sets (8 pools, 1 Guardian + 4 random) + sets G Dead Covenant / H Ancient Guard
// prev: v1.0.108   // v1.0.108: version bump — player v0.5.27 (Ascendant unlock condition on detail sheet)
// prev: v1.0.107   // v1.0.107: version bump — player v0.5.26 (starter-set banner art)
// prev: v1.0.106   // v1.0.106: version bump — board v0.6.25 / player v0.5.25 (new art + big-moment animations)


const vm   = require('vm');
const fs   = require('fs');
const path = require('path');
globalThis.require   = require;     // the parts use require(), __dirname like the old single file
globalThis.__dirname = __dirname;

const SERVER_PARTS = [
  '01-data.js',   // Monster data, starter sets, Wild Card pools, helpers
  '02-rooms-log.js',   // Game state, room registry, crash reporting, live log, room epochs
  '03-combat.js',   // Combat: tile effects, strikes, battle resolution, effect recorder, tile synergy, mono-element
  '04-abilities-income.js',   // Abilities, passive income, special tiles, chest draws
  '05-state-elimination.js',   // State broadcasting helpers, publicState, elimination, forfeit
  '06-turns.js',   // Turn management: turn start, setup, advanceTurn, rounds, Wild Card triggers
  '07-sanction.js',   // Wheel of Fortune, Omens, Sanction turn
  '08-handlers.js',   // Action handlers (every message a phone or board can send)
  '09-battle-outcome.js',   // Shared helpers and battle-outcome helpers
  '10-network.js',   // HTTP + WebSocket server, lobby news, admin, static files, persistence, startup
  '11-bots.js',   // v1.0.142: bots — personalities, decisions, lobby Add/Remove Bot, bot speed
];
for (const part of SERVER_PARTS) {
  const file = path.join(__dirname, 'server', part);
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });   // errors show server/<part>:<line>
}
