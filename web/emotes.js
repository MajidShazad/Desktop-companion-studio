/* Streamies Studio: emotes, reactions and the pick-up sequence for the overlay cat.
   Runs on top of the overlay engine (index.html) without changing it: everything is done with wrapper <g>
   groups and overlay layers, so it works for every breed, head shape, skin, keyboard and mouse.
   Locked emotes (see emotes-catalog.js) only play as a labelled preview in the studio. */
(() => {
'use strict';
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
const INK = '#2a1c19', FUR = 'var(--fur,#0B0B0B)', SLEEVE = 'var(--armc,var(--fur,#0B0B0B))', PAWC = 'var(--pawc,var(--fur,#0B0B0B))', CREAM = '#FFF7E6', OL = '#ffffff';
const FONT = "'Lilita One','Arial Black',Impact,sans-serif";
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, u) => a + (b - a) * u;
const sm = u => { u = cl(u, 0, 1); return u * u * (3 - 2 * u); };
const easeOut = u => 1 - Math.pow(1 - cl(u, 0, 1), 3);
const back = u => { u = cl(u, 0, 1); const c = 2.2; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
const seg = (t, a, b) => cl((t - a) / (b - a), 0, 1);
const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const f1 = v => (+v).toFixed(1);

let svg, T, ready = false;
const W = {};              // wrappers
let HF, AF, BF, LF;            // head fx (head-local), above-all fx (root), behind-cat fx (root)

function wrapEl(el, key) {
  if (!el) return null;
  if (el.__labW) return el.__labW;
  const w = document.createElementNS(NS, 'g');
  w.setAttribute('data-lab', key);
  el.parentNode.insertBefore(w, el);
  w.appendChild(el);
  el.__labW = w;
  return w;
}
function layer(id, parent, before) {
  const g = document.createElementNS(NS, 'g');
  g.id = id; g.style.pointerEvents = 'none';
  if (before) parent.insertBefore(g, before); else parent.appendChild(g);
  return g;
}
function rootM(el) { return svg.getCTM().inverse().multiply(el.getCTM()); }
const setAttr = (el, k, v) => { if (!el) return; const c = el.__c || (el.__c = {}); if (c[k] === v) return; c[k] = v; v == null ? el.removeAttribute(k) : el.setAttribute(k, v); };
const setHTML = (el, h) => { if (el.__h !== h) { el.__h = h; el.innerHTML = h; } };
const setVis = (el, hidden) => { if (!el) return; const v = hidden ? 'hidden' : ''; if (el.__v !== v) { el.__v = v; el.style.visibility = v; } };
let HM = null, SH = null;                                               // head matrix / shoulders, once per frame
function mapPt(m, x, y) { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x, p.y]; }
const mstr = m => `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].map(v => v.toFixed(4)).join(' ')})`;
const pose = (dx, dy, r, px, py) => new DOMMatrix().translate(dx, dy).translate(px, py).rotate(r).translate(-px, -py);

function init() {
  svg = $('stage'); T = window.catTest;
  if (!svg || !T || !$('head_rig')) return setTimeout(init, 200);
  const ob = $('outline_base');
  const useOf = (par, ref) => par && [...par.children].find(u => (u.getAttribute('href') || u.getAttribute('xlink:href')) === ref);
  // cat parts (all get the same "cat" transform)
  W.cat = ['torso_back', 'torso_front', 'arm_top', 'outline_arms'].map(id => wrapEl($(id), 'cat-' + id));
  const ubody = useOf(ob, '#torso_back'); if (ubody) W.cat.push(wrapEl(ubody, 'cat-obody'));
  W.head = wrapEl($('head_rig'), 'head');
  W.earL = wrapEl($('ear_left'), 'earL'); W.earR = wrapEl($('ear_right'), 'earR');
  W.tail = wrapEl($('tail'), 'tail');
  W.chair = wrapEl($('chair'), 'chair');
  W.pupL = wrapEl($('left_pupil'), 'pupL'); W.pupR = wrapEl($('right_pupil'), 'pupR');
  // desk parts
  W.kb = [wrapEl($('kb_nudge'), 'kb'), wrapEl($('o_kbn'), 'kb-ol')];
  W.mat = [wrapEl($('deskmat'), 'mat')];
  W.mouse = [wrapEl($('mouse_offset'), 'mouse')];
  const um = useOf(ob, '#mouse_offset'); if (um) W.mouse.push(wrapEl(um, 'mouse-ol'));
  // overlay layers
  BF = layer('lab_back', W.chair.parentNode, W.chair.nextSibling);
  HF = layer('lab_head', $('head_rig'));
  LF = layer('lab_legs', W.kb[0].parentNode, W.kb[0]);
  AF = layer('lab_top', svg.querySelector('#head_rig').__labW.parentNode);
  // keep the top layer above everything the app adds later (pop, grabhand)
  setInterval(() => { if (AF.nextSibling) AF.parentNode.appendChild(AF); }, 500);
  grabAppPaw(); refreshGeo(); hookEars(); initUnlocks();
  ready = true;
  requestAnimationFrame(loop);
  window.dispatchEvent(new Event('emotelab-ready'));
}

/* ---------------- drawing helpers ---------------- */
const txt = (x, y, s, size, fill, o = {}) =>
  `<text x="${f1(x)}" y="${f1(y)}" font-family="${FONT}" font-size="${size}" text-anchor="middle" fill="${fill}" stroke="${o.stroke || INK}" stroke-width="${o.sw || size * 0.12}" paint-order="stroke" stroke-linejoin="round" ${o.rot ? `transform="rotate(${f1(o.rot)} ${f1(x)} ${f1(y)})"` : ''} ${o.op != null ? `opacity="${o.op}"` : ''}>${s}</text>`;
// animated emote sticker text: pop in with squash/stretch, bob + pulse while held, fade out at the end of the clip
function etext(F, t, x, y, s, size, fill, d = 0, rot = 0) {
  const a = seg(t, d, d + .42); if (a <= 0) return '';
  const life = t - d, sc = back(a), wob = (1 - a) * Math.sin(a * Math.PI * 3) * 14;
  const out = F.dur ? 1 - seg(t, F.dur - .3, F.dur) : 1;
  const bob = Math.sin(life * 4.2) * 6 * a, pulse = 1 + .07 * Math.pow(Math.max(0, Math.sin(life * 6.3)), 3) * a;
  const sx = sc * pulse * (1 + .14 * (1 - a)), sy = sc * pulse * (1 - .12 * (1 - a));
  const r = rot + wob + Math.sin(life * 2.6) * 3 * a;
  return `<g opacity="${f1(out)}" transform="translate(${f1(x)} ${f1(y + bob - (1 - a) * 34)}) rotate(${f1(r)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)})">` +
    `<text x="0" y="0" font-family="${FONT}" font-size="${size}" text-anchor="middle" dominant-baseline="middle" fill="none" stroke="${OL}" stroke-width="${size * 0.32}" stroke-linejoin="round">${s}</text>` +
    `<text x="0" y="0" font-family="${FONT}" font-size="${size}" text-anchor="middle" dominant-baseline="middle" fill="${fill}" stroke="${INK}" stroke-width="${size * 0.13}" paint-order="stroke" stroke-linejoin="round">${s}</text>` +
    `<text x="0" y="${f1(-size * .06)}" font-family="${FONT}" font-size="${size}" text-anchor="middle" dominant-baseline="middle" fill="#fff" opacity=".28" clip-path="inset(0 0 55% 0)">${s}</text></g>`;
}
// fluid fire: layered tongues with noisy sway + flicker, glow and rising embers
function flame2(cx, cy, h, w, ph, pal) {
  const tongue = (H, Wd, p, fill, stroke) => {
    const sw = Math.sin(p) * Wd * .38 + Math.sin(p * 2.3 + 1) * Wd * .14, bul = Math.sin(p * 1.7) * Wd * .12;
    return `<path d="M${f1(cx - Wd)} ${f1(cy)} C${f1(cx - Wd * 1.15 - bul)} ${f1(cy - H * .38)} ${f1(cx - Wd * .45 + sw * .5)} ${f1(cy - H * .72)} ${f1(cx + sw)} ${f1(cy - H)} C${f1(cx + Wd * .5 + sw * .55)} ${f1(cy - H * .7)} ${f1(cx + Wd * 1.15 + bul)} ${f1(cy - H * .38)} ${f1(cx + Wd)} ${f1(cy)} Q${f1(cx)} ${f1(cy + Wd * .7)} ${f1(cx - Wd)} ${f1(cy)}Z" fill="${fill}" ${stroke ? `stroke="${INK}" stroke-width="4" stroke-linejoin="round"` : ''}/>`;
  };
  const fl = 1 + .08 * Math.sin(ph * 3.1) + .05 * Math.sin(ph * 7.3);
  return tongue(h * fl, w, ph, pal[0], true) + tongue(h * .74 * fl, w * .72, ph + .9, pal[1]) + tongue(h * .46 * fl, w * .44, ph + 1.8, pal[2]);
}
function fireBand(F, t, x0, x1, y, h, pal, n = 9) {
  F.B.push(`<ellipse cx="${f1((x0 + x1) / 2)}" cy="${f1(y - h * .35)}" rx="${f1((x1 - x0) * .62)}" ry="${f1(h * .75)}" fill="url(#${pal[3]})" opacity="${f1(.75 + .2 * Math.sin(t * 9))}"/>`);
  for (let k = 0; k < n; k++) { const u = k / (n - 1), x = lerp(x0, x1, u), edge = 1 - Math.abs(u - .5) * 1.1;
    F.B.push(flame2(x, y, h * (.55 + .45 * edge) * (1 + .18 * Math.sin(t * 6 + k * 1.9)), 46 + 14 * edge, t * 9 + k * 1.37, pal)); }
  for (let k = 0; k < 26; k++) { const life = 1.1 + rnd(k) * .9, p = ((t + rnd(k + 40) * life) % life) / life;
    const x = lerp(x0, x1, rnd(k + 7)) + Math.sin(t * 3 + k) * 26 * p, yy = y - 40 - p * (h * 1.25 + 80 * rnd(k + 3)), r = (6 + 6 * rnd(k + 2)) * (1 - p * .8);
    (k % 3 ? F.B : F.A).push(`<circle cx="${f1(x)}" cy="${f1(yy)}" r="${f1(r)}" fill="${k % 2 ? pal[2] : pal[1]}" opacity="${f1(1 - p)}"/>`); }
}
const FIRE = ['#ff4d1f', '#ff9a1f', '#ffe066', 'lab_glowO'], ICE = ['#2f8bff', '#4dd4ff', '#dff8ff', 'lab_glowB'];
function star(cx, cy, r, rot = 0, fill = '#FFD43B', sw = 5) {
  let d = '';
  for (let i = 0; i < 10; i++) { const a = (i * 36 - 90 + rot) * Math.PI / 180, rr = i % 2 ? r * 0.45 : r; d += (i ? 'L' : 'M') + f1(cx + Math.cos(a) * rr) + ' ' + f1(cy + Math.sin(a) * rr); }
  return `<path d="${d}Z" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
}
function heart(cx, cy, s, fill = '#ff5d8f', rot = 0, op = 1) {
  return `<path transform="translate(${f1(cx)} ${f1(cy)}) rotate(${f1(rot)}) scale(${(s / 40).toFixed(3)})" opacity="${op}" d="M0 14 C-34 -8 -24 -38 0 -22 C24 -38 34 -8 0 14Z" fill="${fill}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
}
function sparkle(cx, cy, r, op = 1, fill = '#fff') {
  return `<path opacity="${op}" d="M${f1(cx)} ${f1(cy - r)} Q${f1(cx + r * .18)} ${f1(cy - r * .18)} ${f1(cx + r)} ${f1(cy)} Q${f1(cx + r * .18)} ${f1(cy + r * .18)} ${f1(cx)} ${f1(cy + r)} Q${f1(cx - r * .18)} ${f1(cy + r * .18)} ${f1(cx - r)} ${f1(cy)} Q${f1(cx - r * .18)} ${f1(cy - r * .18)} ${f1(cx)} ${f1(cy - r)}Z" fill="${fill}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
}
function drop(cx, cy, s, fill = '#8fd3ff', op = 1) {
  return `<path opacity="${op}" transform="translate(${f1(cx)} ${f1(cy)}) scale(${(s / 30).toFixed(3)})" d="M0 -30 C10 -12 18 0 18 10 C18 22 9 30 0 30 C-9 30 -18 22 -18 10 C-18 0 -10 -12 0 -30Z" fill="${fill}" stroke="${INK}" stroke-width="5"/><path transform="translate(${f1(cx)} ${f1(cy)}) scale(${(s / 30).toFixed(3)})" d="M-8 8 Q-8 18 0 21" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity="${op * .8}"/>`;
}
function puff(cx, cy, r, op = 1, fill = '#f3f3f3') {
  return `<g opacity="${op.toFixed(2)}"><circle cx="${f1(cx - r * .5)}" cy="${f1(cy + r * .1)}" r="${f1(r * .6)}" fill="${fill}" stroke="${INK}" stroke-width="5"/><circle cx="${f1(cx + r * .5)}" cy="${f1(cy + r * .1)}" r="${f1(r * .6)}" fill="${fill}" stroke="${INK}" stroke-width="5"/><circle cx="${f1(cx)}" cy="${f1(cy - r * .3)}" r="${f1(r * .7)}" fill="${fill}" stroke="${INK}" stroke-width="5"/><circle cx="${f1(cx - r * .5)}" cy="${f1(cy + r * .1)}" r="${f1(r * .6 - 4)}" fill="${fill}"/><circle cx="${f1(cx + r * .5)}" cy="${f1(cy + r * .1)}" r="${f1(r * .6 - 4)}" fill="${fill}"/></g>`;
}
function vein(cx, cy, s, op = 1) {
  const p = (r) => `M${f1(-s)} ${f1(-s * .35)} Q${f1(-s * .3)} ${f1(-s * .3)} ${f1(-s * .35)} ${f1(-s)}`;
  let o = '';
  for (let k = 0; k < 4; k++) o += `<path transform="rotate(${k * 90})" d="${p()}" fill="none" stroke="#ff4d4d" stroke-width="${f1(s * .28)}" stroke-linecap="round"/>`;
  return `<g opacity="${op}" transform="translate(${f1(cx)} ${f1(cy)})">${o}</g>`;
}
function flame(cx, cy, h, w, ph, fill = '#ff8a1f', inner = '#ffd43b') {
  const sway = Math.sin(ph) * w * .25;
  const d = (H, Wd, f) => `M${f1(cx - Wd)} ${f1(cy)} C${f1(cx - Wd)} ${f1(cy - H * .45)} ${f1(cx + sway * .4 - Wd * .2)} ${f1(cy - H * .6)} ${f1(cx + sway)} ${f1(cy - H)} C${f1(cx + Wd * .2 + sway * .4)} ${f1(cy - H * .6)} ${f1(cx + Wd)} ${f1(cy - H * .45)} ${f1(cx + Wd)} ${f1(cy)} Q${f1(cx)} ${f1(cy + Wd * .5)} ${f1(cx - Wd)} ${f1(cy)}Z`;
  return `<path d="${d(h, w)}" fill="${fill}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="${d(h * .55, w * .5)}" fill="${inner}"/>`;
}
function bubble(x, y, s, size = 46, op = 1, sc = 1) {
  const w = Math.max(90, s.length * size * .56 + 50), h = size * 1.6;
  return `<g opacity="${op}" transform="translate(${f1(x)} ${f1(y)}) scale(${sc.toFixed(3)})"><path d="M${f1(-w / 2)} ${f1(-h / 2)} h${f1(w)} a26 26 0 0 1 26 26 v${f1(h - 52)} a26 26 0 0 1 -26 26 h${f1(-w + 70)} l-34 30 l6 -30 h${f1(-42)} a26 26 0 0 1 -26 -26 v${f1(-h + 52)} a26 26 0 0 1 26 -26z" fill="#fff" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<text x="0" y="${f1(size * .35)}" font-family="${FONT}" font-size="${size}" text-anchor="middle" fill="${INK}">${s}</text></g>`;
}

/* ---------- face parts (head-local coordinates) ---------- */
let EL = [926.1, 919.8], ER = [1073.9, 919.8], ER_R = 56, MOUTH = [1000, 1012], LINEC = '#FFF7E6', MOUTHC = '#e9d8c8';
// eye and mouth positions in head space, read from the rig so overlays sit right on every head shape
function refreshGeo() {
  try {
    const hr = $('head_rig'), inv = hr.getCTM().inverse();
    const ctr = el => { if (!el) return null; const b = el.getBBox(); if (!b.width) return null; const m = inv.multiply(el.getCTM()); return [mapPt(m, b.x + b.width / 2, b.y + b.height / 2), b]; };
    const l = ctr($('left_eye')), r = ctr($('eye_right')), mo = ctr($('mouth_static')) || ctr($('nose'));
    if (l && r && Math.abs(l[0][1] - r[0][1]) < 60 && r[0][0] - l[0][0] > 60) { EL = l[0]; ER = r[0]; ER_R = cl(Math.min(l[1].width, l[1].height) * .5, 34, 70); }
    if (mo) MOUTH = mo[0];
    const fur = getComputedStyle(svg).getPropertyValue('--fur').trim(), m2 = /^#?([0-9a-f]{6})$/i.exec(fur);
    if (m2) { const n = parseInt(m2[1], 16), lum = (.299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255)) / 255; LINEC = lum > .45 ? '#2a1c19' : '#FFF7E6'; MOUTHC = lum > .45 ? '#5a3a30' : '#e9d8c8'; }
  } catch (e) {}
}
function eyesDraw(kind, t, o = {}) {
  let s = '';
  for (const [i, [x, y]] of [EL, ER].entries()) {
    const side = i ? 1 : -1;
    if (kind === 'star') {
      const pr = 1 + .12 * Math.sin(t * 9 + i);
      s += `<circle cx="${x}" cy="${y}" r="${ER_R}" fill="${CREAM}" stroke="${INK}" stroke-width="6"/>` + star(x, y + 2, 44 * pr, Math.sin(t * 3) * 12) + sparkle(x - 22, y - 26, 9, 1);
    } else if (kind === 'spiral') {
      let d = ''; const rot = t * 420 * (i ? 1 : -1);
      for (let k = 0; k <= 60; k++) { const a = k * .32 + rot * Math.PI / 180, r = 4 + k * .8; d += (k ? 'L' : 'M') + f1(x + Math.cos(a) * r) + ' ' + f1(y + Math.sin(a) * r); }
      s += `<circle cx="${x}" cy="${y}" r="${ER_R}" fill="${CREAM}" stroke="${INK}" stroke-width="6"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`;
    } else if (kind === 'x') {
      s += `<path d="M${x - 30} ${y - 30} L${x + 30} ${y + 30} M${x + 30} ${y - 30} L${x - 30} ${y + 30}" stroke="${LINEC}" stroke-width="14" stroke-linecap="round"/>`;
    } else if (kind === 'happy') {          // ^ ^  (light so it reads on black fur)
      s += `<path d="M${x - 34} ${y + 12} Q${x} ${y - 34} ${x + 34} ${y + 12}" fill="none" stroke="${LINEC}" stroke-width="11" stroke-linecap="round"/>`;
    } else if (kind === 'squeeze') {        // > <
      const dx = side * -1;
      s += `<path d="M${x + 30 * dx} ${y - 28} L${x - 26 * dx} ${y} L${x + 30 * dx} ${y + 28}" fill="none" stroke="${LINEC}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (kind === 'line') {           // -  -  (unimpressed / sleeping)
      s += `<path d="M${x - 32} ${y + 6} L${x + 32} ${y + 6}" stroke="${LINEC}" stroke-width="11" stroke-linecap="round"/>`;
    } else if (kind === 'cry') {            // T T with streams
      // squeezed sad eyes: inner end lifted, plus worried brow
      s += `<path d="M${x + 34 * side} ${y + 8} Q${x} ${y - 2} ${x - 30 * side} ${y - 12}" fill="none" stroke="${LINEC}" stroke-width="10" stroke-linecap="round"/>` +
        `<path d="M${x + 36 * side} ${y - 52} Q${x + 2 * side} ${y - 60} ${x - 26 * side} ${y - 78}" fill="none" stroke="${LINEC}" stroke-width="8" stroke-linecap="round" opacity=".85"/>`;
      const len = 70 + 30 * Math.sin(t * 6 + i);
      s += `<path d="M${x - 8} ${y + 4} L${x - 8} ${y + 4 + len} Q${x} ${y + 14 + len} ${x + 8} ${y + 4 + len} L${x + 8} ${y + 4}Z" fill="#8fd3ff" stroke="${INK}" stroke-width="4" opacity=".95"/>`;
      for (let k = 0; k < 2; k++) { const u = ((t * 1.6 + k * .5 + i * .25) % 1); s += drop(x + side * 40 + side * u * 40, y + 60 + u * 140, 11, '#8fd3ff', 1 - u); }
    } else if (kind === 'fire') {
      s += `<circle cx="${x}" cy="${y}" r="${ER_R}" fill="${CREAM}" stroke="${INK}" stroke-width="6"/>` + flame(x, y + 34, 70 + 8 * Math.sin(t * 14 + i), 26, t * 12 + i * 2, '#ff5a1f', '#ffd43b');
    } else if (kind === 'shiny') {          // big sparkly "please" eyes
      s += `<circle cx="${x}" cy="${y}" r="${ER_R + 2}" fill="${CREAM}" stroke="${INK}" stroke-width="6"/><circle cx="${x}" cy="${y + 4}" r="44" fill="#1c1412"/><circle cx="${x}" cy="${y + 4}" r="44" fill="url(#lab_irid)"/>` +
        `<circle cx="${x - 16}" cy="${y - 14}" r="14" fill="#fff"/><circle cx="${x + 18}" cy="${y + 20}" r="7" fill="#fff"/><circle cx="${x + 20}" cy="${y - 20}" r="${4 + 2 * Math.sin(t * 8)}" fill="#fff"/>`;
    } else if (kind === 'side') {           // eyes looking to one side (sus)
      const lx = o.dir || 1;
      s += `<circle cx="${x}" cy="${y}" r="${ER_R}" fill="${CREAM}" stroke="${INK}" stroke-width="6"/><circle cx="${x + lx * 22}" cy="${y + 6}" r="24" fill="${INK}"/><circle cx="${x + lx * 14}" cy="${y - 2}" r="6" fill="#fff"/>` +
        `<path d="M${x - 64} ${y - 64} L${x + 64} ${y - 64} L${x + 64} ${y - 12 + (i ? -6 : 6) * lx} L${x - 64} ${y - 12 - (i ? -6 : 6) * lx}Z" fill="${FUR}"/><path d="M${x - 50} ${y - 12 - (i ? -6 : 6) * lx * .8} L${x + 50} ${y - 12 + (i ? -6 : 6) * lx * .8}" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`;
    } else if (kind === 'wide') {           // shocked small pupils
      s += `<circle cx="${x}" cy="${y}" r="${ER_R + 4}" fill="${CREAM}" stroke="${INK}" stroke-width="6"/><circle cx="${x + Math.sin(t * 40) * 2}" cy="${y}" r="9" fill="${INK}"/>`;
    }
  }
  return s;
}
function mouthDraw(kind, t, o = {}) {
  const [x, y] = MOUTH;
  const open = o.open == null ? 1 : o.open;
  switch (kind) {
    case 'D': { const h = 44 * open; return `<path d="M${x - 40} ${y - 8} Q${x} ${y + 2} ${x + 40} ${y - 8} Q${x + 34} ${y + h} ${x} ${y + h + 6} Q${x - 34} ${y + h} ${x - 40} ${y - 8}Z" fill="#6b1f2a" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="M${x - 20} ${y + h - 4} Q${x} ${y + h - 22} ${x + 20} ${y + h - 4} Q${x} ${y + h + 6} ${x - 20} ${y + h - 4}Z" fill="#ff8fa3"/><path d="M${x - 30} ${y - 5} L${x + 30} ${y - 5} L${x + 26} ${y + 5} L${x - 26} ${y + 5}Z" fill="#fff"/>`; }
    case 'O': { const r = 18 + 12 * open; return `<ellipse cx="${x}" cy="${y + 12}" rx="${f1(r * .8)}" ry="${f1(r)}" fill="#6b1f2a" stroke="${INK}" stroke-width="6"/><ellipse cx="${x}" cy="${y + 12 + r * .5}" rx="${f1(r * .45)}" ry="${f1(r * .3)}" fill="#ff8fa3"/>`; }
    case 'wail': { const w = Math.sin(t * 22) * 3, o2 = open; return `<path d="M${x - 38} ${y + 30 + w} Q${x - 30} ${y - 10 * o2} ${x} ${y - 12 * o2} Q${x + 30} ${y - 10 * o2} ${x + 38} ${y + 30 - w} Q${x} ${y + 18} ${x - 38} ${y + 30 + w}Z" fill="#6b1f2a" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="M${x - 16} ${y + 22} Q${x} ${y + 8} ${x + 16} ${y + 22}Z" fill="#ff8fa3"/>`; }
    case 'rage': { const j = Math.sin(t * 30) * 2; return `<path d="M${x - 44} ${y - 2 + j} L${x + 44} ${y - 2 - j} L${x + 34} ${y + 40} Q${x} ${y + 30} ${x - 34} ${y + 40}Z" fill="#6b1f2a" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
      `<path d="M${x - 38} ${y + 2 + j} L${x + 38} ${y + 2 - j} L${x + 36} ${y + 12} L${x - 36} ${y + 12}Z" fill="#fff"/><path d="M${x - 30} ${y + 33} L${x + 30} ${y + 33} L${x + 28} ${y + 26} L${x - 28} ${y + 26}Z" fill="#fff"/>` +
      `<path d="M${x - 26} ${y + 10} l6 14 l6 -14Z M${x + 14} ${y + 10} l6 14 l6 -14Z" fill="#fff" stroke="${INK}" stroke-width="2"/>`; }
    case 'smallO': return `<ellipse cx="${x}" cy="${y + 8}" rx="9" ry="12" fill="#6b1f2a" stroke="${INK}" stroke-width="5"/>`;
    case 'wobble': { let d = `M${x - 34} ${y + 10}`; for (let k = 1; k <= 8; k++) d += ` L${f1(x - 34 + k * 8.5)} ${f1(y + 10 + (k % 2 ? -7 : 7) + Math.sin(t * 20 + k) * 2)}`; return `<path d="${d}" fill="none" stroke="${MOUTHC}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`; }
    case 'frown': return `<path d="M${x - 26} ${y + 20} Q${x} ${y - 4} ${x + 26} ${y + 20}" fill="none" stroke="${MOUTHC}" stroke-width="7" stroke-linecap="round"/>`;
    case 'flat': return `<path d="M${x - 24} ${y + 12} L${x + 24} ${y + 12}" stroke="${MOUTHC}" stroke-width="7" stroke-linecap="round"/>`;
    case 'smirk': return `<path d="M${x - 22} ${y + 10} Q${x + 6} ${y + 18} ${x + 30} ${y - 4}" fill="none" stroke="${MOUTHC}" stroke-width="7" stroke-linecap="round"/>`;
    case 'grin': return `<path d="M${x - 42} ${y - 6} Q${x} ${y + 44} ${x + 42} ${y - 6}Z" fill="#6b1f2a" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><path d="M${x - 34} ${y - 2} Q${x} ${y + 12} ${x + 34} ${y - 2}Z" fill="#fff"/>`;
    case 'blep': return `<path d="M${x - 13} ${y + 6} Q${x - 14} ${y + 34} ${x} ${y + 34} Q${x + 14} ${y + 34} ${x + 13} ${y + 6}Z" fill="#ff8fa3" stroke="${INK}" stroke-width="5"/><path d="M${x} ${y + 12} L${x} ${y + 24}" stroke="#d76b80" stroke-width="3"/>`;
    case 'chew': { const h = 6 + 10 * Math.abs(Math.sin(t * 12)); return `<ellipse cx="${x}" cy="${y + 10}" rx="16" ry="${f1(h)}" fill="#6b1f2a" stroke="${INK}" stroke-width="5"/>`; }
    case 'w': return '';
  }
  return '';
}
// fluffy popcorn piece: lumpy cream cloud with butter spots
function popPiece(x, y, sc = 1, rot = 0) {
  const L = [[0, 0, 13], [-11, -5, 9], [10, -6, 9.5], [-6, 9, 8.5], [8, 8, 8]];
  const disc = (r, fill) => L.map(([a, b, rr]) => `<circle cx="${a}" cy="${b}" r="${rr + r}" fill="${fill}"/>`).join('');
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)}) scale(${sc.toFixed(3)})">${disc(4, INK)}${disc(0, '#fff7e0')}<circle cx="4" cy="4" r="5" fill="#ffd56b" opacity=".75"/><circle cx="-9" cy="6" r="3" fill="#ffd56b" opacity=".6"/><circle cx="-4" cy="-6" r="3.5" fill="#fff"/></g>`;
}
function blush(op = 1) {
  return `<ellipse cx="862" cy="985" rx="30" ry="15" fill="#ff7b9c" opacity="${.65 * op}"/><ellipse cx="1138" cy="985" rx="30" ry="15" fill="#ff7b9c" opacity="${.65 * op}"/>`;
}
function gloom(op = 1) { let s = ''; for (let k = 0; k < 5; k++) s += `<path d="M${880 + k * 60} 792 L${880 + k * 60} ${822 - (k % 2) * 10}" stroke="#7aa7ff" stroke-width="8" stroke-linecap="round" opacity="${op}"/>`; return s; }

