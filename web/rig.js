/* Streamies new cat — rig v3.
   One renderer draws a full pose every frame; the engine builds that pose from layers:
   typing + mouse (paws) → idle life (breathe, blink, look, ears) → clips (keyframed animations) → sleep stages.
   Arms: 2-bone IK from the shoulders at the body sides. Paws: the user's drawn poses with skinned toe bones.
   Head: the user's drawn turn views (3/4, profile, mirrored), skinned 2-bone ears, lids, mouths, props. */
(() => {
  const NS = 'http://www.w3.org/2000/svg', $ = id => document.getElementById(id), svg = $('cat');
  const el = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
  const wrap = (id, ids, before) => { const g = el('g', { id }); (before || $(ids[0])).before(g); ids.forEach(i => g.appendChild($(i))); return g; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, eOut = t => 1 - (1 - t) * (1 - t);
  const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
  const deg = r => r * 180 / Math.PI, rad = d => d * Math.PI / 180, rnd = (a, b) => a + Math.random() * (b - a);
  const rot = ([x, y], a) => { const c = Math.cos(rad(a)), s = Math.sin(rad(a)); return [x * c - y * s, x * s + y * c]; };
  const rotP = (x, y, c, a) => { const k = Math.cos(a), s = Math.sin(a), dx = x - c[0], dy = y - c[1]; return [c[0] + dx * k - dy * s, c[1] + dx * s + dy * k]; };
  const INK = '#180E0D', PINK = '#EF8978';
  const defs = svg.querySelector('defs') || el('defs', {}, svg); svg.prepend(defs);
  let uid = 0;

  // ---------------------------------------------------------------- path skinning (ears, toes)
  function parsePath(d) {
    const t = d.match(/[a-zA-Z]|-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/g), out = []; let i = 0, cx = 0, cy = 0, sx = 0, sy = 0, cmd, lc = null;
    const n = () => +t[i++];
    while (i < t.length) {
      if (/[a-zA-Z]/.test(t[i])) cmd = t[i++];
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? cx : 0, oy = rel ? cy : 0;
      if (C === 'M') { cx = ox + n(); cy = oy + n(); sx = cx; sy = cy; out.push({ c: 'M', p: [cx, cy] }); cmd = rel ? 'l' : 'L'; lc = null; }
      else if (C === 'L') { cx = ox + n(); cy = oy + n(); out.push({ c: 'L', p: [cx, cy] }); lc = null; }
      else if (C === 'H') { cx = (rel ? cx : 0) + n(); out.push({ c: 'L', p: [cx, cy] }); lc = null; }
      else if (C === 'V') { cy = (rel ? cy : 0) + n(); out.push({ c: 'L', p: [cx, cy] }); lc = null; }
      else if (C === 'C') { const p = [ox + n(), oy + n(), ox + n(), oy + n(), ox + n(), oy + n()]; out.push({ c: 'C', p }); lc = [p[2], p[3]]; cx = p[4]; cy = p[5]; }
      else if (C === 'S') { const r = lc ? [2 * cx - lc[0], 2 * cy - lc[1]] : [cx, cy], p = [...r, ox + n(), oy + n(), ox + n(), oy + n()]; out.push({ c: 'C', p }); lc = [p[2], p[3]]; cx = p[4]; cy = p[5]; }
      else if (C === 'Z') { out.push({ c: 'Z', p: [] }); cx = sx; cy = sy; lc = null; }
      else throw new Error('path cmd ' + cmd);
    }
    return out;
  }
  function writeSkin(paths, fn) {
    for (const { e, s } of paths) {
      let d = '';
      for (const g of s) { if (g.c === 'Z') { d += 'Z'; continue; } const q = []; for (let i = 0; i < g.p.length; i += 2) { const [x, y] = fn(g.p[i], g.p[i + 1]); q.push(x.toFixed(1), y.toFixed(1)); } d += g.c + q.join(' '); }
      e.setAttribute('d', d);
    }
  }
  // 2-bone ear: root bone (whole ear) + tip bone (upper half); every point blends by its height along the ear
  function earRig(pathEls, headCx, mirror) {
    const paths = pathEls.map(e => ({ e, s: parsePath(e.getAttribute('d')) }));
    let apex = [0, 1e9]; paths[0].s.forEach(g => { for (let i = 0; i < g.p.length; i += 2) if (g.p[i + 1] < apex[1]) apex = [g.p[i], g.p[i + 1]]; });
    const xs = [], ys = []; paths[0].s.forEach(g => { for (let i = 0; i < g.p.length; i += 2) { xs.push(g.p[i]); ys.push(g.p[i + 1]); } });
    const bx = Math.min(...xs), bw = Math.max(...xs) - bx, by = Math.min(...ys), bh = Math.max(...ys) - by;
    const leftOfHead = bx + bw / 2 < headCx;
    const root = [bx + bw * (leftOfHead ? .62 : .38), by + bh * .9];
    const screenSide = (leftOfHead ? -1 : 1) * mirror;          // -1 = viewer-left ear
    return { paths, apex, root, mid: [lerp(root[0], apex[0], .5), lerp(root[1], apex[1], .5)], s: (leftOfHead ? -1 : 1), screenSide, last: '' };
  }
  function setEar(E, base, tip) {                                 // degrees, + = outward / back
    const key = base.toFixed(1) + ',' + tip.toFixed(1); if (E.last === key) return; E.last = key;
    base = clamp(base, -18, 34); const ab = rad(base * E.s), at = rad(tip * E.s), ax = E.apex[0] - E.root[0], ay = E.apex[1] - E.root[1], L2 = ax * ax + ay * ay;
    writeSkin(E.paths, (x, y) => { const u = ((x - E.root[0]) * ax + (y - E.root[1]) * ay) / L2; let p = rotP(x, y, E.mid, at * smooth(.35, .75, u)); return rotP(p[0], p[1], E.root, ab * smooth(.06, .38, u)); });
  }

  // ---------------------------------------------------------------- front face (the design itself)
  const head = wrap('headG', ['earR', 'earR_in', 'earL', 'earL_in', 'head', 'muzzle', 'mouth', 'nose', 'whL', 'whR', 'eyeR_ring', 'eyeL_ring', 'pupL', 'hlL', 'pupR', 'hlR']);
  const earRG = wrap('earRG', ['earR', 'earR_in']), earLG = wrap('earLG', ['earL', 'earL_in']);
  const eyeLG = wrap('eyeLG', ['eyeL_ring', 'pupL', 'hlL']), eyeRG = wrap('eyeRG', ['eyeR_ring', 'pupR', 'hlR']);
  const lookLG = wrap('lookL', ['pupL', 'hlL']), lookRG = wrap('lookR', ['pupR', 'hlR']);
  const faceF = el('g', { id: 'faceF' }); $('muzzle').before(faceF); ['muzzle', 'mouth', 'nose', 'whL', 'whR', 'eyeRG', 'eyeLG'].forEach(i => faceF.appendChild($(i)));
  const snoutF = el('g', { id: 'snout' }); faceF.insertBefore(snoutF, $('whL')); ['muzzle', 'mouth', 'nose'].forEach(i => snoutF.appendChild($(i)));
  const body = wrap('bodyG', ['body', 'body_bottom']);
  $('body_bottom').style.display = 'none';
  [...$('body').children].forEach(g => { const b = g.getBBox(); if (b.y > 1380 && b.height < 320) { g.classList.add('feet'); g.style.display = 'none'; } });   // feet: kept for the pick-up animation, hidden at the desk
  const mouse = wrap('mouseG', ['mouse_body', 'mouse_lines']);
  const headProps = el('g', { id: 'headProps' }, head);
  const HEAD_FILL = $('head').style.fill || getComputedStyle($('head')).fill;
  const ringOf = e => ({ cx: +e.getAttribute('cx'), cy: +e.getAttribute('cy'), rx: +e.getAttribute('rx'), ry: +e.getAttribute('ry') });
  const MC = [1021, 952];                                     // design mouth centre: alt mouths are drawn here and mapped per view

  // a face rig = everything expressions touch, for one view of the head
  function mkEye(g, look, ringEl, u, lidFill, mirror) {
    const r = ringOf(ringEl), id = 'lid' + (uid++), cp = el('clipPath', { id }, defs);
    el('ellipse', { cx: r.cx, cy: r.cy, rx: r.rx + 8 * u, ry: r.ry + 8 * u }, cp);
    const lg = el('g', { 'clip-path': `url(#${id})` }, g);
    const rect = el('rect', { x: r.cx - r.rx - 20 * u, width: 2 * r.rx + 40 * u, y: r.cy - r.ry, height: 0, style: `fill:${lidFill}` }, lg);
    const line = el('path', { fill: 'none', stroke: INK, 'stroke-width': 16 * u, 'stroke-linecap': 'round' }, lg);
    return { g, look, ...r, rect, line, u, mirror };
  }
  function mkFace(o) {
    const F = { ...o, closed: el('g', {}, o.feat), props: el('g', {}, o.feat), mouthAlt: el('g', {}, o.snout) };
    F.eyes = { L: mkEye(o.eyeL.g, o.eyeL.look, o.eyeL.ring, o.u, o.lidFill, o.mirror), R: mkEye(o.eyeR.g, o.eyeR.look, o.eyeR.ring, o.u, o.lidFill, o.mirror) };
    const mb = o.mouthEl.getBBox(); F.mouthPos = [mb.x + mb.width / 2, mb.y + mb.height * .35];
    F.mouthAlt.setAttribute('transform', `translate(${F.mouthPos[0]} ${F.mouthPos[1]}) scale(${o.u * o.msx * o.mirror} ${o.u}) translate(${-MC[0]} ${-MC[1]})`);
    return F;
  }
  const FRONT = mkFace({ name: 'front', root: null, feat: faceF, snout: snoutF, mouthEl: $('mouth'), u: 1, msx: 1, mirror: 1, lidFill: HEAD_FILL,
    eyeL: { g: eyeLG, look: lookLG, ring: $('eyeL_ring') }, eyeR: { g: eyeRG, look: lookRG, ring: $('eyeR_ring') },
    ears: { L: earRig([$('earL'), $('earL_in')], 1021, 1), R: earRig([$('earR'), $('earR_in')], 1021, 1) }, earG: { L: earLG, R: earRG }, wh: [$('whL'), $('whR')], yaw: 0 });
  FRONT.mouthAlt.setAttribute('transform', '');
  FRONT.parts = [earRG, earLG, $('head'), faceF];

  // ---------------------------------------------------------------- the user's drawn turn views
  const K = 1.677, VIEWS = { front: FRONT };
  for (const [name, src] of Object.entries(window.HEADS || {})) for (const mirror of [1, -1]) {
    const key = (mirror === 1 ? 'L' : 'R') + name.slice(1);           // L1 / L2 = turned to viewer-left, R1 / R2 mirrored
    const root = el('g', { 'data-view': key, style: 'display:none' }, head);
    root.innerHTML = src.svg.replace(/id="hv/g, `id="${key}hv`).replace(/url\(#hv/g, `url(#${key}hv`);
    const [cx, cy] = src.center;
    root.setAttribute('transform', `translate(1021 827.6) scale(${K * mirror} ${K}) translate(${-cx} ${-cy})`);
    const R = r => root.querySelector(`[data-role="${r}"]`);
    const feat = el('g', {}, root); R('earNear').before(feat);       // features move together for small turns
    ['muzzle', 'mouth', 'nose', 'eyeFar', 'eyeNear', 'whNear'].forEach(r => feat.appendChild(R(r)));
    const snout = el('g', {}, feat); feat.insertBefore(snout, R('muzzle')); ['muzzle', 'mouth', 'nose'].forEach(r => snout.appendChild(R(r)));
    const eye = r => { const g = R(r), look = el('g', {}, g); [...g.querySelectorAll('[data-part="pupil"],[data-part="hl"]')].forEach(x => look.appendChild(x)); return { g, look, ring: g.querySelector('[data-part="ring"]') }; };
    const far = eye('eyeFar'), near = eye('eyeNear');
    const headFill = R('head').lastElementChild.style.fill;
    const earPaths = r => [...R(r).querySelectorAll('path')].filter(p => !/fill:\s*rgb\(24, 14, 13\)/.test(p.getAttribute('style')) || true);
    const farEar = earRig(earPaths('earFar'), cx, mirror), nearEar = earRig(earPaths('earNear'), cx, mirror);
    const F = mkFace({ name: key, root, feat, snout, mouthEl: R('mouth'), u: 1 / K, msx: name === 'L1' ? .82 : .6, mirror, lidFill: headFill,
      eyeL: mirror === 1 ? far : near, eyeR: mirror === 1 ? near : far,
      ears: { L: mirror === 1 ? farEar : nearEar, R: mirror === 1 ? nearEar : farEar }, earG: {}, wh: [R('whFar'), feat.querySelector('[data-role="whNear"]')],
      yaw: (name === 'L1' ? -.55 : -.92) * mirror });
    F.parts = [root];
    VIEWS[key] = F;
  }
  const viewFor = yaw => { const a = Math.abs(yaw); if (a < .3 || !VIEWS.L1) return 'front'; return (yaw < 0 ? 'L' : 'R') + (a < .76 ? '1' : '2'); };
  let curView = 'front';
  function showView(k) {
    if (k === curView) return;
    VIEWS[curView].parts.forEach(p => p.style.display = 'none'); VIEWS[k].parts.forEach(p => p.style.display = ''); curView = k; ST.smear = 1;
  }

  // ---------------------------------------------------------------- arms (IK) + paws
  ['armL_fore', 'armL_upper', 'armR_fore', 'armR_upper', 'armR_outline'].forEach(i => $(i).style.display = 'none');
  [...$('armL_grp').children].forEach(c => c.style.display = 'none');
  $('pawR').style.display = 'none';
  const SC = { down: 2.3, up: 2.475 };                     // 10% smaller than v3
  const TOE_LINES = { a: [.21, .52, .8], b: [.2, .48, .79] };
  function mkPoses(pawG) {
    const P = {};
    for (const [name, def] of Object.entries(window.PAWS)) for (const v of ['a', 'b']) {
      const g = el('g', { 'data-pose': name + v, style: 'display:none' }, pawG); g.innerHTML = def[v].svg;
      const [x, y, w, h] = def[v].box, up = def.dir === 'up', s = up ? SC.up : SC.down;
      const ps = P[name + v] = { g, up, s, w, h, anchor: up ? [x + w / 2, y + h * .84] : [x + w / 2, y + h * .3], reach: up ? 66 : h * .55 * s };
      if (['idle', 'front', 'turn'].includes(name)) ps.toeRig = { paths: [...g.querySelectorAll('path')].map(e => ({ e, s: parsePath(e.getAttribute('d')) })), cuts: [x - 9, ...TOE_LINES[v].map(f => x + w * f), x + w + 9], top: y + h * .5, bot: y + h, last: '' };
    }
    return P;
  }
  function mkArm(side, S, L1, L2) {
    const grad = el('linearGradient', { id: 'ag' + side, gradientUnits: 'userSpaceOnUse' }, defs);
    el('stop', { offset: 0, 'stop-color': '#1d1a1e' }, grad); el('stop', { offset: .55, 'stop-color': '#2B282C' }, grad); el('stop', { offset: 1, 'stop-color': '#403d42' }, grad);
    const g = el('g', { id: 'arm' + side, class: 'limb' }); $('armL_grp').before(g);
    const ig = el('linearGradient', { id: 'ai' + side, gradientUnits: 'userSpaceOnUse' }, defs);
    el('stop', { offset: 0, 'stop-color': INK, 'stop-opacity': 0 }, ig); el('stop', { offset: .2, 'stop-color': INK, 'stop-opacity': 0 }, ig); el('stop', { offset: .42, 'stop-color': INK, 'stop-opacity': 1 }, ig);
    const ink = el('path', { fill: 'none', stroke: `url(#ai${side})`, 'stroke-width': 101, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    const fur = el('path', { class: 'armFur', fill: 'none', stroke: `url(#ag${side})`, 'stroke-width': 77, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    const crease = el('path', { fill: 'none', stroke: INK, 'stroke-width': 7, 'stroke-linecap': 'round', opacity: .55 }, g);
    const pawW = el('g', { id: 'pawWrap' + side, class: 'pawWrap' }, g), pawG = el('g', { id: 'paw' + side + 'G' }, pawW);
    const top = el('g', { id: 'pawTop' + side, class: 'pawWrap' }); head.after(top);   // raised paws draw in front of the face; the arm stays behind
    return { top, ig, side, S0: S, S: [...S], L1, L2, g, ink, fur, crease, pawW, pawG, grad, poses: mkPoses(pawG), out: side === 'L' ? -1 : 1, nat: side === 'L' ? 'a' : 'b', shown: null, turn: 0, E: [0, 0], W: [0, 0] };
  }
  // shoulders at the body sides, under the cheeks (from the user's bone guide)
  const A = { L: mkArm('L', [826, 1140], 176, 150), R: mkArm('R', [1214, 1136], 176, 150) };
  const STRETCH = 1.1;
  function solve(a, P, ps, rotAdd) {
    let W = [P[0], P[1] - ps.reach], E, turn = a.turn;
    for (let it = 0; it < 4; it++) {
      const dx = W[0] - a.S[0], dy = W[1] - a.S[1], d0 = Math.hypot(dx, dy) || 1;
      const k = clamp(d0 / ((a.L1 + a.L2) * .995), 1, STRETCH), L1 = a.L1 * k, L2 = a.L2 * k;
      const d = clamp(d0, Math.abs(L1 - L2) + 1, (L1 + L2) * .999), base = Math.atan2(dy, dx);
      const cA = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
      const e1 = [a.S[0] + L1 * Math.cos(base + cA), a.S[1] + L1 * Math.sin(base + cA)], e2 = [a.S[0] + L1 * Math.cos(base - cA), a.S[1] + L1 * Math.sin(base - cA)];
      // raised paw: elbow drops below (like bringing a hand to the face); on the desk: elbow bends away from the body
      const sc = e => (e[0] - a.S[0]) * a.out * (ps.up ? .7 : 1) + (ps.up ? (e[1] - a.S[1]) * .8 : 0);
      const pick = sc(e1) >= sc(e2) ? 1 : 2; if (a.eSide && a.eSide !== pick && Math.abs(sc(e1) - sc(e2)) < 30) E = a.eSide === 1 ? e1 : e2; else { E = pick === 1 ? e1 : e2; a.eSide = pick; }
      if (d0 > (L1 + L2) * .999) W = [a.S[0] + dx / d0 * d, a.S[1] + dy / d0 * d];
      const ang = deg(Math.atan2(W[1] - E[1], W[0] - E[0]));
      turn = ps.up ? clamp(((ang + 90 + 540) % 360 - 180) * .5, -38, 38) : clamp((((ang - 90) + 540) % 360 - 180) * .4, -26, 26);
      turn += rotAdd;
      if (it < 3 && !ps.up) { const v = rot([0, ps.reach], turn); W = [P[0] - v[0], P[1] - v[1]]; }
    }
    a.turn = turn; return { E, W };
  }
  function setToes(ps, v) {
    const R = ps.toeRig; if (!R) return;
    const key = v ? v.map(x => x.toFixed(2)).join() : ''; if (R.last === key) return; R.last = key;
    const t = v || [0, 0, 0, 0];
    writeSkin(R.paths, (x, y) => {
      const fy = smooth(R.top, R.bot - 4, y); let dy = 0, dx = 0;
      for (let k = 0; k < 4; k++) { const wk = smooth(R.cuts[k] - 2.5, R.cuts[k] + 2.5, x) * (1 - smooth(R.cuts[k + 1] - 2.5, R.cuts[k + 1] + 2.5, x)); dy += wk * t[k] * 4.6; dx += wk * t[k] * (k < 2 ? -.6 : .6); }
      return [x + dx * fy, y + dy * fy];
    });
  }
  function drawArm(a, p) {
    const key = p.pose + p.v, ps = a.poses[key] || a.poses['idle' + a.nat];
    if (a.shown !== key) { if (a.shown) { const o = a.poses[a.shown]; o.g.style.display = 'none'; if (o.toeRig) setToes(o, null); } ps.g.style.display = ''; a.shown = key; }
    if (a.raised !== ps.up) { (ps.up ? a.top : a.pawW).appendChild(a.pawG); a.raised = ps.up; }
    const P = [p.P[0], p.P[1] - (p.lift || 0)], sol = solve(a, P, ps, p.rot || 0), W = sol.W, S = a.S;
    const E = [lerp(sol.E[0], (S[0] + W[0]) / 2, ST.armStraight ?? .25), lerp(sol.E[1], (S[1] + W[1]) / 2, ST.armStraight ?? .25)];   // straighter, less rubbery
    a.E = E; a.W = W; a.P = P; a.ps = ps;
    const fr = ps.up || W[1] < 1195; if (a.front !== fr) { if (fr) head.after(a.g); else $('armL_grp').before(a.g); a.front = fr; }   // any paw up near the face draws in front of it   // a raised arm passes in front of the head
    a.ig.setAttribute('x1', S[0]); a.ig.setAttribute('y1', S[1]); a.ig.setAttribute('x2', E[0]); a.ig.setAttribute('y2', E[1]);
    const C = [2 * E[0] - (S[0] + W[0]) / 2, 2 * E[1] - (S[1] + W[1]) / 2]; a.C = C;
    const r1 = Math.min(26, Math.hypot(E[0] - S[0], E[1] - S[1]) * .3), r2 = Math.min(26, Math.hypot(W[0] - E[0], W[1] - E[1]) * .3), u1 = Math.hypot(E[0] - S[0], E[1] - S[1]) || 1, u2 = Math.hypot(W[0] - E[0], W[1] - E[1]) || 1;
    const E1 = [E[0] - (E[0] - S[0]) / u1 * r1, E[1] - (E[1] - S[1]) / u1 * r1], E2 = [E[0] + (W[0] - E[0]) / u2 * r2, E[1] + (W[1] - E[1]) / u2 * r2];
    const f = v => v.toFixed(1), d = `M${f(S[0])} ${f(S[1])}L${f(E1[0])} ${f(E1[1])}Q${f(E[0])} ${f(E[1])} ${f(E2[0])} ${f(E2[1])}L${f(W[0])} ${f(W[1])}`;   // upper arm + forearm, softly rounded elbow
    a.ink.setAttribute('d', d); a.fur.setAttribute('d', d); a.d = d; a.ink.setAttribute('stroke-width', (77 + 24 * (ST.inkK ?? 1)).toFixed(1));
    a.grad.setAttribute('x1', S[0]); a.grad.setAttribute('y1', S[1]); a.grad.setAttribute('x2', W[0]); a.grad.setAttribute('y2', W[1]);
    const bend = Math.abs(((deg(Math.atan2(E[1] - S[1], E[0] - S[0])) - deg(Math.atan2(W[1] - E[1], W[0] - E[0])) + 540) % 360) - 180);
    a.crease.setAttribute('d', bend > 25 ? `M${(E[0] - a.out * 10).toFixed(1)} ${(E[1] - 14).toFixed(1)}q${(-a.out * 12).toFixed(1)} 12 ${(-a.out * 6).toFixed(1)} 26` : '');
    const sq = p.sq || 1, curl = p.curl || 0, sy = ps.s * sq * (1 - .1 * curl), sx = ps.s * (2 - sq), tilt = curl * 7 * -a.out;
    a.pawG.setAttribute('transform', `translate(${W[0].toFixed(1)} ${W[1].toFixed(1)}) rotate(${(a.turn + tilt).toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(${-ps.anchor[0]} ${-ps.anchor[1]})`);
    setToes(ps, p.toes && p.toes.some(x => Math.abs(x) > .01) ? p.toes : null);
  }

  // ---------------------------------------------------------------- keyboard
  const KEYS = {}; [...svg.querySelectorAll('.key')].forEach(k => {
    const code = k.id.slice(2), b = k.getBBox(), cap = [...k.children].slice(1);
    KEYS[code] = { el: k, cap, cx: b.x + b.width / 2, cy: b.y + b.height * .42, b, down: 0 };
  });
  const ALIAS = { Digit1: 'KeyQ', Digit2: 'KeyW', Digit3: 'KeyE', Digit4: 'KeyR', Digit5: 'KeyT', Digit6: 'KeyY', Digit7: 'KeyU', Digit8: 'KeyI', Digit9: 'KeyO', Digit0: 'KeyP',
    Minus: 'Backspace', Equal: 'Backspace', Backquote: 'Escape', Tab: 'Escape', BracketLeft: 'KeyP', BracketRight: 'Backspace', Backslash: 'Enter', Semicolon: 'KeyL', Quote: 'Enter',
    Comma: 'KeyM', Period: 'ShiftRight', Slash: 'ShiftRight', ContextMenu: 'AltRight', IntlBackslash: 'ShiftLeft',
    ArrowLeft: 'ControlRight', ArrowRight: 'ControlRight', ArrowUp: 'ShiftRight', ArrowDown: 'ControlRight', Insert: 'Backspace', Delete: 'Backspace', Home: 'Backspace', End: 'Enter',
    PageUp: 'Backspace', PageDown: 'Enter', NumpadEnter: 'Enter' };
  const keyFor = code => KEYS[code] ? code : ALIAS[code] || (/^F(\d+)$/.test(code) ? ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'Backspace', 'Backspace'][+code.slice(1) - 1] || 'Backspace' : /^Numpad/.test(code) ? 'Enter' : 'Space');
  const RIGHT_SIDE = new Set(['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'Escape', 'CapsLock', 'ShiftLeft', 'ControlLeft', 'AltLeft', 'MetaLeft', 'Space']);
  function keyDown(code, on) { const k = KEYS[code]; if (!k) return; k.down += on ? 1 : -1; k.down = Math.max(0, k.down); k.moving = true; k.el.classList.toggle('lit', k.down > 0); }
  function keyTick(dt) {   // keycaps sink with a quick ease and pop back with a tiny overshoot
    for (const k of Object.values(KEYS)) {
      if (!k.moving) continue; const goal = k.down ? 7 : 0; k.y = k.y || 0; k.v = k.v || 0;
      if (k.down) { k.y += (goal - k.y) * Math.min(1, dt / 28); k.v = 0; } else { k.v += ((goal - k.y) * .9 - k.v * .32) * Math.min(2, dt / 16); k.y += k.v * Math.min(2, dt / 16); }
      if (Math.abs(k.y - goal) < .05 && Math.abs(k.v) < .05) { k.y = goal; k.v = 0; k.moving = false; }
      const t = k.y ? `translate(0 ${k.y.toFixed(2)})` : ''; k.cap.forEach(c => c.setAttribute('transform', t));
    }
  }

  // ---------------------------------------------------------------- layers above everything: key / mouse feedback, debug
  const fx = el('g', { id: 'fxTop' }, svg);
  const keyLabel = c => ({ Space: 'Space', Backspace: '⌫', Enter: 'Enter', Escape: 'Esc', CapsLock: 'Caps', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt', MetaLeft: 'Win', MetaRight: 'Win' }[c] || c.replace(/^Key/, ''));
  // key pop-up: a little cartoon keycap that springs out of the key, clicks in, sparkles, then floats away
  const eBack = t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  function mkKeyFx(code) {
    const K = KEYS[code], b = K.b, cx = b.x + b.width / 2, cy = b.y + b.height / 2, lab = keyLabel(code), PC = ST.pop || { main: '#62FF38', dark: '#2E9E14', light: '#C9FFB6' }, GREEN = PC.main, GREEN_D = PC.dark, GREEN_L = PC.light;
    const w = Math.max(64, Math.min(170, 30 + lab.length * 17, b.width + 30)), h = 62;
    const g = el('g', { class: 'keyfx' }, fx), inner = el('g', {}, g);
    el('path', { d: `M-12 ${h / 2 + 2}l12 14 12 -14z`, fill: INK }, inner);
    el('rect', { x: -w / 2, y: -h / 2 + 6, width: w, height: h, rx: 18, fill: INK, opacity: .28 }, inner);                  // flat drop shadow
    el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 18, fill: GREEN_D, stroke: INK, 'stroke-width': 6 }, inner); // key side
    const face = el('g', {}, inner);
    el('rect', { x: -w / 2 + 7, y: -h / 2 + 5, width: w - 14, height: h - 19, rx: 13, fill: GREEN }, face);
    el('rect', { x: -w / 2 + 15, y: -h / 2 + 10, width: Math.max(8, w * .28), height: 6, rx: 3, fill: GREEN_L, opacity: .9 }, face);
    const tx = el('text', { x: 0, y: 3, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': lab.length > 3 ? 21 : 27, 'font-weight': 900, 'font-family': 'Fredoka,Arial Black,Arial', fill: INK }, face); tx.textContent = lab;
    const P = 2 * (w + h) - 8 * 18 + 2 * Math.PI * 18;
    const ring = el('rect', { x: -w / 2 - 9, y: -h / 2 - 9, width: w + 18, height: h + 18, rx: 26, fill: 'none', stroke: GREEN, 'stroke-width': 6, 'stroke-linecap': 'round', pathLength: 100, 'stroke-dasharray': '0 100', opacity: 0 }, inner);
    const sparks = [];
    for (let i = 0; i < 7; i++) { const a = -Math.PI * (.08 + .84 * i / 6), s = i % 2 ? 7 : 11; sparks.push({ a, e: el('path', { d: `M0 ${-s}Q1.5 -1.5 ${s} 0Q1.5 1.5 0 ${s}Q-1.5 1.5 ${-s} 0Q-1.5 -1.5 0 ${-s}Z`, fill: i % 3 ? GREEN : '#fff', stroke: INK, 'stroke-width': 2.5, opacity: 0 }, g) }); }
    return { code, g, inner, face, ring, sparks, cx, cy, w, h, phase: 'hover', t: 0, held: 0, st: -1 };
  }
  const FX = new Map();
  function fxKey(code, phase) { if (ST.keyFx === false || (ST.grab && phase !== 'release')) return; let f = FX.get(code); if (!f) { f = mkKeyFx(code); FX.set(code, f); } if (phase === 'press' && f.phase !== 'hold') { f.phase = 'press'; f.t = 0; f.held = 0; f.st = 0; f.from = f.sc || .7; } else if (phase !== 'press') { if (phase === 'hover' && f.phase !== 'hover') return; f.phase = phase; f.t = 0; } }
  function fxTick(dt) {
    keyTick(dt);
    for (const [code, f] of FX) {
      f.t += dt; let up = 150, sc = 1, a = 1, ring = 0, rot = 0, push = 0;
      if ((f.phase === 'hover' && f.t > 700) || (f.phase === 'hold' && !KEYS[code].down && f.held > 60)) { f.phase = 'release'; f.t = 0; }   // never leave a pop-up behind
      if (f.phase === 'hover') { const q = eOut(Math.min(1, f.t / 140)); up = lerp(70, 112, q); a = .5 * q; sc = lerp(.45, .72, q); }
      else if (f.phase === 'press') { const q = Math.min(1, f.t / 300); sc = lerp(f.from, 1, eBack(q)); up = lerp(112, 150, eOut(q)); rot = Math.sin(f.t / 34) * 7 * (1 - q); push = f.t < 110 ? Math.sin(f.t / 110 * Math.PI) * 6 : 0; if (f.t > 300) { f.phase = 'hold'; f.t = 0; } }
      else if (f.phase === 'hold') { f.held += dt; ring = Math.min(1, Math.max(0, (f.held - 150) / 650)); up = 150 + Math.sin(f.held / 260) * 3; sc = 1 + (ring >= 1 ? Math.sin(f.held / 110) * .035 : 0); }
      else if (f.phase === 'release') { const q = Math.min(1, f.t / 300); up = 150 + 55 * eOut(q); a = 1 - q * q; sc = 1 - .25 * q; rot = q * 6; if (q >= 1) { f.g.remove(); FX.delete(code); continue; } }
      f.sc = sc;
      f.inner.setAttribute('transform', `translate(${f.cx} ${(f.cy - up * 1.35).toFixed(1)}) rotate(${rot.toFixed(2)}) scale(${(sc * 2.05).toFixed(3)})`); f.g.setAttribute('opacity', a.toFixed(3));
      f.face.setAttribute('transform', push ? `translate(0 ${push.toFixed(2)})` : '');
      f.ring.setAttribute('stroke-dasharray', `${(ring * 100).toFixed(1)} 100`); f.ring.setAttribute('opacity', ring > 0 ? 1 : 0);
      if (f.st >= 0) {   // sparkles burst from the top of the bubble
        f.st += dt; const q = Math.min(1, f.st / 460), r0 = f.w / 2 * .6;
        for (const sp of f.sparks) { const d = r0 * 2 + 120 * eOut(q); sp.e.setAttribute('transform', `translate(${(f.cx + Math.cos(sp.a) * d * 1.2).toFixed(1)} ${(f.cy - up * 1.35 + Math.sin(sp.a) * d * .8).toFixed(1)}) rotate(${(q * 120).toFixed(1)}) scale(${(2 * (1 - q * .6)).toFixed(2)})`); sp.e.setAttribute('opacity', (q < .15 ? q / .15 : 1 - (q - .15) / .85).toFixed(2)); }
        if (q >= 1) { f.st = -1; f.sparks.forEach(sp => sp.e.setAttribute('opacity', 0)); }
      }
    }
    // mouse click ring + scroll chevrons
    const mb = MB, off = ST.mouseOff, cx = mb.x + mb.width / 2 + off[0], top = mb.y + off[1];
    for (const m of [...MFX]) {
      m.t += dt; const q = Math.min(1, m.t / (m.kind === 'click' ? 340 : 420));
      if (m.kind === 'click') { m.c.setAttribute('cx', cx + m.side * 26); m.c.setAttribute('cy', top + 30); m.c.setAttribute('r', 30 + 50 * eOut(q)); m.c.setAttribute('opacity', 1 - q); }
      else { m.g.setAttribute('transform', `translate(${cx} ${top - 30 - 40 * q * m.dir})`); m.g.setAttribute('opacity', 1 - q); }
      if (q >= 1) { (m.c || m.g).remove(); MFX.delete(m); }
    }
  }
  const MFX = new Set(); let MB = null;
  function mouseFx(kind, arg) {
    if (kind === 'click') { ST.clickFinger = arg === 'R' ? (Math.random() < .5 ? 2 : 3) : (Math.random() < .65 ? 1 : 2); }
    if (ST.mouseFx === false) return;
    if (kind === 'click') MFX.add({ kind, side: arg === 'R' ? 1 : -1, t: 0, c: el('circle', { fill: 'none', stroke: (ST.pop && ST.pop.main) || '#62FF38', 'stroke-width': 9 }, fx) });
    else { const g = el('g', {}, fx); for (let i = 0; i < 3; i++) el('path', { d: `M-22 ${-i * 26 * arg}l22 ${-18 * arg}l22 ${18 * arg}`, fill: 'none', stroke: (ST.pop && ST.pop.main) || '#62FF38', 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 1 - i * .28 }, g); MFX.add({ kind, dir: arg, t: 0, g }); }
  }

  // ---------------------------------------------------------------- pose model
  const DEF = () => ({ body: { x: 0, y: 0, sq: 0, br: 0 }, head: { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, whisk: 0 },
    eyes: { look: [0, 0], pupil: 1, lid: 0, lidL: null, lidR: null, tilt: 0, closed: null, which: 'both', squish: 0 },
    ears: { L: [0, 0], R: [0, 0] }, mouth: 'w', mouthOpen: 1,
    props: { bubble: 0, blush: 0, sparkle: 0, sweat: 0, dots: 0, question: 0, anger: 0, shake: 0, sigh: 0, zzz: 0, cheeks: 0, food: 0, crumbs: 0, hearts: null, lines: null },
    paws: { L: { P: [700, 1400], pose: 'idle', v: 'a', rot: 0, lift: 0, curl: 0, sq: 1, toes: [0, 0, 0, 0] }, R: { P: [1250, 1409], pose: 'idle', v: 'b', rot: 0, lift: 0, curl: 0, sq: 1, toes: [0, 0, 0, 0] } } });
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function merge(base, over) {                         // deep merge, arrays replaced
    if (!isObj(over)) return over === undefined ? base : over;
    const o = isObj(base) ? { ...base } : {};
    for (const k in over) o[k] = isObj(over[k]) ? merge(o[k], over[k]) : over[k];
    return o;
  }
  function mix(a, b, u) {                              // blend two poses; numbers ease, discrete values switch half way
    if (a === undefined || a === null) return u < .5 ? a : b; if (b === undefined || b === null) return u < .5 ? a : b;
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * u;
    if (Array.isArray(a) && Array.isArray(b) && typeof a[0] === 'number') return a.map((x, i) => x + ((b[i] ?? x) - x) * u);
    if (isObj(a) && isObj(b)) { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = mix(a[k], b[k], u); return o; }
    return u < .5 ? a : b;
  }
  function resolvePaws(p) {                            // paw targets given as a key (+ offset) become points
    for (const sd of ['L', 'R']) { const q = p.paws && p.paws[sd]; if (q && q.key && KEYS[q.key]) { q.P = [KEYS[q.key].cx + (q.dx || 0), KEYS[q.key].cy + (q.dy || 0)]; delete q.key; } }
    return p;
  }

  // ---------------------------------------------------------------- renderer: draws one full pose
  function drawMouth(F, kind, open) {
    const ck = kind + (open || 0).toFixed(2); if (F.mk === ck) return; F.mk = ck;
    const alt = F.mouthAlt, [x, y] = MC; alt.innerHTML = ''; F.mouthEl.style.display = kind === 'w' || !kind ? '' : 'none';
    if (kind === 'w' || !kind) return;
    const line = (d, w = 10) => el('path', { d, fill: 'none', stroke: INK, 'stroke-width': w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, alt);
    const tongue = (dx, len, tilt = 0, w = 24) => { const g = el('g', { transform: `rotate(${tilt} ${x + dx} ${y + 8})` }, alt), cx = x + dx;
      el('path', { d: `M${cx - w} ${y + 4}C${cx - w * 1.15} ${y + 4 + len} ${cx + w * 1.15} ${y + 4 + len} ${cx + w} ${y + 4}Z`, fill: PINK, stroke: INK, 'stroke-width': 8, 'stroke-linejoin': 'round' }, g);
      el('path', { d: `M${cx} ${y + 8}q2 ${len * .32} 0 ${len * .5}`, fill: 'none', stroke: '#c75c66', 'stroke-width': 5, 'stroke-linecap': 'round' }, g);
      el('ellipse', { cx: cx - w * .4, cy: y + 4 + len * .4, rx: w * .22, ry: len * .1, fill: '#fff', opacity: .55 }, g); };
    const hole = (rx, ry, dy = 12) => { el('ellipse', { cx: x, cy: y + dy + ry * .5, rx, ry: Math.max(3, ry), fill: '#5a1f1f', stroke: INK, 'stroke-width': 10 }, alt); if (ry > 14) el('ellipse', { cx: x, cy: y + dy + ry * 1.05, rx: rx * .62, ry: ry * .38, fill: PINK }, alt); };
    switch (kind) {
      case 'smile': line(`M${x - 52} ${y - 6}Q${x - 26} ${y + 30} ${x} ${y + 4}Q${x + 26} ${y + 30} ${x + 52} ${y - 6}`); break;
      case 'flat': line(`M${x - 30} ${y + 8}H${x + 30}`); break;
      case 'o': hole(18, 22 * open); break;
      case 'open': hole(34, 30 * open); break;
      case 'yawn': hole(44, 64 * open); break;
      case 'blep': tongue(0, 46, 0, 20); line(`M${x - 46} ${y - 4}Q${x - 23} ${y + 22} ${x} ${y + 4}Q${x + 23} ${y + 22} ${x + 46} ${y - 4}`); break;
      case 'lick': el('ellipse', { cx: x, cy: y + 16, rx: 32, ry: 18, fill: '#5a1f1f', stroke: INK, 'stroke-width': 9 }, alt); tongue(4, 40 + 34 * open, -32 * open, 20); break;
      case 'chew': { const k = open; line(`M${x - 40} ${y + 2 + 6 * k}Q${x - 20} ${y + 18 + 6 * k} ${x} ${y + 6 + 4 * k}Q${x + 20} ${y + 18 + 6 * k} ${x + 40} ${y + 2 + 6 * k}`); if (k > .5) el('ellipse', { cx: x, cy: y + 18, rx: 16, ry: 8 * k, fill: '#5a1f1f', stroke: INK, 'stroke-width': 7 }, alt); break; }
      case 'yap': { const o = Math.max(.15, open); el('path', { d: `M${x - 52} ${y - 2}Q${x} ${y + 10} ${x + 52} ${y - 2}L${x + 36} ${y + 56 * o}Q${x} ${y + 74 * o} ${x - 36} ${y + 56 * o}Z`, fill: '#5a1f1f', stroke: INK, 'stroke-width': 10, 'stroke-linejoin': 'round' }, alt);
        el('ellipse', { cx: x, cy: y + 50 * o, rx: 26, ry: 14 * o, fill: PINK }, alt); for (const s of [-1, 1]) el('path', { d: `M${x + s * 34} ${y + 2}l${s * -6} 16l${s * -8} -14z`, fill: '#fff', stroke: INK, 'stroke-width': 4 }, alt); break; }
      case 'pant': { hole(26, 22 * open); tongue(0, 30 * open, 0, 16); break; }
      case 'yawnWide': { const ry = 82 * open; el('ellipse', { cx: x, cy: y + 14 + ry * .5, rx: 62, ry, fill: '#5a1f1f', stroke: INK, 'stroke-width': 11 }, alt); el('ellipse', { cx: x, cy: y + 14 + ry * 1.1, rx: 38, ry: ry * .36, fill: PINK }, alt);
        for (const s of [-1, 1]) el('path', { d: `M${x + s * 40} ${y + 14 + ry * -.35}l${s * -8} 22l${s * -10} -18z`, fill: '#fff', stroke: INK, 'stroke-width': 4 }, alt); break; }
      case 'frown': line(`M${x - 34} ${y + 22}Q${x} ${y - 4} ${x + 34} ${y + 22}`); break;
      case 'wavy': line(`M${x - 44} ${y + 14}l14 -10l15 10l15 -10l15 10l15 -10l14 10`, 9); break;
      case 'cat3open': el('path', { d: `M${x - 40} ${y}Q${x} ${y + 60 * open} ${x + 40} ${y}Z`, fill: '#5a1f1f', stroke: INK, 'stroke-width': 9, 'stroke-linejoin': 'round' }, alt); el('path', { d: `M${x - 18} ${y + 22 * open}Q${x} ${y + 40 * open} ${x + 18} ${y + 22 * open}`, fill: PINK }, alt); break;
      case 'side': line(`M${x - 10} ${y + 10}Q${x + 20} ${y + 2} ${x + 38} ${y - 10}`); break;
      case 'tip': line(`M${x - 34} ${y - 2}Q${x - 17} ${y + 18} ${x} ${y + 4}Q${x + 17} ${y + 18} ${x + 34} ${y - 2}`, 9); tongue(10, 20, -8, 11); break;
      case 'pout': line(`M${x - 26} ${y + 16}Q${x - 13} ${y + 6} ${x} ${y + 14}Q${x + 13} ${y + 6} ${x + 26} ${y + 16}`); break;
    }
  }
  function setLid(e, amt, tilt) {
    const y = e.cy - e.ry + 2 * e.ry * amt, s = (e === curFace().eyes.L ? 1 : -1) * e.mirror;
    e.rect.setAttribute('height', amt > .01 ? (y - (e.cy - e.ry) + 20 * e.u).toFixed(1) : 0);
    const tr = tilt ? `rotate(${tilt * s} ${e.cx} ${y})` : ''; e.rect.setAttribute('transform', tr);
    e.line.setAttribute('d', amt > .01 && amt < .99 ? `M${e.cx - e.rx - 10 * e.u} ${y.toFixed(1)}H${e.cx + e.rx + 10 * e.u}` : ''); e.line.setAttribute('transform', tr);
  }
  const curFace = () => VIEWS[curView];
  function drawProps(F, o) {
    const pk = F.name + JSON.stringify(o) + (ST.eyeGeoV || 0); if (F.pk === pk && !(o.zzz > .01) && !(o.crumbs > .01) && !(o.bubble > .01)) return; F.pk = pk; FRONT.pk = F === FRONT ? pk : null;
    for (const v of Object.values(VIEWS)) if (v !== F) { v.props.innerHTML = ''; v.pk = null; }
    F.props.innerHTML = ''; headProps.innerHTML = '';
    const u = F.u;
    if (o.blush > .01) for (const [e, dx] of [[F.eyes.L.geo || F.eyes.L, -30], [F.eyes.R.geo || F.eyes.R, 30]]) el('ellipse', { cx: e.cx + dx * u * F.mirror, cy: e.cy + e.ry + 28 * u, rx: 58 * u * (F === FRONT ? 1 : .8), ry: 26 * u, fill: PINK, opacity: .55 * o.blush }, F.props);
    if (o.sparkle > .01) for (const e of [F.eyes.L, F.eyes.R]) { el('circle', { cx: e.cx + 30 * u, cy: e.cy + 34 * u, r: 13 * u, fill: '#fff', opacity: o.sparkle }, F.props); el('circle', { cx: e.cx - 26 * u, cy: e.cy + 50 * u, r: 7 * u, fill: '#fff', opacity: .85 * o.sparkle }, F.props); }
    if (o.sweat > .01) el('path', { d: 'M1395 560q-30 46-2 62q28-16 2-62z', fill: '#8fd3ff', stroke: INK, 'stroke-width': 9, 'stroke-linejoin': 'round', opacity: o.sweat }, headProps);
    if (o.dots > .01) [0, 1, 2].forEach(i => el('circle', { cx: 1390 + i * 52, cy: 470 - i * 60, r: 16 + i * 9, fill: '#fff', stroke: INK, 'stroke-width': 9, opacity: clamp(o.dots - i, 0, 1) }, headProps));
    if (o.question > .01) el('text', { x: 1395, y: 470, 'font-size': 170, 'font-weight': 900, 'font-family': 'Arial Black,Arial', fill: '#fff', stroke: INK, 'stroke-width': 12, 'paint-order': 'stroke', opacity: o.question }, headProps).textContent = '?';
    if (o.anger > .01) el('path', { d: 'M1330 420l30 30m22 22l30 30M1412 420l-30 30m-22 22l-30 30', stroke: '#e5484d', 'stroke-width': 22, 'stroke-linecap': 'round', fill: 'none', opacity: o.anger }, headProps);
    if (o.shake > .01) for (const s of [-1, 1]) el('path', { d: `M${1021 + s * 470} 700q${s * 26} 40 0 80m${s * 34} -100q${s * 30} 60 0 120`, stroke: INK, 'stroke-width': 10, 'stroke-linecap': 'round', fill: 'none', opacity: o.shake }, headProps);
    if (o.lines) for (const [x, y, a] of o.lines) el('path', { d: `M${x} ${y}l${Math.cos(a) * 40} ${Math.sin(a) * 40}`, stroke: INK, 'stroke-width': 11, 'stroke-linecap': 'round' }, headProps);
    if (o.hearts) for (const [x, y, s] of o.hearts) el('path', { d: `M${x} ${y + 18 * s}c-${40 * s} -${30 * s} -${20 * s} -${60 * s} 0 -${38 * s}c${20 * s} -${22 * s} ${40 * s} ${8 * s} 0 ${38 * s}z`, fill: PINK, stroke: INK, 'stroke-width': 7 }, headProps);
    if (o.sigh > .01) el('path', { d: 'M1110 1010q40 -10 60 10q30 -20 50 6q-10 30 -50 18q-30 16 -60 -34z', fill: '#fff', opacity: .85 * o.sigh, stroke: INK, 'stroke-width': 6 }, headProps);
    if (o.cheeks > .01) for (const s of [-1, 1]) el('ellipse', { cx: MC[0] + s * 92 * u, cy: MC[1] - 6 * u, rx: (42 + 24 * o.cheeks) * u, ry: (30 + 16 * o.cheeks) * u, fill: '#FCECDC', stroke: INK, 'stroke-width': 8 * u, class: 'cheek' }, F.props);
    if (o.food > .01) { const r = 58 * o.food, cx = 1021, cy = 1060; el('circle', { cx, cy, r, fill: '#c8874a', stroke: INK, 'stroke-width': 9 }, headProps);
      for (const [dx, dy] of [[-20, -14], [18, -20], [4, 12], [-26, 18], [26, 14]]) if (Math.hypot(dx, dy) < r - 10) el('circle', { cx: cx + dx * o.food, cy: cy + dy * o.food, r: 6, fill: '#5a3218' }, headProps);
      if (o.food < .95) el('path', { d: `M${cx + r * .35} ${cy - r * .92}l8 12l8 -10l8 12l8 -10`, fill: 'none', stroke: '#5a3218', 'stroke-width': 6, 'stroke-linejoin': 'round' }, headProps); }
    if (o.crumbs > .01) for (let i = 0; i < 6; i++) { const q = ((performance.now() / 700) + i / 6) % 1; el('circle', { cx: 1021 + (i - 2.5) * 22, cy: 1080 + q * 140, r: 5, fill: '#c8874a', opacity: (1 - q) * o.crumbs }, headProps); }
    if (o.bubble > .01) { const r = 12 + 46 * o.bubble; el('circle', { cx: 1066 + r * .5, cy: 940 + r * .2, r, fill: '#bfe7ff', 'fill-opacity': .55, stroke: INK, 'stroke-width': 6 }, headProps); el('circle', { cx: 1066 + r * .2, cy: 940 - r * .25, r: r * .22, fill: '#fff', opacity: .9 }, headProps); }
    if (o.zzz > .01) for (let i = 0; i < 3; i++) { const p = ((performance.now() / 1600) + i / 3) % 1; el('text', { x: 1380 + p * 120, y: 560 - p * 220, 'font-size': 60 + p * 50, 'font-weight': 900, 'font-family': 'Arial Black, Arial', fill: '#fff', stroke: INK, 'stroke-width': 10, 'paint-order': 'stroke', opacity: (Math.sin(p * Math.PI) * o.zzz).toFixed(2) }, headProps).textContent = 'z'; }
  }
  const RENDER = { last: null };
  function render(p) {
    RENDER.last = p; ST.frames = (ST.frames || 0) + 1;
    // mouse + body + shoulders
    mouse.setAttribute('transform', `translate(${ST.mouseOff[0].toFixed(1)} ${(ST.mouseOff[1] + 5 * (ST.click || 0)).toFixed(1)})`);
    const B = p.body, bx = B.x, by = B.y;
    const bs = ST.bodyShape || [1, 1], hs = ST.headScale || 1, neckY = -(bs[1] - 1) * 557;
    body.setAttribute('transform', `translate(${(bx * .55).toFixed(2)} ${by.toFixed(2)}) translate(1021 1667) scale(${(bs[0] * (1 - B.sq * .02 - .006 * B.br)).toFixed(4)} ${(bs[1] * (1 + .018 * B.br + B.sq * .03)).toFixed(4)}) translate(-1021 -1667)`);
    for (const sd of ['L', 'R']) { const a = A[sd]; a.S = [1021 + (a.S0[0] - 1021) * bs[0] + bx * .85, 1667 + (a.S0[1] - 1667) * bs[1] + by * .8 - 3.5 * B.br + (ST.dip ? ST.dip[sd] : 0)]; }
    // head: view (drawn turns), roll, lift; small turns slide the features
    const H = p.head; showView(viewFor(H.yaw)); const F = curFace();
    ST.smear = Math.max(0, (ST.smear || 0) - .34);
    head.setAttribute('transform', `translate(${(bx + H.x).toFixed(1)} ${(H.y + by - 4 * B.br + neckY).toFixed(1)}) rotate(${H.roll.toFixed(2)} 1021 1110) translate(1021 1110) scale(${hs}) translate(-1021 -1110)` + (ST.smear ? ` translate(1021 827) scale(${1 - .05 * ST.smear} 1) translate(-1021 -827)` : ''));
    const res = H.yaw - F.yaw, u = F.u, m = F.mirror;
    const fsh = F === FRONT ? [res * 96, -H.pitch * 42] : [res * 70 * u * m, -H.pitch * 40 * u];
    F.feat.setAttribute('transform', `translate(${fsh[0].toFixed(1)} ${fsh[1].toFixed(1)})`);
    F.snout.setAttribute('transform', F === FRONT ? `translate(${(res * 30).toFixed(1)} ${(-H.pitch * 16).toFixed(1)})` : `translate(${(res * 20 * u * m).toFixed(1)} ${(-H.pitch * 14 * u).toFixed(1)})`);
    if (F === FRONT) {
      $('head').setAttribute('transform', `translate(${res * 6} 0) translate(1021 827) scale(${1 - Math.abs(res) * .03} ${1 - Math.abs(H.pitch) * .02}) translate(-1021 -827)`);
      $('whL').setAttribute('transform', `rotate(${H.whisk} 770 960) translate(770 960) scale(${res > 0 ? 1 - .25 * res : 1} 1) translate(-770 -960)`);
      $('whR').setAttribute('transform', `rotate(${-H.whisk} 1270 960) translate(1270 960) scale(${res < 0 ? 1 + .25 * res : 1} 1) translate(-1270 -960)`);
    }
    // eyes
    const E = p.eyes, near = res > 0 ? 'R' : 'L', ny = F === FRONT ? Math.abs(res) : 0;
    for (const sd of ['L', 'R']) {
      const e = F.eyes[sd], sx = sd === near ? 1 + .06 * ny : 1 - .3 * ny, sy = Math.max(.08, 1 - Math.abs(H.pitch) * .1 - E.squish * .92);
      const G = e.geo || e; e.g.setAttribute('transform', `translate(${G.cx} ${G.cy}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(${-G.cx} ${-G.cy})`);
      e.look.setAttribute('transform', `translate(${(E.look[0] * u * m).toFixed(2)} ${(E.look[1] * u).toFixed(2)}) translate(${e.cx} ${e.cy}) scale(${E.pupil}) translate(${-e.cx} ${-e.cy})`);
      setLid(e, (sd === 'L' ? E.lidL : E.lidR) ?? E.lid, E.tilt);
    }
    const ck = (E.closed || '') + E.which + (ST.eyeGeoV || 0); if (F.ck !== ck) { F.ck = ck; F.closed.innerHTML = ''; F.eyes.L.g.style.display = F.eyes.R.g.style.display = '';
    if (E.closed) for (const sd of ['L', 'R']) {
      if (E.which !== 'both' && E.which !== sd) continue; const e0 = F.eyes[sd]; e0.g.style.display = 'none'; const e = e0.geo || e0;
      const c = E.closed === 'happy' ? -1 : 1, y = e.cy + 10 * u;
      el('path', { d: `M${e.cx - e.rx * .8} ${y - 8 * c * u}Q${e.cx} ${y + e.ry * .75 * c} ${e.cx + e.rx * .8} ${y - 8 * c * u}`, fill: 'none', stroke: INK, 'stroke-width': 26 * u, 'stroke-linecap': 'round' }, F.closed);
    } }
    drawMouth(F, p.mouth, p.mouthOpen);
    // ears: follow the turn a little, then their own bones
    for (const sd of ['L', 'R']) {
      const ear = F.ears[sd], g = F.earG[sd], e = p.ears[sd];
      if (g) { const far = (sd === 'L' && res > 0) || (sd === 'R' && res < 0); const eo = (ST.earOff && ST.earOff[sd]) || [0, 0]; g.setAttribute('transform', `translate(${res * 44 + eo[0]} ${H.pitch * 18 + eo[1]}) translate(${ear.root[0]} ${ear.root[1]}) scale(${far ? 1 - .26 * Math.abs(res) : 1} ${1 - Math.abs(H.pitch) * .12}) translate(${-ear.root[0]} ${-ear.root[1]})`); }
      setEar(ear, e[0] * (ear.screenSide === (sd === 'L' ? -1 : 1) ? 1 : 1), e[1]);
    }
    drawProps(F, p.props);
    // paws
    for (const sd of ['L', 'R']) drawArm(A[sd], p.paws[sd]);
    for (const h of HOOKS) h(p);
  }
  const HOOKS = [], PRE = [];

  // ---------------------------------------------------------------- engine state
  const ST = { mode: 'mouse', speed: 1, mouseOff: [110, -1], mouseGoal: [110, -1], click: 0, t0: performance.now(), lastInput: performance.now(),
    look: [0, 0], lookGoal: [0, 0], lookAt: 3000, blinkAt: 1500, blinkT: -1, earAt: 5000, earFlick: null, sleep: 0, sleepT: 40000, autoSleep: true, debug: false, breathe: true, demo: null,
    energy: 0, bob: 0, lean: 0, leanReq: 0, lastSide: 'R', lastKey: null, clip: null, idleVar: true, nextVar: 6000, lastClip: '', paused: false, cursor: null, held: new Set(), scroll: 0, fpsCap: 60 };
  const MOUSE_PAD = [596, 1400], HOME = { L: 'KeyK', R: 'KeyS' };
  MB = $('mouseG').getBBox();
  function restFor(side) {
    if (side === 'L' && (ST.mode === 'mouse' || ST.mode === 'right')) return [MOUSE_PAD[0] + ST.mouseOff[0], MOUSE_PAD[1] + ST.mouseOff[1]];
    if (side === 'R' && ST.mode === 'left') return [1345, 1460];
    const k = KEYS[HOME[side]]; return [k.cx, k.cy];
  }
  const P0 = { L: { P: restFor('L'), lift: 0 }, R: { P: restFor('R'), lift: 0 } };   // live paw state
  for (const sd of ['L', 'R']) Object.assign(P0[sd], { pose: 'idle', v: A[sd].nat, rot: 0, curl: 0, sq: 1, toes: [0, 0, 0, 0] });

  // ---------------------------------------------------------------- typing: arm taps, toe taps, holds
  const TAP = { up: 70, down: 50, minHold: 50, rel: 70 };
  const taps = { L: null, R: null }, toeTaps = { L: [], R: [] };
  function pawFor(code) { if (ST.mode === 'left') return 'L'; if (ST.mode === 'right' || ST.mode === 'mouse') return 'R'; return RIGHT_SIDE.has(code) ? 'R' : 'L'; }
  function press(realCode, auto) {
    const code = keyFor(realCode); ST.lastInput = performance.now(); if (ST.grab) return; wake();
    let side = pawFor(code);
    if (code === 'Space' && ST.mode === 'both') side = taps.R && !taps.L ? 'L' : 'R';
    if (ST.clip && ST.clip.c.paws && ST.clip.c.paws.includes(side)) ST.clip.fade = 1;   // typing wins over a gesture with that paw
    const a = P0[side], K = KEYS[code], t = taps[side];
    // close keys: the palm stays put and one toe presses (only when the paw is resting, not mid-move)
    const dxk = (K.cx - a.P[0]) * .9, dyk = (K.cy - a.P[1]) * 1.4, dist = Math.hypot(dxk, dyk);
    const resting = !t && !(side === 'L' && (ST.mode === 'mouse' || ST.mode === 'right')) && Math.abs(a.lift) < 4 && ['idle', 'front'].includes(a.pose);
    if (resting && dist < 120 && code !== 'Space') {
      const idx = clamp(Math.floor((K.cx - (a.P[0] - 86)) / 43.3), 0, 3);
      toeTaps[side].push({ code, idx, t: 0, reach: dist > 70 ? [(K.cx - a.P[0]) * .35, (K.cy - a.P[1]) * .35] : [0, 0], released: !!auto, pressed: false, realCode });
    } else {
      if (t) { if (t.pressed) keyDown(t.code, false); if (t.code !== code) fxKey(t.code, 'release'); }
      const from = [...a.P], to = [K.cx + rnd(-6, 6), K.cy + rnd(-4, 4)], dx = to[0] - from[0], far = Math.abs(dx);
      const travel = far > 210 ? ['more', dx < 0 ? 'a' : 'b'] : far > 70 ? ['turn', dx < 0 ? 'a' : 'b'] : ['idle', A[side].nat];
      taps[side] = { code, realCode, t: 0, from, to, pressed: false, travel, released: !!auto, lift: Math.random() < .12 ? rnd(30, 38) : rnd(14, 24), up: TAP.up * (far > 210 ? 1.35 : 1) * (t ? .8 : 1) };
      a.idleAt = performance.now() + rnd(500, 900);
    }
    fxKey(code, 'hover');
    ST.held.add(realCode); hud(realCode, code, side);
    ST.energy = Math.min(1, ST.energy + .16); ST.lastSide = side; ST.lastKey = code;
    ST.kick = { side, t: 0, big: code === 'Enter' || code === 'Space' || code === 'Backspace' ? 1 : .45 }; ST.typeX = lerp(ST.typeX ?? 1100, K.cx, .3);
    if (code === 'Space' && Math.random() < .25) ST.tiltKick = rnd(-1, 1) * 4;
    if (auto) setTimeout(() => release(realCode), 90 / ST.speed);
  }
  function release(realCode) {
    ST.held.delete(realCode);
    for (const sd of ['L', 'R']) { const t = taps[sd]; if (t && t.realCode === realCode) t.released = true; toeTaps[sd].forEach(q => { if (q.realCode === realCode) q.released = true; }); }
  }
  function tickPaws(dt, now) {
    for (const side of ['L', 'R']) {
      const a = P0[side], tp = taps[side], home = restFor(side), onMouse = side === 'L' && (ST.mode === 'mouse' || ST.mode === 'right');
      a.rot = lerp(a.rot, 0, Math.min(1, dt / 60)); a.toes = a.toes.map(x => lerp(x, 0, Math.min(1, dt / 70)));
      if (tp) {
        tp.t += dt; const s1 = tp.up, s2 = s1 + TAP.down;
        if (tp.t < s1) { const q = eOut(tp.t / s1); a.P = mix(tp.from, tp.to, q); a.lift = tp.lift * Math.sin(q * Math.PI / 2); [a.pose, a.v] = tp.travel; a.curl = .6 * q; a.sq = 1; }
        else if (tp.t < s2) { const q = (tp.t - s1) / TAP.down; a.P = [...tp.to]; a.lift = lerp(tp.lift, -3, q * q); if (q > .55) { a.pose = 'front'; a.v = A[side].nat; } a.curl = .6 * (1 - q);
          if (q > .7 && !tp.pressed) { tp.pressed = true; keyDown(tp.code, true); fxKey(tp.code, 'press'); ST.bob = 1; } }
        else if (!tp.released || tp.t < s2 + TAP.minHold) { tp.hold = (tp.hold || 0) + dt; a.lift = -3; a.sq = .93; a.pose = 'front'; a.v = A[side].nat; a.curl = 0; a.toes = [0, .35, .5, 0]; tp.relAt = null; }
        else { tp.relAt = tp.relAt ?? tp.t; const q = (tp.t - tp.relAt) / TAP.rel;
          if (tp.pressed) { keyDown(tp.code, false); fxKey(tp.code, 'release'); tp.pressed = false; }
          a.lift = lerp(-3, 9, eOut(Math.min(1, q))); a.sq = 1; a.pose = 'idle'; a.v = A[side].nat; a.curl = .3 * Math.min(1, q);
          if (q >= 1) { taps[side] = null; a.lift = 9; } }
      } else {
        const goHome = onMouse || !a.idleAt || now > a.idleAt, dx = home[0] - a.P[0];
        if (goHome) { const k = Math.min(1, dt / (onMouse && a.locked ? 40 : 160)); a.P = mix(a.P, home, k); a.lift = lerp(a.lift, 0, k); if (onMouse && Math.hypot(a.P[0] - home[0], a.P[1] - home[1]) < 3) a.locked = true; }
        else a.lift = lerp(a.lift, 9, Math.min(1, dt / 80));
        if (!onMouse) a.locked = false;
        a.pose = goHome && Math.abs(dx) > 45 && !a.locked ? 'turn' : 'idle'; a.v = a.pose === 'turn' ? (dx < 0 ? 'a' : 'b') : A[side].nat;
        a.curl = lerp(a.curl, 0, Math.min(1, dt / 120)); a.sq = 1;
        a.rot = onMouse ? 0 : Math.sin((now - ST.t0) / 1900 + (side === 'L' ? 0 : 2)) * 1.6;
        if (onMouse) {                                     // click squeezes, scroll rolls the middle toes
          if (ST.click > .05) { const f = ST.clickFinger ?? 1, c = Math.sin(Math.min(1, ST.click) * Math.PI / 2); a.pose = 'front'; a.toes = a.toes.map((x, i) => i === f ? 1.15 * c : -.22 * c); }
          a.sq = 1 - .06 * ST.click; a.lift = -5 * ST.click;
          if (ST.scroll > 0) { const s = Math.sin(ST.scrollT / 60); a.toes = [0, -s * ST.scroll, s * ST.scroll, 0]; }
        }
      }
      // toe presses on top of whatever the paw is doing
      const T = toeTaps[side]; a.off = [0, 0];
      for (let i = T.length - 1; i >= 0; i--) {
        const q = T[i]; q.t += dt; let v;
        if (q.t < 60) v = q.t / 60; else if (!q.released || q.t < 60 + TAP.minHold) { v = 1; q.relAt = null; } else { q.relAt = q.relAt ?? q.t; v = 1 - (q.t - q.relAt) / 80; }
        if (q.t >= 42 && !q.pressed && !q.done) { q.pressed = true; keyDown(q.code, true); fxKey(q.code, 'press'); ST.bob = .5; }
        if (q.relAt != null && q.pressed) { q.pressed = false; q.done = true; keyDown(q.code, false); fxKey(q.code, 'release'); }
        v = clamp(v, 0, 1); a.toes[q.idx] = Math.max(a.toes[q.idx], v * 1.1); a.toes = a.toes.map((x, k) => k === q.idx ? x : Math.min(x, -.25 * v));
        a.off = [a.off[0] + q.reach[0] * v, a.off[1] + q.reach[1] * v]; a.sq = Math.min(a.sq, 1 - .03 * v);
        if (v <= 0 && q.relAt != null) T.splice(i, 1);
      }
    }
    // lean the body toward a key the arm can't reach from where it is
    let req = 0;
    for (const sd of ['L', 'R']) { const t = taps[sd]; if (!t) continue; const W = [t.to[0], t.to[1] - 70], S = A[sd].S0, d = Math.hypot(W[0] - S[0], W[1] - S[1]), need = d - (A[sd].L1 + A[sd].L2) * 1.05; if (need > 0) req += Math.sign(W[0] - S[0]) * Math.min(80, need); }
    ST.leanReq = lerp(ST.leanReq, req, Math.min(1, dt / 90));
  }

  // ---------------------------------------------------------------- clips: keyframed animations layered over the live pose
  // keys: [t (0..1), partial pose]; the clip eases in from and back out to the live pose. f(p): procedural extra.
  const up = (P, pose, rot = 0, x = {}) => ({ P, pose, rot, ...x });
  const S2 = (L, R) => { const o = {}; if (L) o.L = L; if (R) o.R = R; return { paws: o }; };
  const cute = { props: { blush: 1, sparkle: 1 } };
  const C = {
    // paws
    wave1: { dur: 2600, paws: ['L'], tags: 'paw', keys: [[.16, { ...S2(up([640, 1230], 'idle')), mouth: 'smile' }], [.28, { ...S2(up([585, 1145], 'upSpread', -16)), mouth: 'smile', head: { roll: -4 }, eyes: { look: [-12, 2] } }], [.82, { ...S2(up([585, 1145], 'upSpread', 0)), mouth: 'smile', head: { roll: -4 }, eyes: { look: [-12, 2] } }]],
      f: p => p > .28 && p < .82 ? S2({ rot: Math.sin((p - .28) / .54 * Math.PI * 6) * 16 }) : null },
    wave2: { dur: 2800, paws: ['L', 'R'], tags: 'paw', keys: [[.2, { ...S2(up([585, 1145], 'upSpread', -14), up([1460, 1140], 'upSpread', 14)), mouth: 'cat3open', ...cute }], [.82, { ...S2(up([585, 1145], 'upSpread'), up([1460, 1140], 'upSpread')), mouth: 'cat3open', eyes: { closed: 'happy' }, props: { blush: 1 } }]],
      f: p => p > .2 && p < .82 ? (s => S2({ rot: s * 16 }, { rot: -s * 16 }))(Math.sin((p - .2) / .62 * Math.PI * 6)) : null },
    pads: { dur: 2800, paws: ['L', 'R'], tags: 'paw', keys: [[.15, { ...S2(up([800, 1225], 'idle'), up([1240, 1220], 'idle')), mouth: 'smile' }], [.3, { ...S2(up([752, 1080], 'upFront', -6), up([1290, 1075], 'upFront', 6)), mouth: 'cat3open', ...cute }],
      [.55, { ...S2(up([752, 1085], 'upFront', 0), up([1290, 1070], 'upFront', 12)), mouth: 'cat3open', head: { roll: -6 }, eyes: { closed: 'happy' }, props: { blush: 1, hearts: [[1400, 560, 1]] }, ears: { L: [-6, -8], R: [-6, -8] } }],
      [.85, { ...S2(up([752, 1080], 'upFront', -4), up([1290, 1075], 'upFront', 4)), mouth: 'cat3open', ...cute }]] },
    pointFwd: { dur: 2200, paws: ['R'], tags: 'paw point', keys: [[.25, { ...S2(null, up([1215, 1235], 'point', 0, { v: 'a' })), eyes: { look: [6, 2] }, mouth: 'smile' }], [.8, { ...S2(null, up([1215, 1235], 'point', 4, { v: 'a' })), eyes: { look: [6, 2] }, mouth: 'smile' }]] },
    pointUp: { dur: 2200, paws: ['R'], tags: 'paw point', keys: [[.25, { ...S2(null, up([1330, 1130], 'point', -10, { v: 'a' })), eyes: { look: [14, -14] }, head: { pitch: .35 }, mouth: 'o' }], [.8, { ...S2(null, up([1330, 1125], 'point', -6, { v: 'a' })), eyes: { look: [14, -14] }, head: { pitch: .35 }, mouth: 'o' }]] },
    pointSide: { dur: 2400, paws: ['R'], tags: 'paw point', keys: [[.25, { ...S2(null, up([1440, 1160], 'point', 38, { v: 'a' })), eyes: { look: [22, 0] }, head: { roll: 5 }, mouth: 'smile' }], [.8, { ...S2(null, up([1440, 1160], 'point', 38, { v: 'a' })), eyes: { look: [22, 0] }, head: { roll: 5 }, mouth: 'smile' }]] },
    pointLeft: { dur: 2400, paws: ['L'], tags: 'paw point', keys: [[.25, { ...S2(up([600, 1160], 'point', -38, { v: 'b' })), eyes: { look: [-22, 0] }, head: { roll: -5 }, mouth: 'smile' }], [.8, { ...S2(up([600, 1160], 'point', -38, { v: 'b' })), eyes: { look: [-22, 0] }, head: { roll: -5 }, mouth: 'smile' }]] },
    poke: { dur: 1800, paws: ['R'], tags: 'paw point', keys: [[.22, { ...S2(null, up([1200, 1245], 'point', 0, { v: 'a' })), mouth: 'cat3open', eyes: { look: [4, 6] } }], [.82, { ...S2(null, up([1200, 1245], 'point', 0, { v: 'a' })), mouth: 'cat3open', eyes: { look: [4, 6] } }]],
      f: p => p > .3 && p < .75 ? { paws: { R: { lift: -Math.max(0, Math.sin((p - .3) / .45 * Math.PI * 4)) * 14 } }, props: { lines: Math.sin((p - .3) / .45 * Math.PI * 4) > .5 ? [[1250, 1060, -1.2], [1290, 1090, -.6], [1300, 1140, 0]] : null } } : null },
    ok: { dur: 2600, paws: ['L'], tags: 'paw', keys: [[.15, { ...S2(up([760, 1180], 'idle')), mouth: 'smile' }], [.32, { ...S2(up([840, 960], 'ok', -8)), mouth: 'smile', ...cute }], [.5, { ...S2(up([840, 960], 'ok', -8)), eyes: { closed: 'sleep', which: 'R' }, mouth: 'smile', ...cute }],
      [.62, { ...S2(up([840, 960], 'ok', -6)), mouth: 'smile', ...cute }], [.85, { ...S2(up([840, 960], 'ok', -4)), eyes: { closed: 'happy' }, mouth: 'cat3open', props: { blush: 1, hearts: [[1380, 560, .9]] } }]] },
    think: { dur: 3600, paws: ['R'], tags: 'paw', keys: [[.15, S2(null, up([1090, 1215], 'upBack', -24))], [.35, { ...S2(null, up([1090, 1215], 'upBack', -24)), eyes: { look: [16, -14] }, head: { roll: 6 }, mouth: 'side', props: { dots: 1 } }],
      [.6, { ...S2(null, up([1090, 1215], 'upBack', -24)), eyes: { look: [18, -16], lid: .18 }, head: { roll: 8 }, mouth: 'side', props: { dots: 3 } }], [.86, { ...S2(null, up([1090, 1215], 'upBack', -18)), eyes: { look: [0, -8] }, head: { roll: -5 }, mouth: 'o', props: { question: 1 }, ears: { L: [0, 14], R: [-8, -6] } }]] },
    scared: { dur: 3000, paws: ['L', 'R'], tags: 'paw', keys: [[.08, { eyes: { pupil: .55 }, mouth: 'o', head: { y: -10 }, ears: { L: [-8, -10], R: [-8, -10] } }],
      [.25, { ...S2(up([772, 1090], 'upSpread', -8), up([1270, 1090], 'upSpread', 8)), eyes: { pupil: .5 }, mouth: 'wavy', body: { y: 8 }, head: { y: 10 }, ears: { L: [24, 8], R: [24, 8] }, props: { sweat: 1 } }],
      [.6, { ...S2(up([780, 1085], 'upSpread', 4), up([1262, 1085], 'upSpread', -4)), eyes: { pupil: .5, look: [-8, 0] }, mouth: 'wavy', body: { y: 10 }, head: { y: 12, roll: 2 }, ears: { L: [28, 10], R: [28, 10] }, props: { sweat: 1, shake: 1 } }],
      [.86, { ...S2(up([800, 1060], 'upFront', 6), up([1240, 1060], 'upFront', -6)), eyes: { pupil: .6, look: [0, 6], lidL: .2 }, mouth: 'frown', body: { y: 8 }, head: { y: 10 }, ears: { L: [20, 6], R: [20, 6] }, props: { sweat: 1 } }]],
      f: p => p > .25 && p < .6 ? { head: { x: Math.sin(p * 220) * 3 } } : null },
    groom: { dur: 4200, paws: ['L'], tags: 'paw', keys: [[.15, { ...S2(up([960, 1120], 'upBack', 18)), mouth: 'lick', mouthOpen: .6, eyes: { closed: 'happy' }, head: { roll: -4 } }], [.3, { ...S2(up([960, 1120], 'upBack', 14)), mouth: 'lick', mouthOpen: 1, eyes: { closed: 'happy' }, head: { roll: -4 } }],
      [.45, { ...S2(up([790, 1010], 'upBack', -10)), eyes: { closed: 'sleep' }, head: { roll: -8 }, ears: { L: [6, 10] } }], [.6, { ...S2(up([720, 880], 'upBack', -26)), eyes: { closed: 'sleep' }, head: { roll: -12, pitch: -.2 }, ears: { L: [20, 24] } }],
      [.72, { ...S2(up([790, 1010], 'upBack', -10)), eyes: { closed: 'sleep' }, head: { roll: -8 }, ears: { L: [6, 10] } }], [.84, { ...S2(up([720, 880], 'upBack', -26)), eyes: { closed: 'sleep' }, head: { roll: -12, pitch: -.2 }, ears: { L: [20, 24] } }],
      [.94, { ...S2(up([810, 1060], 'upBack', 0)), eyes: { closed: 'happy' }, head: { roll: -5 }, mouth: 'smile' }]] },
    // licking: the back of the paw faces us, as in the user's note
    lick: { dur: 3000, paws: ['R'], tags: 'paw', keys: [[.15, { ...S2(null, up([1070, 1150], 'upBack', -12)), eyes: { look: [4, 10] } }], [.3, { ...S2(null, up([1070, 1150], 'upBack', -12)), eyes: { closed: 'happy' }, mouth: 'lick', mouthOpen: .4, head: { roll: 3 } }],
      [.45, { ...S2(null, up([1070, 1140], 'upBack', -16)), eyes: { closed: 'happy' }, mouth: 'lick', mouthOpen: 1, head: { roll: 5, pitch: -.15 } }], [.6, { ...S2(null, up([1070, 1150], 'upBack', -12)), eyes: { closed: 'happy' }, mouth: 'lick', mouthOpen: .4, head: { roll: 3 } }],
      [.75, { ...S2(null, up([1070, 1140], 'upBack', -16)), eyes: { closed: 'happy' }, mouth: 'lick', mouthOpen: 1, head: { roll: 5, pitch: -.15 } }], [.9, { mouth: 'blep', eyes: { closed: 'happy' }, props: { blush: 1 } }]] },
    scratch: { dur: 2600, paws: ['R'], tags: 'paw', keys: [[.18, { ...S2(null, up([1405, 960], 'upBack', 30)), head: { roll: 8 }, eyes: { closed: 'sleep', which: 'R' }, mouth: 'smile', ears: { R: [10, 30] } }],
      [.84, { ...S2(null, up([1410, 960], 'upBack', 30)), head: { roll: 9 }, eyes: { closed: 'happy' }, mouth: 'cat3open', ears: { R: [12, 32] } }]],
      f: p => p > .2 && p < .82 ? (s => ({ paws: { R: { P: [1410, 955 - s * 36], rot: 30 + s * 10 } }, props: { lines: [[1500, 860, -.4], [1510, 920, 0], [1500, 980, .4]] } }))(Math.sin((p - .2) / .62 * Math.PI * 10)) : null },
    tap: { dur: 2400, paws: [], tags: 'paw idle', keys: [[.1, {}], [.9, {}]], f: (p, base) => { const s = (p * 10) % 1, i = 3 - Math.floor(((p * 10) % 4)); const t = [0, 0, 0, 0]; t[i] = -1.2 * Math.sin(s * Math.PI); return { paws: { R: { toes: t } } }; } },
    knead: { dur: 3400, paws: ['L', 'R'], tags: 'paw', keys: [[.12, { eyes: { closed: 'happy' }, head: { y: 3 } }], [.88, { eyes: { closed: 'happy' }, head: { y: 3 } }]],
      f: (p, base) => { const o = { paws: {} }; for (const sd of ['L', 'R']) { const l = Math.max(0, Math.sin(p * Math.PI * 10 + (sd === 'L' ? 0 : Math.PI))) * 15; o.paws[sd] = { lift: l, pose: l > 4 ? 'idle' : 'front', curl: l / 15 }; } return o; } },
    drum: { dur: 2400, paws: [], tags: 'paw idle', keys: [[.12, { eyes: { lid: .38, tilt: 6, look: [14, 6] }, mouth: 'flat' }], [.88, { eyes: { lid: .38, tilt: 6, look: [14, 6] }, mouth: 'flat' }]],
      f: p => { const t = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) t[i] = -Math.max(0, Math.sin(p * Math.PI * 16 - i * .9)) * 1.1; return { paws: { R: { toes: t } } }; } },
    mouseTap: { dur: 2600, paws: [], tags: 'paw idle', keys: [[.1, { eyes: { look: [-10, 8] } }], [.9, { eyes: { look: [-10, 8] } }]],
      f: p => { const seq = [1, 2, 1, 3, 2, 1, 0, 1], i = Math.floor(p * 16) % seq.length, s = (p * 16) % 1, t = [-.15, -.15, -.15, -.15]; t[seq[i]] = 1.1 * Math.sin(s * Math.PI); return { paws: { L: { toes: t, pose: 'front' } } }; } },
    stretch: { dur: 3400, paws: ['L', 'R'], tags: 'paw', keys: [[.18, { ...S2(up([660, 1150], 'idle'), up([1385, 1150], 'idle')), mouth: 'yawnWide', mouthOpen: .4, eyes: { lid: .45 } }],
      [.45, { ...S2(up([575, 1075], 'upBack', -6), up([1465, 1070], 'upBack', 6)), mouth: 'yawnWide', mouthOpen: 1.1, eyes: { closed: 'sleep' }, head: { pitch: .5 }, ears: { L: [18, 10], R: [18, 10] }, body: { sq: -1 } }],
      [.7, { ...S2(up([575, 1075], 'upBack', 4), up([1465, 1070], 'upBack', -4)), mouth: 'yawnWide', mouthOpen: .9, eyes: { closed: 'sleep' }, head: { pitch: .4 }, ears: { L: [18, 10], R: [18, 10] }, body: { sq: -1 } }],
      [.88, { mouth: 'smile', eyes: { lid: .5 } }]] },
    eat: { dur: 5200, paws: ['L', 'R'], tags: 'paw', keys: [[.1, { ...S2(up([895, 1150], 'upBack', 34), up([1147, 1150], 'upBack', -34)), props: { food: 1 }, eyes: { look: [0, 12] }, mouth: 'o' }],
      [.9, { ...S2(up([905, 1150], 'upBack', 30), up([1137, 1150], 'upBack', -30)), props: { food: .35, cheeks: .6 }, eyes: { closed: 'happy' }, mouth: 'chew' }]],
      f: p => { if (p < .1 || p > .9) return null; const q = (p - .1) / .8, ch = Math.abs(Math.sin(q * Math.PI * 9)), bite = Math.sin(q * Math.PI * 3) > .92;
        return { mouth: bite ? 'open' : 'chew', mouthOpen: bite ? .8 : ch, props: { food: 1 - .65 * q, cheeks: .3 + .5 * ch * Math.min(1, q * 3), crumbs: q > .2 ? 1 : 0 }, head: { y: ch * 4, roll: Math.sin(q * 11) * 2 }, ears: { L: [-4, -4], R: [-4, -4] }, eyes: q > .25 ? { closed: 'happy' } : { look: [0, 12] } }; } },
    yap: { dur: 3000, tags: 'face', keys: [[.06, { mouth: 'yap', ears: { L: [-8, -8], R: [-8, -8] } }], [.94, { mouth: 'yap', ears: { L: [-8, -8], R: [-8, -8] } }]],
      f: p => { const k = Math.abs(Math.sin(p * Math.PI * 13)); return { mouthOpen: .2 + .9 * k, head: { y: -6 * k, roll: Math.sin(p * 23) * 4, x: Math.sin(p * 17) * 4 }, eyes: { look: [Math.sin(p * 9) * 10, -4] }, props: { lines: k > .7 ? [[1250, 1000, -.3], [1270, 1040, 0], [1250, 1080, .3]] : null } }; } },
    // face + head
    wink: { dur: 900, tags: 'face', keys: [[.25, { eyes: { closed: 'sleep', which: 'R' }, mouth: 'smile', head: { roll: -3 }, props: { blush: .6 } }], [.7, { eyes: { closed: 'sleep', which: 'R' }, mouth: 'smile', head: { roll: -3 }, props: { blush: .6 } }]] },
    happy: { dur: 1500, tags: 'face', keys: [[.2, { eyes: { closed: 'happy' }, mouth: 'open', mouthOpen: .7, ears: { L: [-6, -6], R: [-6, -6] } }], [.8, { eyes: { closed: 'happy' }, mouth: 'open', mouthOpen: .7, ears: { L: [-6, -6], R: [-6, -6] } }]], f: p => ({ head: { y: -14 * Math.abs(Math.sin(p * Math.PI * 2)) } }) },
    love: { dur: 1800, tags: 'face', keys: [[.2, { eyes: { closed: 'happy' }, mouth: 'cat3open', head: { roll: -5, y: -6 }, props: { blush: 1, hearts: [[1390, 560, 1]] } }], [.8, { eyes: { closed: 'happy' }, mouth: 'cat3open', head: { roll: 5, y: -6 }, props: { blush: 1, hearts: [[1400, 520, 1.1]] } }]] },
    surprised: { dur: 1400, tags: 'face', keys: [[.12, { mouth: 'o', head: { y: -10 }, eyes: { pupil: .72 }, ears: { L: [-12, -8], R: [-12, -8] } }], [.7, { mouth: 'o', head: { y: -6 }, eyes: { pupil: .78 }, ears: { L: [-10, -6], R: [-10, -6] } }]] },
    talk: { dur: 2200, tags: 'face', keys: [[.08, { mouth: 'open' }], [.92, { mouth: 'open' }]], f: p => { const k = Math.abs(Math.sin(p * Math.PI * 7)); return { mouthOpen: .35 + .65 * k, head: { y: -3 * k, roll: Math.sin(p * 9) * 2 } }; } },
    blep: { dur: 2600, tags: 'face', keys: [[.15, { mouth: 'blep', ...cute }], [.5, { mouth: 'blep', eyes: { closed: 'sleep', which: 'L' }, props: { blush: 1 } }], [.6, { mouth: 'blep', ...cute }], [.85, { mouth: 'blep', ...cute }]] },
    yawn: { dur: 2600, tags: 'face', keys: [[.25, { mouth: 'yawnWide', mouthOpen: .35, eyes: { lid: .45 } }], [.45, { mouth: 'yawnWide', mouthOpen: 1.15, eyes: { closed: 'sleep' }, head: { pitch: .6 }, ears: { L: [18, 10], R: [18, 10] } }],
      [.65, { mouth: 'yawnWide', mouthOpen: 1.05, eyes: { closed: 'sleep' }, head: { pitch: .55 }, ears: { L: [18, 10], R: [18, 10] } }], [.85, { mouth: 'smile', eyes: { lid: .55 }, ears: { L: [8, 10], R: [8, 10] } }]] },
    lookLeft: { dur: 2200, tags: 'face head', keys: [[.2, { head: { roll: -6, x: -8 }, eyes: { look: [-22, 0] } }], [.75, { head: { roll: -6, x: -8 }, eyes: { look: [-22, -2] } }]] },
    lookRight: { dur: 2200, tags: 'face head', keys: [[.2, { head: { roll: 6, x: 8 }, eyes: { look: [22, 0] } }], [.75, { head: { roll: 6, x: 8 }, eyes: { look: [22, -2] } }]] },
    lookAround: { dur: 3400, tags: 'face head', keys: [[.15, { head: { roll: -6, x: -8 }, eyes: { look: [-22, 0] } }], [.35, { head: { roll: -6, x: -8 }, eyes: { look: [-20, -8] } }], [.5, { eyes: { look: [0, 4] } }], [.65, { head: { roll: 6, x: 8 }, eyes: { look: [22, 0] } }], [.85, { head: { roll: 6, x: 8 }, eyes: { look: [20, -8] } }]] },
    nodUp: { dur: 1800, tags: 'face head', keys: [[.3, { head: { pitch: .8 }, eyes: { look: [0, -12] }, ears: { L: [6, 0], R: [6, 0] } }], [.7, { head: { pitch: .8 }, eyes: { look: [0, -12] }, ears: { L: [6, 0], R: [6, 0] } }]] },
    nodDown: { dur: 1800, tags: 'face head', keys: [[.3, { head: { pitch: -.8 }, eyes: { look: [0, 12] }, ears: { L: [-6, -8], R: [-6, -8] } }], [.7, { head: { pitch: -.8 }, eyes: { look: [0, 12] }, ears: { L: [-6, -8], R: [-6, -8] } }]] },
    tilt: { dur: 1600, tags: 'face head', keys: [[.3, { head: { roll: 9, x: 6 }, eyes: { look: [8, -4] }, ears: { L: [-5, 0], R: [0, 10] } }], [.7, { head: { roll: 9, x: 6 }, eyes: { look: [8, -4] }, ears: { L: [-5, 0], R: [0, 10] } }]] },
    earFlickL: { dur: 420, tags: 'face ear', keys: [[.25, { ears: { L: [0, -26] } }], [.5, { ears: { L: [0, 10] } }], [.75, { ears: { L: [0, -4] } }]] },
    earFlickR: { dur: 420, tags: 'face ear', keys: [[.25, { ears: { R: [0, 30] } }], [.5, { ears: { R: [0, -8] } }], [.75, { ears: { R: [0, 4] } }]] },
    earPerk: { dur: 1400, tags: 'face ear', keys: [[.2, { ears: { L: [-10, -12], R: [-10, -12] }, eyes: { pupil: 1.08 } }], [.8, { ears: { L: [-10, -12], R: [-10, -12] }, eyes: { pupil: 1.08 } }]] },
    earDroop: { dur: 1800, tags: 'face ear', keys: [[.25, { ears: { L: [8, 55], R: [8, 55] }, eyes: { lid: .3 }, mouth: 'frown' }], [.75, { ears: { L: [8, 55], R: [8, 55] }, eyes: { lid: .3 }, mouth: 'frown' }]] },
    // moods
    bored: { dur: 5200, paws: ['R'], tags: 'mood', keys: [[.12, { eyes: { lid: .45, look: [10, 4] }, mouth: 'flat', ears: { L: [10, 18], R: [10, 18] } }],
      [.3, { ...S2(null, up([1040, 1235], 'upBack', -78)), head: { y: 22, roll: 7 }, eyes: { lid: .5, look: [14, 6] }, mouth: 'flat', ears: { L: [14, 26], R: [14, 26] } }],
      [.55, { ...S2(null, up([1040, 1235], 'upBack', -78)), head: { y: 24, roll: 8 }, eyes: { closed: 'sleep' }, mouth: 'o', props: { sigh: 1 }, ears: { L: [18, 30], R: [18, 30] } }],
      [.75, { ...S2(null, up([1040, 1235], 'upBack', -78)), head: { y: 22, roll: 7 }, eyes: { lid: .5, look: [14, 6] }, mouth: 'flat', ears: { L: [14, 26], R: [14, 26] } }]] },
    annoyed: { dur: 4400, tags: 'mood', keys: [[.12, { eyes: { lid: .4, tilt: 12, look: [18, 4] }, mouth: 'flat', ears: { L: [22, 4], R: [22, 4] } }], [.32, { eyes: { lid: .42, tilt: 14, look: [-16, 2] }, mouth: 'frown', ears: { L: [30, 6], R: [30, 6] }, props: { anger: 1 } }],
      [.55, { eyes: { lid: .42, tilt: 14, look: [10, 8] }, mouth: 'pout', ears: { L: [30, 6], R: [30, 6] }, props: { anger: 1 } }], [.72, { head: { roll: -11, x: -14, pitch: .25 }, eyes: { closed: 'sleep' }, mouth: 'pout', ears: { L: [24, 4], R: [30, 10] } }],
      [.88, { head: { roll: -11, x: -14, pitch: .25 }, eyes: { closed: 'sleep' }, mouth: 'pout', ears: { L: [24, 4], R: [30, 10] } }]],
      f: p => p > .45 && p < .65 ? (() => { const t = [0, 0, 0, 0]; t[0] = t[2] = -Math.max(0, Math.sin(p * 160)); return { paws: { R: { toes: t } } }; })() : null },
    sleepy: { dur: 3200, tags: 'mood', keys: [[.2, { eyes: { lid: .55 }, head: { y: 8, roll: 3 }, ears: { L: [8, 14], R: [8, 14] } }], [.5, { eyes: { lid: .8 }, head: { y: 14, roll: 4, pitch: -.2 }, ears: { L: [10, 20], R: [10, 20] } }], [.7, { eyes: { lid: .35 }, head: { y: 4 } }], [.9, { eyes: { lid: .7 }, head: { y: 12, roll: 3 } }]] },
  };
  const VARIANTS = { wave: ['wave1', 'wave2'], point: ['pointFwd', 'pointUp', 'pointSide', 'pointLeft', 'poke'] };
  const IDLE_POOL = [['wave', 1], ['pads', .8], ['point', .8], ['ok', .7], ['think', 1], ['groom', 1], ['lick', 1], ['scratch', 1], ['tap', 1.2], ['mouseTap', 1], ['knead', .8], ['drum', .8], ['stretch', .7],
    ['lookAround', 1.4], ['lookLeft', .6], ['lookRight', .6], ['tilt', .9], ['blep', .8], ['yawn', .6], ['earFlickL', .6], ['earFlickR', .6], ['wink', .5], ['talk', .4], ['love', .4], ['nodUp', .4], ['eat', .5], ['yap', .4]];
  function pickIdle(idleFor) {
    let pool = IDLE_POOL.map(([k, w]) => [k, k === ST.lastClip || (ST.disabled && ST.disabled.has(k)) ? 0 : w]);
    if (idleFor > 20000) pool = pool.concat([['bored', 2.2], ['sleepy', 1.4], ['annoyed', .4]].filter(([k]) => !(ST.disabled && ST.disabled.has(k))));
    if (!pool.some(([, w]) => w > 0)) return null;
    const tot = pool.reduce((s, [, w]) => s + w, 0); let r = Math.random() * tot;
    for (const [k, w] of pool) { r -= w; if (r <= 0) return k; } return pool[0][0];
  }
  function play(name, auto) {
    if (name === 'sleep') { ST.sleep = .01; ST.clip = null; pickSleep(); return; }
    if (name === 'wake') { wake(); return; }
    const pick = VARIANTS[name] ? VARIANTS[name][Math.floor(Math.random() * VARIANTS[name].length)] : name;
    const c = C[pick]; if (!c) return;
    if (!auto) { wake(); ST.lastInput = performance.now(); }
    if (c.paws && c.paws.length || /paw|mood/.test(c.tags || '')) resetPaws();
    ST.clip = { name: pick, c, t: 0, fade: 0 }; ST.lastClip = name; ST.clipCount = (ST.clipCount || 0) + 1;
  }
  function resetPaws() {                                 // clean paws: no half-finished tap, no leftover turn / curl / toes
    for (const sd of ['L', 'R']) {
      const t = taps[sd]; if (t && t.pressed) keyDown(t.code, false); if (t) fxKey(t.code, 'release'); taps[sd] = null;
      toeTaps[sd].forEach(q => { if (q.pressed) keyDown(q.code, false); fxKey(q.code, 'release'); }); toeTaps[sd] = [];
      Object.assign(P0[sd], { P: restFor(sd), lift: 0, pose: 'idle', v: A[sd].nat, rot: 0, curl: 0, sq: 1, toes: [0, 0, 0, 0], off: [0, 0], idleAt: 0, locked: false });
      A[sd].turn = 0;
    }
  }
  function pickSleep() { const pref = ST.sleepPref || 'random'; ST.sleepStyle = SLEEP_STYLES.includes(pref) ? pref : SLEEP_STYLES[Math.floor(Math.random() * SLEEP_STYLES.length)]; }
  function wake() { if (ST.sleep > 0) { ST.sleep = 0; if (!ST.clip) play('earPerk', true); } }
  function clipPose(clip, base) {
    const c = clip.c, p = clamp(clip.t / c.dur, 0, 1), ks = [[0, null], ...c.keys, [1, null]];
    let i = 0; while (i < ks.length - 2 && p > ks[i + 1][0]) i++;
    const [t0, k0] = ks[i], [t1, k1] = ks[i + 1], u = ease(clamp((p - t0) / ((t1 - t0) || 1), 0, 1));
    const A0 = k0 ? resolvePaws(merge(base, JSON.parse(JSON.stringify(k0)))) : base, A1 = k1 ? resolvePaws(merge(base, JSON.parse(JSON.stringify(k1)))) : base;
    let out = mix(A0, A1, u);
    if (c.f) { const extra = c.f(p, base); if (extra) out = merge(out, extra); }
    return out;
  }

  // ---------------------------------------------------------------- subtle typing faces + sleeping styles
  const TYPE_FACES = {
    focus: (b, w) => { b.eyes.lid = .22 * w; if (w > .5) b.mouth = 'flat'; },
    smile: (b, w) => { if (w > .4) b.mouth = 'smile'; b.eyes.lid = .1 * w; },
    tongue: (b, w) => { if (w > .5) b.mouth = 'tip'; b.eyes.lid = .18 * w; },
    pout: (b, w) => { if (w > .5) b.mouth = 'pout'; b.eyes.pupil = 1 - .06 * w; },
    curious: (b, w) => { b.eyes.pupil = 1 + .12 * w; b.ears.L[0] -= 6 * w; b.ears.R[0] -= 6 * w; },
    determined: (b, w) => { b.eyes.lid = .2 * w; b.eyes.tilt = 7 * w; if (w > .5) b.mouth = 'flat'; },
    hum: (b, w, t) => { b.eyes.lid = .3 * w; if (w > .4) b.mouth = 'smile'; b.head.roll += Math.sin(t / 380) * 2 * w; },
  };
  const SLEEP_STYLES = ['nod', 'droop', 'tilt', 'bubble', 'paws', 'smile'];
  function sleepStyle(b, sl, br, t) {
    const k = ST.sleepStyle || 'nod';
    if (k === 'droop') { b.head.y += 22 * sl; b.head.pitch = -.6 * sl; b.ears = { L: [10 * sl, 42 * sl], R: [10 * sl, 42 * sl] }; }
    else if (k === 'tilt') { b.head.roll += 12 * sl; b.head.x += 10 * sl; if (sl > .6) { b.mouth = 'o'; b.mouthOpen = .35 + .3 * br; } b.ears.R = [4, 30 * sl]; }
    else if (k === 'bubble') { if (sl > .7) { b.props.bubble = .25 + .75 * br; b.mouth = 'o'; b.mouthOpen = .25; } }
    else if (k === 'paws') { if (sl > .4) { const q = clamp((sl - .4) / .6, 0, 1); b.paws.L = { ...b.paws.L, P: mix(b.paws.L.P, [915, 1195], q), pose: q > .5 ? 'upBack' : b.paws.L.pose, rot: 24 * q, lift: 0 }; b.paws.R = { ...b.paws.R, P: mix(b.paws.R.P, [1127, 1195], q), pose: q > .5 ? 'upBack' : b.paws.R.pose, rot: -24 * q, lift: 0 }; b.head.y += 16 * q; b.eyes.closed = 'happy'; } }
    else if (k === 'smile') { if (sl > .5) { b.eyes.closed = 'happy'; b.mouth = 'smile'; b.props.blush = .5; } }
  }

  // ---------------------------------------------------------------- frame loop
  let last = performance.now(), acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (ST.paused || document.hidden) { last = now; return; }
    const raw = Math.min(50, now - last); acc += raw;
    if (ST.fpsCap < 60 && acc < 1000 / ST.fpsCap - 1) return;          // optional frame cap (performance mode)
    last = now; const dt = Math.min(50, acc) * ST.speed; acc = 0;
    const t = (now - ST.t0) * ST.speed;
    // mouse follows its goal, click / scroll decay
    ST.mouseOff = mix(ST.mouseOff, ST.mouseGoal, Math.min(1, dt / 70)); ST.click = Math.max(0, ST.click - dt / 120);
    ST.scroll = Math.max(0, ST.scroll - dt / 400); ST.scrollT = (ST.scrollT || 0) + dt;
    tickPaws(dt, now); fxTick(dt);
    // sleep stages
    const idleFor = now - ST.lastInput;
    if (ST.autoSleep && !ST.demo && idleFor > ST.sleepT && ST.sleep === 0 && !ST.clip) { play('yawn', true); ST.sleep = .01; pickSleep(); }
    if (ST.sleep > 0) ST.sleep = Math.min(1, ST.sleep + dt / 1600);
    const sl = ease(ST.sleep);
    // base life
    // breathing: deeper and faster after a long typing burst (heavy breath), slow when asleep
    const heavy = ST.breathMode === 'heavy' ? .5 : 0;
    ST.typing = lerp(ST.typing || 0, ST.energy > .12 ? 1 : 0, Math.min(1, dt / 300));                 // no breathing motion while typing
    ST.brPh = (ST.brPh || 0) + dt / (ST.sleep > .5 ? 3200 : 2600) * Math.PI * 2;
    const br = ST.breathe ? (1 - Math.cos(ST.brPh)) / 2 * (ST.breathDepth ?? 1) * (1 + 1.2 * heavy) * (1 - ST.typing) : 0;
    // key press body kick
    let kk = 0; if (ST.kick) { ST.kick.t += dt; const q = ST.kick.t / 220; kk = q < 1 ? Math.sin(q * Math.PI) * ST.kick.big : 0; if (q >= 1) ST.kick = null; }
    ST.dip = { L: ST.kick && ST.kick.side === 'L' ? 7 * kk : 0, R: ST.kick && ST.kick.side === 'R' ? 7 * kk : 0 };
    ST.energy = Math.max(0, ST.energy - dt / 2600); ST.bob = Math.max(0, ST.bob - dt / 200); ST.tiltKick = (ST.tiltKick || 0) * Math.pow(.5, dt / 700);
    const leanGoal = (ST.lastSide === 'L' ? -1 : 1) * 7 * ST.energy + Math.sin(t / 2700) * 2.2 * (1 - sl) + ST.leanReq * .55 + clamp(((ST.typeX ?? 1100) - 1100) * .06, -16, 16) * ST.energy;
    ST.lean = lerp(ST.lean, leanGoal, Math.min(1, dt / 200));
    const bob = Math.sin(ST.bob * Math.PI) * 3;
    // blink: 3-6 s, sometimes double
    ST.blinkAt -= dt; if (ST.blinkAt < 0 && ST.sleep === 0) { ST.blinkT = 0; ST.blinkAt = rnd(3000, 6000); if (Math.random() < .2) ST.blinkAt = 260; }
    let squish = 0; if (ST.blinkT >= 0) { ST.blinkT += dt; const q = ST.blinkT / 200; squish = q < 1 ? Math.min(1, (1 - Math.abs(1 - q * 2)) * 1.4) : 0; if (q >= 1) ST.blinkT = -1; }
    // ear twitch now and then
    ST.earAt -= dt; if (ST.earAt < 0 && !ST.clip && ST.sleep === 0) { play(Math.random() < .5 ? 'earFlickL' : 'earFlickR', true); ST.earAt = rnd(8000, 15000); }
    // look: cursor > keys while typing > idle wander
    ST.lookAt -= dt; if (ST.lookAt < 0) { ST.lookGoal = Math.random() < .5 ? [0, 0] : [rnd(-22, 22), rnd(-10, 10)]; ST.lookAt = rnd(1500, 4000); }
    let lg = ST.cursor || ST.lookGoal; if (!ST.cursor && ST.energy > .25 && ST.lastKey) lg = [clamp((KEYS[ST.lastKey].cx - 1021) / 26, -16, 16), 12];
    ST.look = mix(ST.look, lg, Math.min(1, dt / 90));
    const base = DEF();
    base.body = { x: ST.lean, y: bob * .4 + 2 * kk, sq: .5 * kk, br };
    base.head = { yaw: 0, pitch: 0, roll: 4 * sl + ST.lean * .3 + ST.tiltKick + (ST.cursor ? clamp(ST.cursor[0] / 26, -1, 1) * 4 : 0), x: ST.lean * .2, y: bob + 14 * sl + (ST.kick && ST.kick.big > .9 ? 5 * kk : 0) - 3 * heavy * br, whisk: Math.sin(t / 900) * 1.2 };
    base.eyes = { ...base.eyes, look: ST.look, squish, lid: sl > 0 ? clamp(sl / .35, 0, 1) : 0, closed: sl > .35 ? 'sleep' : null };
    base.ears = { L: [8 * sl + 3 * ST.energy * -1, 14 * sl], R: [8 * sl - 3 * ST.energy, 14 * sl] };
    base.props.zzz = sl > .9 ? 1 : 0;
    if (sl > .5) base.head.pitch = -.3;
    // mouse active: body and head drift a little toward where the eyes look
    if (ST.cursor && sl < .3) { const c = ST.cursor, m = ST.mouseAct = lerp(ST.mouseAct || 0, 1, Math.min(1, dt / 400)); base.body.x += c[0] * .32 * m; base.head.x += c[0] * .3 * m; base.head.y += c[1] * .35 * m; base.ears.L[0] += c[0] * .12 * m; base.ears.R[0] -= c[0] * .12 * m; }
    else ST.mouseAct = 0;
    // typing: small, calm expressions that change every few seconds
    if (ST.typing > .05 && sl === 0) { ST.tfT = (ST.tfT || 0) - dt; if (ST.tfT < 0 || !ST.tf) { const ks = Object.keys(TYPE_FACES).filter(k => k !== ST.tfK); ST.tfK = ks[Math.floor(Math.random() * ks.length)]; ST.tf = TYPE_FACES[ST.tfK]; ST.tfT = rnd(3500, 7500); } ST.tf(base, ST.typing, t); }
    if (!ST.allowTurn) { base.head.yaw = 0; }
    for (const sd of ['L', 'R']) { const a = P0[sd]; base.paws[sd] = { P: [a.P[0] + (a.off ? a.off[0] : 0), a.P[1] + (a.off ? a.off[1] : 0)], pose: a.pose, v: a.v, rot: a.rot, lift: a.lift, curl: a.curl, sq: a.sq, toes: [...a.toes] }; }
    if (sl > 0) sleepStyle(base, sl, br, t);
    // idle director: variations after a few quiet seconds
    if (ST.idleVar && !ST.clip && !ST.demo && ST.sleep === 0 && !taps.L && !taps.R && idleFor > 3500) { ST.nextVar -= dt; if (ST.nextVar < 0) { const k = pickIdle(idleFor); if (k) play(k, true); ST.nextVar = rnd(4500, 9000); } }
    // clip layer
    let pose = base;
    if (ST.clip) {
      const cl = ST.clip; cl.t += dt;
      if (cl.fade) cl.fade = Math.min(1, cl.fade + dt / 150);
      if (cl.t >= cl.c.dur || cl.fade >= 1) { const usedPaws = cl.c.paws && cl.c.paws.length || /paw|mood/.test(cl.c.tags || ''); ST.clip = null; if (usedPaws && !cl.fade) resetPaws(); }
      else { const cp = clipPose(cl, base); pose = cl.fade ? mix(cp, base, cl.fade) : cp; }
    }
    if (ST.override) pose = resolvePaws(merge(pose, JSON.parse(JSON.stringify(ST.override))));
    for (const f of PRE) pose = f(pose, dt) || pose;
    render(pose);
  }

  // ---------------------------------------------------------------- static posing (animation sheets)
  function pose(spec) {
    ST.paused = true; const s = JSON.parse(JSON.stringify(spec || {}));
    if (s.mouseOff) ST.mouseOff = s.mouseOff; ST.click = s.mouseDown ? 1 : 0;
    const b = DEF(); for (const sd of ['L', 'R']) b.paws[sd].P = restFor(sd);
    if (s.bodyY != null) s.body = { ...(s.body || {}), y: s.bodyY }; if (typeof s.body === 'number') s.body = { x: s.body };
    Object.values(KEYS).forEach(k => { k.down = 0; k.y = 0; k.v = 0; k.moving = false; k.cap.forEach(c => c.setAttribute('transform', '')); }); (s.press || []).forEach(c => keyDown(c, true));
    render(resolvePaws(merge(b, s)));
  }

  // ---------------------------------------------------------------- demos
  const ROWS_ORDER = ['Escape', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'Backspace', 'CapsLock', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Enter',
    'ShiftLeft', 'KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'ShiftRight', 'ControlLeft', 'AltLeft', 'MetaLeft', 'Space', 'AltRight', 'ControlRight'];
  const SENT = 'the quick brown fox jumps over the lazy cat ', WASD = 'wwwaasdddsswadwasd';
  const toCode = ch => ch === ' ' ? 'Space' : 'Key' + ch.toUpperCase();
  let demoTimer = null;
  function stopDemo() { clearTimeout(demoTimer); demoTimer = null; ST.demo = null; ST.mouseGoal = [110, -1]; document.querySelectorAll('[data-demo]').forEach(b => b.classList.remove('on')); }
  function runDemo(name) {
    stopDemo(); ST.demo = name; wake(); ST.clip = null; document.querySelector(`[data-demo="${name}"]`)?.classList.add('on');
    let i = 0;
    const step = (fn, ms) => { const go = () => { if (ST.demo !== name) return; const more = fn(i++); if (more !== false) demoTimer = setTimeout(go, (typeof ms === 'function' ? ms(i) : ms) / ST.speed); else stopDemo(); }; go(); };
    if (name === 'leftTour') { setMode('left'); step(n => n < ROWS_ORDER.length ? press(ROWS_ORDER[n], true) : false, 230); }
    if (name === 'rightTour') { setMode('right'); step(n => n < ROWS_ORDER.length ? press(ROWS_ORDER[n], true) : false, 230); }
    if (name === 'both') { setMode('both'); step(n => n < SENT.length * 2 ? press(toCode(SENT[n % SENT.length]), true) : false, 150); }
    if (name === 'wasd') { setMode('mouse'); step(n => { if (n > WASD.length * 2) return false; press(toCode(WASD[n % WASD.length]), true); const a = n / 7; ST.mouseGoal = [110 + 40 * Math.sin(a), 10 * Math.cos(a)]; if (n % 6 === 5) { ST.click = 1; mouseFx('click', 'L'); } }, 180); }
    if (name === 'hold') { setMode('mouse'); step(n => { if (n > 5) return false; const k = ['KeyW', 'KeyD', 'KeyA', 'Space', 'KeyS', 'KeyW'][n]; press(k); setTimeout(() => release(k), 900 / ST.speed); }, 1300); }
    if (name === 'mouseKeys') { setMode('mouse'); step(n => { if (n > SENT.length * 2) return false; press(toCode(SENT[n % SENT.length]), true); const a = n / 9; ST.mouseGoal = [110 + 45 * Math.sin(a), 14 * Math.cos(a * 1.3)]; if (n % 11 === 10) { ST.click = 1; mouseFx('click', 'L'); } if (n % 13 === 12) { ST.scroll = 1; mouseFx('scroll', 1); } }, 170); }
    if (name === 'mouseSlide') { setMode('mouse'); step(n => { if (n > 80) return false; const p = (1 - Math.cos(n / 40 * Math.PI)) / 2; ST.mouseGoal = [110 * p, -1 * p]; if (n === 40 || n === 80) { ST.click = 1; mouseFx('click', 'L'); } }, 60); }
    if (name === 'showreel') { const list = Object.keys(C).filter(k => !k.startsWith('ear')); step(n => { if (n >= list.length) return false; play(list[n]); }, n => (C[Object.keys(C).filter(k => !k.startsWith('ear'))[n - 1]]?.dur || 1000) + 400); }
  }

  // ---------------------------------------------------------------- input + UI
  function setMode(m) { ST.mode = m; document.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m)); P0.L.locked = false; }
  const typing = e => e.target.closest && e.target.closest('input,select,textarea');
  addEventListener('keydown', e => { if (ST.noDomKeys || typing(e) || e.repeat) return; if (['Space', 'Tab', 'Backspace', 'Quote', 'Slash'].includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault(); if (ST.demo) stopDemo(); press(e.code); });
  addEventListener('keyup', e => { if (ST.noDomKeys || typing(e)) return; release(e.code); });
  addEventListener('blur', () => [...ST.held].forEach(release));
  const stage = $('stage');
  if (stage) {
    stage.addEventListener('pointermove', e => {
      if (ST.noStagePointer) return;
      const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      ST.cursor = [clamp((x - .5) * 70, -26, 26), clamp((y - .42) * 50, -16, 16)]; ST.lastInput = performance.now(); wake();
      if (!ST.demo && (ST.mode === 'mouse' || ST.mode === 'right')) ST.mouseGoal = [clamp((x - .5) * 400 + 110, -30, 160), clamp((y - .5) * 120, -28, 24)];
    });
    stage.addEventListener('pointerleave', () => { ST.cursor = null; });
    stage.addEventListener('pointerdown', e => { if (ST.noStagePointer) return; if (ST.mode === 'mouse' || ST.mode === 'right') { ST.click = 1; mouseFx('click', e.button === 2 ? 'R' : 'L'); } ST.lastInput = performance.now(); wake(); });
    stage.addEventListener('wheel', e => { if (ST.noStagePointer) return; e.preventDefault(); ST.scroll = 1; mouseFx('scroll', e.deltaY < 0 ? 1 : -1); ST.lastInput = performance.now(); wake(); }, { passive: false });
    stage.addEventListener('contextmenu', e => e.preventDefault());
  }
  function hud() {}
  setMode('mouse');
  window.NewCat = { FRONT, hooks: HOOKS, pre: PRE, P0, restFor, keyDown, fxKey, wake, SLEEP_STYLES, mix, merge, DEF, resetPaws, ST, A, KEYS, CLIPS: C, VIEWS, press, release, play, setMode, runDemo, stopDemo, pose, render, svg, el, defs, mouseFx, parts: { body, head, mouse } };
  requestAnimationFrame(frame);
})();
