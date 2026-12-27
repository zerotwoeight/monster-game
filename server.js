// ─── Summon Board Game — Local Multiplayer Server ────────────────────────────
// Run: node server.js
// Players connect to http://<your-ip>:3000/player
// Board view:  http://<your-ip>:3000/board
// ─────────────────────────────────────────────────────────────────────────────

// v1.0.139 (L2): the server code now lives in server/ in ten files, loaded in order below.
// They share one global scope (like <script> tags in a page), so everything behaves exactly as when it was one file.
// Version bumps still go here.

'use strict';

globalThis.SERVER_VERSION = 'v1.0.291';   // v1.0.291 (2026-12-27): release bump for the clients (server code unchanged). History: CLAUDE.md.
// The one version to bump each release (every ?v= tag follows it). History: CLAUDE.md.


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
