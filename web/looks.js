/* Streamies new cat — looks: colour variants, eye styles (with detailed controls), eyelashes, head + body types.
   Colours: every fill / stroke / gradient stop of the cat is classified once (fur shade, cream, ear pink, pad, eye)
   and re-mapped to the chosen variant, keeping each shade's lightness relative to the original, so shading survives.
   Eyes: a custom renderer (sclera, iris gradient + texture, pupil shapes, highlights, lashes) inside each eye, under the
   rig's own blink / look / lid / closed-eye machinery, so every expression still works. */
(() => {
  const NC = window.NewCat; if (!NC) return;
  const { svg, el, defs, ST } = NC, $ = id => document.getElementById(id), INK = '#180E0D';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const load = (k, d) => { try { return { ...d, ...(JSON.parse(localStorage.getItem(k) || 'null') || {}) }; } catch (e) { return { ...d }; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  // ---------------------------------------------------------------- colour helpers
  const rgbOf = v => { const m = v.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : null; };
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function hsl([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s, l]; }
  function hex(h, s, l) { const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return '#' + [f(0), f(8), f(4)].map(x => Math.round(clamp(x) * 255).toString(16).padStart(2, '0')).join(''); }

  // ---------------------------------------------------------------- colour variants
  const VARIANTS = {
    tuxedo: { label: 'Tuxedo (original)', fur: '#2B282C', cream: '#FCECDC', pink: '#EF8978', pad: '#F9AAA8', eye: '#62CA38' },
    orange: { label: 'Orange tabby', fur: '#E0873A', cream: '#FFF4E6', pink: '#F28E7C', pad: '#F7A29A', eye: '#E8B33A', tail: { stripes: 4, stripeCol: '#b45f1c' } },
    grey: { label: 'Silver grey', fur: '#8A919C', cream: '#F4F4F2', pink: '#EFA1A0', pad: '#F5B5B5', eye: '#5DB8EE' },
    white: { label: 'Snow white', fur: '#F1EDE7', cream: '#FFFFFF', pink: '#F7A8AE', pad: '#FFC2C6', eye: '#69C6FF' },
    siamese: { label: 'Cream point', fur: '#E6D5BE', cream: '#FFF8EE', pink: '#E8A598', pad: '#F2B5A8', eye: '#4FA9F0' },
    brown: { label: 'Chocolate', fur: '#7A4E33', cream: '#F6E3CC', pink: '#E99A86', pad: '#F3B19E', eye: '#9CCC3A' },
    panther: { label: 'Black panther', fur: '#18171C', cream: '#2C2A33', pink: '#7A4A52', pad: '#4A3A44', eye: '#F2C94C' },
    pink: { label: 'Bubblegum', fur: '#F4A6C8', cream: '#FFEAF4', pink: '#FF7FAF', pad: '#FFC0DA', eye: '#9B6CFF' },
    mint: { label: 'Mint', fur: '#8FD3C1', cream: '#F0FFF9', pink: '#F49AA6', pad: '#FFC2C8', eye: '#FF8A65' },
  };
  const LD = { variant: 'tuxedo', fur: '#2B282C', cream: '#FCECDC', pink: '#EF8978', pad: '#F9AAA8', eye: '#62CA38',
    eyeStyle: 'design', eyeSize: 1, eyeSpace: 0, eyeY: 0, eyeTilt: 0, irisSize: 1, irisDark: .55, irisGrad: .6, irisTex: 0, outline: 1,
    pupil: 'round', pupilSize: .72, pupilW: 1, pupilColor: '#180E0D', sclera: false, scleraColor: '#ffffff', hl: 2, hlSize: 1, hlX: -.35, hlY: .4, hlFixed: true,
    lash: 'none', lashLen: 1, lashW: 1, lashColor: '#180E0D',
    headType: 'round', headScale: .9, bodyType: 'normal', bodyW: 1, bodyH: 1, armStraight: .25, breathMode: 'auto', breathDepth: 1 };
  let L = load('streamies.looks.v1', LD);
  const SKIP = '#fxTop,#dbg,#charSil,#keyboard,#pad,#mouseG,.toonImg,.toonV,#aoPaws,#tail,.looksEye,#headProps,#mouthAlt';
  let SCAN = null;
  function classify(rgb, isStop, prop) {
    const [h, s, l] = hsl(rgb);
    if (prop === 'stroke' && l < .14) return null;                 // outlines stay ink
    if (!isStop && l < .08) return null;                            // pupils, paw outlines
    if (h >= 70 && h <= 150 && s > .35) return { k: 'eye', l };
    if ((h < 25 || h > 330) && s > .3 && l > .4) return { k: l > .78 ? 'padL' : s < .6 ? 'padD' : 'pink', l };
    if (l > .8 && (h < 60 || h > 300 || s < .1)) return { k: 'cream', l };
    if (s < .25 && l < .42) return { k: 'fur', l };
    return null;
  }
  function scan() {
    SCAN = [];
    for (const e of svg.querySelectorAll('*')) {
      if (e.tagName === 'stop') { const gid = e.parentNode.id || ''; if (/^(ao|keyGlow|ai|lid|iris|sp|t[ch])/.test(gid)) continue; rec(e, 'stop-color', getComputedStyle(e).stopColor, true); continue; }
      if (e.closest(SKIP)) continue;
      const cs = getComputedStyle(e); rec(e, 'fill', cs.fill); rec(e, 'stroke', cs.stroke);
    }
    function rec(e, prop, v, isStop) { if (!v || !/^rgb/.test(v)) return; const rgb = rgbOf(v), c = classify(rgb, isStop, prop); if (c) SCAN.push({ e, prop, isStop: !!isStop, ...c, inline: e.style.getPropertyValue(prop), hex: hex(...hsl(rgb)) }); }
  }
  function applyColours() {
    if (!SCAN) scan();
    const orig = L.variant === 'tuxedo' && L.fur === LD.fur && L.cream === LD.cream && L.pink === LD.pink && L.pad === LD.pad && L.eye === LD.eye;
    const H = k => hsl(hexRgb(L[k]));
    const T = { fur: H('fur'), cream: H('cream'), pink: H('pink'), pad: H('pad'), eye: H('eye') };
    for (const it of SCAN) {
      let c;
      if (orig) c = it.hex;
      else if (it.k === 'fur') { const [h, s, lt] = T.fur; const nl = lt < .25 ? clamp(it.l * (lt / .165)) : clamp(lt * (.62 + .5 * (it.l / .27))); c = hex(h, s, nl); }
      else if (it.k === 'cream') { const [h, s, l] = T.cream; c = hex(h, s, clamp(l + (it.l - .93))); }
      else if (it.k === 'eye') { const [h, s, l] = T.eye; c = hex(h, s, clamp(l + (it.l - .5))); }
      else if (it.k === 'pink') { const [h, s, l] = T.pink; c = hex(h, s, clamp(l + (it.l - .7))); }
      else { const [h, s, l] = T.pad; c = hex(h, s, clamp(l + (it.l - .82))); }
      const pc = !it.isStop && NC.skin && (it.k === 'fur' || it.k === 'cream') ? NC.skin.paint(c, it.k) : c;
      if (orig && pc === c) { if (it.inline) it.e.style.setProperty(it.prop, it.inline); else it.e.style.removeProperty(it.prop); continue; }
      it.e.style.setProperty(it.prop, pc);
    }
    if (NC.tail) { const v = VARIANTS[L.variant] || {}; NC.tail.set({ base: L.fur, tip: L.cream, ...(v.tail || { stripes: 0 }) }); }
    buildEyes();
  }

  // ---------------------------------------------------------------- eyes
  const STYLES = {
    design: { label: 'Original art' },
    cute: { label: 'Cute', irisSize: 1, irisGrad: .5, irisTex: 0, pupil: 'round', pupilSize: .74, pupilW: 1, sclera: false, hl: 3, hlSize: 1.25, hlX: -.35, hlY: .42, outline: 1 },
    anime: { label: 'Anime', irisSize: 1, irisGrad: .95, irisDark: .75, irisTex: .2, pupil: 'oval', pupilSize: .62, pupilW: .62, sclera: false, hl: 3, hlSize: 1.1, hlX: -.4, hlY: .5, outline: 1.3, lash: 'anime' },
    realistic: { label: 'Realistic', irisSize: .66, irisGrad: .7, irisDark: .6, irisTex: 1, pupil: 'slit', pupilSize: .8, pupilW: .3, sclera: true, hl: 1, hlSize: .6, hlX: -.3, hlY: .45, outline: .9 },
    sparkle: { label: 'Sparkle', irisSize: 1, irisGrad: .7, irisTex: 0, pupil: 'star', pupilSize: .7, pupilW: 1, sclera: false, hl: 2, hlSize: .9, hlX: -.4, hlY: .45, outline: 1 },
    love: { label: 'Love struck', irisSize: 1, irisGrad: .5, irisTex: 0, pupil: 'heart', pupilSize: .72, pupilW: 1, pupilColor: '#d9305a', sclera: false, hl: 2, hlSize: .9, outline: 1 },
    button: { label: 'Button', irisSize: 0, pupil: 'round', pupilSize: .78, pupilW: 1, sclera: false, hl: 1, hlSize: .8, hlX: -.3, hlY: .4, outline: 1 },
    sleepy: { label: 'Sleepy', irisSize: 1, irisGrad: .4, pupil: 'round', pupilSize: .55, pupilW: 1, sclera: false, hl: 1, hlSize: .7, outline: 1, lash: 'bottom' },
    cat: { label: 'Cat slit', irisSize: 1, irisGrad: .8, irisDark: .7, irisTex: .5, pupil: 'slit', pupilSize: .86, pupilW: .26, sclera: false, hl: 2, hlSize: .8, hlX: -.35, hlY: .45, outline: 1.1 },
  };
  const PUPILS = { round: 'Round', oval: 'Tall oval', slit: 'Cat slit', star: 'Star', heart: 'Heart', diamond: 'Diamond', button: 'Button ring' };
  const LASHES = { none: 'None', classic: 'Classic (3)', flirty: 'Flirty top', long: 'Long curl', anime: 'Anime spikes', bottom: 'Bottom lashes', both: 'Top + bottom' };
  const EYES = {};
  for (const sd of ['L', 'R']) {
    const e = NC.FRONT.eyes[sd], g = e.g, W = el('g', { class: 'eyeWrap' }); [...g.childNodes].forEach(c => W.appendChild(c)); g.appendChild(W);
    const ring = $('eye' + sd + '_ring'), lid = [...W.children].find(c => c.getAttribute && c.getAttribute('clip-path'));
    const iris = el('g', { class: 'looksEye' }); W.insertBefore(iris, e.look);
    const pup = el('g', { class: 'looksEye' }, e.look);
    const hlF = el('g', { class: 'looksEye' }); W.insertBefore(hlF, lid);
    const lash = el('g', { class: 'looksEye' }, W);
    EYES[sd] = { e, W, ring, iris, pup, hlF, lash, base: { cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry }, orig: [ring, $('pup' + sd), $('hl' + sd)] };
  }
  function pupilPath(shape, cx, cy, w, h) {
    if (shape === 'slit') return `M${cx} ${cy - h}Q${cx + w * 1.6} ${cy} ${cx} ${cy + h}Q${cx - w * 1.6} ${cy} ${cx} ${cy - h}Z`;
    if (shape === 'diamond') return `M${cx} ${cy - h}L${cx + w} ${cy}L${cx} ${cy + h}L${cx - w} ${cy}Z`;
    if (shape === 'star') { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .45 : 1; d += (i ? 'L' : 'M') + (cx + Math.cos(a) * w * r).toFixed(1) + ' ' + (cy + Math.sin(a) * h * r).toFixed(1); } return d + 'Z'; }
    if (shape === 'heart') return `M${cx} ${cy + h * .85}C${cx - w * 1.5} ${cy - h * .1} ${cx - w * .8} ${cy - h * 1.1} ${cx} ${cy - h * .45}C${cx + w * .8} ${cy - h * 1.1} ${cx + w * 1.5} ${cy - h * .1} ${cx} ${cy + h * .85}Z`;
    return `M${cx - w} ${cy}a${w} ${h} 0 1 0 ${2 * w} 0a${w} ${h} 0 1 0 ${-2 * w} 0Z`;
  }
  function buildEyes() {
    const custom = L.eyeStyle !== 'design';
    if (NC.toon && NC.toon.hide) NC.toon.hide(['eyeL', 'eyeR'], custom);
    for (const sd of ['L', 'R']) {
      const E = EYES[sd], b = E.base, s = sd === 'L' ? -1 : 1, { cx, cy, rx, ry } = b;
      // placement: spacing, height, size, tilt (the rig blinks / closes eyes around the moved eye)
      E.W.setAttribute('transform', `translate(${s * L.eyeSpace / 2} ${L.eyeY}) translate(${cx} ${cy}) rotate(${s * L.eyeTilt}) scale(${L.eyeSize}) translate(${-cx} ${-cy})`);
      E.e.geo = { cx: cx + s * L.eyeSpace / 2, cy: cy + L.eyeY, rx: rx * L.eyeSize, ry: ry * L.eyeSize };
      E.orig.forEach(o => o.style.display = custom ? 'none' : '');
      E.iris.innerHTML = ''; E.pup.innerHTML = ''; E.hlF.innerHTML = ''; E.lash.innerHTML = '';
      if (custom) {
        const ow = 7.75 * L.outline, ir = L.irisSize, irx = rx * ir, iry = ry * ir;
        if (L.sclera) el('ellipse', { cx, cy, rx, ry, fill: L.scleraColor, stroke: INK, 'stroke-width': ow }, E.iris);
        if (ir > .02) {
          const gid = 'iris' + sd, old = $(gid); if (old) old.remove();
          const [h, sa, l] = hsl(hexRgb(L.eye)), dark = hex(h, Math.min(1, sa * 1.05), l * (1 - L.irisDark * .7)), light = hex(h, sa, Math.min(.9, l + .12));
          const rg = el('radialGradient', { id: gid, cx: .42, cy: .3, r: .8 }, defs);
          el('stop', { offset: 0, 'stop-color': light }, rg); el('stop', { offset: .45 + .3 * (1 - L.irisGrad), 'stop-color': L.eye }, rg); el('stop', { offset: 1, 'stop-color': L.irisGrad > .05 ? dark : L.eye }, rg);
          el('ellipse', { cx, cy, rx: irx, ry: iry, fill: `url(#${gid})`, stroke: INK, 'stroke-width': L.sclera ? ow * .7 : ow }, E.iris);
          if (L.irisTex > .01) for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2, r0 = .45, r1 = .93 - (i % 3) * .06;
            el('path', { d: `M${cx + Math.cos(a) * irx * r0} ${cy + Math.sin(a) * iry * r0}L${cx + Math.cos(a) * irx * r1} ${cy + Math.sin(a) * iry * r1}`, stroke: dark, 'stroke-width': 2.5, opacity: .45 * L.irisTex, 'stroke-linecap': 'round' }, E.iris); }
          el('ellipse', { cx, cy, rx: irx * .9, ry: iry * .9, fill: 'none', stroke: dark, 'stroke-width': irx * .07, opacity: .35 * L.irisGrad }, E.iris);   // limbal ring
        }
        // pupil (moves with the look)
        const pw = (ir > .02 ? irx : rx) * L.pupilSize * L.pupilW, ph = (ir > .02 ? iry : ry) * L.pupilSize;
        if (L.pupil === 'button') { el('ellipse', { cx, cy, rx: pw, ry: ph, fill: L.pupilColor, stroke: INK, 'stroke-width': ow }, E.pup); el('ellipse', { cx, cy, rx: pw * .62, ry: ph * .62, fill: 'none', stroke: '#fff', 'stroke-width': 4, opacity: .35 }, E.pup); }
        else el('path', { d: pupilPath(L.pupil, cx, cy, L.pupil === 'round' ? pw : pw * (L.pupil === 'oval' ? 1 : 1), ph), fill: L.pupilColor }, E.pup);
        // highlights (fixed to the light, or riding the pupil)
        const hg = L.hlFixed ? E.hlF : E.pup, hs = L.hlSize, hx = cx + L.hlX * rx * .9, hy = cy - L.hlY * ry * .9;
        if (L.hl >= 1) el('ellipse', { cx: hx, cy: hy, rx: rx * .2 * hs, ry: ry * .2 * hs, fill: '#fff' }, hg);
        if (L.hl >= 2) el('circle', { cx: cx - L.hlX * rx * .75, cy: cy + L.hlY * ry * .65, r: rx * .085 * hs, fill: '#fff', opacity: .9 }, hg);
        if (L.hl >= 3) el('ellipse', { cx: hx + rx * .3, cy: hy + ry * .05, rx: rx * .07 * hs, ry: ry * .14 * hs, fill: '#fff', opacity: .85, transform: `rotate(-25 ${hx + rx * .3} ${hy})` }, hg);
      }
      // lashes (outer side = away from the nose)
      if (L.lash !== 'none') {
        const len = 34 * L.lashLen, w = 7 * L.lashW, col = L.lashColor, ox = s;
        const at = a => [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
        const lashAt = (a, k = 1, curl = 1) => { const [x, y] = at(a), nx = Math.cos(a), ny = Math.sin(a), l = len * k;
          el('path', { d: `M${x} ${y}q${(nx * l * .5 + ox * l * .35 * curl).toFixed(1)} ${(ny * l * .5).toFixed(1)} ${(nx * l + ox * l * .5 * curl).toFixed(1)} ${(ny * l - l * .25 * curl).toFixed(1)}`, fill: 'none', stroke: col, 'stroke-width': w, 'stroke-linecap': 'round' }, E.lash); };
        const ang = deg => (ox > 0 ? deg : 180 - deg) * Math.PI / 180;   // measured from the outer side
        const lid = () => el('path', { d: `M${at(ang(200))[0]} ${at(ang(200))[1]}A${rx} ${ry} 0 0 ${ox > 0 ? 1 : 0} ${at(ang(345))[0]} ${at(ang(345))[1]}`, fill: 'none', stroke: col, 'stroke-width': w * 1.6, 'stroke-linecap': 'round' }, E.lash);
        if (L.lash === 'classic') [-40, -25, -10].forEach((d, i) => lashAt(ang(d), .8 + i * .12));
        if (L.lash === 'flirty' || L.lash === 'both') { lid(); [-75, -55, -35, -15].forEach((d, i) => lashAt(ang(d), .7 + i * .12)); }
        if (L.lash === 'long') [-45, -28, -10].forEach((d, i) => lashAt(ang(d), 1.3 + i * .15, 1.6));
        if (L.lash === 'anime') { lid(); [-30, -12].forEach((d, i) => { const [x, y] = at(ang(d)); const l = len * (1.1 + i * .3); el('path', { d: `M${x - 8} ${y + 4}L${x + ox * l * .9} ${y - l * .55}L${x + 8} ${y - 2}Z`, fill: col, stroke: col, 'stroke-width': 3, 'stroke-linejoin': 'round' }, E.lash); }); }
        if (L.lash === 'bottom' || L.lash === 'both') [30, 15].forEach((d, i) => { const [x, y] = at(ang(d)); el('path', { d: `M${x} ${y}l${ox * len * .45} ${len * (.35 + i * .1)}`, stroke: col, 'stroke-width': w * .8, 'stroke-linecap': 'round' }, E.lash); });
      }
    }
    ST.eyeGeoV = (ST.eyeGeoV || 0) + 1;
  }

  // ---------------------------------------------------------------- head + body types
  const HEADS = { round: { label: 'Round (original)', s: [1, 1] }, wide: { label: 'Wide', s: [1.1, .93] }, tall: { label: 'Tall oval', s: [.93, 1.07] }, chubby: { label: 'Chubby cheeks', s: [1.14, 1.01] }, kitten: { label: 'Kitten (big head)', s: [1.02, 1.02], scale: 1.12 }, small: { label: 'Small head', s: [1, 1], scale: .9 }, bean: { label: 'Bean', s: [1.06, .88] } };
  const BODIES = { normal: { label: 'Normal', s: [1, 1] }, slim: { label: 'Slim', s: [.86, 1.02] }, chubby: { label: 'Chubby', s: [1.16, .98] }, tall: { label: 'Tall', s: [.96, 1.08] }, short: { label: 'Short + round', s: [1.06, .9] }, kitten: { label: 'Kitten', s: [.9, .88] } };
  const HE = $('head'), HR = [+HE.getAttribute('rx'), +HE.getAttribute('ry')];
  let lastHead = '';
  function applyShape() {
    const hd = HEADS[L.headType] || HEADS.round, [sx, sy] = hd.s, rx = HR[0] * sx, ry = HR[1] * sy;
    const key = rx + ',' + ry;
    if (key !== lastHead) {
      lastHead = key; HE.setAttribute('rx', rx); HE.setAttribute('ry', ry);
      if (NC.sil && NC.sil.headEl) { NC.sil.headEl.setAttribute('rx', rx); NC.sil.headEl.setAttribute('ry', ry); }
      const dx = (rx - HR[0]) * .85, dy = -(ry - HR[1]) * .9; ST.earOff = { L: [-dx, dy], R: [dx, dy] };
      if (NC.toon && NC.toon.reraster) NC.toon.reraster(['head']);
    }
    ST.headScale = L.headScale * (hd.scale || 1);
    const bd = BODIES[L.bodyType] || BODIES.normal; ST.bodyShape = [bd.s[0] * L.bodyW, bd.s[1] * L.bodyH];
    ST.armStraight = L.armStraight; ST.breathMode = L.breathMode; ST.breathDepth = L.breathDepth;
  }

  // ---------------------------------------------------------------- panels
  function panel(id, schema, onChange) {
    const UI = $(id); if (!UI) return () => {};
    const row = (label, html) => `<div class="row"><label>${label}</label>${html}</div>`;
    UI.innerHTML = schema.map(f => f.p ? `<p><b>${f.p}</b></p>` : f.t === 'range' ? row(f.l, `<input type="range" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}"><output data-o="${f.k}"></output>`)
      : f.t === 'color' ? row(f.l, `<input type="color" data-k="${f.k}">`) : f.t === 'check' ? row(f.l, `<input type="checkbox" data-k="${f.k}">`)
      : row(f.l, `<select data-k="${f.k}">${f.o.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`)).join('');
    const sync = () => UI.querySelectorAll('[data-k]').forEach(i => { const k = i.dataset.k; if (i.type === 'checkbox') i.checked = !!L[k]; else i.value = L[k]; const o = UI.querySelector(`[data-o="${k}"]`); if (o) o.textContent = (+L[k]).toFixed(i.step >= 1 ? 0 : 2); });
    UI.addEventListener('input', e => { const i = e.target, k = i.dataset.k; if (!k) return; L[k] = i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value; onChange(k); store('streamies.looks.v1', L); syncAll(); });
    sync(); return sync;
  }
  const syncs = [];
  const syncAll = () => syncs.forEach(f => f());
  syncs.push(panel('colourUI', [
    { k: 'variant', l: 'Variant', o: Object.entries(VARIANTS).map(([k, v]) => [k, v.label]).concat([['custom', 'Custom']]) },
    { k: 'fur', l: 'Fur', t: 'color' }, { k: 'cream', l: 'Muzzle + belly', t: 'color' }, { k: 'pink', l: 'Ears + nose', t: 'color' }, { k: 'pad', l: 'Paw pads', t: 'color' }, { k: 'eye', l: 'Eyes', t: 'color' },
  ], k => { if (k === 'variant' && VARIANTS[L.variant]) { const v = VARIANTS[L.variant]; Object.assign(L, { fur: v.fur, cream: v.cream, pink: v.pink, pad: v.pad, eye: v.eye }); } else if (k !== 'variant') L.variant = 'custom'; applyColours(); }));
  syncs.push(panel('eyesUI', [
    { k: 'eyeStyle', l: 'Eye style', o: Object.entries(STYLES).map(([k, v]) => [k, v.label]) },
    { p: 'Placement' }, { k: 'eyeSize', l: 'Size', t: 'range', min: .6, max: 1.4, step: .01 }, { k: 'eyeSpace', l: 'Spacing', t: 'range', min: -120, max: 120, step: 1 }, { k: 'eyeY', l: 'Height', t: 'range', min: -80, max: 80, step: 1 }, { k: 'eyeTilt', l: 'Tilt', t: 'range', min: -25, max: 25, step: .5 },
    { p: 'Iris' }, { k: 'irisSize', l: 'Iris size', t: 'range', min: 0, max: 1, step: .01 }, { k: 'irisGrad', l: 'Gradient', t: 'range', min: 0, max: 1, step: .05 }, { k: 'irisDark', l: 'Edge darkness', t: 'range', min: 0, max: 1, step: .05 }, { k: 'irisTex', l: 'Iris texture', t: 'range', min: 0, max: 1, step: .05 }, { k: 'outline', l: 'Outline', t: 'range', min: 0, max: 2.5, step: .05 },
    { k: 'sclera', l: 'White around iris', t: 'check' }, { k: 'scleraColor', l: 'White colour', t: 'color' },
    { p: 'Pupil' }, { k: 'pupil', l: 'Shape', o: Object.entries(PUPILS) }, { k: 'pupilSize', l: 'Size', t: 'range', min: .1, max: 1, step: .01 }, { k: 'pupilW', l: 'Width', t: 'range', min: .15, max: 1.5, step: .01 }, { k: 'pupilColor', l: 'Colour', t: 'color' },
    { p: 'Highlights' }, { k: 'hl', l: 'Count', t: 'range', min: 0, max: 3, step: 1 }, { k: 'hlSize', l: 'Size', t: 'range', min: .2, max: 2, step: .05 }, { k: 'hlX', l: 'Left / right', t: 'range', min: -.8, max: .8, step: .01 }, { k: 'hlY', l: 'Up / down', t: 'range', min: -.8, max: .8, step: .01 }, { k: 'hlFixed', l: 'Stay put when eyes look', t: 'check' },
    { p: 'Eyelashes' }, { k: 'lash', l: 'Lashes', o: Object.entries(LASHES) }, { k: 'lashLen', l: 'Length', t: 'range', min: .3, max: 2, step: .05 }, { k: 'lashW', l: 'Thickness', t: 'range', min: .3, max: 2.5, step: .05 }, { k: 'lashColor', l: 'Colour', t: 'color' },
  ], k => { if (k === 'eyeStyle' && STYLES[L.eyeStyle]) { const { label, ...v } = STYLES[L.eyeStyle]; Object.assign(L, { lash: 'none', pupilColor: '#180E0D', ...v }); } buildEyes(); }));
  syncs.push(panel('shapeUI', [
    { k: 'headType', l: 'Head type', o: Object.entries(HEADS).map(([k, v]) => [k, v.label]) }, { k: 'headScale', l: 'Head size', t: 'range', min: .8, max: 1.25, step: .01 },
    { k: 'bodyType', l: 'Body type', o: Object.entries(BODIES).map(([k, v]) => [k, v.label]) }, { k: 'bodyW', l: 'Body width', t: 'range', min: .8, max: 1.25, step: .01 }, { k: 'bodyH', l: 'Body height', t: 'range', min: .8, max: 1.2, step: .01 },
    { k: 'armStraight', l: 'Straighter arms', t: 'range', min: 0, max: .6, step: .01 },
    { p: 'Breathing' }, { k: 'breathMode', l: 'Breath', o: [['auto', 'Heavy after fast typing'], ['normal', 'Always calm'], ['heavy', 'Always heavy']] }, { k: 'breathDepth', l: 'Depth', t: 'range', min: 0, max: 2.5, step: .05 },
  ], () => applyShape()));
  applyShape(); applyColours();
  NC.looks = { refresh: () => applyColours(), get settings() { return L; }, set(o) { Object.assign(L, o); if (o.variant && VARIANTS[o.variant]) { const v = VARIANTS[o.variant]; Object.assign(L, { fur: v.fur, cream: v.cream, pink: v.pink, pad: v.pad, eye: v.eye }); } if (o.eyeStyle && STYLES[o.eyeStyle]) { const { label, ...v } = STYLES[o.eyeStyle]; Object.assign(L, { lash: 'none', pupilColor: '#180E0D', ...v }, o); } applyShape(); applyColours(); syncAll(); }, VARIANTS, STYLES, HEADS, BODIES };
})();