/* ---------- arms (root coordinates) ---------- */
// Arms use the app's OWN paw artwork (cloned from #arm_left_paw at start-up) so every gesture matches the
// typing paws. The paw is always aimed along the arm (local +y = toes), so it never comes out flipped.
let PAW_BACK = '', PAW_PALM = '';
function grabAppPaw() {
  const g = $('arm_left_paw'); if (!g) return;
  const c = g.cloneNode(true);
  c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  c.querySelectorAll('.ptoe').forEach(e => e.removeAttribute('transform'));
  const pund = c.querySelector('.pund');
  if (pund) pund.style.display = 'none'; PAW_BACK = c.innerHTML;
  if (pund) pund.style.display = ''; PAW_PALM = c.innerHTML;
}
function armDraw(S, P, o = {}) {
  // Same limb as the typing arms: a tapered tube (22.5..31.5 half-width), sleeve -> darker cuff -> fur at the wrist,
  // and the same big mitten paw. Raised arms are shortened so they read chibi, not lanky.
  const ps = (o.ps || 1) * .944, bend = (o.bend == null ? 30 : o.bend) * .8;
  if (P[1] < S[1] - 110) { const k = .8; P = [S[0] + (P[0] - S[0]) * k, S[1] + (P[1] - S[1]) * k]; }
  { const d = Math.hypot(P[0] - S[0], P[1] - S[1]), M = 190; if (d > M) P = [S[0] + (P[0] - S[0]) * M / d, S[1] + (P[1] - S[1]) * M / d]; } // never lanky
  const mx = (S[0] + P[0]) / 2, my = (S[1] + P[1]) / 2, dx0 = P[0] - S[0], dy0 = P[1] - S[1], L0 = Math.hypot(dx0, dy0) || 1;
  const C = [mx - dy0 / L0 * bend, my + dx0 / L0 * bend];
  let ux = P[0] - C[0], uy = P[1] - C[1]; const ul = Math.hypot(ux, uy) || 1; ux /= ul; uy /= ul;
  const Wr = [P[0] - ux * 16 * ps, P[1] - uy * 16 * ps];
  const Q = t => { const a = 1 - t; return [a * a * S[0] + 2 * a * t * C[0] + t * t * Wr[0], a * a * S[1] + 2 * a * t * C[1] + t * t * Wr[1]]; };
  const D = t => { const x = 2 * (1 - t) * (C[0] - S[0]) + 2 * t * (Wr[0] - C[0]), y = 2 * (1 - t) * (C[1] - S[1]) + 2 * t * (Wr[1] - C[1]), l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const HW = t => 22.5 + 9 * Math.pow(1 - t, 1.4);
  const band = (t0, t1, pad) => { let L = '', R = []; const n = 12; for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n, p = Q(t), d = D(t), w = HW(t) + pad; L += (i ? 'L' : 'M') + f1(p[0] - d[1] * w) + ' ' + f1(p[1] + d[0] * w); R.unshift(f1(p[0] + d[1] * w) + ' ' + f1(p[1] - d[0] * w)); } return L + 'L' + R.join('L') + 'Z'; };
  let ang = Math.atan2(uy, ux) * 180 / Math.PI - 90;
  let thumb = '';
  if (o.thumb) {
    const right = S[0] > 1000; ang = right ? 90 : -90;
    const tx = right ? 1 : -1;
    thumb = `<ellipse cx="${-36 * tx}" cy="12" rx="16" ry="10" fill="${PAWC}" stroke="var(--ink,#2a1c19)" stroke-width="6"/><ellipse cx="${-46 * tx}" cy="12" rx="4.5" ry="4" fill="var(--bean,#f4a0b0)"/>`;
  }
  const paw = (o.palm && !o.thumb) ? PAW_PALM : PAW_BACK;
  const CUFF = 'var(--cuffc,' + SLEEVE + ')';
  return ``+
    `<path d="${band(0, .8, 0)}" fill="${SLEEVE}"/><path d="${band(.79, .93, 0)}" fill="${CUFF}"/><path d="${band(.92, 1, 0)}" fill="${PAWC}"/>` +
    `<circle cx="${f1(S[0])}" cy="${f1(S[1])}" r="${f1(HW(0))}" fill="${SLEEVE}"/>` +
    `<g transform="translate(${f1(Wr[0])} ${f1(Wr[1])}) rotate(${f1(ang)}) scale(${ps.toFixed(3)})">${thumb}${paw}</g>`;
}

