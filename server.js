// ─── Summon Board Game — Local Multiplayer Server ────────────────────────────
// Run: node server.js
// Players connect to http://<your-ip>:3000/player
// Board view:  http://<your-ip>:3000/board
// ─────────────────────────────────────────────────────────────────────────────

// v1.0.139 (L2): the server code now lives in server/ in ten files, loaded in order below.
// They share one global scope (like <script> tags in a page), so everything behaves exactly as when it was one file.
// Version bumps still go here.

'use strict';

globalThis.SERVER_VERSION = 'v1.0.257';   // v1.0.257 (2026-12-10): bot-only fights hold the result 6 s; bot no longer force-skips after a Healing Shrine heal. v1.0.256 (2026-12-09): staggered battle dice are the default for every game. v1.0.255 (2026-12-09): bump for board v0.8.38. v1.0.254 (2026-12-09): bump for board v0.8.37. v1.0.253 (2026-12-09): bump for board v0.8.36 / player v0.6.42. v1.0.252 (2026-12-08): battle effects carry the strike they belong to (lastBattle.effects[].strike). v1.0.251 (2026-12-08): bump for board v0.8.34 / player v0.6.40. v1.0.250 (2026-12-08): bump for board v0.8.33. v1.0.249 (2026-12-08): bump for board v0.8.32. v1.0.248 (2026-12-08): bump for board v0.8.31. v1.0.247 (2026-12-08): staggered — the result holds until both fighters tap Got it (battle_ack). v1.0.246 (2026-12-08): staggered — 2.4 s beat after each round's last die before the strike is revealed. v1.0.245 (2026-12-08): staggered — Attack goes straight to the fight screen (no held preview); round 1 is rolled there. v1.0.244 (2026-12-08): bump for board v0.8.28. v1.0.243 (2026-12-08): bump for board v0.8.27 / player v0.6.38. v1.0.242 (2026-12-08): bump for board v0.8.26 / player v0.6.37. v1.0.241 (2026-12-08): battleReveal.totals — total attack / defense per revealed die. v1.0.240 (2026-12-08): lastBattle.strikes on every battle with each strike's formula amounts (calc {atk, def, dmg}). v1.0.239 (2026-12-08): staggered REVEAL — one round (2 taps) per strike, Flurry round, Stormtalon flip. v1.0.238 (2026-12-08): staggered battle dice behind G.diceOrder (default 'together'), set_dice_order, debug labfight (Battle Lab v2.0)
// was 'v1.0.237';   // the one version to bump each release (HTML ?v= tags follow it automatically since v1.0.233). History: CLAUDE.md → Current versions.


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
