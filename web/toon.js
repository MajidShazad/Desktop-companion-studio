/* Streamies Studio — 2.5D toon renderer for the new cat (v2: baked GPU lighting).
   Rigid parts (head, muzzle, body, eyes, every paw pose, keyboard, mouse, pad, the drawn head views) get a lighting overlay
   baked once by WebGL2 shaders from the part's own silhouette: height map (blurred alpha) → normals → cel bands,
   toon gloss, two rim lights inset from the outline, outline darkening, fine procedural texture and soft occlusion.
   The overlay is an <image> inside the part, so it moves, rotates and squashes with the rig for free — no per-frame filters.
   Deforming parts (skinned ears, IK arm tubes) get cheap vector cel shadow / rim crescents built from masks that follow them.
   Contact shadows are gradient shapes updated from the pose. Without WebGL2: vector crescents + contact shadows only. */
(() => {
  const NC = window.NewCat; if (!NC) return;
  const { svg, el, defs } = NC, $ = id => document.getElementById(id), K = 1.677, NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------- settings
  const PRESETS = {
    performance: { style: 'enhanced', bands: 2, main: .9, rim: .75, rimColor: '#6fdcff', rimDir: 305, rimWidth: 9, shadow: .5, threshold: .42, ambient: .5, gloss: .5, spec: 0, fur: 0, detail: 0, outline: .25, ao: .6, lightAz: 225, lightEl: 48, vector: true, fps: 30 },
    balanced: { style: 'advanced', bands: 3, main: 1, rim: .85, rimColor: '#6fdcff', rimDir: 305, rimWidth: 10, shadow: .55, threshold: .45, ambient: .5, gloss: .55, spec: .7, fur: .25, detail: .3, outline: .3, ao: .75, lightAz: 225, lightEl: 48, vector: true, fps: 60 },
    ultra: { style: 'advanced', bands: 4, main: 1.1, rim: 1, rimColor: '#5fd6ff', rimDir: 305, rimWidth: 12, shadow: .62, threshold: .47, ambient: .46, gloss: .7, spec: 1, fur: .4, detail: .45, outline: .4, ao: .9, lightAz: 220, lightEl: 46, vector: true, fps: 60 },
  };
  const STORE = 'streamies.toon.v3';
  const TEX0 = { texType: 0, texScale: 1, texAngle: 0, texContrast: 1, texSkin: .1, texEye: 0 };
  let S = { preset: 'balanced', ...TEX0, ...PRESETS.balanced };
  try { const s = JSON.parse(localStorage.getItem(STORE) || 'null'); if (s) S = { ...S, ...s }; } catch (e) {}
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {} };

  // per material: blur = curvature radius (world units), surf = bump strength, mid/hi = light added in lit / highlight bands,
  // tint = colour of that light, spec = gloss strength, expo = gloss tightness, rim = rim strength, tex = texture (0 fur, 1 skin, 2 detail, -1 none)
  const MAT = {
    fur:   { blur: 60, surf: 2.6, mid: .05, hi: .16, tint: [.82, .9, 1.15], spec: .9, expo: 26, specCol: [.85, .93, 1], rim: 1, tex: 0, deep: 1 },
    body:  { blur: 55, surf: 2.4, mid: .045, hi: .14, tint: [.84, .92, 1.12], spec: .7, expo: 24, specCol: [.85, .93, 1], rim: 1, tex: 0, deep: 1 },
    cream: { blur: 20, surf: 2, mid: .02, hi: .05, tint: [1.04, 1, .9], spec: .35, expo: 34, specCol: [1, .97, .9], rim: .45, tex: 1, deep: .5 },
    eye:   { blur: 16, surf: 2.4, mid: .02, hi: .05, tint: [1, 1, 1], spec: 1.6, expo: 90, specCol: [1, 1, 1], rim: 0, tex: 3, deep: .6 },
    paw:   { blur: 9, surf: 2, mid: .02, hi: .05, tint: [1.04, 1, .9], spec: .4, expo: 30, specCol: [1, .97, .9], rim: .32, tex: 1, deep: .6 },
    desk:  { blur: 12, surf: 2, mid: .05, hi: .12, tint: [.88, .95, 1.1], spec: .9, expo: 44, specCol: [.92, .97, 1], rim: .45, tex: 2, deep: .6 },
    pad:   { blur: 36, surf: 1.6, mid: .02, hi: .05, tint: [1.05, 1, .92], spec: .25, expo: 14, specCol: [1, .96, .9], rim: .3, tex: 2, deep: .4 },
  };

  // ---------------------------------------------------------------- WebGL2 baker
  const GL = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 4;
    const gl = cv.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
    if (!gl) return null;
    const half = !!gl.getExtension('EXT_color_buffer_float');
    const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
    const BLUR = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 dir; uniform float sigma; uniform int useA;
void main(){ float s = 0., w = 0.; for (int i = -16; i <= 16; i++) { float x = float(i) / 16. * sigma * 2.6; float g = exp(-x * x / (2. * sigma * sigma));
  vec4 t = texture(src, uv + dir * x); s += (useA == 1 ? t.a : t.r) * g; w += g; } o = vec4(s / w, 0., 0., 1.); }`;
    const SHADE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D A, H; uniform vec2 px; uniform float sig;
uniform vec3 L; uniform vec2 R1, R2;
uniform float surf, thr, shMul, deepMul, mid, hi, specK, specExp, rimK1, rimK2, rimW, ow, texAmt, aoK, olK, main_, deep;
uniform vec3 tint, rimCol, specCol; uniform int texKind, texType; uniform vec2 worldPx; uniform float texScale, texAngle, texContrast;
float hsh(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 x){ vec2 i = floor(x), f = fract(x); vec2 u = f*f*(3.-2.*f); return mix(mix(hsh(i), hsh(i+vec2(1,0)), u.x), mix(hsh(i+vec2(0,1)), hsh(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 x){ float a = .5, s = 0.; for (int k = 0; k < 4; k++) { s += a * vn(x); x *= 2.03; a *= .5; } return s; }
float al(vec2 p){ return texture(A, p).a; }
float inner(vec2 p){ float m = al(p); for (int k = 0; k < 12; k++) { float a = float(k) * .5236; m = min(m, al(p + vec2(cos(a), sin(a)) * ow * px)); } return m; }
void main(){
  float a = al(uv); if (a < .003) { o = vec4(0.); return; }
  float h = texture(H, uv).r;
  float hx = texture(H, uv + vec2(px.x, 0.)).r - texture(H, uv - vec2(px.x, 0.)).r, hy = texture(H, uv + vec2(0., px.y)).r - texture(H, uv - vec2(0., px.y)).r;
  vec3 n = normalize(vec3(-hx * surf * sig, -hy * surf * sig, 1.));
  float ndl = dot(n, L);
  float s1 = smoothstep(thr - .012, thr + .012, ndl);
  float mul = mix(shMul, 1., s1);
  mul = min(mul, mix(deepMul, 1., smoothstep(thr - .24, thr - .21, ndl)) * deep + (1. - deep));
  vec3 add = tint * (mid * s1 + hi * smoothstep(.86, .89, ndl)) * main_;
  vec3 hv = normalize(L + vec3(0., 0., 1.)); float sp = pow(max(dot(n, hv), 0.), specExp);
  float ii = inner(uv);
  add += specCol * specK * smoothstep(.45, .55, sp) * ii;
  float r1 = ii * (1. - inner(uv + R1 * rimW * px)), r2 = ii * (1. - inner(uv + R2 * rimW * px));
  add += vec3(1.) * rimK1 * smoothstep(.2, .8, r1) + rimCol * rimK2 * smoothstep(.2, .8, r2);
  if (texKind >= 0 && texAmt > 0.) {
    vec2 w0 = uv / px * worldPx; float ca = cos(texAngle), sa = sin(texAngle); vec2 w = vec2(ca * w0.x - sa * w0.y, sa * w0.x + ca * w0.y) / texScale; float t;
    int ty = texType == 0 ? (texKind == 0 ? 1 : texKind == 1 ? 2 : 5) : texType;          // 0 = auto per material
    if (ty == 1) t = fbm(vec2(w.x * .16, w.y * .022) + fbm(w * .015) * 2.5);              // fur strands
    else if (ty == 2) t = fbm(w * .07);                                                    // soft grain
    else if (ty == 3) t = .5 + .45 * sin(w.x * .55) * sin(w.y * .55) + (fbm(w * .1) - .5) * .3;   // woven
    else if (ty == 4) { vec2 c = fract(w * .09) - .5; t = 1. - smoothstep(.22, .3, length(c)); }   // halftone dots
    else if (ty == 5) t = mix(fbm(vec2(w.x * .3, w.y * .015)), fbm(w * .09), .4);          // brushed
    else if (ty == 6) t = .5 + .5 * sin((w.x + w.y) * .35);                                // hatching lines
    else t = .5 + (fbm(w * .02) - .5) * 1.6;                                               // painterly blotches
    t = .5 + (t - .5) * texContrast;
    mul *= 1. + (t - .5) * texAmt * .3; add += tint * (t - .5) * texAmt * .05;
  }
  mul *= 1. - aoK * (1. - smoothstep(.15, .55, h)) * clamp(.35 + n.y, 0., 1.) * .45;
  mul *= 1. - olK * (1. - ii) * .5;
  add = max(add, 0.);
  float l = max(add.r, max(add.g, add.b));
  float oa = clamp(1. - mul + l * mul, 0., 1.);
  vec3 c = oa > .002 ? clamp(add / oa, 0., 1.) : vec3(0.);
  o = vec4(c, oa * a);
}`;
    const sh = (t, src) => { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = fs => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
    let pBlur, pShade;
    try { pBlur = prog(BLUR); pShade = prog(SHADE); } catch (e) { console.warn('toon: shader build failed', e); return null; }
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const tex = (w, h, src) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); else if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); return t; };
    const fbo = t => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
    let lost = false;
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });
    cv.addEventListener('webglcontextrestored', () => { lost = false; try { pBlur = prog(BLUR); pShade = prog(SHADE); } catch (e) {} NC.toon && NC.toon.bakeAll(); });
    async function bake(part) {
      if (lost) return null;
      const w = part.alpha.width, h = part.alpha.height; cv.width = w; cv.height = h; gl.viewport(0, 0, w, h);
      gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const tA = tex(w, h, part.alpha), t1 = tex(w, h), t2 = tex(w, h), f1 = fbo(t1), f2 = fbo(t2);
      const sig = Math.max(1.5, part.m.blur * part.res);
      gl.useProgram(pBlur); const U = n => gl.getUniformLocation(pBlur, n);
      gl.uniform1f(U('sigma'), sig); gl.uniform1i(U('src'), 0); gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f1); gl.bindTexture(gl.TEXTURE_2D, tA); gl.uniform1i(U('useA'), 1); gl.uniform2f(U('dir'), 1 / w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f2); gl.bindTexture(gl.TEXTURE_2D, t1); gl.uniform1i(U('useA'), 0); gl.uniform2f(U('dir'), 0, 1 / h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(pShade); const V = n => gl.getUniformLocation(pShade, n);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tA); gl.uniform1i(V('A'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t2); gl.uniform1i(V('H'), 1);
      const m = part.m, mir = part.mirror, rad = d => d * Math.PI / 180, az = rad(S.lightAz), el_ = rad(S.lightEl);
      // texture space has y up (flipped upload), SVG has y down; mirrored head views flip x
      const Lx = Math.cos(az) * Math.cos(el_) * mir, Ly = -Math.sin(az) * Math.cos(el_), Lz = Math.sin(el_);
      const rd = d => [Math.cos(rad(d)) * mir, -Math.sin(rad(d))];
      gl.uniform2f(V('px'), 1 / w, 1 / h); gl.uniform1f(V('sig'), sig); gl.uniform3f(V('L'), Lx, Ly, Lz);
      gl.uniform2f(V('R1'), ...rd(S.rimDir)); gl.uniform2f(V('R2'), ...rd(S.rimDir + 170));
      const adv = S.style === 'advanced', shm = 1 - S.shadow * .7;
      gl.uniform1f(V('surf'), m.surf); gl.uniform1f(V('thr'), S.threshold); gl.uniform1f(V('shMul'), shm); gl.uniform1f(V('deepMul'), Math.max(S.ambient * .75, shm * .72)); gl.uniform1f(V('deep'), S.bands >= 3 ? m.deep : 0);
      gl.uniform1f(V('mid'), m.mid); gl.uniform1f(V('hi'), S.bands >= 4 ? m.hi * 1.2 : adv ? m.hi : m.hi * .5); gl.uniform1f(V('main_'), S.main);
      gl.uniform1f(V('specK'), adv ? m.spec * S.spec * .8 : 0); gl.uniform1f(V('specExp'), m.expo * (.6 + S.gloss));
      gl.uniform1f(V('rimK1'), S.rim * m.rim * .9); gl.uniform1f(V('rimK2'), S.rim * m.rim * .75); gl.uniform1f(V('rimW'), S.rimWidth * part.res); gl.uniform1f(V('ow'), part.ow * part.res);
      gl.uniform1f(V('texAmt'), adv ? [S.fur, S.texSkin, S.detail, S.texEye][m.tex] ?? 0 : 0); gl.uniform1i(V('texKind'), m.tex); gl.uniform1i(V('texType'), S.texType | 0); gl.uniform1f(V('texScale'), S.texScale); gl.uniform1f(V('texAngle'), S.texAngle * Math.PI / 180); gl.uniform1f(V('texContrast'), S.texContrast); gl.uniform2f(V('worldPx'), part.world / part.res, part.world / part.res);
      gl.uniform1f(V('aoK'), S.ao); gl.uniform1f(V('olK'), S.outline);
      const hc = S.rimColor.match(/\w\w/g).map(x => parseInt(x, 16) / 255); gl.uniform3f(V('rimCol'), ...hc); gl.uniform3f(V('tint'), ...m.tint); gl.uniform3f(V('specCol'), ...m.specCol);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const url = cv.toDataURL('image/png');                       // data URL: works under strict image policies
      [tA, t1, t2].forEach(t => gl.deleteTexture(t)); [f1, f2].forEach(f => gl.deleteFramebuffer(f));
      await new Promise(r => setTimeout(r, 0));                   // let the rig keep animating between parts
      return url;
    }
    return { bake, half };
  })();

  // ---------------------------------------------------------------- parts to bake
  const PARTS = [];
  const part = o => PARTS.push(o);
  function collect() {
    const box = e => { const b = e.getBBox(); return [b.x, b.y, b.width, b.height]; };
    part({ name: 'head', src: $('head'), host: $('head').parentNode, after: $('head'), box: box($('head')), res: .75, m: MAT.fur, mirror: 1, world: 1, ow: 11, follow: $('head') });
    part({ name: 'muzzle', src: $('muzzle'), host: $('muzzle').parentNode, after: $('muzzle'), box: box($('muzzle')), res: 1.2, m: MAT.cream, mirror: 1, world: 1, ow: 3 });
    for (const s of ['L', 'R']) { const g = $('eye' + s + 'G'), r = $('eye' + s + '_ring'); part({ name: 'eye' + s, src: r, host: g, after: $('look' + s), box: box(r), res: 1.4, m: MAT.eye, mirror: 1, world: 1, ow: 5 }); }
    part({ name: 'body', src: $('bodyG'), host: $('bodyG'), box: box($('bodyG')), res: .75, m: MAT.body, mirror: 1, world: 1, ow: 11 });
    part({ name: 'pad', src: $('pad'), host: $('pad'), box: box($('pad')), res: .5, m: MAT.pad, mirror: 1, world: 1, ow: 6 });
    const kb = $('keyboard'); part({ name: 'kbd', src: kb, host: kb, before: kb.querySelector('.key'), box: box(kb), res: 1.2, m: MAT.desk, mirror: 1, world: 1, ow: 5 });
    part({ name: 'mouse', src: $('mouseG'), host: $('mouseG'), box: box($('mouseG')), res: 1.4, m: MAT.desk, mirror: 1, world: 1, ow: 6 });
    for (const sd of ['L', 'R']) for (const [k, ps] of Object.entries(NC.A[sd].poses)) {
      const def = window.PAWS[k.slice(0, -1)][k.slice(-1)];
      part({ name: sd + k, key: 'paw' + k, src: ps.g, host: ps.g, box: def.box, res: ps.s * .95, m: MAT.paw, mirror: 1, world: ps.s, ow: 1.6 });
    }
    for (const root of svg.querySelectorAll('[data-view]')) {
      const mir = root.dataset.view[0] === 'R' ? -1 : 1, q = r => root.querySelector(`[data-role="${r}"]`), was = root.style.display; root.style.display = '';
      part({ name: root.dataset.view + 'head', src: q('head'), host: q('head'), box: box(q('head')), res: K * .75, m: MAT.fur, mirror: mir, world: K, ow: 11 / K });
      part({ name: root.dataset.view + 'muz', src: q('muzzle'), host: q('muzzle'), box: box(q('muzzle')), res: K * 1.2, m: MAT.cream, mirror: mir, world: K, ow: 3 / K });
      for (const r of ['eyeFar', 'eyeNear']) { const g = q(r), ring = g.querySelector('[data-part="ring"]'); part({ name: root.dataset.view + r, src: ring, host: g, after: ring, box: box(ring), res: K * 1.4, m: MAT.eye, mirror: mir, world: K, ow: 5 / K }); }
      root.style.display = was;
    }
  }
  // silhouette: render the part alone (its own transform dropped) into a canvas; only its alpha is used
  async function rasterAlpha(p, grads) {
    const pad = Math.ceil(Math.max(8, p.m.blur * .25)), [x, y, w, h] = p.box, W = Math.ceil((w + 2 * pad) * p.res), H = Math.ceil((h + 2 * pad) * p.res);
    const c = p.src.cloneNode(true); c.removeAttribute('transform'); c.removeAttribute('filter'); c.style.display = '';
    c.querySelectorAll('.toonImg,.toonV,[clip-path]').forEach(n => n.remove());
    c.querySelectorAll('*').forEach(n => { if (n.style && n.style.display === 'none') n.remove(); });
    const str = `<svg xmlns="${NS}" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}"><defs>${grads}</defs>${new XMLSerializer().serializeToString(c)}</svg>`;
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(str);
    await img.decode();
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(img, 0, 0, W, H);
    p.alpha = cv; p.ibox = [x - pad, y - pad, w + 2 * pad, h + 2 * pad];
  }
  let baking = 0, ready = false;
  async function bakeAll() {
    if (!GL) return;
    const my = ++baking, t0 = performance.now();
    if (!ready) { const g = [...document.querySelectorAll('linearGradient,radialGradient')].map(x => x.outerHTML).join(''); collect(); const seen = {}; for (const p of PARTS) { if (p.key && seen[p.key]) { p.alpha = seen[p.key].alpha; p.ibox = seen[p.key].ibox; continue; } await rasterAlpha(p, g); if (p.key) seen[p.key] = p; } ready = true; }
    const shared = {};
    for (const p of PARTS) {
      if (my !== baking) return;
      const url = p.key && shared[p.key] ? shared[p.key] : await GL.bake(p); if (!url) continue; if (p.key) shared[p.key] = url;
      if (!p.img) { p.img = document.createElementNS(NS, 'image'); p.img.setAttribute('class', 'toonImg'); p.img.setAttribute('preserveAspectRatio', 'none'); p.img.setAttribute('pointer-events', 'none');
        const [x, y, w, h] = p.ibox; Object.entries({ x, y, width: w, height: h }).forEach(([k, v]) => p.img.setAttribute(k, v));
        if (p.after) p.after.after(p.img); else if (p.before) p.host.insertBefore(p.img, p.before); else p.host.appendChild(p.img); }
      p.url = url; p.img.setAttribute('href', url);
    }
    NC.bakeMs = Math.round(performance.now() - t0);
    showBaked(S.style !== 'flat');
  }
  const showBaked = v => PARTS.forEach(p => p.img && (p.img.style.display = v && !p.hidden ? '' : 'none'));

  // ---------------------------------------------------------------- contour bands: crescents built from outline geometry (no masks, no filters)
  // A band hugs the inside of a closed outline on the side facing `dir`; its depth grows with how directly the edge faces it,
  // so it tapers to nothing at the ends, like the baked rim on the face.
  const sstep = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  function normalsOf(P) {
    const n = P.length; let A = 0; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; A += p[0] * q[1] - q[0] * p[1]; }
    const sg = A > 0 ? 1 : -1;
    return P.map((p, i) => { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [ty / l * sg, -tx / l * sg]; });
  }
  function band(P, N, dir, a, b, wts, sharp = .55) {
    let q = '', r = '';
    for (let i = 0; i < P.length; i++) {
      const p = P[i], n = N[i], d = n[0] * dir[0] + n[1] * dir[1], w = sstep(.05, sharp, d) * (wts ? wts[i] : 1), dd = a + (b - a) * w;
      q += (i ? 'L' : 'M') + (p[0] - n[0] * a).toFixed(1) + ' ' + (p[1] - n[1] * a).toFixed(1);
      r += (i ? 'L' : 'M') + (p[0] - n[0] * dd).toFixed(1) + ' ' + (p[1] - n[1] * dd).toFixed(1);
    }
    return q + 'Z' + r + 'Z';
  }
  const dirOf = d => [Math.cos(d * Math.PI / 180), Math.sin(d * Math.PI / 180)];
  // shading set for any outline: cel shadow, rim (white), secondary rim (colour)
  function mkShade(host, before) {
    const g = el('g', { class: 'toonV', 'pointer-events': 'none' }); if (before) host.insertBefore(g, before); else host.appendChild(g);
    const p = (fill) => el('path', { 'fill-rule': 'evenodd', fill }, g);
    return { g, sh: p('#000'), r1: p('#fff'), r2: p(S.rimColor) };
  }
  function drawShade(sd, P, ow, scale, wts) {
    if (S.style === 'flat' || !S.vector) { sd.g.style.display = 'none'; return; } sd.g.style.display = '';
    const N = normalsOf(P), L = dirOf(S.lightAz), rw = S.rimWidth * scale;
    sd.sh.setAttribute('d', band(P, N, [-L[0], -L[1]], ow, ow + 26 * scale, wts, .7)); sd.sh.setAttribute('opacity', (S.shadow * .45).toFixed(3));
    sd.r1.setAttribute('d', band(P, N, dirOf(S.rimDir), ow, ow + rw, wts)); sd.r1.setAttribute('opacity', (.85 * S.rim).toFixed(3));
    sd.r2.setAttribute('d', band(P, N, dirOf(S.rimDir + 170), ow, ow + rw * .85, wts)); sd.r2.setAttribute('opacity', (.7 * S.rim).toFixed(3)); sd.r2.setAttribute('fill', S.rimColor);
  }
  // a tube (arm, tail) as a closed outline: one side, the round end, the other side back
  function tubeOutline(C, R, capStart = true) {
    const n = C.length, L = [], Rt = [], wl = [], wr = [], nr = [];
    for (let i = 0; i < n; i++) { const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; nr.push([-ty / l, tx / l]); }
    for (let i = 0; i < n; i++) { const r = typeof R === 'function' ? R(i / (n - 1)) : R; L.push([C[i][0] + nr[i][0] * r, C[i][1] + nr[i][1] * r]); Rt.push([C[i][0] - nr[i][0] * r, C[i][1] - nr[i][1] * r]); }
    const cap = (c, nn, r, from) => { const out = []; const a0 = Math.atan2(nn[1], nn[0]); for (let k = 1; k < 8; k++) { const a = a0 + (from ? -1 : 1) * Math.PI * k / 8; out.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } return out; };
    const rEnd = typeof R === 'function' ? R(1) : R, rStart = typeof R === 'function' ? R(0) : R;
    const pts = [...L, ...cap(C[n - 1], nr[n - 1], rEnd, true), ...Rt.reverse(), ...(capStart ? cap(C[0], [-nr[0][0], -nr[0][1]], rStart, true) : [])];
    return { pts, n };
  }
  NC.contour = { normalsOf, band, tubeOutline, mkShade, drawShade, dirOf };

  // arms: shading follows the IK tube and fades out toward the shoulder, so the arm grows out of the body
  const ARMSH = {};
  for (const sd of ['L', 'R']) ARMSH[sd] = mkShade(NC.A[sd].g, NC.A[sd].crease);
  // ears: sample the skinned outline only when it changed
  const EARS = ['L', 'R'].map(sd => ({ path: $('ear' + sd), sh: mkShade($('ear' + sd + 'G')), last: '', ow: (parseFloat(getComputedStyle($('ear' + sd)).strokeWidth) || 21) / 2 }));
  NC.hooks.push(() => {
    for (const sd of ['L', 'R']) {
      const a = NC.A[sd]; if (!a.C) continue;
      const C = []; for (let i = 0; i <= 14; i++) { const t = i / 14, A0 = t < .5 ? a.S : a.E, B0 = t < .5 ? a.E : a.W, k = t < .5 ? t * 2 : t * 2 - 1; C.push([A0[0] + (B0[0] - A0[0]) * k, A0[1] + (B0[1] - A0[1]) * k]); }
      const { pts, n } = tubeOutline(C, 35);
      const w = pts.map((_, i) => { const k = i < n ? i / (n - 1) : i < n + 7 ? 1 : i < 2 * n + 7 ? (2 * n + 6 - i) / (n - 1) : 0; return sstep(.12, .42, k); });
      drawShade(ARMSH[sd], pts, 1, 1, w);
    }
    for (const e of EARS) {
      const d = e.path.getAttribute('d'); if (d === e.last && !e.dirty) continue; e.last = d; e.dirty = false;
      const L = e.path.getTotalLength(), P = []; for (let i = 0; i < 72; i++) { const q = e.path.getPointAtLength(L * i / 72); P.push([q.x, q.y]); }
      drawShade(e.sh, P, e.ow, 1, null);
    }
  });
  const markDirty = () => EARS.forEach(e => e.dirty = true);

  // ---------------------------------------------------------------- contact shadows / ambient occlusion
  const AO = {};
  {
    const rg = (id, a) => { const g = el('radialGradient', { id }, defs); el('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': a }, g); el('stop', { offset: .6, 'stop-color': '#000', 'stop-opacity': a * .45 }, g); el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0 }, g); };
    rg('aoG', .5); rg('aoSoft', .32);
    const kb = $('keyboard'), mg = $('mouseG'), bodyG = $('bodyG');
    AO.kbd = el('ellipse', { cx: 1102, cy: 1500, rx: 330, ry: 34, fill: 'url(#aoSoft)', 'pointer-events': 'none' }); kb.before(AO.kbd);
    AO.mouse = el('ellipse', { rx: 100, ry: 22, fill: 'url(#aoG)', 'pointer-events': 'none' }); mg.before(AO.mouse);
    AO.neck = el('ellipse', { rx: 250, ry: 70, fill: 'url(#aoG)', 'pointer-events': 'none' }); bodyG.after(AO.neck);
    AO.paw = {}; const pl = el('g', { id: 'aoPaws', 'pointer-events': 'none' }); kb.after(pl); for (const s of ['L', 'R']) AO.paw[s] = el('ellipse', { rx: 80, ry: 18, fill: 'url(#aoG)' }, pl);
    AO.arm = {}; for (const s of ['L', 'R']) { const a = NC.A[s]; const ag = el('linearGradient', { id: 'aoa' + s, gradientUnits: 'userSpaceOnUse' }, defs); el('stop', { offset: 0, 'stop-color': '#000', 'stop-opacity': 0 }, ag); el('stop', { offset: .7, 'stop-color': '#000', 'stop-opacity': 1 }, ag); AO['g' + s] = ag; AO.arm[s] = el('path', { fill: 'none', stroke: `url(#aoa${s})`, 'stroke-width': 100, 'stroke-linecap': 'round', transform: 'translate(10 16)', 'pointer-events': 'none' }); a.g.before(AO.arm[s]); }
    AO.parts = [AO.kbd, AO.mouse, AO.neck, pl, AO.arm.L, AO.arm.R];
    AO.show = v => AO.parts.forEach(p => p.style.display = v ? '' : 'none');
  }
  const MB = $('mouseG').getBBox();
  NC.hooks.push(p => {
    const hp = PARTS[0]; if (hp && hp.img) { hp.img.setAttribute('transform', $('head').getAttribute('transform') || ''); hp.img.style.display = S.style === 'flat' || $('head').style.display === 'none' ? 'none' : ''; }   // head overlay follows the 3D squash
    if (S.style === 'flat' || S.ao <= 0) return;
    const o = S.ao, off = NC.ST.mouseOff;
    AO.mouse.setAttribute('cx', MB.x + MB.width / 2 + off[0] + 8); AO.mouse.setAttribute('cy', MB.y + MB.height - 6 + off[1]); AO.mouse.setAttribute('opacity', o);
    AO.kbd.setAttribute('opacity', o);
    AO.neck.setAttribute('cx', 1021 + p.body.x + p.head.x); AO.neck.setAttribute('cy', 1130 + p.head.y + p.body.y); AO.neck.setAttribute('opacity', o);
    for (const s of ['L', 'R']) {
      const a = NC.A[s], q = p.paws[s], raised = a.ps && a.ps.up, lift = Math.max(0, q.lift || 0);
      AO.paw[s].setAttribute('cx', q.P[0] + 6); AO.paw[s].setAttribute('cy', q.P[1] + 6); AO.paw[s].setAttribute('rx', 78 + lift * .6); AO.paw[s].setAttribute('opacity', raised ? 0 : o * Math.max(0, 1 - lift / 40));
      AO.arm[s].setAttribute('d', a.d || ''); AO.arm[s].setAttribute('stroke-opacity', .2 * o); if (a.E) { const g = AO['g' + s]; g.setAttribute('x1', a.S[0]); g.setAttribute('y1', a.S[1]); g.setAttribute('x2', a.E[0]); g.setAttribute('y2', a.E[1]); } AO.arm[s].style.display = a.front ? 'none' : '';
    }
  });

  // ---------------------------------------------------------------- apply
  const BAKE_KEYS = ['texType', 'texScale', 'texAngle', 'texContrast', 'texSkin', 'texEye', 'style', 'bands', 'main', 'rim', 'rimColor', 'rimDir', 'rimWidth', 'shadow', 'threshold', 'ambient', 'gloss', 'spec', 'fur', 'detail', 'outline', 'ao', 'lightAz', 'lightEl'];
  let bakedFor = '';
  function rebuild() {
    markDirty(); AO.show(!(S.style === 'flat' || S.ao <= 0)); showBaked(S.style !== 'flat'); NC.ST.fpsCap = S.fps;
    const k = JSON.stringify(BAKE_KEYS.map(x => S[x])); if (S.style !== 'flat' && k !== bakedFor) { bakedFor = k; return bakeAll(); }
  }

  // ---------------------------------------------------------------- settings panel (real-time)
  const UI = $('renderUI');
  if (UI) {
    const row = (label, html) => `<div class="row"><label>${label}</label>${html}</div>`;
    const sl = (k, min, max, step, label) => row(label, `<input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"><output data-o="${k}"></output>`);
    UI.innerHTML = `<p>${GL ? 'Lighting is baked on the GPU (WebGL2 shaders) into overlays that ride the rig, so animation stays at full speed. A change re-bakes in about a second.' : 'WebGL2 is not available here: showing vector cel shadows, rim lights and contact shadows only.'} Settings are saved on this device.</p>
      ${row('Quality preset', '<select data-k="preset"><option value="performance">Performance</option><option value="balanced">Balanced</option><option value="ultra">Ultra</option><option value="custom">Custom</option></select>')}
      ${row('Rendering style', '<select data-k="style"><option value="flat">Original flat vector</option><option value="enhanced">Enhanced toon</option><option value="advanced">Advanced 2.5D toon</option></select>')}
      <p><b>Lighting</b></p>${sl('main', 0, 1.6, .05, 'Main light')}${sl('lightAz', 0, 359, 1, 'Light direction')}${sl('lightEl', 15, 80, 1, 'Light height')}${sl('shadow', 0, 1, .02, 'Shadow intensity')}${sl('threshold', .2, .75, .01, 'Shadow threshold')}${sl('ambient', .2, .9, .02, 'Ambient')}${sl('bands', 2, 4, 1, 'Toon bands')}
      <p><b>Rim light</b></p>${sl('rim', 0, 1.5, .05, 'Rim intensity')}${row('Rim colour', '<input type="color" data-k="rimColor">')}${sl('rimDir', 0, 359, 1, 'Rim direction')}${sl('rimWidth', 3, 24, 1, 'Rim thickness')}
      <p><b>Materials</b></p>${sl('gloss', 0, 1, .05, 'Glossiness')}${sl('spec', 0, 1.5, .05, 'Specular')}
      <p><b>Texture</b> (Advanced style)</p>${row('Texture type', '<select data-k="texType"><option value="0">Auto per material</option><option value="1">Fur strands</option><option value="2">Soft grain</option><option value="3">Woven</option><option value="4">Halftone dots</option><option value="5">Brushed</option><option value="6">Hatching lines</option><option value="7">Painterly</option></select>')}
      ${sl('texScale', .3, 4, .05, 'Texture scale')}${sl('texAngle', 0, 180, 1, 'Texture angle')}${sl('texContrast', .2, 3, .05, 'Texture contrast')}
      ${sl('fur', 0, 1, .05, 'On fur')}${sl('texSkin', 0, 1, .05, 'On muzzle + paws')}${sl('detail', 0, 1, .05, 'On desk + keyboard')}${sl('texEye', 0, 1, .05, 'On eyes')}
      <p><b>Finish</b></p>${sl('outline', 0, 1, .05, 'Outline strength')}${sl('ao', 0, 1, .05, 'Contact shadows')}
      ${row('Live ear + arm shading', '<input type="checkbox" data-k="vector">')}
      <p><b>Performance</b></p>${row('Frame rate', '<select data-k="fps"><option value="60">60 fps</option><option value="30">30 fps</option></select>')}${row('Performance mode', '<input type="checkbox" data-k="perfMode">')}`;
    const sync = () => UI.querySelectorAll('[data-k]').forEach(i => { const k = i.dataset.k; if (k === 'perfMode') i.checked = S.preset === 'performance'; else if (i.type === 'checkbox') i.checked = !!S[k]; else i.value = S[k]; const o = UI.querySelector(`[data-o="${k}"]`); if (o) o.textContent = (+S[k]).toFixed(i.step >= 1 ? 0 : 2); });
    let t = null; const apply = () => { clearTimeout(t); t = setTimeout(() => { rebuild(); save(); }, 150); };
    UI.addEventListener('input', e => {
      const i = e.target, k = i.dataset.k; if (!k) return;
      if (k === 'preset') { if (PRESETS[i.value]) S = { ...S, ...PRESETS[i.value], preset: i.value }; }
      else if (k === 'perfMode') { const p = i.checked ? 'performance' : 'balanced'; S = { ...S, ...PRESETS[p], preset: p }; }
      else { S[k] = i.type === 'checkbox' ? i.checked : (i.type === 'color' || k === 'style') ? i.value : +i.value; S.preset = 'custom'; }
      if (k === 'texType') S.texType = +i.value;
      sync(); apply();
    });
    sync();
  }
  const fpsEl = $('fps'); let fc = 0, ft = performance.now();
  (function tick(now) { fc = NC.ST.frames || 0; if (now - ft > 1000) { NC.fps = (fc - (NC._f0 || 0)) * 1000 / (now - ft); NC._f0 = fc; if (fpsEl) fpsEl.textContent = `${Math.round(NC.fps)} fps · ${S.style}`; ft = now; } requestAnimationFrame(tick); })(performance.now());
  async function reraster(names) {                                   // a part's shape changed (head type): new silhouette, new bake
    if (!GL || !ready) return; const g = [...document.querySelectorAll('linearGradient,radialGradient')].map(x => x.outerHTML).join('');
    for (const p of PARTS) if (names.includes(p.name)) { const b = p.src.getBBox(); p.box = [b.x, b.y, b.width, b.height]; await rasterAlpha(p, g); if (p.img) { const [x, y, w, h] = p.ibox; Object.entries({ x, y, width: w, height: h }).forEach(([k, v]) => p.img.setAttribute(k, v)); } if (S.style !== 'flat') { const url = await GL.bake(p); if (url && p.img) { p.url = url; p.img.setAttribute('href', url); } } }
  }
  NC.toon = { reraster, hide(names, v) { PARTS.forEach(p => { if (names.includes(p.name)) p.hidden = v; }); showBaked(S.style !== 'flat'); }, get settings() { return S; }, set(p) { S = { ...S, ...(PRESETS[p] || p), preset: PRESETS[p] ? p : 'custom' }; return rebuild(); }, rebuild, bakeAll, get baked() { return PARTS.filter(p => p.img).length; }, PRESETS, gpu: !!GL };
  rebuild();
})();