/* ---------------- clip engine ---------------- */
const CLIPS = {}, ORDER = { emotions: [], emotes: [], reactions: [] };
function def(id, cat, label, o) { CLIPS[id] = Object.assign({ id, cat, label, dur: 2.4, keyU: .55 }, o); ORDER[cat].push(id); }
let cur = null, curT0 = 0, loopOn = true, frozenU = null, lastWake = 0;

function newFrame() {
  return {
    H: [], A: [], B: [], hover: null, catRot: 0, pivot: [1000, 800], earS: [1, 1], matOp: 1, chairM: null, chairOp: 1, hide: new Set(), arms: [null, null],
    head: { x: 0, y: 0, r: 0, s: 1 }, body: { y: 0, sx: 1, sy: 1, r: 0 }, ears: [0, 0], tail: 0, earsY: [0, 0],
    cat: { x: 0, y: 0 }, desk: null,
  };
}
// root position of a head-local point (for text/bubbles near the head)
function catMatrix(F) {
  const py = F.body.py || 1292, [vx, vy] = F.pivot;
  return new DOMMatrix().translate(F.cat.x + (F.body.x || 0), F.cat.y + F.body.y).translate(vx, vy).rotate(F.catRot).translate(-vx, -vy)
    .translate(1000, py).rotate(F.body.r).scale(F.body.sx, F.body.sy).translate(-1000, -py);
}
function headRoot(x, y) { return mapPt(HM || (HM = rootM($('head_rig'))), x, y); }
// pointer, in screen px; converted to head-local when needed
let PTR = null;
addEventListener('pointermove', e => { PTR = { x: e.clientX, y: e.clientY }; }, { passive: true, capture: true });
document.documentElement.addEventListener('pointerleave', () => { PTR = null; });
function ptrHead() { if (!PTR) return null; const m = $('head_rig').getScreenCTM(); if (!m) return null; const p = new DOMPoint(PTR.x, PTR.y).matrixTransform(m.inverse()); return [p.x, p.y]; }
// pupil offset toward the cursor for an eye centre (head-local), eased so it never overshoots the eye
function lookOff(E, c, mx = 20, my = 16) {
  if (!c) return [0, 0];
  const dx = c[0] - E[0], dy = c[1] - E[1], d = Math.hypot(dx, dy) || 1, k = 1 - Math.exp(-d / 220);
  return [dx / d * mx * k, dy / d * my * k];
}
const PUP = { L: [0, 0], R: [0, 0], s: 1 };
function trackPupils(dt, hide, dil) {
  const c = ptrHead(), e = 1 - Math.exp(-18 * dt);
  for (const [k, E, el, w] of [['L', EL, $('left_pupil'), W.pupL], ['R', ER, $('right_pupil'), W.pupR]]) {
    if (!el || !w) continue;
    if (!c || hide) { w.removeAttribute('transform'); PUP[k] = [0, 0]; continue; }
    const m = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)/.exec(el.getAttribute('transform') || ''), app = m ? [+m[1], +m[2]] : [0, 0];
    const want = lookOff(E, c, 22, 17);
    PUP[k] = [PUP[k][0] + (want[0] - app[0] - PUP[k][0]) * e, PUP[k][1] + (want[1] - app[1] - PUP[k][1]) * e];
    PUP.s += (dil - PUP.s) * e * .5;
    w.setAttribute('transform', `translate(${f1(PUP[k][0])} ${f1(PUP[k][1])}) translate(${E[0] + want[0]} ${E[1] + want[1]}) scale(${PUP.s.toFixed(3)}) translate(${-E[0] - want[0]} ${-E[1] - want[1]})`);
  }
}
// eyes drawn by the lab that follow the cursor (used by hover reactions)
function eyesTrack(kind, t, c) {
  let s = '';
  for (const [i, E] of [EL, ER].entries()) {
    const [x, y] = E, side = i ? 1 : -1;
    if (kind === 'big') { const [ox, oy] = lookOff(E, c, 18, 15);
      s += `<circle cx="${x}" cy="${y}" r="64" fill="${CREAM}" stroke="${INK}" stroke-width="6"/><circle cx="${f1(x + ox)}" cy="${f1(y + oy)}" r="36" fill="#120c0b"/><circle cx="${f1(x + ox)}" cy="${f1(y + oy)}" r="36" fill="url(#lab_irid)"/>` +
        `<circle cx="${f1(x + ox - 13)}" cy="${f1(y + oy - 14)}" r="12" fill="#fff"/><circle cx="${f1(x + ox + 12)}" cy="${f1(y + oy + 12)}" r="5" fill="#fff"/>`; }
    else if (kind === 'panic') { const [ox, oy] = lookOff(E, c, 26, 22), j = Math.sin(t * 50 + i) * 3;
      s += `<circle cx="${x}" cy="${y}" r="62" fill="${CREAM}" stroke="${INK}" stroke-width="6"/><circle cx="${f1(x + ox + j)}" cy="${f1(y + oy)}" r="10" fill="${INK}"/>`; }
    else if (kind === 'cross') { const tx = 1000 - x, [ox, oy] = c ? [tx * .26, -24] : [tx * .26, -10];
      s += `<circle cx="${x}" cy="${y}" r="58" fill="${CREAM}" stroke="${INK}" stroke-width="6"/><circle cx="${f1(x + ox)}" cy="${f1(y + oy)}" r="24" fill="${INK}"/><circle cx="${f1(x + ox - 8)}" cy="${f1(y + oy - 8)}" r="7" fill="#fff"/>`; }
    else if (kind === 'sus') { const [ox] = lookOff(E, c, 24, 0);
      s += `<circle cx="${x}" cy="${y}" r="${ER_R}" fill="${CREAM}" stroke="${INK}" stroke-width="6"/><circle cx="${f1(x + ox)}" cy="${y + 6}" r="24" fill="${INK}"/><circle cx="${f1(x + ox - 8)}" cy="${y - 2}" r="6" fill="#fff"/>` +
        `<path d="M${x - 66} ${y - 66} L${x + 66} ${y - 66} L${x + 66} ${y - 10} L${x - 66} ${y - 10}Z" fill="${FUR}"/><path d="M${x - 52} ${y - 10} L${x + 52} ${y - 10}" stroke="${INK}" stroke-width="7" stroke-linecap="round"/>`; }
  }
  return s;
}
// reactions while the cursor sits on her head
const HOVERS = ['big', 'panic', 'cross', 'purr', 'sus'];
const HOV = { on: false, kind: 'big', t0: 0, last: '' };
function hoverFrame(F, t) {
  const c = ptrHead();
  const over = c && ((c[0] - 1000) ** 2 / 225 ** 2 + (c[1] - 930) ** 2 / 190 ** 2 < 1 || (c[1] > 640 && c[1] < 880 && Math.abs(Math.abs(c[0] - 1000) - 130) < 70));
  if (over) { if (!HOV.enter) HOV.enter = t; } else HOV.enter = 0;
  const ready2 = over && t - HOV.enter > .45 && isUnlocked('hover') && SET.hover;
  if (ready2 && !HOV.on) { HOV.on = true; HOV.t0 = t; if (!PREVIEW_ONLY) { try { window.EmoteCatalog && EmoteCatalog.bump('hovers'); } catch (e) {} } const opts = HOVERS.filter(k => k !== HOV.last); HOV.kind = opts[Math.floor(Math.random() * opts.length)]; HOV.last = HOV.kind;
    try { T.expr({ big: 'surprised', panic: 'scared', cross: 'curious', purr: 'happy', sus: 'focus' }[HOV.kind], 60000); } catch (e) {} }
  if (!ready2 && HOV.on) { HOV.on = false; try { T.expr('normal', 300); } catch (e) {} }
  if (!HOV.on) return false;
  const q = t - HOV.t0, pop = back(seg(q, 0, .3)), [bx, by] = headRoot(1180, 760);
  F.hover = HOV.kind;
  switch (HOV.kind) {
    case 'big': F.hide.add('eyes'); F.H.push(eyesTrack('big', t, c)); F.hide.add('mouth'); F.H.push(mouthDraw('smallO', t)); F.ears = [-6, 6]; F.earsY = [-14, -14]; F.head.y = -8 * pop;
      F.A.push(etext({}, q, bx + 30, by - 20, '!', 100, '#FFD43B', 0, 12)); break;
    case 'panic': F.hide.add('eyes'); F.H.push(eyesTrack('panic', t, c), gloom(1), drop(1158, 845 + ((t * 1.2) % 1) * 50, 20)); F.hide.add('mouth'); F.H.push(mouthDraw('wobble', t));
      F.ears = [-34, 34]; F.earsY = [14, 14]; F.head.x = Math.sin(t * 55) * 3; F.body.x = Math.sin(t * 55) * 2; F.head.y = 10;
      F.A.push(etext({}, q, bx + 40, by - 10, '!!', 90, '#ff4d4d', 0, 10)); break;
    case 'cross': F.hide.add('eyes'); F.H.push(eyesTrack('cross', t, c)); F.hide.add('mouth'); F.H.push(mouthDraw('blep', t)); F.head.y = -6; F.head.r = Math.sin(t * 2) * 4; F.ears = [-4, 10];
      F.A.push(etext({}, q, bx + 20, by - 30, '?', 90, '#a78bfa', 0, 14)); break;
    case 'purr': F.hide.add('eyes'); F.H.push(eyesDraw('happy', t), blush(1)); F.ears = [-14, 14]; F.earsY = [6, 6];
      if (c) F.head.r = cl((c[0] - 1000) / 18, -10, 10); F.head.y = 6 + Math.sin(t * 6) * 2; F.body.sy = 1 + .01 * Math.sin(t * 6);
      for (let k = 0; k < 2; k++) { const p = (t * .6 + k / 2) % 1; F.A.push(heartCute(bx + 40 + k * 30, by + 40 - p * 140, 24, Math.sin(p * Math.PI))); }
      F.A.push(txt(bx + 70, by + 90, 'purr~', 46, '#ffd1e6', { rot: -8, op: f1(sm(seg(q, .3, .6))) })); break;
    case 'sus': F.hide.add('eyes'); F.H.push(eyesTrack('sus', t, c)); F.hide.add('mouth'); F.H.push(mouthDraw('flat', t)); F.head.y = 8; F.ears = [-16, 16];
      if (c) F.head.x = cl((c[0] - 1000) / 14, -12, 12); break;
  }
  return true;
}
function heartCute(cx, cy, s, op = 1, rot = 0) {
  return `<g opacity="${f1(op)}" transform="translate(${f1(cx)} ${f1(cy)}) rotate(${f1(rot)}) scale(${(s / 40).toFixed(3)})"><path d="M0 18 C-40 -6 -30 -42 0 -22 C30 -42 40 -6 0 18Z" fill="url(#lab_heart)" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<ellipse cx="-14" cy="-20" rx="7" ry="4.5" fill="#fff" opacity=".85" transform="rotate(-30 -14 -20)"/><circle cx="-4" cy="-24" r="2.4" fill="#fff" opacity=".85"/></g>`;
}
function shoulders() { if (SH) return SH; const m = rootM($('torso_front')); return (SH = [mapPt(m, 884, 1168), mapPt(m, 1116, 1168)]); }

