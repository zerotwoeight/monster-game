// board-battledice.js v1.3 (2026-12-10, board v0.8.40: 'together' preview removed; _bdFight + pairHtml stay) · board-battledice.js v1.2 (2026-12-08, board v0.8.24: staggered label — 'Rolling attack… / Waiting…') · v1.1 (2026-11-15, board v0.7.6): Rolling… sits under the name, absolute, no layout shift · v1.0 (2026-11-14, board v0.6.94, server v1.0.159) — BATTLE DICE on the board.
// Each player rolls a black die (the hit they deal) and a white die (the hit they take). While they roll, the
// dice sit under the two cards in the battle preview; in the fight they ride beside the names with their modifiers.
// Self-contained: wraps render() to add the dice after each redraw; board-battle.js calls _bdFight() for the fight.
(function () {
  const TBL = () => (G && G.diceTables) || { black: [0.5, 0.9, 1, 1.1, 1.2, 1.5], white: [1.25, 1.1, 1, 0.9, 0.8, 0.6] };
  function pct(m, white) {
    const d = Math.round((m - 1) * 100);
    if (d === 0) return white ? 'no change' : 'no change';
    return (white ? 'takes ' : '') + (d > 0 ? '+' : '−') + Math.abs(d) + '%';
  }
  const word = (v, white) => white ? (v === 6 ? 'Braced' : v === 1 ? 'Exposed' : '') : (v === 6 ? 'Critical' : v === 1 ? 'Glancing' : '');
  function dieHtml(v, white, size, extra) {
    const hot = v === 6, cold = v === 1;
    const glow = v == null ? 'none' : white ? (hot ? '0 0 14px #7ee0a0' : cold ? '0 0 14px #e2685f' : 'none') : (hot ? '0 0 14px #ffd77a' : cold ? '0 0 14px #8f8aa8' : 'none');
    return `<span class="bd-die${v == null ? ' bd-wait' : ''}" data-v="${v == null ? '' : v}" style="display:inline-flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:${Math.round(size * .22)}px;`
      + `font:800 ${Math.round(size * .62)}px/1 Inter,system-ui,sans-serif;${white ? 'background:#f2efe6;color:#15131f;border:2px solid #c9c4b4;' : 'background:#15131f;color:#f2efe6;border:2px solid #5d5294;'}`
      + `box-shadow:${glow},0 2px 6px rgba(0,0,0,.6);${extra || ''}">${v == null ? '?' : v}</span>`;
  }

  // v1.3 (board v0.8.40): the 'together' preview (dice under each card while G.battleRoll was open) is gone — staggered is the only order

  // fight: small dice beside each name, with what they do
  window._bdFight = function (overlay, lb) {
    const dz = lb && lb.dice; if (!dz || !overlay) return;
    const t = TBL();
    const strip = (b, w) => `<span style="display:inline-flex;align-items:center;gap:5px;margin-left:8px;vertical-align:middle;letter-spacing:0;text-transform:none">`
      + dieHtml(b, false, 20) + `<span style="font:700 10px Inter,sans-serif;color:${b >= 4 ? '#ffd77a' : b === 1 ? '#e2685f' : '#b9b4d2'}">${pct(t.black[b - 1], false)}</span>`
      + dieHtml(w, true, 20) + `<span style="font:700 10px Inter,sans-serif;color:${w >= 4 ? '#7ee0a0' : w <= 2 ? '#e2685f' : '#b9b4d2'}">${pct(t.white[w - 1], true)}</span></span>`;
    const an = overlay.querySelector('#baAttSide > div'), dn = overlay.querySelector('#baDefSide > div');
    if (an) an.insertAdjacentHTML('beforeend', strip(dz.ab, dz.aw));
    if (dn) dn.insertAdjacentHTML('beforeend', strip(dz.db, dz.dw));
  };
})();
