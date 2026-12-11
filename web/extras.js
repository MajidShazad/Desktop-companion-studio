/* Streamies new cat — extras: a dynamic tail with styles, and a whole-character silhouette behind everything.
   Tail: a jointed chain behind the body. Each joint springs toward a rest curve (the style) plus a travelling wave,
   so it lags, overshoots and reacts to body motion. Mood comes from what the cat is doing (wag when happy, flick when
   annoyed, puff + straight up when scared, slow curl when sleepy, faster when typing).
   Silhouette: plain shapes that copy the live geometry every frame, filled with one colour and widened by a stroke. */
(() => {
  const NC = window.NewCat; if (!NC) return;
  const { svg, el, defs } = NC, $ = id => document.getElementById(id), INK = '#180E0D';
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rad = d => d * Math.PI / 180;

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
  let T = { ...TD };
  const N = 18, ROOT = [1185, 1430], R0 = 34;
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
    const side = T.side === 'left' ? -1 : 1, len = 540 * T.length * st.len, seg = len / (N - 1);
    const bs = ST.bodyShape || [1, 1], root = [1021 + (ROOT[0] - 1021) * side * bs[0] + p.body.x * .55 + T.x, 1667 + (ROOT[1] - 1667) * bs[1] + p.body.y + T.y];
    const pts = [root]; let prev = 0;
    for (let i = 0; i < N - 1; i++) {
      const s = i / (N - 1), j = J[i];
      let rest = st.dir(s) * T.curl - 10 * (1 - T.curl);
      rest = lerp(rest, -85 - 8 * s, mood.lift * .7);                                   // scared / happy: tail goes up
      rest = lerp(rest, -25 - 25 * s, mood.droop * .6);                                  // sleepy: low and lazy, tucked behind her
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

  // ---------------------------------------------------------------- silhouette + outer outline behind the whole character
  // Two copies of the live shape: the coloured sticker border (offset / rotate / scale allowed) and a dark outer outline that
  // always hugs the cat. Both copy the geometry every frame: body, head, ears, arms, paws, tail (+ legs while she is held).
  const SD = { on: true, color: '#ffffff', thick: 16, x: 0, y: 0, rot: 0, scale: 1, opacity: 1, desk: false, ink: 0, inkAll: 1 };
  let SL = { ...SD };
  const strip = (n) => { n.removeAttribute('id'); n.removeAttribute('class'); n.removeAttribute('style'); n.removeAttribute('filter'); n.removeAttribute('clip-path'); n.removeAttribute('mask'); ['fill', 'stroke', 'stroke-width'].forEach(a => n.removeAttribute(a)); [...n.querySelectorAll('*')].forEach(x => { if (x.matches('image,linearGradient,radialGradient,text')) { x.remove(); return; } ['id', 'class', 'style', 'fill', 'stroke', 'stroke-width', 'filter', 'clip-path', 'mask', 'opacity'].forEach(a => x.removeAttribute(a)); }); return n; };
  const world = $('Layer_1'), HE = $('head');
  function mkSil(id) {
    const root = el('g', { id, 'pointer-events': 'none' }); world.before(root);
    const o = { root, tail: el('path', {}, root), body: el('g', {}, root), head: el('g', {}, root), arm: {}, paw: {}, clones: {} };
    const bc = $('body').cloneNode(true); o.feet = [...bc.querySelectorAll('.feet')]; o.bodyIn = strip(bc); o.body.appendChild(o.bodyIn);
    o.headIn = strip($('head').cloneNode(true)); o.head.appendChild(o.headIn); o.ear = { L: el('path', {}, o.head), R: el('path', {}, o.head) };
    for (const s of ['L', 'R']) { o.arm[s] = el('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, root); o.paw[s] = el('g', {}, root); }
    o.desk = el('g', {}, root); o.desk.appendChild(strip($('pad').cloneNode(true))); o.desk.appendChild(strip($('keyboard').cloneNode(true))); o.mouse = el('g', {}, o.desk); o.mouse.appendChild(strip($('mouseG').cloneNode(true)));
    root.insertBefore(o.desk, root.firstChild);
    return o;
  }
  const SIL = mkSil('charSil'), INKS = mkSil('charInk');
  function poseClone(o, a) {
    const key = a.shown; if (!key) return null;
    if (!o.clones[key]) { const c = strip(a.poses[key].g.cloneNode(true)); c.removeAttribute('data-pose'); c.style.display = ''; o.clones[key] = c; }
    return o.clones[key];
  }
  const live = id => { const e = $(id); return e ? e.getAttribute('transform') || '' : ''; };
  function draw(o, w, color, extra) {
    const r = o.root; r.setAttribute('fill', color); r.setAttribute('stroke', color); r.setAttribute('stroke-width', w * 2); r.setAttribute('stroke-linejoin', 'round');
    o.tail.setAttribute('d', T.on ? tailOutline : '');
    o.body.setAttribute('transform', live('bodyG')); o.bodyIn.setAttribute('transform', live('body'));
    const held = !!(NC.ST.grab && NC.ST.grab.legs > .05); o.feet.forEach(f => { f.style.display = held ? '' : 'none'; if (f.parentNode !== o.bodyIn) o.bodyIn.appendChild(strip(f)); });
    if (held) { const lf = document.querySelectorAll('#body .feet'); o.feet.forEach((f, i) => lf[i] && f.setAttribute('transform', lf[i].getAttribute('transform') || '')); }
    o.head.setAttribute('transform', live('headG')); o.headIn.setAttribute('transform', live('head')); o.headIn.setAttribute('rx', HE.getAttribute('rx')); o.headIn.setAttribute('ry', HE.getAttribute('ry'));
    for (const s of ['L', 'R']) {
      o.ear[s].setAttribute('d', $('ear' + s).getAttribute('d')); o.ear[s].setAttribute('transform', live('ear' + s + 'G'));
      const a = NC.A[s]; o.arm[s].setAttribute('d', a.d || ''); o.arm[s].setAttribute('stroke-width', (+a.ink.getAttribute('stroke-width') || 101) + w * 2);
      const c = poseClone(o, a); if (c && c.parentNode !== o.paw[s]) { o.paw[s].innerHTML = ''; o.paw[s].appendChild(c); }
      o.paw[s].setAttribute('transform', a.pawG.getAttribute('transform') || ''); o.paw[s].setAttribute('stroke-width', (w * 2 / (a.ps ? a.ps.s : 2.3)).toFixed(2));
    }
    o.desk.style.display = extra ? '' : 'none'; o.mouse.setAttribute('transform', live('mouseG'));
    r.setAttribute('transform', (NC.ST.worldT || '') + (o === SIL ? ` translate(${SL.x} ${SL.y}) translate(1021 1150) rotate(${SL.rot}) scale(${SL.scale}) translate(-1021 -1150)` : ''));
  }
  function silTick() {
    SIL.root.style.display = SL.on ? '' : 'none'; if (SL.on) { draw(SIL, SL.thick + (SL.ink || 0), SL.color, SL.desk); SIL.root.setAttribute('opacity', SL.opacity); }
    INKS.root.style.display = SL.ink > 0 ? '' : 'none'; if (SL.ink > 0) draw(INKS, SL.ink, INK, SL.desk);
  }
  NC.hooks.push(silTick);

  // ---------------------------------------------------------------- outline thickness for every ink line of the scene
  let INKED = null;
  function setInkAll(k) {
    if (!INKED) { INKED = []; for (const e of world.querySelectorAll('*')) { if (e.closest('#chair,#deskProp,defs')) continue; const cs = getComputedStyle(e); if (/^rgb\(24, 14, 13\)/.test(cs.stroke)) { const w = parseFloat(cs.strokeWidth); if (w > 0) INKED.push([e, w]); } } }
    for (const [e, w] of INKED) e.style.strokeWidth = (w * k).toFixed(2);
    NC.ST.inkK = k; tLine.setAttribute('stroke-width', 11 * k);
  }

  NC.tail = { get settings() { return T; }, set(o) { T = { ...T, ...o }; }, flick(k) { for (let i = 0; i < N; i++) J[i].vel += (k || 1) * 7 * Math.sin(i * .5) * (i / N); }, STYLES };
  NC.sil = { get settings() { return SL; }, set(o) { SL = { ...SL, ...o }; if (Math.abs((SL.inkAll ?? 1) - (NC.ST.inkK ?? 1)) > .001 || !INKED) setInkAll(SL.inkAll ?? 1); } };
})();