/* ===================== EMOTIONS ===================== */
def('happy', 'emotions', 'Happy', { dur: 2.2, keyU: .3, face: 'happy', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('happy', t), blush(), mouthDraw('grin', t));
  F.head.y = -Math.abs(Math.sin(t * Math.PI * 2.6)) * 16; F.head.r = Math.sin(t * Math.PI * 1.3) * 5; F.hide.add('mouth');
  F.ears = [-6, 6];
  const [hx, hy] = headRoot(1000, 760);
  for (let k = 0; k < 3; k++) { const p = (t * .8 + k / 3) % 1; F.A.push(sparkle(hx + [-230, 230, 170][k], hy + 60 - p * 120, 16 * Math.sin(p * Math.PI), Math.sin(p * Math.PI))); }
} });
def('sad', 'emotions', 'Sad', { dur: 3, keyU: .6, face: 'sad', f(F, t, u) {
  F.head.y = 14 + Math.sin(t * 1.5) * 3; F.head.r = -4; F.ears = [-24, 24]; F.earsY = [10, 10]; F.body.sy = .985;
  F.hide.add('mouth'); F.H.push(mouthDraw('frown', t), gloom(.9));
  const p = (t * .55) % 1; F.H.push(drop(905, 975 + p * 60, 10, '#8fd3ff', 1 - p));
  const [hx, hy] = headRoot(1000, 690);
  F.A.push(puff(hx, hy - 20, 70, .95, '#9aa6b8'));
  for (let k = 0; k < 5; k++) { const q = (t * 1.4 + k * .21) % 1; F.A.push(`<path d="M${f1(hx - 60 + k * 30)} ${f1(hy + 30 + q * 120)} l-4 18" stroke="#6fb6ff" stroke-width="6" stroke-linecap="round" opacity="${f1(1 - q)}"/>`); }
} });
def('angry', 'emotions', 'Angry', { dur: 2.4, keyU: .5, face: 'angry', tail: 'thump', f(F, t, u) {
  F.head.x = Math.sin(t * 40) * 3; F.head.y = 4; F.ears = [-30, 30]; F.earsY = [12, 12];
  F.hide.add('mouth'); F.H.push(mouthDraw('wobble', t), vein(1110, 830, 26, .6 + .4 * Math.abs(Math.sin(t * 8))));
  const [lx, ly] = headRoot(850, 760), [rx, ry] = headRoot(1150, 760);
  for (let k = 0; k < 2; k++) { const p = (t * 1.2 + k * .5) % 1; F.A.push(puff(lx - 30 - p * 60, ly - p * 90, 22 + p * 26, 1 - p), puff(rx + 30 + p * 60, ry - p * 90, 22 + p * 26, 1 - p)); }
} });
def('surprised', 'emotions', 'Surprised', { dur: 2, keyU: .35, face: 'surprised', f(F, t, u) {
  const j = Math.sin(seg(t, 0, .35) * Math.PI); F.head.y = -26 * j; F.body.sy = 1 + .04 * j; F.ears = [-10, 10]; F.earsY = [-14, -14];
  F.hide.add('mouth'); F.H.push(mouthDraw('O', t, { open: .5 + .5 * sm(t / .3) }));
  const [x, y] = headRoot(1190, 740); F.A.push(etext(F, t, x, y, '!', 120, '#FFD43B', .05, 10 + Math.sin(t * 10) * 4));
} });
def('scared', 'emotions', 'Scared', { dur: 2.4, keyU: .5, face: 'scared', f(F, t, u) {
  F.head.x = Math.sin(t * 60) * 4; F.body.x = Math.sin(t * 60) * 3; F.ears = [-34, 34]; F.earsY = [16, 16]; F.head.y = 8;
  F.hide.add('mouth'); F.H.push(mouthDraw('wobble', t), gloom(1));
  F.H.push(drop(1150, 850 + ((t * 1.1) % 1) * 40, 18, '#8fd3ff', 1));
} });
def('love', 'emotions', 'Love', { dur: 2.6, keyU: .5, face: 'love', f(F, t, u) {
  F.head.r = Math.sin(t * Math.PI) * 7; F.head.y = -4; F.hide.add('eyes'); F.H.push(eyesDraw('heart', t), blush());
  const [x, y] = headRoot(1000, 780);
  for (let k = 0; k < 5; k++) { const p = (t * .55 + k / 5) % 1; F.A.push(heart(x + Math.sin(k * 2.3 + t * 2) * 220, y + 80 - p * 260, 30 + 10 * rnd(k), '#ff5d8f', Math.sin(k + t * 3) * 15, Math.sin(p * Math.PI))); }
} });
def('shy', 'emotions', 'Shy', { dur: 2.6, keyU: .5, face: 'shy', f(F, t, u) {
  F.head.r = -9 + Math.sin(t * 2) * 2; F.head.y = 8; F.ears = [-14, 14]; F.H.push(blush(1.4));
  const up = back(seg(t, 0, .45)), sq = Math.sin(t * 5) * 5 * up;
  F.arms = [{ P: [lerp(900, 872 + sq, up), lerp(1270, 985, up)], bend: 36, rot: 25, palm: true, ps: .92 }, { P: [lerp(1100, 1128 - sq, up), lerp(1270, 985, up)], bend: -36, rot: -25, palm: true, ps: .92 }];
  F.head.s = 1 - .02 * up; F.hide.add('mouth'); F.H.push(mouthDraw('smallO', t));
  const [x, y] = headRoot(1180, 860); for (let k = 0; k < 3; k++) F.A.push(`<path d="M${x + k * 22} ${y + k * 6} l14 -26" stroke="#ff7b9c" stroke-width="7" stroke-linecap="round" opacity="${.5 + .5 * Math.sin(t * 6 + k)}"/>`);
} });
def('sleepy', 'emotions', 'Sleepy', { dur: 3.2, keyU: .7, face: 'sleepy', f(F, t, u) {
  const nod = sm(seg((t % 3.2), .4, 1.8)) - sm(seg(t % 3.2, 2.2, 2.5)); F.head.y = 18 * nod; F.head.r = 6 * nod; F.ears = [-12 * nod, 12 * nod];
  if (nod > .6) { F.hide.add('eyes'); F.H.push(eyesDraw('line', t)); }
  const [x, y] = headRoot(1150, 760);
  for (let k = 0; k < 3; k++) { const p = (t * .5 + k / 3) % 1; F.A.push(txt(x + p * 90 + k * 10, y - p * 140, 'z', 40 + p * 34, '#cfe3ff', { op: f1(Math.sin(p * Math.PI)), rot: -12 })); }
} });
def('annoyed', 'emotions', 'Annoyed', { dur: 2.6, keyU: .6, face: 'annoyed', tail: 'thump', f(F, t, u) {
  F.ears = [-22, 22]; F.hide.add('mouth'); F.H.push(mouthDraw('flat', t));
  const [x, y] = headRoot(1150, 780); const n = Math.min(3, Math.floor(t * 2.2)); F.A.push(bubble(x + 50, y - 40, '.'.repeat(Math.max(1, n)), 56, 1, back(seg(t, 0, .3))));
} });
def('smug', 'emotions', 'Smug', { dur: 2.4, keyU: .55, face: 'smug', f(F, t, u) {
  F.head.r = 7; F.head.y = -6; F.hide.add('mouth'); F.H.push(mouthDraw('smirk', t));
  F.H.push(sparkle(1130, 865, 14 + 6 * Math.sin(t * 7), 1));
  const [x, y] = headRoot(1180, 760); F.A.push(txt(x, y, 'heh', 56, '#fff', { rot: -8, op: sm(seg(t, .2, .5)) }));
} });
def('confused', 'emotions', 'Confused', { dur: 2.8, keyU: .4, face: 'curious', f(F, t, u) {
  const s = Math.sin(t * Math.PI * .8); F.head.r = 13 * s; F.ears = [-6 + 14 * Math.max(0, s), 6 - 14 * Math.max(0, -s)];
  F.hide.add('mouth'); F.H.push(mouthDraw('smallO', t));
  const [x, y] = headRoot(1000, 740);
  [[-205, 10, .0, 150], [215, -20, .3, 130], [5, -110, .6, 170]].forEach(([dx, dy, d, sz], k) => F.A.push(etext(F, t, x + dx + Math.sin(t * 2.2 + k) * 10, y + dy, '?', sz, ['#a78bfa', '#ff8fd1', '#7ad7ff'][k], d, (k % 2 ? 16 : -16) + Math.sin(t * 3.4 + k) * 10)));
  F.A.push(etext(F, t, x + 260, y + 120, 'huh?', 64, '#fff', .9, 10));
} });
def('crying', 'emotions', 'Crying', { dur: 2.6, keyU: .5, face: 'sad', f(F, t, u) {
  F.hide.add('eyes'); F.hide.add('mouth'); F.H.push(eyesDraw('cry', t), mouthDraw('wail', t, { open: .6 + .4 * Math.abs(Math.sin(t * 9)) }));
  F.head.y = 6 + Math.abs(Math.sin(t * 9)) * 5; F.head.x = Math.sin(t * 18) * 2; F.body.sy = 1 + .015 * Math.sin(t * 18); F.ears = [-26, 26]; F.earsY = [8, 8];
  F.B.push(`<ellipse cx="1000" cy="1360" rx="${f1(120 + 40 * sm(t / 2))}" ry="16" fill="#8fd3ff" opacity=".55"/>`);
} });

/* ===================== STREAM EMOTES ===================== */
def('gg', 'emotes', 'GG', { dur: 2.6, keyU: .55, face: 'happy', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('happy', t), blush(.8)); F.hide.add('mouth'); F.H.push(mouthDraw('grin', t));
  const up = back(seg(t, 0, .45)); F.arms[1] = { P: [lerp(1110, 1190, up), lerp(1270, 1000, up)], bend: 40, rot: -10, fist: true, thumb: up > .7 };
  F.head.r = -5; F.head.y = -6 * Math.abs(Math.sin(t * 6));
  F.A.push(etext(F, t, 760, 700, 'GG', 150, 'url(#lab_gold)', .2, -10 + Math.sin(t * 5) * 3));
  for (let k = 0; k < 26; k++) { const p = ((t - .3) * .7 + rnd(k) * .3); if (p < 0 || p > 1) continue; const x = 560 + rnd(k + 9) * 880, y = 500 + p * 700 + Math.sin(t * 4 + k) * 10;
    F.A.push(`<rect x="${f1(x)}" y="${f1(y)}" width="18" height="10" rx="2" fill="${['#ff5d8f', '#FFD43B', '#4dd4ff', '#7CFC9B', '#a78bfa'][k % 5]}" transform="rotate(${f1(t * 300 + k * 40)} ${f1(x + 9)} ${f1(y + 5)})" opacity="${f1(1 - p * .6)}"/>`); }
} });
def('hype', 'emotes', 'HYPE', { dur: 2.2, keyU: .3, face: 'excited', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('star', t)); F.hide.add('mouth'); F.H.push(mouthDraw('D', t));
  const b = Math.abs(Math.sin(t * Math.PI * 3)); F.head.y = -22 * b; F.body.y = -10 * b; F.body.sy = 1 + .03 * b;
  F.arms = [{ P: [800, 770 + 40 * b], bend: -40, rot: 20, fist: true }, { P: [1200, 770 + 40 * b], bend: 40, rot: -20, fist: true }];
  fireBand(F, t, 640, 1360, 1250, 300, FIRE, 9);
  F.A.push(etext(F, t, headRoot(1000, 640)[0] + Math.sin(t * 50) * 3, headRoot(1000, 640)[1] + Math.cos(t * 47) * 3, 'HYPE', 130, 'url(#lab_fire)', .05, -4));
} });
def('pog', 'emotes', 'POG', { dur: 2, keyU: .5, face: 'surprised', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('wide', t)); F.hide.add('mouth'); F.H.push(mouthDraw('O', t, { open: 1 }));
  const c = back(seg(t, 0, .35)); F.head.y = -10 * c; F.head.s = 1 + .05 * c; F.ears = [-12, 12]; F.earsY = [-16, -16];
  F.arms = [{ P: [lerp(900, 845, c), lerp(1250, 1010, c)], bend: 40, rot: 35, palm: true }, { P: [lerp(1100, 1155, c), lerp(1250, 1010, c)], bend: -40, rot: -35, palm: true }];
  F.A.push(etext(F, t, ...headRoot(1005, 640), 'POG', 120, '#7CFC9B', .15, 6));
} });
def('lul', 'emotes', 'LUL', { dur: 2.2, keyU: .4, face: 'happy', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('squeeze', t)); F.hide.add('mouth'); F.H.push(mouthDraw('D', t, { open: .7 + .3 * Math.abs(Math.sin(t * 14)) }));
  F.head.r = -10 + Math.sin(t * 14) * 4; F.head.y = -8 + Math.abs(Math.sin(t * 14)) * 6; F.body.sy = 1 + .02 * Math.sin(t * 14);
  for (const s of [-1, 1]) { const p = (t * 1.3) % 1; F.H.push(drop(1000 + s * 110 + s * p * 50, 900 - p * 30 + p * p * 120, 12, '#8fd3ff', 1 - p)); }
  F.arms[0] = { P: [905, 1170 + Math.sin(t * 14) * 8], bend: 20, rot: 10 };
  const [x, y] = headRoot(1200, 760); F.A.push(txt(x, y + Math.sin(t * 14) * 6, 'HAHA', 70, '#FFD43B', { rot: 12 }), txt(x - 410, y + 60 - Math.sin(t * 14) * 6, 'LUL', 60, '#fff', { rot: -14 }));
} });
def('rip', 'emotes', 'F / RIP', { dur: 2.8, keyU: .6, face: 'sad', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('line', t)); F.head.y = 18; F.head.r = -3; F.ears = [-20, 20]; F.earsY = [8, 8];
  const press = seg(t, .3, .45) - seg(t, .55, .7); F.arms[1] = { P: [1060, 1250 + 18 * press], bend: -30, rot: -6 };
  if (t > .42 && CLIPS.rip._typed !== curT0) { CLIPS.rip._typed = curT0; try { T.type('f'); } catch (e) {} }
  F.A.push(etext(F, t, 1220, 720, 'F', 170, '#cfd6e6', .4, 0));
  const [x, y] = headRoot(1000, 700); const g = sm(seg(t, .6, 1.2));
  F.A.push(`<g opacity="${f1(g)}"><ellipse cx="${x}" cy="${y - 30}" rx="70" ry="14" fill="none" stroke="#FFD43B" stroke-width="9"/></g>`);
} });
def('ez', 'emotes', 'EZ', { dur: 2.6, keyU: .7, face: 'smug', f(F, t, u) {
  F.hide.add('mouth'); F.H.push(mouthDraw('smirk', t)); F.head.r = 6; F.head.y = -4;
  const d = easeOut(seg(t, .1, .7)), y0 = lerp(740, 910, d);
  const lens = `M818 ${y0 - 38} L1182 ${y0 - 38} L1166 ${y0 + 12} Q1150 ${y0 + 66} 1084 ${y0 + 64} Q1026 ${y0 + 60} 1012 ${y0 + 8} L988 ${y0 + 8} Q974 ${y0 + 60} 916 ${y0 + 64} Q850 ${y0 + 66} 834 ${y0 + 12}Z`;
  const sh = ((t - .75) % 1.6) / 1.6, sx = lerp(760, 1260, sh);
  F.H.push(`<g opacity="${f1(sm(seg(t, .05, .2)))}"><clipPath id="lab_lens"><path d="${lens}"/></clipPath>` +
    `<path d="${lens}" fill="#141414" stroke="${INK}" stroke-width="8" stroke-linejoin="round"/>` +
    `<path d="${lens}" fill="url(#lab_lensg)"/>` +
    `<g clip-path="url(#lab_lens)">${t > .75 ? `<path d="M${f1(sx)} ${y0 - 60} l46 0 l-80 150 l-46 0Z M${f1(sx + 64)} ${y0 - 60} l16 0 l-80 150 l-16 0Z" fill="#fff" opacity=".75"/>` : ''}</g>` +
    `<path d="M848 ${y0 - 26} L1152 ${y0 - 26}" stroke="#fff" stroke-width="4" opacity=".25"/></g>`);
  if (d > .95) F.H.push(sparkle(1170, y0 - 40, 18 + 7 * Math.sin(t * 9), 1));
  F.A.push(etext(F, t, 1250, 760, 'EZ', 130, '#4dd4ff', .7, 8));
} });
def('clap', 'emotes', 'Clap', { dur: 2, keyU: .5, face: 'happy', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('happy', t)); F.hide.add('mouth'); F.H.push(mouthDraw('grin', t));
  const c = Math.abs(Math.sin(t * Math.PI * 3)), g = 18 + 60 * c;
  F.arms = [{ P: [1000 - g, 1120], bend: 30 }, { P: [1000 + g, 1120], bend: -30 }];
  if (c < .25) for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; F.A.push(`<path d="M${f1(1000 + Math.cos(a) * 60)} ${f1(1110 + Math.sin(a) * 60)} L${f1(1000 + Math.cos(a) * 90)} ${f1(1110 + Math.sin(a) * 90)}" stroke="#FFD43B" stroke-width="9" stroke-linecap="round"/>`); }
  F.head.y = -6 * c;
} });
def('wave', 'emotes', 'Hi! (wave)', { dur: 2.4, keyU: .4, face: 'happy', tail: 'swish', f(F, t, u) {
  F.hide.add('mouth'); F.H.push(mouthDraw('D', t, { open: .5 }), blush(.7));
  const up = back(seg(t, 0, .4)), w = Math.sin(t * Math.PI * 4) * 18 * up;
  F.arms[1] = { P: [lerp(1110, 1175, up) + w * .5, lerp(1270, 985, up)], bend: 40, palm: true, ps: .75 };
  F.head.r = -6; F.ears = [-4, 8];
  const [x, y] = headRoot(840, 760); F.A.push(bubble(x - 60, y - 60, 'Hi!', 64, 1, back(seg(t, .25, .55))));
} });
def('salute', 'emotes', 'o7 Salute', { dur: 2.4, keyU: .6, face: 'focus', f(F, t, u) {
  const up = back(seg(t, 0, .45)); F.arms[1] = { P: [lerp(1110, 1150, up), lerp(1270, 905, up)], bend: 60, palm: true, ps: .66 };
  F.head.r = -3; F.ears = [-2, 0];
  F.hide.add('mouth'); F.H.push(mouthDraw('flat', t));
  F.A.push(etext(F, t, 760, 720, 'o7', 130, '#fff', .4, -6));
  F.A.push(sparkle(1265, 790, 18 * sm(seg(t, .45, .7)), 1));
} });
def('sus', 'emotes', 'Sus', { dur: 2.6, keyU: .6, face: 'focus', f(F, t, u) {
  const d = Math.sin(t * Math.PI * .8) > 0 ? 1 : -1;
  F.hide.add('eyes'); F.H.push(eyesDraw('side', t, { dir: d })); F.hide.add('mouth'); F.H.push(mouthDraw('flat', t));
  F.head.x = 18 * d * sm(seg(t % 1.25, 0, .3)); F.head.r = 4 * d; F.head.y = 10; F.ears = [-16, 16];
  F.A.push(etext(F, t, ...headRoot(1000, 645), 'SUS', 110, '#ff4d4d', .2, -4));
} });
def('facepalm', 'emotes', 'Facepalm', { dur: 3, keyU: .6, face: 'sad', f(F, t, u) {
  const up = easeOut(seg(t, .1, .55)); F.head.y = 18 * up; F.head.r = 7 * up; F.ears = [-24 * up, 24 * up]; F.earsY = [10 * up, 10 * up];
  // disappointed: eyes shut and droopy, worried brows, little wobbly frown
  F.hide.add('eyes'); F.hide.add('mouth');
  F.H.push(`<path d="M890 924 Q926 938 962 922" fill="none" stroke="${LINEC}" stroke-width="10" stroke-linecap="round"/><path d="M1038 922 Q1074 938 1110 924" fill="none" stroke="${LINEC}" stroke-width="10" stroke-linecap="round"/>` +
    `<path d="M894 862 Q920 850 950 844" fill="none" stroke="${LINEC}" stroke-width="7" stroke-linecap="round" opacity=".8"/><path d="M1050 844 Q1080 850 1106 862" fill="none" stroke="${LINEC}" stroke-width="7" stroke-linecap="round" opacity=".8"/>`, mouthDraw('frown', t));
  F.arms[1] = { P: [lerp(1110, 1035, up), lerp(1270, 870, up)], bend: -55, rot: -100, fist: false, ps: 1.05 };
  // the sigh
  const p = seg(t, 1.0, 2.4);
  if (p > 0 && p < 1) { F.H.push(puff(960 - p * 110, 1050 + p * 20, 18 + p * 22, (1 - p) * .9, '#e7edf7')); F.A.push(txt(...headRoot(820 - p * 40, 1000), 'haah...', 50, '#dfe6f2', { rot: -8, op: f1(Math.sin(p * Math.PI)) })); }
  F.body.sy = 1 - .02 * Math.sin(seg(t, 1, 2.4) * Math.PI);
} });
def('nervous', 'emotes', 'Nervous', { dur: 2.4, keyU: .5, face: 'scared', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('side', t, { dir: Math.sin(t * 7) > 0 ? 1 : -1 })); F.hide.add('mouth'); F.H.push(mouthDraw('wobble', t));
  F.head.x = Math.sin(t * 50) * 2; F.ears = [-28, 28]; F.earsY = [10, 10];
  const p = (t * .45) % 1; F.H.push(drop(1160, 830 + p * 120, 26, '#8fd3ff', 1 - p * .4));
  F.H.push(drop(842, 860 + ((t * .6 + .5) % 1) * 90, 14, '#8fd3ff', .9));
} });
def('popcorn', 'emotes', 'Popcorn', { dur: 6.4, keyU: .1, face: 'excited', f(F, t, u) {
  // 0-1.6 dip & munch | 1.6-3.2 toss & catch | 3.2-4.8 kernels pop out, she gasps | 4.8-6.4 big handful, stuffed cheeks
  F.hide.add('eyes'); F.hide.add('mouth');
  const bx = 880, by = 1185, ph = Math.floor(t / 1.6), q = (t % 1.6) / 1.6;
  const jig = ph === 2 ? Math.sin(t * 40) * 3 : 0;
  const kern = (x, y, r = 13, rot = 0) => popPiece(x, y, r / 13, rot);
  const pile = [[-44, -76, .95], [-20, -84, 1.05], [6, -88, 1.1], [32, -82, 1], [52, -72, .9], [-32, -96, .9], [-6, -104, 1], [20, -100, .95], [8, -118, .85]];
  const bucket = `<g transform="translate(${f1(jig)} 0) rotate(${f1(ph === 2 ? Math.sin(t * 30) * 2 : 0)} ${bx} ${by + 70})">` + pile.map(([dx, dy, sc], k) => popPiece(bx + dx, by + dy, sc, k * 47)).join('') +
    `<clipPath id="lab_box"><path d="M${bx - 64} ${by - 66} L${bx + 64} ${by - 66} L${bx + 46} ${by + 74} L${bx - 46} ${by + 74}Z"/></clipPath>` +
    `<path d="M${bx - 64} ${by - 66} L${bx + 64} ${by - 66} L${bx + 46} ${by + 74} L${bx - 46} ${by + 74}Z" fill="#fff"/>` +
    `<g clip-path="url(#lab_box)">` + [-72, -40, -8, 24, 56].map(dx => `<path d="M${bx + dx} ${by - 70} L${bx + dx + 18} ${by - 70} L${bx + dx * .72 + 14} ${by + 80} L${bx + dx * .72 + 1} ${by + 80}Z" fill="#ef3340"/>`).join('') +
    `<rect x="${bx - 70}" y="${by - 70}" width="140" height="22" fill="#ef3340"/><rect x="${bx - 70}" y="${by - 48}" width="140" height="6" fill="#fff" opacity=".9"/><path d="M${bx - 40} ${by - 40} L${bx - 26} ${by + 70}" stroke="#fff" stroke-width="8" opacity=".35"/></g>` +
    `<path d="M${bx - 64} ${by - 66} L${bx + 64} ${by - 66} L${bx + 46} ${by + 74} L${bx - 46} ${by + 74}Z" fill="none" stroke="${INK}" stroke-width="7" stroke-linejoin="round"/>` +
    `<circle cx="${bx}" cy="${by + 18}" r="24" fill="#FFD43B" stroke="${INK}" stroke-width="5"/><text x="${bx}" y="${by + 26}" font-family="${FONT}" font-size="22" text-anchor="middle" fill="#ef3340">POP</text></g>`;
  F.A.push(bucket);
  F.arms[0] = { P: [bx + 6, by - 36], bend: 20, rot: 0 };
  if (ph === 0) {                       // dip and munch
    const toM = Math.sin(q * Math.PI);
    F.H.push(eyesDraw('shiny', t), mouthDraw(toM > .7 ? 'O' : 'chew', t, { open: .5 }));
    const P = [lerp(bx + 40, 1015, toM), lerp(by - 70, 1035, toM)]; F.arms[1] = { P, bend: -40, rot: -20 };
    if (toM < .92) F.A.push(kern(P[0] - 8, P[1] - 30));
    F.head.y = -4 * toM;
  } else if (ph === 1) {                // toss & catch
    const P = [lerp(1040, 1080, sm(q / .2)), lerp(1120, 1060, sm(q / .2))]; F.arms[1] = { P, bend: -40, rot: -30 };
    const a = seg(q, .15, .75), kx = lerp(P[0], 1000, a), ky = lerp(P[1] - 30, 1020, a) - Math.sin(a * Math.PI) * 300;
    const look = Math.sin(a * Math.PI); F.head.y = -14 * look; F.head.r = 4 * look;
    F.H.push(eyesDraw(q > .75 ? 'happy' : 'shiny', t), mouthDraw(q > .7 && q < .78 ? 'O' : q > .78 ? 'chew' : 'O', t, { open: .8 }));
    if (a > 0 && a < 1) F.A.push(kern(kx, ky));
    if (q > .78) F.A.push(etext(F, t, 1200, 760, 'nom', 60, '#FFD43B', 1.6 * 1 + .78 * 1.6, 8));
  } else if (ph === 2) {                // kernels popping out on their own
    F.H.push(eyesDraw('wide', t), mouthDraw('O', t, { open: .6 }));
    F.arms[1] = { P: [1060, 1160], bend: -30, rot: -10 }; F.ears = [-10, 10]; F.earsY = [-10, -10];
    for (let k = 0; k < 6; k++) { const p = ((q * 1.6 + k * .27) % 1), x = bx - 40 + k * 16 + (k % 2 ? 1 : -1) * p * 120, y = by - 80 - Math.sin(p * Math.PI) * 220 + p * 40;
      F.A.push(`<g opacity="${f1(1 - p * .4)}">${kern(x, y, 11)}</g>`); }
  } else {                              // shovel a handful, stuffed cheeks
    const toM = sm(seg(q, 0, .35)) - sm(seg(q, .8, 1));
    const P = [lerp(bx + 30, 1010, toM), lerp(by - 70, 1035, toM)]; F.arms[1] = { P, bend: -40, rot: -20, ps: 1.08 };
    if (q < .4) for (let k = 0; k < 4; k++) F.A.push(kern(P[0] - 24 + k * 14, P[1] - 34 - (k % 2) * 10, 11));
    const stuffed = sm(seg(q, .35, .5));
    F.H.push(eyesDraw(stuffed > .5 ? 'happy' : 'shiny', t), mouthDraw('chew', t));
    if (stuffed > 0) F.H.push(`<ellipse cx="900" cy="1010" rx="${f1(40 * stuffed)}" ry="${f1(32 * stuffed)}" fill="${FUR}" stroke="${INK}" stroke-width="5"/><ellipse cx="1100" cy="1010" rx="${f1(40 * stuffed)}" ry="${f1(32 * stuffed)}" fill="${FUR}" stroke="${INK}" stroke-width="5"/>` + blush(stuffed));
    for (let k = 0; k < 5; k++) { const p = ((q * 2 + k * .2) % 1); if (stuffed > .5) F.A.push(`<circle cx="${f1(990 + k * 6 + p * 20 * (k % 2 ? 1 : -1))}" cy="${f1(1060 + p * 180)}" r="5" fill="#fff4c4" opacity="${f1(1 - p)}"/>`); }
    F.head.s = 1 + .02 * stuffed;
  }
} });
def('heart', 'emotes', '<3 Heart', { dur: 2.6, keyU: .55, face: 'happy', f(F, t, u) {
  F.hide.add('eyes'); F.hide.add('fx'); F.H.push(eyesDraw('happy', t), blush(1));
  const up = back(seg(t, 0, .45));
  F.arms = [{ P: [lerp(900, 968, up), lerp(1270, 1165, up)], bend: 40, rot: 60, palm: false }, { P: [lerp(1100, 1032, up), lerp(1270, 1165, up)], bend: -40, rot: -60, palm: false }];
  const beat = 1 + .1 * Math.pow(Math.max(0, Math.sin(t * 7)), 4);
  F.A.push(heartCute(1000, 1095, 62 * up * beat, 1), sparkle(1052, 1050, 10 * up, 1, '#fff'));
  const p = (t * .5) % 1; F.A.push(heartCute(...headRoot(1160, 790 - p * 90), 22, Math.sin(p * Math.PI), 12));
  F.head.r = Math.sin(t * 3) * 5; F.head.y = -4;
} });
def('rage', 'emotes', 'RAGE (key smash)', { dur: 2.4, keyU: .5, face: 'angry', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('fire', t)); F.hide.add('mouth'); F.H.push(mouthDraw('rage', t));
  F.H.push(`<path d="M870 838 L960 868 M1130 838 L1040 868" stroke="${CREAM}" stroke-width="10" stroke-linecap="round"/>`);
  const s1 = Math.abs(Math.sin(t * 16)), s2 = Math.abs(Math.cos(t * 16));
  F.arms = [{ P: [900, 1250 - 50 * s1], bend: 20, rot: 0, fist: true }, { P: [1100, 1250 - 50 * s2], bend: -20, rot: 0, fist: true }];
  F.head.x = Math.sin(t * 50) * 4; F.ears = [-34, 34]; F.earsY = [14, 14];
  F.H.push(vein(1115, 825, 28, 1));
  try { if (Math.floor(t * 8) !== Math.floor((t - 1 / 60) * 8)) T.type('asdf'.charAt(Math.floor(t * 8) % 4)); } catch (e) {}
  for (let k = 0; k < 2; k++) { const p = (t * 1.5 + k * .5) % 1; const [lx, ly] = headRoot(850, 760), [rx, ry] = headRoot(1150, 760); F.A.push(puff(lx - p * 70, ly - p * 100, 24 + p * 30, 1 - p, '#ffb3b3'), puff(rx + p * 70, ry - p * 100, 24 + p * 30, 1 - p, '#ffb3b3')); }
  { const [x, y] = headRoot(1000, 640); F.A.push(etext(F, t, x + Math.sin(t * 60) * 5, y, 'RAGE', 120, '#ff3b3b', .05, Math.sin(t * 30) * 3)); }
} });

