/* Streamies Studio — flat skin for the cat: no 3D lighting, just colour, patterns and textures.
   1. Flatten: every gradient fill / stroke of the drawing becomes one solid colour (its middle stop), so the cat reads flat.
   2. Paint: looks.js asks paint(colour, kind) for each fur / cream colour; with a pattern or texture switched on it gets back
      an SVG <pattern> (base colour + marks + texture tile) instead of the colour. Patterns use the part's own coordinates,
      so they move, rotate and squash with the rig for free. Texture tiles are drawn once into a small canvas. */
(() => {
  const NC = window.NewCat; if (!NC) return;
  const { svg, el, defs } = NC, NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------- geometry helper (the tail builds its outline with it)
  function tubeOutline(C, R, capStart = true) {
    const n = C.length, L = [], Rt = [], nr = [];
    for (let i = 0; i < n; i++) { const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; nr.push([-ty / l, tx / l]); }
    for (let i = 0; i < n; i++) { const r = typeof R === 'function' ? R(i / (n - 1)) : R; L.push([C[i][0] + nr[i][0] * r, C[i][1] + nr[i][1] * r]); Rt.push([C[i][0] - nr[i][0] * r, C[i][1] - nr[i][1] * r]); }
    const cap = (c, nn, r) => { const out = []; const a0 = Math.atan2(nn[1], nn[0]); for (let k = 1; k < 8; k++) { const a = a0 - Math.PI * k / 8; out.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return out; };
    const rEnd = typeof R === 'function' ? R(1) : R, rStart = typeof R === 'function' ? R(0) : R;
    const pts = [...L, ...cap(C[n - 1], nr[n - 1], rEnd), ...Rt.reverse(), ...(capStart ? cap(C[0], [-nr[0][0], -nr[0][1]], rStart) : [])];
    return { pts, n };
  }
  NC.contour = { tubeOutline };

  // ---------------------------------------------------------------- 1. flatten every gradient
  const rgbHex = v => { const m = String(v).match(/\d+(\.\d+)?/g); if (!m) return null; return '#' + m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, '0')).join(''); };
  function midStop(g) {
    let stops = [...g.querySelectorAll('stop')];
    if (!stops.length) { const h = g.getAttribute('href') || g.getAttributeNS('http://www.w3.org/1999/xlink', 'href'); const r = h && document.getElementById(h.slice(1)); if (r) stops = [...r.querySelectorAll('stop')]; }
    if (!stops.length) return null;
    let best = stops[0], bd = 9;
    for (const s of stops) { const o = parseFloat(s.getAttribute('offset')) || 0, d = Math.abs((o > 1 ? o / 100 : o) - .55); if (d < bd) { bd = d; best = s; } }
    const cs = getComputedStyle(best); if (parseFloat(cs.stopOpacity) < .5) return null;
    return rgbHex(cs.stopColor);
  }
  function flatten(root) {
    for (const e of root.querySelectorAll('*')) {
      if (e.closest('defs,#fxTop,#dbg,.looksEye,pattern')) continue;
      const cs = getComputedStyle(e);
      for (const prop of ['fill', 'stroke']) {
        const m = /url\("?#([^")]+)"?\)/.exec(cs[prop]); if (!m) continue;
        const g = document.getElementById(m[1]); if (!g || !/Gradient$/.test(g.tagName)) continue;
        if (/^(ai|keyGlow|sk_)/.test(m[1])) continue;                     // arm outline fade into the body: not shading, keep
        const c = midStop(g); if (c) e.style.setProperty(prop, c);
      }
    }
  }
  flatten(svg);
  for (const s of ['L', 'R']) { const a = NC.A && NC.A[s]; if (a && a.fur) a.fur.style.stroke = '#2B282C'; }   // arm tube: one flat fur colour

  // ---------------------------------------------------------------- 2. patterns + textures
  const DEF = { pattern: 'none', patAuto: true, patColor: '#1c1a1e', patScale: 1, patAngle: 0, patOpacity: .55, texture: 'none', texAmt: .35, texScale: 1, texCream: false };
  let S = { ...DEF };

  const PATTERNS = {
    none: null,
    tabby: { t: 180, d: (c) => `<path d="M-20 30 Q45 5 90 32 T200 28 M-20 95 Q50 70 95 98 T200 92 M-20 155 Q40 132 92 158 T200 152" fill="none" stroke="${c}" stroke-width="20" stroke-linecap="round"/>` },
    stripes: { t: 90, d: (c) => `<rect x="0" y="0" width="90" height="30" fill="${c}"/>` },
    spots: { t: 220, d: (c) => `<path d="M40 50c18-16 44-6 42 14s-28 26-44 16-14-20 2-30z M150 30c14-8 32 2 28 18s-24 16-32 6-8-18 4-24z M120 140c20-12 46 0 42 22s-34 24-48 12-12-26 6-34z M30 170c12-8 28 0 26 12s-20 14-28 6-6-14 2-18z" fill="${c}"/>` },
    leopard: { t: 200, d: (c) => `<g fill="none" stroke="${c}" stroke-width="13" stroke-linecap="round"><path d="M30 40c10-18 40-18 44 2 M44 66c-14 4-24-6-18-18"/><path d="M130 30c14-12 38-6 38 12 M150 66c-16 2-24-10-16-20"/><path d="M80 130c12-16 40-12 40 8 M96 160c-16 4-26-8-18-20"/><path d="M170 150c10-10 26-4 24 10"/><path d="M20 140c8-10 24-6 22 8"/></g>` },
    dots: { t: 90, d: (c) => `<circle cx="22" cy="22" r="11" fill="${c}"/><circle cx="67" cy="67" r="11" fill="${c}"/>` },
    hearts: { t: 130, d: (c) => `<path d="M32 46c-12-14-30-2-20 14l20 18 20-18c10-16-8-28-20-14z M97 111c-12-14-30-2-20 14l20 18 20-18c10-16-8-28-20-14z" fill="${c}" transform="translate(0 -20)"/>` },
    stars: { t: 140, d: (c) => { const st = (x, y, r) => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; p += (i ? 'L' : 'M') + (x + Math.cos(a) * rr).toFixed(1) + ' ' + (y + Math.sin(a) * rr).toFixed(1); } return p + 'Z'; }; return `<path d="${st(35, 38, 20)}${st(105, 105, 16)}" fill="${c}" stroke="${c}" stroke-width="4" stroke-linejoin="round"/>`; } },
    checker: { t: 110, d: (c) => `<rect width="55" height="55" fill="${c}"/><rect x="55" y="55" width="55" height="55" fill="${c}"/>` },
    zigzag: { t: 100, d: (c) => `<path d="M-10 30l30-24 30 24 30-24 30 24 M-10 80l30-24 30 24 30-24 30 24" fill="none" stroke="${c}" stroke-width="12" stroke-linejoin="round"/>` },
    patches: { t: 520, d: (c) => `<path d="M60 80c50-60 170-40 180 30s-60 120-140 100S10 140 60 80z M330 260c60-40 160-10 150 70s-110 100-170 70-40-100 20-140z M90 380c40-30 110-10 100 40s-70 60-110 40-26-56 10-80z" fill="${c}"/>` },
    sparkle: { t: 160, d: (c) => `<path d="M40 20q4 18 20 22q-16 4-20 22q-4-18-20-22q16-4 20-22z M120 90q3 13 14 16q-11 3-14 16q-3-13-14-16q11-3 14-16z M60 120q2 8 9 10q-7 2-9 10q-2-8-9-10q7-2 9-10z" fill="${c}"/>` },
  };
  const PATTERN_LIST = [['none', 'None'], ['tabby', 'Tabby'], ['stripes', 'Stripes'], ['spots', 'Spots'], ['leopard', 'Leopard'], ['patches', 'Patches'], ['dots', 'Polka dots'], ['hearts', 'Hearts'], ['stars', 'Stars'], ['sparkle', 'Sparkles'], ['checker', 'Checker'], ['zigzag', 'Zigzag']];
  const TEXTURE_LIST = [['none', 'None'], ['fur', 'Fur strands'], ['grain', 'Soft grain'], ['halftone', 'Halftone'], ['hatch', 'Hatching'], ['woven', 'Woven'], ['paper', 'Paper'], ['brush', 'Brush strokes']];

  // texture tiles: white / black marks with alpha on a transparent 256 px canvas, made once per kind
  const TILE = {}, TS = 256;
  function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function tile(kind) {
    if (TILE[kind]) return TILE[kind];
    const cv = document.createElement('canvas'); cv.width = cv.height = TS; const x = cv.getContext('2d'), r = rnd(7 + kind.length * 31);
    const ink = (a, light) => light ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    const wrap = (f) => { for (const dx of [-TS, 0, TS]) for (const dy of [-TS, 0, TS]) { x.save(); x.translate(dx, dy); f(); x.restore(); } };
    if (kind === 'fur') { x.lineCap = 'round'; for (let i = 0; i < 420; i++) { const px = r() * TS, py = r() * TS, a = -1.2 + r() * .5, l = 8 + r() * 12, lt = r() < .5; x.strokeStyle = ink(.35 + r() * .3, lt); x.lineWidth = 1.4 + r() * 1.2; wrap(() => { x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * .5 + 2, py + Math.sin(a) * l * .5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); }); } }
    else if (kind === 'grain') { const im = x.createImageData(TS, TS); for (let i = 0; i < TS * TS; i++) { const v = r(), lt = v > .5; im.data.set([lt ? 255 : 0, lt ? 255 : 0, lt ? 255 : 0, Math.abs(v - .5) * 200], i * 4); } x.putImageData(im, 0, 0); }
    else if (kind === 'halftone') { for (let gy = 0; gy < 16; gy++) for (let gx = 0; gx < 16; gx++) { const cx = gx * 16 + (gy % 2) * 8, cy = gy * 16; x.fillStyle = ink(.55, false); wrap(() => { x.beginPath(); x.arc(cx, cy, 2.2 + 1.6 * Math.sin(gx * .7) * Math.cos(gy * .5) + 1.6, 0, 7); x.fill(); }); } }
    else if (kind === 'hatch') { x.lineWidth = 2; for (let i = -TS; i < TS * 2; i += 12) { x.strokeStyle = ink(.4 + r() * .2, false); x.beginPath(); x.moveTo(i, 0); x.lineTo(i + TS, TS); x.stroke(); } }
    else if (kind === 'woven') { for (let gy = 0; gy < TS; gy += 16) for (let gx = 0; gx < TS; gx += 16) { const h = ((gx + gy) / 16) % 2; x.fillStyle = ink(.28, !h); x.fillRect(gx + (h ? 2 : 6), gy + (h ? 6 : 2), h ? 12 : 4, h ? 4 : 12); } }
    else if (kind === 'paper') { for (let i = 0; i < 90; i++) { const px = r() * TS, py = r() * TS, rr = 6 + r() * 26, lt = r() < .5; x.fillStyle = ink(.06 + r() * .08, lt); wrap(() => { x.beginPath(); x.ellipse(px, py, rr, rr * (.5 + r() * .5), r() * 3, 0, 7); x.fill(); }); } for (let i = 0; i < 900; i++) { x.fillStyle = ink(.25, r() < .5); x.fillRect(r() * TS, r() * TS, 1.3, 1.3); } }
    else if (kind === 'brush') { x.lineCap = 'round'; for (let i = 0; i < 60; i++) { const px = r() * TS, py = r() * TS, l = 30 + r() * 50, lt = r() < .5; x.strokeStyle = ink(.12 + r() * .14, lt); x.lineWidth = 5 + r() * 7; wrap(() => { x.beginPath(); x.moveTo(px, py); x.bezierCurveTo(px + l * .3, py - 6, px + l * .7, py + 6, px + l, py + r() * 8 - 4); x.stroke(); }); } }
    return (TILE[kind] = cv.toDataURL('image/png'));
  }

  // pattern colour: picked from the base so it always reads (darker on light coats, lighter on dark coats)
  const hexRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const lum = h => { const [r, g, b] = hexRgb(h); return (.299 * r + .587 * g + .114 * b) / 255; };
  const mix = (a, b, t) => { const A = hexRgb(a), B = hexRgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const autoMark = base => lum(base) < .3 ? mix(base, '#ffffff', .28) : mix(base, '#000000', .3);

  let cache = new Map(), n = 0;
  const holder = el('g', { id: 'skinDefs' }, defs);
  function paint(base, kind) {
    if (!base || base[0] !== '#') return base;
    const pat = kind === 'fur' ? PATTERNS[S.pattern] : null, tex = S.texture !== 'none' && (kind === 'fur' || (kind === 'cream' && S.texCream));
    if (!pat && !tex) return base;
    const key = base + kind; if (cache.has(key)) return cache.get(key);
    const id = 'sk_' + (n++), T = pat ? pat.t * (S.patScale || 1) : 220 * (S.texScale || 1);
    const p = document.createElementNS(NS, 'pattern');
    p.setAttribute('id', id); p.setAttribute('patternUnits', 'userSpaceOnUse'); p.setAttribute('width', T); p.setAttribute('height', T);
    if (S.patAngle) p.setAttribute('patternTransform', `rotate(${S.patAngle})`);
    let inner = `<rect width="${T}" height="${T}" fill="${base}"/>`;
    if (pat) inner += `<g opacity="${S.patOpacity}" transform="scale(${S.patScale || 1})">${pat.d(S.patAuto !== false ? autoMark(base) : S.patColor)}</g>`;
    if (tex) inner += `<image href="${tile(S.texture)}" width="${T}" height="${T}" preserveAspectRatio="none" opacity="${S.texAmt}"/>`;
    p.innerHTML = inner; holder.appendChild(p);
    const url = `url(#${id})`; cache.set(key, url); return url;
  }
  function set(o, quiet) {
    const k = JSON.stringify(o || {}); if (k === set.last) return; set.last = k;
    S = { ...DEF, ...(o || {}) };
    cache = new Map(); holder.innerHTML = '';
    if (!quiet && NC.looks && NC.looks.refresh) NC.looks.refresh();
  }
  NC.skin = { set, paint, get: () => ({ ...S }), PATTERN_LIST, TEXTURE_LIST, flatten };
})();
