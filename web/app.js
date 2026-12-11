/* Streamies Studio 5 — overlay glue: settings from the app, global keyboard / mouse, drag, green screen, stats.
   The same page runs as the desktop overlay (in the app) and as the live preview inside the control panel (iframe). */
(() => {
  const NC = window.NewCat, ST = NC.ST, Sc = window.Schema, API = window.catAPI;
  const PREVIEW = window.top !== window, APP = !!API && !PREVIEW;
  document.documentElement.classList.toggle('preview', PREVIEW);
  ST.noDomKeys = APP || PREVIEW;            // keys come from the app's global hook (or from the panel for the preview)
  ST.noStagePointer = APP;                  // on the desktop the mouse is followed globally; pointer on the cat is for dragging
  ST.autoSleep = true;
  let S = null, green = false;
  const setGreen = v => { green = !!v; document.documentElement.classList.toggle('green', green); };
  function apply(raw) {
    const st = Sc.upgrade(raw).state; S = st; const c = st.cats[0], b = c.behave;
    NC.skin.set(c.skin, true); NC.looks.set(c.look); NC.tail.set(c.tail); NC.sil.set(c.sil);
    if (ST.mode !== b.hands) NC.setMode(b.hands);
    ST.idleVar = b.idleVar; ST.disabled = new Set(b.idleOff || []); ST.autoSleep = b.autoSleep; ST.sleepT = Math.max(.25, b.sleepMin) * 60000;
    ST.speed = b.speed; ST.keyFx = b.keyFx; ST.mouseFx = b.mouseFx; ST.follow = b.follow;
    if (!PREVIEW) setGreen(st.ui && st.ui.greenscreen);
  }
  // ---- input (global hook in the app, forwarded by the panel in the preview)
  const kpm = [];
  function input(m) {
    if (!m) return;
    if (m.t === 'k' && m.code) {
      if (m.d) { if (ST.held.has(m.code)) return; NC.press(m.code); if (APP) countKey(); }
      else NC.release(m.code);
    } else if (m.t === 'm' && ST.follow !== false && !PREVIEW) {
      const w = m.w || screen.width, h = m.h || screen.height;
      ST.mouseGoal = [-30 + 190 * Math.max(0, Math.min(1, m.x / w)), -28 + 52 * Math.max(0, Math.min(1, m.y / h))];
      const cx = window.screenX + innerWidth / 2, cy = window.screenY + innerHeight * .36;
      ST.cursor = [Math.max(-26, Math.min(26, (m.x - cx) / 520 * 26)), Math.max(-16, Math.min(16, (m.y - cy) / 380 * 16))];
    } else if (m.t === 'b' && m.d) { ST.click = 1; NC.mouseFx('click', m.b === 2 ? 'R' : 'L'); ST.lastInput = performance.now(); if (ST.sleep > 0) NC.play('wake'); }
    else if (m.t === 'w') { ST.scroll = 1; NC.mouseFx('scroll', (m.dy || 0) > 0 ? 1 : -1); ST.lastInput = performance.now(); }
    else if (m.t === 'bg') setGreen(!green);
  }
  // ---- stats for achievements (desktop only; the preview never counts)
  let pend = { keys: 0, night: 0 };
  function countKey() { const now = Date.now(); kpm.push(now); while (kpm.length && kpm[0] < now - 60000) kpm.shift(); pend.keys++; const h = new Date().getHours(); if (h >= 2 && h < 5) pend.night++; pend.peak = Math.max(pend.peak || 0, kpm.length); }
  let lastClips = 0, lastT = performance.now();
  if (APP) setInterval(() => {
    const now = performance.now(), dt = now - lastT; lastT = now; const clips = (ST.clipCount || 0) - lastClips; lastClips = ST.clipCount || 0;
    const day = new Date().toISOString().slice(0, 10);
    Sc.writeStats(s => { if (pend.keys) s.days[day] = (s.days[day] || 0) + pend.keys; s.night += pend.night; s.peakKpm = Math.max(s.peakKpm, pend.peak || 0); s.clips += clips; if (ST.sleep > .9) s.sleepMs += dt; });
    pend = { keys: 0, night: 0 };
  }, 10000);
  // ---- drag the cat (desktop)
  if (APP) {
    const stage = document.getElementById('stage'); let drag = false;
    stage.addEventListener('pointerdown', e => { if (e.button !== 0) return; drag = true; stage.setPointerCapture(e.pointerId); API.drag('start', e.screenX, e.screenY); });
    stage.addEventListener('pointermove', e => { if (drag) API.drag('move', e.screenX, e.screenY); });
    const end = e => { if (!drag) return; drag = false; API.drag('end', e.screenX, e.screenY); };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    stage.addEventListener('dblclick', () => NC.play('love'));
  }
  addEventListener('catlevel', () => NC.play('love'));
  // ---- wiring
  if (APP) { API.onConfig(apply); API.onInput(input); API.onTest(n => NC.play(n)); API.ready(); }
  else if (PREVIEW) {
    addEventListener('message', e => { const d = e.data || {}; if (d.t === 'cfg') apply(d.state); else if (d.t === 'play') NC.play(d.n); else if (d.t === 'input') input(d.m); else if (d.t === 'demo') d.n ? NC.runDemo(d.n) : NC.stopDemo(); else if (d.t === 'mode') NC.setMode(d.n); });
    parent.postMessage({ t: 'ready' }, '*');
  } else { ST.noDomKeys = false; apply(null); }
})();