/* ===================== REACTIONS ===================== */
function orbitStars(F, t, n = 4) {
  const [x, y] = headRoot(1000, 770);
  for (let k = 0; k < n; k++) { const a = t * 4 + k * Math.PI * 2 / n, sx = x + Math.cos(a) * 170, sy = y + Math.sin(a) * 40, front = Math.sin(a) > 0;
    (front ? F.A : F.B).push(star(sx, sy, 22, t * 200, '#FFD43B', 4)); }
}
def('dizzy', 'reactions', 'Dizzy', { dur: 2.6, keyU: .4, face: 'sleepy', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('spiral', t)); F.hide.add('mouth'); F.H.push(mouthDraw('wobble', t));
  F.head.x = Math.cos(t * 5) * 10; F.head.y = Math.sin(t * 5) * 6; F.head.r = Math.sin(t * 5) * 8; F.ears = [-18, 18];
  orbitStars(F, t);
} });
def('ko', 'reactions', 'K.O.', { dur: 3, keyU: .6, face: 'sleepy', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('x', t)); F.hide.add('mouth'); F.H.push(mouthDraw('blep', t));
  const fl = easeOut(seg(t, 0, .35)), wob = Math.sin(seg(t, .35, 1.2) * Math.PI * 3) * (1 - seg(t, .35, 1.2));
  F.head.r = -8 * fl + 3 * wob; F.head.y = 18 * fl; F.ears = [-22 * fl, 22 * fl]; F.earsY = [8 * fl, 8 * fl]; F.body.sy = 1 - .03 * fl;
  // little cat soul floats out of her head
  const p = seg(t, .5, 3), [x, y] = headRoot(960, 760);
  if (p > 0) F.A.push(`<g opacity="${f1(.9 * Math.sin(Math.min(1, p * 1.4) * Math.PI))}" transform="translate(${f1(x + Math.sin(t * 3) * 18)} ${f1(y - 30 - p * 160)}) rotate(${f1(Math.sin(t * 3) * 8)})">` +
    `<path d="M-34 34 C-38 -18 -30 -36 -22 -40 L-14 -60 L-4 -42 L4 -42 L14 -60 L22 -40 C30 -36 38 -18 34 34 Q26 26 18 36 Q10 26 2 36 Q-6 26 -14 36 Q-22 26 -34 34Z" fill="#f4f7ff" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>` +
    `<path d="M-14 -6 l8 8 M-6 -6 l-8 8 M6 -6 l8 8 M14 -6 l-8 8" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/><path d="M-5 12 q5 5 10 0" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>` +
    `<ellipse cx="-20" cy="8" rx="6" ry="3.5" fill="#ffb3c9"/><ellipse cx="20" cy="8" rx="6" ry="3.5" fill="#ffb3c9"/></g>`);
  orbitStars(F, t, 3);
  F.A.push(etext(F, t, 1330, 860, 'K.O.', 96, '#ff4d4d', .3, 10));
} });
def('starstruck', 'reactions', 'Starstruck (WOW)', { dur: 2.4, keyU: .45, face: 'excited', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('star', t)); F.hide.add('mouth'); F.H.push(mouthDraw('O', t, { open: .7 }), blush(.6));
  const up = back(seg(t, 0, .4)), sq = Math.sin(t * 6) * 4 * up;
  F.arms = [{ P: [lerp(900, 868 + sq, up), lerp(1270, 995, up)], bend: 36, rot: 22, palm: true, ps: .92 }, { P: [lerp(1100, 1132 - sq, up), lerp(1270, 995, up)], bend: -36, rot: -22, palm: true, ps: .92 }];
  F.head.y = -8; F.head.s = 1 - .02 * up; F.ears = [-8, 8]; F.earsY = [-10, -10];
  const [x, y] = headRoot(1000, 900); for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + t, r = 250 + 20 * Math.sin(t * 5 + k); F.A.push(sparkle(x + Math.cos(a) * r, y + Math.sin(a) * r * .7, 12 + 8 * Math.abs(Math.sin(t * 6 + k)), 1, k % 2 ? '#fff' : '#FFD43B')); }
  F.A.push(etext(F, t, ...headRoot(1005, 700), 'WOW', 150, '#FFD43B', .1, -5));
} });
def('mindblown', 'reactions', 'Mind blown', { dur: 2.8, keyU: .2, face: 'surprised', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw(t > 1.6 ? 'spiral' : 'wide', t)); F.hide.add('mouth'); F.H.push(mouthDraw('O', t, { open: 1 }));
  const b = seg(t, .25, 1.6), [x, y] = headRoot(1000, 770), jolt = Math.sin(seg(t, .2, .45) * Math.PI);
  F.head.y = -16 * jolt; F.head.x = (t > .25 && t < .7) ? Math.sin(t * 70) * 6 : 0; F.body.sy = 1 + .04 * jolt;
  F.ears = [-46 * sm(seg(t, .2, .35)), 46 * sm(seg(t, .2, .35))];
  if (t > .25 && t < .45) F.B.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(420 * seg(t, .25, .45))}" fill="#fff6c2" opacity="${f1(.5 * (1 - seg(t, .25, .45)))}"/>`);
  if (b > 0 && b < 1) {
    const ring = easeOut(seg(t, .25, .9));
    F.A.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(60 + 340 * ring)}" fill="none" stroke="#fff" stroke-width="${f1(18 * (1 - ring))}" opacity="${f1(1 - ring)}"/>`);
    for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k - 4) * .34, e = easeOut(b); F.A.push(puff(x + Math.cos(a) * 230 * e, y - 20 + Math.sin(a) * 230 * e, 34 + 34 * b, 1 - b * b, ['#ffd43b', '#ff9b3b', '#ff6b8a', '#a78bfa', '#7ad7ff'][k % 5])); }
    for (let k = 0; k < 10; k++) { const a = rnd(k + 3) * Math.PI * 2, r = 120 + 260 * easeOut(b); F.A.push(sparkle(x + Math.cos(a) * r, y + Math.sin(a) * r * .8, 14 * (1 - b) + 4, 1 - b, k % 2 ? '#fff' : '#FFD43B')); }
  }
  // confetti burst with gravity
  const c = t - .3; if (c > 0) for (let k = 0; k < 48; k++) {
    const a = -Math.PI / 2 + (rnd(k) - .5) * 2.6, v = 520 + 420 * rnd(k + 11), px = x + Math.cos(a) * v * c, py = y - 40 + Math.sin(a) * v * c + 620 * c * c;
    if (py > 1500) continue; const col = ['#ff5d8f', '#FFD43B', '#4dd4ff', '#7CFC9B', '#a78bfa', '#ff9b3b'][k % 6];
    F.A.push(k % 3 ? `<rect x="${f1(px - 9)}" y="${f1(py - 5)}" width="18" height="10" rx="2" fill="${col}" transform="rotate(${f1(c * 540 * (k % 2 ? 1 : -1) + k * 30)} ${f1(px)} ${f1(py)})" opacity="${f1(1 - seg(c, 1.6, 2.4))}"/>` : `<circle cx="${f1(px)}" cy="${f1(py)}" r="7" fill="${col}" opacity="${f1(1 - seg(c, 1.6, 2.4))}"/>`);
  }
  if (t > 1.6) orbitStars(F, t, 3);
  F.A.push(etext(F, t, x + 250, y - 30, '!!', 120, '#ff4d4d', .35, 12));
} });
def('thinking', 'reactions', 'Thinking -> Idea', { dur: 3.4, keyU: .78, face: 'curious', f(F, t, u) {
  const idea = t > 2.1;
  F.arms[1] = { P: [1035, 1065], bend: -60, rot: -20 };
  F.head.r = idea ? 0 : 6; F.head.y = idea ? -10 * Math.sin(seg(t, 2.1, 2.4) * Math.PI) : 0;
  F.hide.add('mouth'); F.H.push(mouthDraw(idea ? 'D' : 'smallO', t, { open: .5 }));
  const [x, y] = headRoot(1150, 760);
  if (!idea) { const n = Math.floor(t * 2) % 4; F.A.push(bubble(x + 60, y - 50, '.'.repeat(Math.max(1, n)), 56)); }
  else { const s = back(seg(t, 2.1, 2.45)), [bx, by] = headRoot(1000, 690);
    F.A.push(`<g transform="translate(${f1(bx)} ${f1(by - 40)}) scale(${s.toFixed(3)})">` + [...Array(8)].map((_, k) => { const a = k / 8 * Math.PI * 2; return `<path d="M${f1(Math.cos(a) * 70)} ${f1(Math.sin(a) * 70)} L${f1(Math.cos(a) * 100)} ${f1(Math.sin(a) * 100)}" stroke="#FFD43B" stroke-width="9" stroke-linecap="round"/>`; }).join('') +
      `<circle r="50" fill="#fff6a8" stroke="${INK}" stroke-width="7"/><rect x="-24" y="44" width="48" height="30" rx="6" fill="#c9cdd6" stroke="${INK}" stroke-width="6"/><path d="M-14 20 Q0 -10 14 20" fill="none" stroke="#e0a400" stroke-width="6"/></g>`);
    F.hide.add('eyes'); F.H.push(eyesDraw('star', t));
  }
} });
function noteG(x, y, col, rot, op, kind) {
  const body = kind ? `<path d="M0 0 L0 -54 L40 -64 L40 -10" fill="none" stroke="${INK}" stroke-width="13" stroke-linejoin="round"/><path d="M0 0 L0 -54 L40 -64 L40 -10" fill="none" stroke="${col}" stroke-width="7" stroke-linejoin="round"/><ellipse cx="-9" cy="2" rx="14" ry="11" fill="${col}" stroke="${INK}" stroke-width="5"/><ellipse cx="31" cy="-8" rx="14" ry="11" fill="${col}" stroke="${INK}" stroke-width="5"/>`
    : `<path d="M0 0 L0 -58 Q18 -50 22 -34" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round"/><path d="M0 0 L0 -58 Q18 -50 22 -34" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round"/><ellipse cx="-9" cy="2" rx="14" ry="11" fill="${col}" stroke="${INK}" stroke-width="5"/>`;
  return `<g opacity="${f1(op)}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(rot)})">${body}</g>`;
}
def('vibe', 'reactions', 'Vibing (4 styles)', { dur: 8, keyU: .08, face: 'happy', tail: 'swish', f(F, t, u) {
  // 0-2 sway | 2-4 headphones + head-bang + paw drums | 4-6 party paws | 6-8 singing
  const ph = Math.floor(t / 2), q = t % 2, [x, y] = headRoot(1000, 760);
  const notes = (col, n, from, spread) => { for (let k = 0; k < n; k++) { const p = (t * .65 + k / n) % 1; F.A.push(noteG(from[0] + (k % 2 ? spread : -spread) + Math.sin(t * 3 + k) * 20, from[1] - p * 210, col, k % 2 ? 12 : -12, Math.sin(p * Math.PI), k % 3 === 0)); } };
  F.hide.add('eyes');
  if (ph === 0) { const b = Math.sin(t * Math.PI * 3.2); F.H.push(eyesDraw('happy', t)); F.hide.add('mouth'); F.H.push(mouthDraw('smirk', t));
    F.head.r = 9 * b; F.head.y = -6 * Math.abs(b); F.body.r = 2 * b; F.ears = [6 * b, 6 * b]; notes('#a78bfa', 4, [x, y + 60], 210);
  } else if (ph === 1) { const n = Math.abs(Math.sin(t * Math.PI * 4)); F.H.push(eyesDraw('squeeze', t)); F.hide.add('mouth'); F.H.push(mouthDraw('grin', t));
    F.head.y = 14 * n; F.head.r = -3; F.ears = [-10, 10];
    F.H.push(`<path d="M818 900 C818 700 1182 700 1182 900" fill="none" stroke="${INK}" stroke-width="30" stroke-linecap="round"/><path d="M818 900 C818 700 1182 700 1182 900" fill="none" stroke="#4dd4ff" stroke-width="18" stroke-linecap="round"/>` +
      `<rect x="782" y="868" width="64" height="104" rx="26" fill="#4dd4ff" stroke="${INK}" stroke-width="7"/><rect x="1154" y="868" width="64" height="104" rx="26" fill="#4dd4ff" stroke="${INK}" stroke-width="7"/><rect x="796" y="890" width="22" height="60" rx="10" fill="#fff" opacity=".5"/>`);
    const a1 = Math.abs(Math.sin(t * Math.PI * 4)), a2 = Math.abs(Math.cos(t * Math.PI * 4));
    F.arms = [{ P: [880, 1255 - 44 * a1], bend: 22, rot: 4, fist: true }, { P: [1120, 1255 - 44 * a2], bend: -22, rot: -4, fist: true }];
    notes('#4dd4ff', 4, [x, y + 40], 240);
  } else if (ph === 2) { const s2 = Math.sin(t * Math.PI * 2.5); F.H.push(eyesDraw('happy', t)); F.hide.add('mouth'); F.H.push(mouthDraw('D', t, { open: .6 }), blush(.6));
    F.body.r = 4 * s2; F.head.r = 7 * s2; F.head.y = -10 * Math.abs(s2);
    F.arms = [{ P: [820 + 50 * s2, 790 + 20 * Math.abs(s2)], bend: -40, rot: 20 + 20 * s2, palm: true }, { P: [1180 + 50 * s2, 790 + 20 * Math.abs(s2)], bend: 40, rot: -20 + 20 * s2, palm: true }];
    for (let k = 0; k < 10; k++) { const a = t * 1.5 + k * .63, r = 300; F.B.push(`<circle cx="${f1(x + Math.cos(a) * r)}" cy="${f1(y + 140 + Math.sin(a) * r * .55)}" r="${f1(10 + 6 * Math.sin(t * 6 + k))}" fill="${['#ff5d8f', '#FFD43B', '#4dd4ff', '#7CFC9B', '#a78bfa'][k % 5]}" opacity=".85"/>`); }
    notes('#ff5d8f', 3, [x, y + 20], 260);
  } else { const sing = .4 + .6 * Math.abs(Math.sin(t * 5)); F.H.push(eyesDraw('happy', t)); F.hide.add('mouth'); F.H.push(mouthDraw('O', t, { open: sing }));
    F.head.r = -10 + Math.sin(t * 2) * 3; F.head.y = -12; F.ears = [-4, 4];
    F.arms = [{ P: [930, 1150], bend: 30, rot: 40, palm: true }, { P: [1250, 980 + Math.sin(t * 3) * 20], bend: 50, rot: -40 - Math.sin(t * 3) * 10, palm: true }];
    const [mx, my] = headRoot(1000, 1030); for (let k = 0; k < 4; k++) { const p = (t * .8 + k / 4) % 1; F.A.push(noteG(mx + 80 + p * 180, my - p * 230 + Math.sin(p * 9) * 12, '#FFD43B', 10 + Math.sin(t * 4 + k) * 10, Math.sin(p * Math.PI), k % 2)); }
    F.A.push(etext({}, q, ...headRoot(1250, 760), 'la la~', 52, '#fff', 0, 8));
  }
} });
def('determined', 'reactions', 'Determined', { dur: 2.4, keyU: .5, face: 'angry', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('fire', t)); F.hide.add('mouth'); F.H.push(mouthDraw('flat', t));
  F.arms = [{ P: [905, 1140], bend: 30, rot: 10, fist: true }, { P: [1095, 1140 + Math.sin(t * 8) * 6], bend: -30, rot: -10, fist: true }];
  F.ears = [-6, 6]; F.head.y = -4;
  fireBand(F, t, 700, 1300, 1250, 360, ICE, 9);
} });
def('blep', 'reactions', 'Blep', { dur: 2.2, keyU: .5, face: 'curious', f(F, t, u) {
  F.hide.add('mouth'); F.H.push(mouthDraw('blep', t)); F.head.r = 12 * sm(seg(t, 0, .3)); F.ears = [-4, 10];
  F.A.push(txt(1220, 820, 'blep', 64, '#ff8fa3', { rot: 10, op: sm(seg(t, .3, .5)) }));
} });
def('shocked', 'reactions', 'Shocked (glitch)', { dur: 2, keyU: .35, face: 'surprised', f(F, t, u) {
  F.hide.add('eyes'); F.H.push(eyesDraw('wide', t)); F.hide.add('mouth'); F.H.push(mouthDraw('wobble', t));
  const g = (Math.floor(t * 20) % 5 === 0) ? 1 : 0; F.head.x = g * 14; F.body.x = -g * 6; F.ears = [-24, 24];
  F.H.push(`<path d="M860 800 L860 860 M900 790 L900 850 M1100 790 L1100 850 M1140 800 L1140 860" stroke="#9db7ff" stroke-width="8" stroke-linecap="round"/>`);
  if (g) F.A.push(`<rect x="780" y="${880 + rnd(Math.floor(t * 20)) * 200}" width="440" height="14" fill="#4dd4ff" opacity=".6"/>`);
  F.A.push(etext(F, t, 1240, 760, '?!', 110, '#4dd4ff', .05, 8));
} });
def('yawn', 'reactions', 'Yawn + stretch', { dur: 3, keyU: .4, face: 'sleepy', f(F, t, u) {
  const y = Math.sin(seg(t, .1, 2) * Math.PI); F.hide.add('eyes'); F.H.push(eyesDraw(y > .3 ? 'squeeze' : 'line', t));
  F.hide.add('mouth'); F.H.push(mouthDraw('O', t, { open: y })); F.head.y = -18 * y; F.head.r = -4 * y; F.body.sy = 1 + .05 * y; F.ears = [-16 * y, 16 * y];
  F.arms = [{ P: [lerp(900, 800, y), lerp(1260, 900, y)], bend: -30, rot: 20 * y }, { P: [lerp(1100, 1200, y), lerp(1260, 900, y)], bend: 30, rot: -20 * y }];
  if (y > .5) F.H.push(drop(880, 930, 9, '#8fd3ff', y));
} });

