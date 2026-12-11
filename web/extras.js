/* Streamies new cat — extras: a dynamic tail with styles, and a whole-character silhouette behind everything.
   Tail: a jointed chain behind the body. Each joint springs toward a rest curve (the style) plus a travelling wave,
   so it lags, overshoots and reacts to body motion. Mood comes from what the cat is doing (wag when happy, flick when
   annoyed, puff + straight up when scared, slow curl when sleepy, faster when typing).
   Silhouette: plain shapes that copy the live geometry every frame, filled with one colour and widened by a stroke. */
(() => {
  const NC = window.NewCat; if (!NC) return;
  const { svg, el, defs } = NC, $ = id => document.getElementById(id), INK = '#180E0D';
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rad = d => d * Math.PI / 180;
  const load = (k, d) => { try { return { ...d, ...(JSON.parse(localStorage.getItem(k) || 'null') || {}) }; } catch (e) { return { ...d }; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // ---------------------------------------------------------------- tail
  // style: rest curve as absolute direction (deg, 0 = right, -90 = up) along s 0..1, plus shape defaults
  const STYLES = {
    classic: { dir: s => -16 - 112 * s, len: 1, thick: 1, taper: .5, fluff: 0, label: 'Classic curve' },
    question: { dir: s => -22 - 258 * Math.pow(s, 1.35), len: 1.05, thick: .95, taper: .45, fluff: 0, label: 'Question mark' },
    hook: { dir: s => -40 - 40 * s + (s > .72 ? 150 * (s - .72) / .28 : 0), len: 1, thick: 1, taper: .45, fluff: 0, label: 'Hook tip' },
    fluffy: { dir: s => -22 - 98 * s, len: 1, thick: 1.45, taper: .35, fluff: .9, label: 'Fluffy' },
    thin: { dir: s => -12 - 128 * s, len: 1.2, thick: .62, taper: .6, fluff: 0, label: 'Long + thin' },
    short: { dir: s => -35 - 50 * s, len: .45, thick: 1.25, taper: .25, fluff: .35, label: 'Short bob' },
    wave: { dir: s => -45 + 40 * Math.sin(s * Math.PI * 2.2), len: 1.1, thick: .9, taper: .5, fluff: 0, label: 'S-wave' },
  };
  const TD = { on: true, style: 'classic', length: 1, thick: 1, taper: .5, curl: 1, sway: .6, speed: 1, fluff: 0, base: '#2B282C', tip: '#FCECDC', tipLen: .16, stripes: 0, stripeCol: '#5a5560', side: 'right', x: 0, y: 0, react: true };
  let T = load('streamies.tail.v1', TD);
  const N = 18, ROOT = [1270, 1400], R0 = 34;
  const tailG = el('g', { id: 'tail', 'pointer-events': 'none' }); $('bodyG').before(tailG);
  const tFill = el('path', {}, tailG), tTip = el('path', {}, tailG), tStr = el('path', {}, tailG), tSh = null, tLine = el('path', { fill: 'none', stroke: INK, 'stroke-width': 11, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, tailG);
  const J = Array.from({ length: N }, () => ({ off: 0, vel: 0 }));
  let phase = 0, lastLean = 0, mood = { amp: 1, speed: 1, puff: 0, lift: 0, droop: 0, thrash: 0 };
  // Catmull-Rom through points (closed) → smooth cubic path
  function smoothPath(P, closed = true) {
    const n = P.length, at = i => P[closed ? (i + n) % n : clamp(i, 0, n - 1)];
    let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      d += `C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d + (closed ? 'Z' : '');
  }
  function moodTarget() {
    const ST = NC.ST, c = ST.clip ? ST.clip.name : '', m = { amp: 1, speed: 1 + ST.energy * .8, puff: 0, lift: 0, droop: 0, thrash: 0 };
    if (!T.react) return m;
    if (/wave|pads|happy|love|blep|ok|poke/.test(c)) { m.amp = 1.8; m.speed = 2.4; m.lift = .4; }
    if (/annoyed|drum/.test(c)) { m.thrash = 1; m.speed = 3; m.amp = 1.3; }
    if (/scared/.test(c)) { m.puff = 1; m.lift = 1; m.amp = .35; m.speed = 4; }
    if (/bored|sleepy/.test(c)) { m.amp = 1.2; m.speed = .45; m.droop = .5; }
    if (ST.sleep > .3) { m.amp = .25; m.speed = .35; m.droop = 1; }
    return m;
  }
  let tailOutline = '';
  function tick(p) {
    if (!T.on) { tailG.style.display = 'none'; tailOutline = ''; return; } tailG.style.display = '';
    const ST = NC.ST, dt = 16.7 * ST.speed, st = STYLES[T.style] || STYLES.classic, mt = moodTarget();
    for (const k in mood) mood[k] = lerp(mood[k], mt[k], .06);
    phase += dt / 1000 * Math.PI * 2 * .32 * T.speed * mood.speed;
    const lean = p.body.x, dLean = lean - lastLean; lastLean = lean;
    const side = T.side === 'left' ? -1 : 1, len = 600 * T.length * st.len, seg = len / (N - 1);
    const bs = ST.bodyShape || [1, 1], root = [1021 + (ROOT[0] - 1021) * side * bs[0] + p.body.x * .55 + T.x, 1667 + (ROOT[1] - 1667) * bs[1] + p.body.y + T.y];
    const pts = [root]; let prev = 0;
    for (let i = 0; i < N - 1; i++) {
      const s = i / (N - 1), j = J[i];
      let rest = st.dir(s) * T.curl - 10 * (1 - T.curl);
      rest = lerp(rest, -85 - 8 * s, mood.lift * .7);                                   // scared / happy: tail goes up
      rest = lerp(rest, 25 + 30 * s, mood.droop * .6);                                  // sleepy: low and lazy
      const amp = T.sway * 16 * mood.amp * (.25 + .75 * s), wave = Math.sin(phase - i * .42) * amp + (mood.thrash ? Math.sin(phase * 2.3 - i * .9) * 14 * s * mood.thrash : 0);
      const target = wave;
      j.vel += (target - j.off) * .12 - j.vel * .18 - dLean * 1.6 * s;                    // spring, damping, inertia from the body
      j.off += j.vel;
      let dir = rest + j.off; if (side < 0) dir = 180 - dir;
      const a = rad(dir); pts.push([pts[i][0] + Math.cos(a) * seg, pts[i][1] + Math.sin(a) * seg]);
    }
    const thick = R0 * T.thick * st.thick * (1 + mood.puff * .45), taper = T.taper ?? st.taper, fluff = Math.max(T.fluff, st.fluff) + mood.puff * .6;
    const R = s => thick * (1 - taper * s) * (1 + fluff * .16 * Math.sin(s * 47 + 1.3)) * (s > .93 ? Math.sqrt(Math.max(.05, (1 - s) / .07)) * .5 + .5 : 1);
    const C = NC.contour, { pts: out } = C.tubeOutline(pts, R);
    tailOutline = smoothPath(out);
    tFill.setAttribute('d', tailOutline); tFill.setAttribute('fill', NC.skin ? NC.skin.paint(T.base, 'fur') : T.base);
    tLine.setAttribute('d', tailOutline);
    // tip colour and stripes: sub-ranges of the same tube
    const sub = (s0, s1) => { const i0 = Math.floor(s0 * (N - 1)), i1 = Math.ceil(s1 * (N - 1)), part = pts.slice(i0, i1 + 1); if (part.length < 2) return ''; const Rs = s => R(s0 + (s1 - s0) * s) * 1.02; return smoothPath(C.tubeOutline(part, Rs, s0 > 0).pts); };
    tTip.setAttribute('d', T.tipLen > .01 ? sub(1 - T.tipLen, 1) : ''); tTip.setAttribute('fill', T.tip);
    let sd = ''; for (let k = 1; k <= T.stripes; k++) { const c = .12 + (k / (T.stripes + 1)) * (.86 - T.tipLen) ; sd += sub(c - .025, c + .025); }
    tStr.setAttribute('d', sd); tStr.setAttribute('fill', T.stripeCol);
    if (tSh) C.drawShade(tSh, out, 1, 1, null);
  }
  NC.hooks.push(tick);

  // ---------------------------------------------------------------- silhouette behind the whole character
  const SD = { on: true, color: '#ffffff', thick: 16, x: 0, y: 0, rot: 0, scale: 1, opacity: 1, desk: false };
  let SL = load('streamies.sil.v1', SD);
  const silRoot = el('g', { id: 'charSil', 'pointer-events': 'none' }); (defs.nextSibling ? svg.insertBefore(silRoot, defs.nextSibling) : svg.appendChild(silRoot));
  const strip = (n) => { n.removeAttribute('id'); n.removeAttribute('class'); n.removeAttribute('style'); n.removeAttribute('filter'); n.removeAttribute('clip-path'); n.removeAttribute('mask'); ['fill', 'stroke', 'stroke-width'].forEach(a => n.removeAttribute(a)); [...n.querySelectorAll('*')].forEach(x => { if (x.matches('.toonImg,.toonV,image,linearGradient,radialGradient,text')) { x.remove(); return; } ['id', 'class', 'style', 'fill', 'stroke', 'stroke-width', 'filter', 'clip-path', 'mask', 'opacity'].forEach(a => x.removeAttribute(a)); }); return n; };
  const sTail = el('path', {}, silRoot), sBody = el('g', {}, silRoot), sHead = el('g', {}, silRoot);
  { const bc = $('body').cloneNode(true); bc.querySelectorAll('.feet').forEach(n => n.remove()); sBody.appendChild(strip(bc)); }   // feet are hidden in the desk scene
  const sHeadE = strip($('head').cloneNode(true)); sHead.appendChild(sHeadE);
  const sEar = { L: el('path', {}, sHead), R: el('path', {}, sHead) };
  const sArm = {}, sPaw = {}, poseClones = {};
  for (const s of ['L', 'R']) { sArm[s] = el('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, silRoot); sPaw[s] = el('g', {}, silRoot); }
  const desk = el('g', {}, silRoot); desk.appendChild(strip($('pad').cloneNode(true))); const sKb = strip($('keyboard').cloneNode(true)); desk.appendChild(sKb); const sMouse = el('g', {}, desk); sMouse.appendChild(strip($('mouseG').cloneNode(true)));
  silRoot.insertBefore(desk, silRoot.firstChild);
  function poseClone(a) {
    const key = a.shown; if (!key) return null;
    if (!poseClones[key]) { const c = strip(a.poses[key].g.cloneNode(true)); c.removeAttribute('data-pose'); c.style.display = ''; poseClones[key] = c; }
    return poseClones[key];
  }
  function silTick() {
    if (!SL.on) { silRoot.style.display = 'none'; return; } silRoot.style.display = '';
    silRoot.setAttribute('transform', `translate(${SL.x} ${SL.y}) translate(1021 1150) rotate(${SL.rot}) scale(${SL.scale}) translate(-1021 -1150)`);
    silRoot.setAttribute('fill', SL.color); silRoot.setAttribute('stroke', SL.color); silRoot.setAttribute('stroke-width', SL.thick * 2); silRoot.setAttribute('stroke-linejoin', 'round'); silRoot.setAttribute('opacity', SL.opacity);
    sTail.setAttribute('d', tailOutline);
    sBody.setAttribute('transform', $('bodyG').getAttribute('transform') || '');
    sHead.setAttribute('transform', $('headG').getAttribute('transform') || '');
    sHeadE.setAttribute('transform', $('head').getAttribute('transform') || '');
    for (const s of ['L', 'R']) {
      sEar[s].setAttribute('d', $('ear' + s).getAttribute('d')); sEar[s].setAttribute('transform', $('ear' + s + 'G').getAttribute('transform') || '');
      const a = NC.A[s]; sArm[s].setAttribute('d', a.d || ''); sArm[s].setAttribute('stroke-width', 92 + SL.thick * 2);
      const c = poseClone(a); if (c && c.parentNode !== sPaw[s]) { sPaw[s].innerHTML = ''; sPaw[s].appendChild(c); }
      sPaw[s].setAttribute('transform', a.pawG.getAttribute('transform') || ''); sPaw[s].setAttribute('stroke-width', (SL.thick * 2 / (a.ps ? a.ps.s : 2.3)).toFixed(2));
    }
    desk.style.display = SL.desk ? '' : 'none'; sMouse.setAttribute('transform', $('mouseG').getAttribute('transform') || '');
  }
  NC.hooks.push(silTick);

  // ---------------------------------------------------------------- panels
  function panel(id, schema, get, set, key) {
    const UI = $(id); if (!UI) return;
    const row = (label, html) => `<div class="row"><label>${label}</label>${html}</div>`;
    UI.innerHTML = schema.map(f => f.p ? `<p>${f.p}</p>` : f.t === 'range' ? row(f.l, `<input type="range" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}"><output data-o="${f.k}"></output>`)
      : f.t === 'color' ? row(f.l, `<input type="color" data-k="${f.k}">`) : f.t === 'check' ? row(f.l, `<input type="checkbox" data-k="${f.k}">`)
      : row(f.l, `<select data-k="${f.k}">${f.o.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`)).join('');
    const sync = () => { const o = get(); UI.querySelectorAll('[data-k]').forEach(i => { const k = i.dataset.k; if (i.type === 'checkbox') i.checked = !!o[k]; else i.value = o[k]; const out = UI.querySelector(`[data-o="${k}"]`); if (out) out.textContent = (+o[k]).toFixed(i.step >= 1 ? 0 : 2); }); };
    UI.addEventListener('input', e => { const i = e.target, k = i.dataset.k; if (!k) return; const o = get(); o[k] = i.type === 'checkbox' ? i.checked : (i.type === 'range' ? +i.value : i.value); set(o, k); store(key, o); sync(); });
    sync(); return sync;
  }
  const tailSync = panel('tailUI', [
    { k: 'on', l: 'Show tail', t: 'check' },
    { k: 'style', l: 'Style', o: Object.entries(STYLES).map(([k, v]) => [k, v.label]) },
    { k: 'length', l: 'Length', t: 'range', min: .3, max: 1.6, step: .05 }, { k: 'thick', l: 'Thickness', t: 'range', min: .4, max: 2, step: .05 },
    { k: 'taper', l: 'Taper', t: 'range', min: 0, max: .8, step: .05 }, { k: 'curl', l: 'Curl', t: 'range', min: 0, max: 1.6, step: .05 },
    { k: 'fluff', l: 'Fluff', t: 'range', min: 0, max: 1, step: .05 },
    { k: 'sway', l: 'Sway amount', t: 'range', min: 0, max: 2, step: .05 }, { k: 'speed', l: 'Sway speed', t: 'range', min: .2, max: 3, step: .05 },
    { k: 'react', l: 'React to mood', t: 'check' },
    { k: 'base', l: 'Colour', t: 'color' }, { k: 'tip', l: 'Tip colour', t: 'color' }, { k: 'tipLen', l: 'Tip length', t: 'range', min: 0, max: .5, step: .01 },
    { k: 'stripes', l: 'Stripes', t: 'range', min: 0, max: 8, step: 1 }, { k: 'stripeCol', l: 'Stripe colour', t: 'color' },
    { k: 'side', l: 'Side', o: [['right', 'Right'], ['left', 'Left']] },
    { k: 'x', l: 'Move left / right', t: 'range', min: -150, max: 150, step: 1 }, { k: 'y', l: 'Move up / down', t: 'range', min: -150, max: 150, step: 1 },
  ], () => T, (o, k) => { if (k === 'style') { const s = STYLES[o.style]; o.taper = s.taper; o.fluff = s.fluff; } T = o; }, 'streamies.tail.v1');
  panel('silUI', [
    { k: 'on', l: 'Show silhouette', t: 'check' }, { k: 'color', l: 'Colour', t: 'color' },
    { k: 'thick', l: 'Thickness', t: 'range', min: 0, max: 60, step: 1 }, { k: 'opacity', l: 'Opacity', t: 'range', min: .1, max: 1, step: .05 },
    { k: 'x', l: 'Offset X', t: 'range', min: -120, max: 120, step: 1 }, { k: 'y', l: 'Offset Y', t: 'range', min: -120, max: 120, step: 1 },
    { k: 'rot', l: 'Rotation', t: 'range', min: -30, max: 30, step: .5 }, { k: 'scale', l: 'Scale', t: 'range', min: .8, max: 1.3, step: .01 },
    { k: 'desk', l: 'Include desk', t: 'check' },
  ], () => SL, o => { SL = o; }, 'streamies.sil.v1');
  NC.tail = { get settings() { return T; }, set(o) { T = { ...T, ...o }; tailSync && tailSync(); }, STYLES };
  NC.sil = { headEl: sHeadE, get settings() { return SL; }, set(o) { SL = { ...SL, ...o }; } };
})();
