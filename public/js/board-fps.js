// board-fps.js v1.0 (2026-11-26, board v0.8.5) — frame counter for playtests.
// Toggle: ⚙ Sound settings → "Frame counter" (saved per screen in localStorage 'sg_fps').
// Shows, for the last second: frames per second, the slowest frame (ms), how many frames took over 50 ms
// (a visible stutter), and how many full board redraws ran plus the slowest one.
// Loaded last on board.html so its render() wrapper times the whole redraw (hop + dial hooks included).
(function () {
  const KEY = 'sg_fps';
  let on = false, box = null, raf = 0;
  let frames = 0, worst = 0, janks = 0, last = 0, winStart = 0;
  let renders = 0, renderWorst = 0;
  try { on = localStorage.getItem(KEY) === '1'; } catch (e) {}

  if (typeof render === 'function') {
    const _r = render;
    render = function () {
      if (!on) return _r.apply(this, arguments);
      const t0 = performance.now();
      try { return _r.apply(this, arguments); }
      finally { const ms = performance.now() - t0; renders++; if (ms > renderWorst) renderWorst = ms; }
    };
  }

  function mkBox() {
    box = document.createElement('div');
    box.id = 'sg-fps';
    box.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99999;pointer-events:none;font:600 11px/1.35 ui-monospace,Consolas,monospace;'
      + 'background:rgba(8,8,18,.82);border:1px solid rgba(145,132,217,.45);border-radius:6px;padding:5px 8px;color:#e9e9ed;white-space:pre;';
    document.body.appendChild(box);
  }
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (last) { const d = now - last; frames++; if (d > worst) worst = d; if (d > 50) janks++; }
    last = now;
    if (!winStart) winStart = now;
    if (now - winStart >= 1000) {
      const fps = Math.round(frames * 1000 / (now - winStart));
      const col = fps >= 55 ? '#5dc97d' : fps >= 40 ? '#e0b050' : '#e05252';
      box.innerHTML = `<b style="color:${col}">${fps} FPS</b>  slowest ${Math.round(worst)} ms  stutters ${janks}\nredraws ${renders}/s  slowest ${Math.round(renderWorst)} ms`;
      frames = 0; worst = 0; janks = 0; renders = 0; renderWorst = 0; winStart = now;
    }
  }
  function start() { if (!box) mkBox(); box.style.display = ''; box.textContent = '… FPS'; last = 0; winStart = 0; if (!raf) raf = requestAnimationFrame(tick); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (box) box.style.display = 'none'; }

  window.BoardFPS = {
    get on() { return on; },
    set(v) { on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {} on ? start() : stop(); },
  };
  if (on) { if (document.body) start(); else document.addEventListener('DOMContentLoaded', start); }
})();