/* ---------------- lift / drop / recover ---------------- */
// desk geometry: points were authored on the old big desk; KM/MM map them onto the current smaller, centred desk
const KM = (x, y) => [840.7 + (x - 744.4) * .7, 1239.3 + (y - 1229) * .7];
const MM = (x, y) => [792.6 + (x - 676) * .4515, 1285 + (y - 1378) * .4515];
const MAT0 = [980, 1303];
const KB0 = { corner: KM(1240, 1350), grip: KM(1000, 1238), c: KM(1000, 1296), bot: KM(1000, 1362), left: KM(752, 1300), right: KM(1250, 1300) };
const MOUSE0 = { top: MM(670, 1320), c: MM(670, 1395) };
const SCATTER = { kb: [27, 18, -9, ...KB0.c], mat: [-18, 12, 3, ...MAT0], mouse: [-28, 22, 168, ...MOUSE0.c] };
const REACTIONS = {
  hey: { label: 'HEY!! (angry)', face: 'angry', draw(F, t) { F.hide.add('mouth'); F.H.push(mouthDraw('D', t, { open: .6 }), vein(1110, 830, 26, 1)); F.ears = [-30, 30]; F.head.x = Math.sin(t * 30) * 3;
    F.arms[1] = { P: [1200, 960 + Math.sin(t * 22) * 16], bend: 50, rot: -10, fist: true }; const [x, y] = headRoot(840, 760); F.A.push(bubble(x - 60, y - 60, 'HEY!!', 60, 1, back(seg(t, 0, .3)))); } },
  rude: { label: 'Rude... (sulk)', face: 'sulk', tail: 'thump', draw(F, t) { F.hide.add('mouth'); F.H.push(mouthDraw('frown', t)); F.head.r = -8; F.ears = [-22, 22]; F.earsY = [8, 8];
    const [x, y] = headRoot(840, 760); F.A.push(bubble(x - 60, y - 60, 'rude...', 54, 1, back(seg(t, 0, .3)))); } },
  again: { label: 'AGAIN! (excited)', face: 'excited', draw(F, t) { F.hide.add('eyes'); F.H.push(eyesDraw('star', t)); F.hide.add('mouth'); F.H.push(mouthDraw('D', t));
    const b = Math.abs(Math.sin(t * 9)); F.head.y = -18 * b; F.body.y = -8 * b; F.arms = [{ P: [810, 800 + 30 * b], bend: -40, rot: 20, palm: true }, { P: [1190, 800 + 30 * b], bend: 40, rot: -20, palm: true }];
    const [x, y] = headRoot(840, 760); F.A.push(bubble(x - 60, y - 60, 'AGAIN!', 58, 1, back(seg(t, 0, .3)))); } },
  ok: { label: "I'm OK! (thumbs up)", face: 'happy', draw(F, t) { F.hide.add('eyes'); F.H.push(eyesDraw('happy', t)); F.hide.add('mouth'); F.H.push(mouthDraw('grin', t));
    F.arms[1] = { P: [1200, 1000], bend: 40, rot: -10, fist: true, thumb: true }; 
    F.A.push(`<rect x="930" y="770" width="58" height="22" rx="8" fill="#ffe1c4" stroke="${INK}" stroke-width="5" transform="rotate(-20 960 780)"/><path d="M948 772 l0 18 M970 772 l0 18" stroke="#e8b58f" stroke-width="4" transform="rotate(-20 960 780)"/>`);
    const [x, y] = headRoot(840, 760); F.A.push(bubble(x - 60, y - 60, "I'm OK!", 54, 1, back(seg(t, 0, .3)))); } },
};
const L = { aC: 0, vC: 0, mode: 'idle', x: 0, y: 0, tx: 0, ty: 0, px0: 0, py0: 0, vx: 0, vy: 0, ax: 0, aK: 0, vK: 0, aM: 0, vM: 0, aMo: 0, vMo: 0, cord: 0, t0: 0, tI: 0, reaction: 'random', picked: 'hey', auto: null, faceSet: '' };
let lastMode = '';
function setFace(name, ms = 60000) { if (L.faceSet !== name) { L.faceSet = name; try { T.expr(name, ms); } catch (e) {} } }

