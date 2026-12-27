// perf-log.js v1.0 (2026-12-25) — frame rate, sound and device details in the server's game log.
// Board and phone both load it. Nothing is shown on screen; the on-screen counter is board-fps.js (⚙ → Frame counter).
//   📊 BOARD: device iPad Safari 1180x820 @2 · solo · effects full · volume fixed
//   📊 BOARD: frames 41 fps (slowest 240ms in fight, stutters 22 | fight 28, shop 55, roll 44)      once a minute
//   📊 BOARD: sounds 34 (blocked 0, audio running)                                                  once a minute
(function () {
  const board = typeof SG_BOARD_VERSION !== 'undefined', EVERY = 60000;
  const phase = () => { try { return (G && G.phase) || ''; } catch (e) { return ''; } };
  const report = (kind, ms, extra) => { try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ action: 'client_perf', kind, ms: Math.round(ms), phase: phase(), extra: extra || '' })); return true; } } catch (e) {} return false; };
  // phones: 10 s of every 30 s is enough and spares the battery; in Play Solo / Desktop Mode the board's own numbers cover the page
  const sampling = () => board || (!document.getElementById('desktop-wrapper') && performance.now() % 30000 < 10000);
  const group = p => p.startsWith('resolve:battle') ? 'fight' : p.startsWith('resolve:wildcard') ? 'wild card' : p.startsWith('sanction') ? 'sanction'
    : p === 'resolve:round_callout' ? 'callout' : p === 'resolve:turn_summary' ? 'turn start' : p.startsWith('resolve:') ? 'landing' : p || 'join';
  let S, last = 0, at = performance.now();
  const reset = () => { S = { n: 0, t: 0, worst: 0, where: '', janks: 0, by: {} }; };
  reset();
  function frame(now) {
    const d = now - last;
    if (last && d < 5000 && !document.hidden) {   // longer gaps = tab hidden or screen off
      const g = group(phase()), b = S.by[g] || (S.by[g] = [0, 0]);
      S.n++; S.t += d; b[0]++; b[1] += d; if (d > 50) S.janks++; if (d > S.worst) { S.worst = d; S.where = g; }
    }
    last = now; next();
  }
  function next() { if (sampling()) requestAnimationFrame(frame); else { last = 0; setTimeout(next, 1000); } }
  next();
  document.addEventListener('visibilitychange', () => { last = 0; });

  function device() {
    const u = navigator.userAgent, touch = navigator.maxTouchPoints > 1;
    const dev = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && touch) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Macintosh/.test(u) ? 'Mac' : 'other';
    const br = /Edg\//.test(u) ? 'Edge' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Safari/.test(u) ? 'Safari' : 'browser';
    let fixed = false; try { const a = new Audio(); a.volume = .5; fixed = a.volume !== .5; } catch (e) {}   // iPhone / iPad ignore a page's volume for <audio> (the music)
    const q = new URLSearchParams(location.search), mode = q.get('solo') === '1' || q.get('solo') && !board ? 'solo' : document.getElementById('desktop-wrapper') || q.get('embed') === 'true' ? 'desktop mode' : board ? 'full board' : 'phone';
    return [`${dev} ${br} ${innerWidth}x${innerHeight} @${+(window.devicePixelRatio || 1).toFixed(2)}`, mode, window.BoardFX ? 'effects ' + (BoardFX.level === 'reduced' ? 'low' : 'full') : '', fixed ? 'volume fixed' : ''].filter(Boolean).join(' · ');
  }
  let sent = false, told = false, seen = { played: 0, blocked: 0 };
  setInterval(() => {
    if (!sent && phase()) sent = report('device', 0, device());
    const a = SGAudio.stats;
    if (!told && a.blocked && phase() && phase() !== 'lobby') told = report('sound blocked', a.blocked, a.lastBlocked + ', audio ' + SGAudio.state());   // straight away, once
    if (performance.now() - at < EVERY) return; at = performance.now();
    if (S.n > 30 && phase()) {
      const by = Object.entries(S.by).filter(([, b]) => b[1] > 1500).map(([g, b]) => [g, Math.round(b[0] * 1000 / b[1])]).sort((x, y) => x[1] - y[1]);
      report('frames', S.n * 1000 / S.t, `slowest ${Math.round(S.worst)}ms in ${S.where}, stutters ${S.janks} | ${by.map(b => b.join(' ')).join(', ')}`);
    }
    reset();
    const p = a.played - seen.played, b = a.blocked - seen.blocked; seen = { played: a.played, blocked: a.blocked };
    if (p || b) report('sounds', p, `blocked ${b}, audio ${SGAudio.state()}`);
  }, 2000);
  window.SGPerf = { get now() { return S; } };
})();