// every grab plays a different personality
const GRABS = ['scared', 'angry', 'wheee', 'limp', 'crying'];
let lastGrab = '';
function liftStart(px, py, zone = 'top', G = [1000, 800]) {
  if (cur) stop();
  const ok = GRABS.filter(g => g === 'scared' || isUnlocked('grab_' + g));
  const opts = ok.length > 1 ? ok.filter(g => g !== lastGrab) : ok, v = opts[Math.floor(Math.random() * opts.length)]; lastGrab = v;
  if (!PREVIEW_ONLY) { try { window.EmoteCatalog && EmoteCatalog.bump('pickups'); } catch (e) {} }
  Object.assign(L, { mode: 'held', px0: px, py0: py, tx: 0, ty: -60, t0: now(), cord: 0, faceSet: '', zone, G, variant: v, aC: 0, vC: 0, aK: 0, vK: 0 });
  window.dispatchEvent(new CustomEvent('emotelab-grab', { detail: { zone, variant: v } }));
}
function liftMove(px, py) { if (L.mode !== 'held') return; if (APP) { L.tx = 0; L.ty = -60; return; } L.tx = cl(px - L.px0, -160, 160); L.ty = cl(py - L.py0 - 60, -150, 0); }
function liftEnd() {
  if (L.mode !== 'held') return;
  L.mode = 'fall'; L.vy = 0; L.t0 = now();
  const keys = Object.keys(REACTIONS).filter(k => k === 'hey' || isUnlocked('react_' + k));
  L.picked = L.reaction === 'random' || !keys.includes(L.reaction) ? keys[Math.floor(Math.random() * keys.length)] : L.reaction;
}
function autoDemo() {
  if (L.mode !== 'idle') return;
  const t0 = now();
  liftStart(0, 0, Math.random() < .5 ? 'earL' : 'earR');
  L.viaApp = false;
  L.G = L.zone === 'earL' ? [850, 700] : [1150, 700];
  L.auto = t => {
    const s = t - t0;
    if (s < .7) liftMove(0, -150 * easeOut(s / .7));
    else if (s < 3.2) liftMove(Math.sin((s - .7) * 3.2) * 120 * sm((s - .7) / .6), -140 + Math.sin(s * 6) * 12);
    else { L.auto = null; liftEnd(); }
  };
}
const now = () => performance.now() / 1000;

function deskPose(p) { return pose(p[0], p[1], p[2], p[3], p[4]); }
function lerpPose(a, b, u) { return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), a[3], a[4]]; }
const HOME = { kb: [0, 0, 0, ...KB0.c], mat: [0, 0, 0, ...MAT0], mouse: [0, 0, 0, ...MOUSE0.c] };

function liftFrame(F, dt) {
  const t = now();
  if (L.auto) L.auto(t);
  const k = 1 - Math.exp(-12 * dt);
  if (L.mode === 'held') {
    const ox = L.x, oy = L.y, ovx = L.vx;
    L.x += (L.tx - L.x) * k; L.y += (L.ty - L.y) * k;
    L.vx = (L.x - ox) / Math.max(dt, 1e-3); if (APP) L.ax *= .9; else L.ax = (L.vx - ovx) / Math.max(dt, 1e-3);
    const st = t - L.t0, V = L.variant, ear = L.zone === 'earL' ? -1 : L.zone === 'earR' ? 1 : 0;
    L.cord = Math.min(1, L.cord + dt * 2.2);
    // the cat swings from the grab point; keyboard stays in her paws with only a little wobble
    L.vC += (-30 * L.aC - 3 * L.vC - L.ax * .02 + Math.sin(t * 2.1) * (V === 'wheee' ? 18 : 6) + ear * 20) * dt; L.aC += L.vC * dt; L.aC = cl(L.aC, -16, 16);
    L.vK += (-60 * L.aK - 6 * L.vK - L.ax * .01 + Math.sin(t * 11) * (V === 'angry' ? 40 : 14)) * dt; L.aK += L.vK * dt; L.aK = cl(L.aK, -4, 4);
    L.vMo += (-14 * L.aMo - .8 * L.vMo - L.ax * .22 - L.vC * 2) * dt; L.aMo += L.vMo * dt; L.aMo = cl(L.aMo, -55, 55);
    const hang = sm(st / .45), G = L.G;
    F.cat.x = L.x; F.cat.y = L.y; F.catRot = 0; F.pivot = G; F.body.py = 1090;
    const str = V === 'limp' ? .14 : .05;
    F.body.sy = 1 + str * hang + .01 * Math.sin(t * 5); F.body.sx = 1 - .04 * hang;
    F.tail = lerp(0, V === 'angry' ? 70 : 104, hang) + Math.sin(t * (V === 'angry' ? 12 : 3.1)) * (V === 'angry' ? 18 : 12) - L.aC * .8;
    if (ear) { F.head.r = 9 * ear * hang; if (ear < 0) F.earS[0] = 1 + .16 * hang; else F.earS[1] = 1 + .16 * hang; F.ears = ear < 0 ? [-6, 22] : [-22, 6]; }
    const [bx, by] = headRoot(ear ? 1000 - ear * 230 : 1210, 780);
    const ouch = ear && st < .7;
    if (ouch) { setFace('annoyed'); F.hide.add('eyes'); F.H.push(eyesDraw('squeeze', t)); F.A.push(etext({}, st, bx, by - 40, 'OW!', 80, '#ff4d4d', 0, ear * -10)); }
    let kick = 1, swing = 0;
    if (!ouch) switch (V) {
      case 'scared': setFace('scared'); F.ears = ear ? F.ears : [-30, 30]; F.earsY = [12, 12]; F.H.push(drop(1155, 860 + ((t * .8) % 1) * 60, 18)); F.A.push(txt(bx, by, '!', 80, '#FFD43B', { op: (Math.floor(t * 3) % 2) ? 1 : 0 })); break;
      case 'angry': setFace('angry'); F.hide.add('mouth'); F.H.push(mouthDraw('rage', t), vein(1110, 830, 26, 1)); F.head.x = Math.sin(t * 40) * 3; kick = 1.6;
        for (let q = 0; q < 2; q++) { const p = (t * 1.3 + q * .5) % 1; F.A.push(puff(bx + (ear ? 0 : -40) - p * 40, by - 40 - p * 80, 20 + p * 24, 1 - p, '#ffb3b3')); }
        F.A.push(etext({}, st, bx, by + 40, 'HSSS!', 64, '#ff4d4d', .1, -8)); break;
      case 'wheee': setFace('happy'); F.hide.add('eyes'); F.hide.add('mouth'); F.H.push(eyesDraw('happy', t), mouthDraw('D', t, { open: .7 }), blush(1)); kick = 0; swing = 1;
        for (let q = 0; q < 3; q++) { const p = (t * .9 + q / 3) % 1; F.A.push(sparkle(bx - 80 + q * 70, by + 60 - p * 120, 16 * Math.sin(p * Math.PI), 1, q % 2 ? '#fff' : '#FFD43B')); }
        F.A.push(etext({}, st, bx, by - 20, 'wheee!', 64, '#7CFC9B', .1, -10)); break;
      case 'limp': setFace('annoyed'); F.hide.add('mouth'); F.H.push(mouthDraw('flat', t)); kick = 0; F.ears = ear ? F.ears : [-14, 14];
        F.A.push(bubble(bx + 30, by - 30, '-_-', 54, 1, back(seg(st, .3, .6)))); break;
      case 'crying': setFace('sad'); F.hide.add('eyes'); F.hide.add('mouth'); F.H.push(eyesDraw('cry', t), mouthDraw('wail', t, { open: .8 })); kick = .5; F.ears = ear ? F.ears : [-26, 26];
        F.A.push(etext({}, st, bx, by - 20, 'put me down!', 46, '#8fd3ff', .2, -6)); break;
    }
    const catM = catMatrix(F);
    const mk = catM.translate(...KB0.grip).rotate(L.aK).translate(-KB0.grip[0], -KB0.grip[1]);
    // mouse pad slides off and drops out of sight, chair tips back and vanishes
    const mf = seg(st, .05, .9), cf = seg(st, 0, .8);
    const mm = new DOMMatrix().translate(-40 * mf, 760 * mf * mf).translate(...MAT0).rotate(24 * mf).translate(-MAT0[0], -MAT0[1]);
    F.matOp = 1 - sm(seg(st, .45, .9));
    F.chairM = new DOMMatrix().translate(0, -40 * Math.sin(cf * Math.PI) + 180 * cf * cf).translate(1010, 1300).rotate(-32 * easeOut(cf)).scale(1 - .4 * cf).translate(-1010, -1300); F.chairOp = 1 - sm(seg(cf, .3, 1));
    F.desk = { kb: mk, mat: mm, mouse: mouseDangle(mk, catM, L.cord, L.aMo) };
    hindLegs(F, t, kick, swing);
    if (!L.viaApp) grabHand(F, t);
    return;
  }
  if (L.mode === 'fall') {
    L.vy += 3200 * dt; L.y = Math.min(0, L.y + L.vy * dt); L.x += (0 - L.x) * k;
    L.aK *= .9; L.aMo *= .9; L.aC *= .85;
    F.cat.x = L.x; F.cat.y = L.y; F.catRot = 0; F.pivot = L.G; F.body.py = 1090; F.body.sy = 1.06; F.ears = [-40, 40]; F.earsY = [-20, -20]; F.tail = 150 + Math.sin(t * 20) * 10;
    const catM = catMatrix(F), mk = catM.translate(...KB0.grip).rotate(L.aK).translate(-KB0.grip[0], -KB0.grip[1]);
    F.matOp = 0; F.chairOp = 0; F.chairM = new DOMMatrix().translate(0, 400);
    F.desk = { kb: mk, mat: new DOMMatrix().translate(0, 800), mouse: mouseDangle(mk, catM, L.cord, L.aMo) };
    hindLegs(F, t, 1, 0);
    setFace('surprised'); F.hide.add('eyes'); F.H.push(eyesDraw('wide', t)); F.hide.add('mouth'); F.H.push(mouthDraw('O', t, { open: 1 }));
    if (L.y >= 0) { L.mode = 'down'; L.t0 = t; L.y = 0; L.faceSet = ''; }
    return;
  }
  if (L.mode === 'down') {
    const s = t - L.t0;
    F.cat.x = L.x * (1 - sm(s / .3));
    // desk landing -> scattered, with a little bounce
    const land = easeOut(seg(s, 0, .28)), bnc = Math.sin(seg(s, .28, .5) * Math.PI) * (1 - seg(s, .28, .5));
    let kbP = lerpPose([0, 0, L.aK, ...KB0.c], SCATTER.kb, land), matP = HOME.mat.slice(), moP = lerpPose(HOME.mouse, SCATTER.mouse, land);
    const mr = seg(s, .15, .65), cr = seg(s, .05, .8);
    matP[1] = 320 * (1 - back(mr)); F.matOp = sm(seg(s, .15, .3));
    F.chairM = new DOMMatrix().translate(0, 260 * (1 - easeOut(cr))).translate(1010, 1080).rotate(-200 * (1 - back(cr))).translate(-1010, -1080); F.chairOp = sm(seg(s, .05, .25));
    kbP[1] -= 14 * bnc; moP[1] -= 30 * bnc;
    let armsHome = 0, tidy = 0, mouseFix = 0;
    // timeline
    if (s < .35) { const q = Math.sin(seg(s, 0, .35) * Math.PI); F.body.sy = 1 - .14 * q; F.body.sx = 1 + .1 * q; F.head.y = 26 * q; F.ears = [-30, 30]; F.H.push(); setFace('surprised');
      if (s < .2) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI - Math.PI; F.A.push(`<path d="M${f1(1000 + Math.cos(a) * 300)} ${f1(1330 + Math.sin(a) * 40)} l${f1(Math.cos(a) * 40)} ${f1(Math.sin(a) * 30 - 10)}" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`); }
    } else if (s < 2.1) { const q = s - .35; setFace('sleepy'); F.hide.add('eyes'); F.H.push(eyesDraw('spiral', q)); F.hide.add('mouth'); F.H.push(mouthDraw('wobble', q));
      F.head.x = Math.cos(q * 5) * 12; F.head.y = 10 + Math.sin(q * 5) * 6; F.head.r = Math.sin(q * 5) * 10; F.ears = [-24, 24]; F.earsY = [10, 10]; orbitStars(F, q, 4);
    } else if (s < 2.6) { const q = seg(s, 2.1, 2.6); setFace('surprised'); F.head.r = Math.sin(q * Math.PI * 6) * 12 * (1 - q); F.head.y = -8 * Math.sin(q * Math.PI);
      F.ears = [-8, 8]; F.body.sy = 1 + .04 * Math.sin(q * Math.PI);
    } else if (s < 5.0) { const R = REACTIONS[L.picked]; setFace(R.face); if (R.tail && Math.floor((s - 2.6) / 1.1) !== Math.floor((s - 2.6 - dt) / 1.1)) try { T.tail(R.tail); } catch (e) {} R.draw(F, s - 2.6);
    } else if (s < 8.9) {
      const q = s - 5.0;
      setFace(q < 3.2 ? 'focus' : 'happy');
      F.head.y = 12; F.head.r = q < 1.8 ? 0 : -6;
      tidy = sm(seg(q, .5, .85)) * .6 + sm(seg(q, 1.1, 1.45)) * .4;        // two tugs on the keyboard
      mouseFix = seg(q, 1.8, 3.0);
      armsHome = seg(q, 3.4, 3.9);
    } else { L.mode = 'idle'; L.faceSet = ''; try { T.expr('happy', 1500); } catch (e) {} return; }
    kbP = lerpPose(kbP, HOME.kb, tidy);
    // mouse: flip over, then slide home
    const flip = sm(seg(mouseFix, 0, .35)), slide = sm(seg(mouseFix, .35, 1));
    if (mouseFix > 0) { moP = [lerp(SCATTER.mouse[0], -30, flip), lerp(SCATTER.mouse[1], 20, flip) - 40 * Math.sin(flip * Math.PI), lerp(SCATTER.mouse[2], 360, flip), ...MOUSE0.c];
      moP = lerpPose(moP, [0, 0, 360, ...MOUSE0.c], slide); }
    const mk = deskPose(kbP), mm = deskPose(matP), mo = deskPose(moP);
    F.desk = { kb: mk, mat: mm, mouse: mo };
    if (s >= 5.0 && s < 8.9) {
      const q = s - 5.0, [SL, SR] = shoulders();
      const kL = mapPt(mk, ...KM(800, 1262)), kR = mapPt(mk, ...KM(1200, 1262)), mt = mapPt(mo, ...MM(672, 1350));
      const reach = sm(seg(q, 0, .45));
      const restL = [900, 1272], restR = [1100, 1272];
      let PL = [lerp(restL[0], kL[0], reach), lerp(restL[1], kL[1], reach)], PR = [lerp(restR[0], kR[0], reach), lerp(restR[1], kR[1], reach)];
      if (q > 1.6 && q < 3.2) { const m = sm(seg(q, 1.6, 1.9)) * (1 - sm(seg(q, 3.0, 3.2))); PL = [lerp(PL[0], mt[0], m), lerp(PL[1], mt[1], m)]; F.cat.x -= 38 * m; F.catRot = -4 * m; F.pivot = [1000, 1290]; }
      if (q > 3.2) { const pat = Math.abs(Math.sin((q - 3.2) * 14)) * (1 - armsHome); PL[1] -= 16 * pat; PR[1] -= 16 * pat; }
      const back2 = armsHome; PL = [lerp(PL[0], 885, back2), lerp(PL[1], 1285, back2)]; PR = [lerp(PR[0], 1090, back2), lerp(PR[1], 1282, back2)];
      if (armsHome < .98) F.arms = [{ P: PL, bend: 24, rot: 8 }, { P: PR, bend: -24, rot: -8 }];
      if (q > 3.2) { F.A.push(sparkle(1250, 1220, 22 * Math.sin(seg(q, 3.2, 3.9) * Math.PI), 1, '#FFD43B'), sparkle(740, 1240, 16 * Math.sin(seg(q, 3.3, 3.9) * Math.PI), 1, '#FFD43B'));
        F.hide.add('eyes'); F.H.push(eyesDraw('happy', q)); }
    }
    if (s < 5.0) { const kL = mapPt(mk, ...KM(812, 1262)), kR = mapPt(mk, ...KM(1188, 1262));
      if (!F.arms[0]) F.arms[0] = { P: kL, bend: 24, rot: 8 }; if (!F.arms[1]) F.arms[1] = { P: kR, bend: -24, rot: -8 }; }
  }
}
function mouseDangle(mk, mm, c, a) {
  const A = mapPt(mk, ...KB0.left);
  const onMat = mapPt(mm, ...MOUSE0.top);
  const Lc = 85 * c, hang = [A[0] + Math.sin(a * Math.PI / 180) * Lc - 12 * c, A[1] + Math.cos(a * Math.PI / 180) * Lc];
  const P = [lerp(onMat[0], hang[0], c), lerp(onMat[1], hang[1], c)];
  const rot = lerp(0, -a, c);
  const m = new DOMMatrix().translate(P[0] - MOUSE0.top[0], P[1] - MOUSE0.top[1]).translate(...MOUSE0.top).rotate(rot).translate(-MOUSE0.top[0], -MOUSE0.top[1]);
  if (c > .05) {
    const T0 = mapPt(m, ...MOUSE0.top), mx = (A[0] + T0[0]) / 2 + 20, my = (A[1] + T0[1]) / 2 + 30;
    BFcord = `<path d="M${f1(A[0])} ${f1(A[1])} Q${f1(mx)} ${f1(my)} ${f1(T0[0])} ${f1(T0[1])}" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/><path d="M${f1(A[0])} ${f1(A[1])} Q${f1(mx)} ${f1(my)} ${f1(T0[0])} ${f1(T0[1])}" fill="none" stroke="#3b3f4d" stroke-width="7" stroke-linecap="round"/>`;
  }
  return m;
}
let BFcord = '';
function hindLegs(F, t, on, swing = 0) {
  const m = catMatrix(F);
  const burst = on > 1 ? 1 : Math.max(0, Math.sin(t * 1.7)) ** 3;  // short flurries of kicks (constant when angry)
  for (const [i, x0] of [[0, 950], [1, 1050]]) {
    const sway = Math.sin(t * (swing ? 5 : 2.4) + i * (swing ? Math.PI : .7)) * (swing ? 30 : 10) - F.catRot * 2.5, kick = Math.sin(t * 22 + i * Math.PI) * 26 * burst * Math.min(on, 1.4);
    const [x, y] = mapPt(m, x0, 1300), ex = x + (i ? 14 : -14) + sway, ey = y + 135 + kick, kx = (x + ex) / 2 + (i ? 10 : -10), ky = (y + ey) / 2;
    const d = `M${f1(x)} ${f1(y)} Q${f1(kx)} ${f1(ky)} ${f1(ex)} ${f1(ey)}`;
    F.B.push(`<path d="${d}" fill="none" stroke="${INK}" stroke-width="48" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${FUR}" stroke-width="38" stroke-linecap="round"/>` +
      `<g transform="translate(${f1(ex)} ${f1(ey + 10)}) rotate(${f1(sway * .6)})"><ellipse rx="28" ry="21" fill="${FUR}" stroke="${INK}" stroke-width="5"/><ellipse cy="6" rx="11" ry="8" fill="#ff9fb4"/>` +
      [-14, -5, 5, 14].map(dx => `<circle cx="${dx}" cy="-7" r="3.6" fill="#ff9fb4"/>`).join('') + `</g>`);
  }
}
function grabHand(F, t) {
  const [x, y] = headRoot(L.G[0], L.G[1] - 10);
  F.A.push(`<path d="M${f1(x + 10)} ${f1(y - 40)} L${f1(x + 60)} 250" stroke="#3d6df2" stroke-width="70" stroke-linecap="round"/><path d="M${f1(x + 10)} ${f1(y - 40)} L${f1(x + 40)} 470" stroke="${INK}" stroke-width="70" stroke-linecap="round" fill="none" opacity="0"/>` +
    `<g transform="translate(${f1(x)} ${f1(y - 6)}) scale(1.5)"><path d="M-26,-30 C-30,-56 -8,-64 4,-52 C14,-66 34,-58 32,-38 C46,-34 48,-14 36,-6 C40,10 26,22 8,20 L-18,18 C-34,16 -40,0 -32,-12 C-42,-22 -36,-34 -26,-30Z" fill="#ffd9b8" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M-8,-46 C-6,-34 -6,-24 -10,-14 M12,-46 C14,-34 14,-24 10,-14" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/></g>`);
}

/* ---------------- frame apply ---------------- */
const PARTS = { eyes: ['left_eye', 'eye_right', 'left_pupil', 'right_pupil', 'lid_l', 'lid_r', 'eyes_arc', 'brow_l', 'brow_r'], mouth: ['mouth_static', 'mouth_dyn'], arms: ['arm_left', 'arm_right'], fx: ['fx_love'] };
function applyFrame(F) {
  for (const [k, ids] of Object.entries(PARTS)) { const h = F.hide.has(k) || (k === 'arms' && !!(F.arms[0] || F.arms[1])); for (const id of ids) setVis($(id), h); }
  const plain = !F.cat.x && !F.cat.y && !F.body.y && !F.body.r && F.body.sx === 1 && F.body.sy === 1 && !F.body.x && !F.catRot;
  const catT = plain ? null : mstr(catMatrix(F));
  for (const w of W.cat) setAttr(w, 'transform', catT);
  const h = F.head, still = !h.x && !h.y && !h.r && h.s === 1;
  setAttr(W.head, 'transform', plain && still ? null : `${catT || ''} translate(${f1(h.x)} ${f1(h.y)}) translate(1000 1100) rotate(${f1(h.r)}) scale(${h.s.toFixed(4)}) translate(-1000 -1100)`);
  const ear = (i, px) => (!F.earsY[i] && !F.ears[i] && F.earS[i] === 1) ? null : `translate(0 ${f1(F.earsY[i])}) rotate(${f1(F.ears[i])} ${px} 900) translate(${px} 900) scale(1 ${F.earS[i].toFixed(3)}) translate(${-px} -900)`;
  setAttr(W.earL, 'transform', ear(0, 885)); setAttr(W.earR, 'transform', ear(1, 1115));
  setAttr(W.tail, 'transform', F.tail ? `rotate(${f1(F.tail)} 1118 1236)` : null);
  setAttr(W.chair, 'transform', F.chairM ? mstr(F.chairM) : null); setAttr(W.chair, 'opacity', F.chairOp < 1 ? F.chairOp.toFixed(3) : null);
  W.mat.forEach(w => setAttr(w, 'opacity', F.matOp < 1 ? F.matOp.toFixed(3) : null));
  const D = F.desk;
  for (const [k, ws] of [['kb', W.kb], ['mat', W.mat], ['mouse', W.mouse]]) for (const w of ws) setAttr(w, 'transform', D ? mstr(D[k]) : null);
  if (F.arms[0] || F.arms[1]) { const [SL, SR] = shoulders(); if (F.arms[0]) F.A.unshift(armDraw(SL, F.arms[0].P, F.arms[0])); if (F.arms[1]) F.A.unshift(armDraw(SR, F.arms[1].P, F.arms[1])); }
  setHTML(HF, F.H.join(''));
  setHTML(LF, D && D.mouse && (L.mode === 'held' || L.mode === 'fall') ? BFcord : '');
  setHTML(AF, F.A.join(''));
  setHTML(BF, F.B.join(''));
}

/* ---------------- main loop ---------------- */
let lastT = now();
function loop() {
  const t = now(), dt = Math.min(.05, t - lastT); lastT = t; const t0p = performance.now(); HM = null; SH = null;
  if (t - lastWake > 1 && (cur || L.mode !== 'idle')) { lastWake = t; try { T.wake(); } catch (e) {} }
  const F = newFrame();
  let hovering = false;
  if (L.mode !== 'idle') { liftFrame(F, dt); if (HOV.on) HOV.on = false; }
  else if (!cur) hovering = hoverFrame(F, t);
  if (L.mode === 'idle' && cur) {
    let ct = frozenU != null ? frozenU * cur.dur : (t - curT0) * speed;
    if (frozenU == null && ct > cur.dur) { if (loopOn) { curT0 = t; ct = 0; restartFace(); } else { stop(); ct = 0; } }
    if (cur) { F.dur = frozenU != null ? 0 : cur.dur; try { cur.f(F, ct, ct / cur.dur); } catch (e) { console.error(e); } }
  }
  if (cur && PREV) { const e = window.EmoteCatalog && EmoteCatalog.byId(PREV); F.A.push(`<g transform="translate(1000 520)"><rect x="-230" y="-34" width="460" height="64" rx="32" fill="#1b1428" opacity=".88"/><text y="10" font-family="${FONT}" font-size="34" text-anchor="middle" fill="#ffd43b">PREVIEW${e ? ' · unlocks at Lv ' + e.lvl : ''}</text></g>`); }
  if (!cur) PREV = null;
  if (lastMode !== L.mode) { lastMode = L.mode; window.dispatchEvent(new CustomEvent('emotelab-mode', { detail: L.mode })); }
  applyFrame(F);
  trackPupils(dt, F.hide.has('eyes'), hovering ? 1.12 : PTR ? 1.04 : 1);
  const ms = performance.now() - t0p; PERF.n++; PERF.sum += ms; if (ms > PERF.max) PERF.max = ms;
  requestAnimationFrame(loop);
}
const PERF = { n: 0, sum: 0, max: 0 };
let speed = 1;
function restartFace() { if (!cur) return; try { if (cur.face) T.expr(cur.face, (cur.dur / speed + 1) * 1000 * 4); if (cur.tail) T.tail(cur.tail); } catch (e) {} }
function play(id) { const c = CLIPS[id]; if (!c) return; L.mode = 'idle'; cur = c; curT0 = now(); frozenU = null; restartFace(); window.dispatchEvent(new CustomEvent('emotelab-play', { detail: id })); }
function stop() { cur = null; frozenU = null; try { T.expr('normal', 300); } catch (e) {} window.dispatchEvent(new CustomEvent('emotelab-play', { detail: null })); }

/* ---------------- pointer: pick the cat up ---------------- */
// Picking her up: the overlay already lets you drag the window by an ear (.earzone). We listen to the same
// gesture, without taking it over, and play the dangle / drop / react / tidy sequence on top of it.
function toSvg(e) { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); }
function hookEars() {
  const zs = [...document.querySelectorAll('.earzone')];
  if (!zs.length) return setTimeout(hookEars, 500);
  zs.forEach(z => { if (z.__emote) return; z.__emote = 1;
    z.addEventListener('pointerdown', e => {
      if (!ready || !isUnlocked('pickup') || L.mode !== 'idle' || document.body.classList.contains('locked')) return;
      const hc = toSvg(e), m = $('head_rig').getScreenCTM().inverse(), hp = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
      liftStart(hc.x, hc.y, hp.x < 1000 ? 'earL' : 'earR', [hp.x, hp.y]);
      L.viaApp = true;
      let lx = e.screenX, lt = performance.now();
      const mv = ev => { const r = toSvg(ev), n = performance.now(), d = Math.max(8, n - lt) / 1000; L.ax = cl((ev.screenX - lx) / d * 6, -6000, 6000); lx = ev.screenX; lt = n; liftMove(r.x, r.y); };
      const up = () => { removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); liftEnd(); };
      addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    });
  });
}

/* ---------------- defs (gradients) ---------------- */
function addDefs() {
  const d = document.createElementNS(NS, 'defs');
  d.innerHTML = `<linearGradient id="lab_gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a0"/><stop offset=".5" stop-color="#ffcc33"/><stop offset="1" stop-color="#f08c00"/></linearGradient>
  <linearGradient id="lab_fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff07a"/><stop offset=".55" stop-color="#ff9a1f"/><stop offset="1" stop-color="#ff3b1f"/></linearGradient>
  <radialGradient id="lab_pawg" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#3b3434"/><stop offset=".55" stop-color="#151212"/><stop offset="1" stop-color="#0b0b0b"/></radialGradient>
  <radialGradient id="lab_bean2" cx=".42" cy=".36" r=".72"><stop offset="0" stop-color="#ffc3d6"/><stop offset=".55" stop-color="#ff8fb4"/><stop offset=".85" stop-color="#e8628f"/><stop offset="1" stop-color="#ffa07a"/></radialGradient>
  <radialGradient id="lab_bean" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#ffc9d6"/><stop offset="1" stop-color="#f0809c"/></radialGradient>
  <linearGradient id="lab_heart" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9fc2"/><stop offset="1" stop-color="#ff3f7f"/></linearGradient>
  <radialGradient id="lab_glowO" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/><stop offset="1" stop-color="#ff4d1f" stop-opacity="0"/></radialGradient>
  <radialGradient id="lab_glowB" cx=".5" cy=".6" r=".5"><stop offset="0" stop-color="#7ad7ff" stop-opacity=".5"/><stop offset="1" stop-color="#2f8bff" stop-opacity="0"/></radialGradient>
  <linearGradient id="lab_lensg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3f55" stop-opacity=".9"/><stop offset=".55" stop-color="#121212" stop-opacity="0"/></linearGradient>
  <radialGradient id="lab_irid" cx=".5" cy=".65" r=".6"><stop offset="0" stop-color="#6f5cff" stop-opacity=".85"/><stop offset=".7" stop-color="#2a1c60" stop-opacity=".4"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`;
  svg.insertBefore(d, svg.firstChild);
}

/* ---------------- unlocks ---------------- */
const APP = !!(window.__TAURI__ && window.top === window);          // the real overlay window
const PREVIEW_ONLY = !APP && window.top !== window;                  // the studio's live preview
const UNL = { all: !APP && !PREVIEW_ONLY, set: new Set(), level: 1 };
const SET = { hover: true };
function isUnlocked(id) { return UNL.all || UNL.set.has(id); }
function setUnlocks(list, level) { UNL.all = false; UNL.set = new Set(list || []); if (level) UNL.level = level; }
function recompute(xp) {
  const C = window.EmoteCatalog; if (!C) return;
  if (xp != null) UNL.level = C.levelOf(xp);
  setUnlocks(C.unlockedList(UNL.level, C.readStats()), UNL.level);
}
function initUnlocks() {
  if (!APP) return;
  const inv = window.__TAURI__.core.invoke;
  const pull = () => inv('state_get').then(s => recompute((s && s.rewards && +s.rewards.xp) || 0), () => {});
  pull(); setInterval(pull, 60000);
  addEventListener('catlevel', e => { UNL.level = +e.detail || UNL.level; recompute(); });
  addEventListener('storage', e => { if (e.key === (window.EmoteCatalog && EmoteCatalog.STATS_KEY)) recompute(); });
  // settings from the studio (hover reactions on/off)
  const wrap = () => { const c = window.catConfig; if (!c || c.__emote) return setTimeout(wrap, 300); const ap = c.apply.bind(c); c.__emote = 1;
    c.apply = cfg => { try { if (cfg && cfg.behavior) SET.hover = cfg.behavior.hoverReact !== false; } catch (e) {} return ap(cfg); }; };
  wrap();
}
let PREV = null;                                                     // locked emote being previewed
function playEmote(id, preview) {
  if (!CLIPS[id]) return false;
  if (!isUnlocked(id) && !preview) return false;
  refreshGeo(); play(id); PREV = isUnlocked(id) ? null : id; return true;
}
const _stop = stop;
const API = {
  CLIPS, ORDER, REACTIONS, play: playEmote, stop: () => { PREV = null; _stop(); }, demo: () => { refreshGeo(); autoDemo(); },
  setLoop(v) { loopOn = !!v; }, setSpeed(v) { speed = cl(+v || 1, .25, 2); }, setReaction(r) { L.reaction = r; },
  setUnlocks, isUnlocked, setHover(v) { SET.hover = !!v; },
  freeze(id, u) { playEmote(id, true); frozenU = u; }, unfreeze() { frozenU = null; curT0 = now(); },
  get mode() { return L.mode; }, perf: PERF, get current() { return cur && cur.id; },
  _lift: { start: liftStart, move: liftMove, end: liftEnd, state: L },
};
window.catEmote = API; window.EmoteLab = API;
// the studio talks to the overlay and the live preview through catTest(name, args)
function hookTests() {
  const T2 = window.catTest; if (!T2) return setTimeout(hookTests, 200);
  Object.assign(T2, {
    emote: id => playEmote(id, false), emotePreview: id => playEmote(id, true), emoteStop: () => API.stop(), emoteDemo: () => API.demo(),
    emoteUnlocks: (list, level) => setUnlocks(list, level), emoteLoop: v => API.setLoop(v), emoteSpeed: v => API.setSpeed(v),
    emoteReaction: r => API.setReaction(r), emoteHover: v => API.setHover(v),
  });
}
hookTests();
const boot = () => { init(); if (svg) addDefs(); };
if (document.readyState === 'complete') setTimeout(boot, 300); else addEventListener('load', () => setTimeout(boot, 300));
})();
