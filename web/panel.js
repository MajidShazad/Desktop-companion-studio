/* Streamies Studio 5 — control panel. */
(async () => {
  const Sc = window.Schema, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => Math.round(n).toLocaleString('en-US');

  // ---------------------------------------------------------------- backend (the app, or a stand-in when opened in a browser)
  const MOCK = !window.studio;
  const B = window.studio || (() => {
    const K = 'streamies.mock.state'; let xp = +(localStorage.getItem('streamies.mock.xp') || 0), rw = () => {};
    addEventListener('keydown', () => { xp++; localStorage.setItem('streamies.mock.xp', xp); rw({ xp }); });
    return {
      getState: async () => { try { const s = JSON.parse(localStorage.getItem(K) || 'null'); return s ? { ...s, rewards: { xp } } : null; } catch (e) { return null; } },
      setState: s => { try { localStorage.setItem(K, JSON.stringify(s)); } catch (e) {} },
      test: () => {}, layout: () => {}, displays: async () => ['Display 1 (1920×1080) · main'], onLayout: () => {},
      update: { get: async () => ({ state: 'dev', version: '5.2.0' }), check: () => {}, install: () => {}, onStatus: () => {} },
      hide: () => {}, win: () => {}, onInput: () => {}, onRewards: cb => { rw = cb; }, quit: () => {},
    };
  })();

  // ---------------------------------------------------------------- state
  const raw = await B.getState();
  const up = Sc.upgrade(raw); let S = up.state; let XP = (raw && raw.rewards && +raw.rewards.xp) || 0;
  if (up.fresh) { try { localStorage.removeItem(Sc.STATS_KEY); } catch (e) {} }
  const C = () => S.cats[0];
  let saveT = null;
  const save = () => { pushPreview(); clearTimeout(saveT); saveT = setTimeout(() => B.setState(S), 140); };
  if (up.fresh) B.setState(S);
  const theme = () => document.documentElement.dataset.theme = (S.ui.theme || 'dark');
  theme();

  // ---------------------------------------------------------------- preview iframe
  const pv = $('#pv'); let pvReady = false;
  const toPv = m => { if (pvReady) pv.contentWindow.postMessage(m, '*'); };
  function pushPreview() { toPv({ t: 'cfg', state: S }); }
  addEventListener('message', e => { if (e.source === pv.contentWindow && e.data && e.data.t === 'ready') { pvReady = true; pushPreview(); } });
  // keys: the app's global hook while the panel is open, or this window's own keys in a browser
  if (MOCK) {
    const isField = e => e.target.closest && e.target.closest('input,select,textarea');
    addEventListener('keydown', e => { if (isField(e) || e.repeat) return; toPv({ t: 'input', m: { t: 'k', d: true, code: e.code } }); });
    addEventListener('keyup', e => { if (isField(e)) return; toPv({ t: 'input', m: { t: 'k', d: false, code: e.code } }); });
  } else B.onInput(m => toPv({ t: 'input', m }));
  const play = n => { toPv({ t: 'play', n }); B.test(n); Sc.writeStats(s => { s.clips; }); };
  $$('[data-demo]').forEach(b => b.onclick = () => toPv({ t: 'demo', n: b.dataset.demo }));
  const BGS = [['night', 'Night'], ['day', 'Day'], ['studio', 'Studio'], ['green', 'Green'], ['checker', 'Clear']];
  // ---- size: one slider for the whole companion (the app window scales; the preview zooms to match)
  const sizeR = $('#sizeR');
  function showSize(v, send) {
    v = Math.max(.3, Math.min(2.5, Math.round(v * 20) / 20)); sizeR.value = v; pct(sizeR); $('#sizeV').textContent = Math.round(v * 100) + '%';
    $('#pv').style.transform = `scale(${Math.max(.45, Math.min(1.25, v)).toFixed(3)})`;
    if (send) { S.layout.scale = v; clearTimeout(showSize.t); showSize.t = setTimeout(() => { B.layout('scale', v); if (MOCK) save(); }, 60); }
    const lr = $('#scaleR'); if (lr && lr !== document.activeElement) { lr.value = v; pct(lr); const lv = $('#scaleV'); if (lv) lv.textContent = Math.round(v * 100) + '%'; }
  }
  sizeR.oninput = () => showSize(+sizeR.value, true);
  $('#sizeDn').onclick = () => showSize(+sizeR.value - .1, true); $('#sizeUp').onclick = () => showSize(+sizeR.value + .1, true);
  setTimeout(() => showSize(+(S.layout && S.layout.scale) || 1, false));
  const pvBg = $('#pvBg');
  pvBg.innerHTML = BGS.map(([k, l]) => `<button role="radio" data-bg="${k}">${l}</button>`).join('');
  const setBg = k => { $('#pvStage').dataset.bg = k; pvBg.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.bg === k); b.setAttribute('aria-checked', b.dataset.bg === k); }); };
  pvBg.onclick = e => { const b = e.target.closest('button'); if (!b) return; S.ui.bg = b.dataset.bg; setBg(b.dataset.bg); B.setState(S); };
  setBg(S.ui.bg || 'night');

  // ---------------------------------------------------------------- toasts
  const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; $('#toasts').appendChild(t); setTimeout(() => t.remove(), 2600); };

  // ---------------------------------------------------------------- stats + achievements
  const xpNow = () => Math.max(0, XP - (+S.progress.base || 0));
  function ctx() {
    const st = Sc.readStats(), xp = xpNow();
    return { xp, level: Sc.levelOf(xp), peakKpm: st.peakKpm, days: Object.keys(st.days).length, night: st.night, clips: st.clips, sleepMs: st.sleepMs, edits: st.edits, eyes: st.eyes.length, coats: st.coats.length };
  }
  function checkDone(silent) {
    const c = ctx(); let changed = false;
    for (const [id, name, , f] of Sc.CHALLENGES) { const [cur, goal] = f(c); if (cur >= goal && !S.progress.done[id]) { S.progress.done[id] = Date.now(); changed = true; if (!silent) toast('Achievement unlocked: ' + name); } }
    if (changed) B.setState(S);
    renderMini();
  }
  function renderMini() {
    const xp = xpNow(), L = Sc.levelOf(xp), a = Sc.xpFor(L), b = Sc.xpFor(L + 1), f = (xp - a) / (b - a);
    $('#lvlMini').innerHTML = `<div class="num">${L}</div><div class="txt" style="flex:1"><b>Level ${L}</b><small>${fmt(b - xp)} to level ${L + 1}</small><div class="bar"><i style="width:${(f * 100).toFixed(1)}%"></i></div></div>`;
  }
  $('#lvlMini').onclick = () => go('progress');
  B.onRewards(r => { XP = +r.xp || XP; renderMini(); if (cur === 'progress' || cur === 'home') render(); });
  setInterval(() => checkDone(false), 15000);
  const edit = f => Sc.writeStats(s => { s.edits++; f && f(s); });

  // ---------------------------------------------------------------- controls
  const pct = i => i.style.setProperty('--f', ((i.value - i.min) / (i.max - i.min) * 100) + '%');
  function controls(fields, obj, onChange) {
    const wrap = document.createElement('div');
    const html = f => {
      if (f.h) return `<div class="group"><h4>${esc(f.h)}</h4>`;
      if (f.end) return `</div>`;
      const v = obj()[f.k];
      let c;
      if (f.t === 'range') c = `<input type="range" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}"><span class="val" data-v="${f.k}"></span>`;
      else if (f.t === 'color') c = `<span class="colr"><input type="color" data-k="${f.k}" value="${v}"><code data-v="${f.k}"></code></span>`;
      else if (f.t === 'check') c = `<label class="sw"><input type="checkbox" data-k="${f.k}" ${v ? 'checked' : ''}><span></span></label>`;
      else if (f.t === 'seg') c = `<div class="seg" data-k="${f.k}">${f.o.map(([x, l]) => `<button type="button" data-val="${x}" class="${String(x) === String(v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
      else if (f.t === 'chips') c = `<div class="chips" data-k="${f.k}">${f.o.map(([x, l, extra]) => `<button type="button" class="chip ${String(x) === String(v) ? 'on' : ''}" data-val="${x}">${extra || ''}${esc(l)}</button>`).join('')}</div>`;
      else c = `<select data-k="${f.k}">${f.o.map(([x, l]) => `<option value="${x}" ${String(x) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      if (f.t === 'chips' || !f.l) return `<div style="margin:6px 0 8px">${c}</div>`;
      return `<div class="row${f.t === 'check' ? ' ck' : ''}"><label>${esc(f.l)}</label><div class="ctl">${c}</div></div>`;
    };
    wrap.innerHTML = fields.map(html).join('');
    const refresh = () => wrap.querySelectorAll('[data-k]').forEach(i => {
      const k = i.dataset.k, v = obj()[k];
      if (i.type === 'range') { i.value = v; pct(i); } else if (i.type === 'checkbox') i.checked = !!v; else if (i.classList.contains('seg') || i.classList.contains('chips')) i.querySelectorAll('[data-val]').forEach(b => b.classList.toggle('on', String(b.dataset.val) === String(v))); else i.value = v;
      const o = wrap.querySelector(`[data-v="${k}"]`); if (o) o.textContent = i.type === 'color' ? String(v).toUpperCase() : (+v).toFixed(i.step >= 1 ? 0 : 2);
    });
    const parse = (k, raw) => { const f = fields.find(x => x.k === k); if (!f) return raw; if (f.t === 'range') return +raw; if (f.num) return +raw; return raw; };
    wrap.addEventListener('input', e => { const i = e.target, k = i.dataset.k; if (!k) return; obj()[k] = i.type === 'checkbox' ? i.checked : parse(k, i.value); onChange(k); refresh(); });
    wrap.addEventListener('click', e => { const b = e.target.closest('[data-val]'); if (!b) return; const k = b.parentNode.dataset.k; obj()[k] = parse(k, b.dataset.val); onChange(k); refresh(); });
    refresh(); wrap.refresh = refresh; return wrap;
  }
  const card = (title, sub, body, cls = '') => { const c = document.createElement('section'); c.className = 'card ' + cls; c.innerHTML = `<h3>${title}</h3>${sub ? `<p class="sub">${sub}</p>` : ''}`; if (body) c.appendChild(body); return c; };

  // ---------------------------------------------------------------- pages
  const ICONS = {
    home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    custom: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    anim: '<path d="M5 3l14 9-14 9z"/>',
    scene: '<path d="M4 21v-7h16v7M6 14V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8M2 21h20"/>',
    behave: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 21V9"/>',
    progress: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 4.6V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 20.9 11H21a2 2 0 1 1 0 4z"/>',
  };
  const PAGES = [['home', 'Home'], ['custom', 'Customize'], ['scene', 'Scene'], ['anim', 'Animations'], ['behave', 'Behaviour'], ['layout', 'Layout'], ['progress', 'Achievements'], ['settings', 'Settings']];
  $('#nav').innerHTML = PAGES.map(([k, l]) => `<button class="nav" data-page="${k}"><svg viewBox="0 0 24 24">${ICONS[k]}</svg><span>${l}</span>${k === 'progress' ? '<span class="badge" id="achBadge"></span>' : ''}</button>`).join('');
  $('#nav').onclick = e => { const b = e.target.closest('[data-page]'); if (b) go(b.dataset.page); };
  let cur = 'home', sub = 'colours';
  function go(p) { cur = p; $$('.nav').forEach(b => b.classList.toggle('on', b.dataset.page === p)); render(); $('#content').scrollTop = 0; }
  const head = (t, d, right = '') => `<div class="page-h"><div><h1>${t}</h1><p>${d}</p></div>${right}</div>`;

  function render() {
    const el = $('#content'); el.innerHTML = '';
    const n = Object.keys(S.progress.done).length; const bd = $('#achBadge'); if (bd) { bd.textContent = n + '/' + Sc.CHALLENGES.length; }
    ({ home, custom, scene, anim, behave, layout, progress, settings })[cur](el);
  }

  // ---- home
  function home(el) {
    const c = ctx(), st = Sc.readStats(), today = st.days[new Date().toISOString().slice(0, 10)] || 0;
    el.innerHTML = head('Hey there, streamer', 'Your new desk cat is live. Everything here changes her instantly.') + `
      <div class="hero"><div style="flex:1"><h2>Meet the new Streamie</h2><p>Brand-new character, brand-new animations, brand-new look. Type, click and scroll: she reacts to all of it.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-go="custom">Customize her</button><button class="btn alt" data-go="anim">Play animations</button></div></div></div>
      <div class="grid g3" style="margin-top:14px">
        <div class="card hov stat"><span class="n">${c.level}</span><span class="l">Level</span></div>
        <div class="card hov stat"><span class="n">${fmt(today)}</span><span class="l">Keys today</span></div>
        <div class="card hov stat"><span class="n">${Object.keys(S.progress.done).length}/${Sc.CHALLENGES.length}</span><span class="l">Achievements</span></div></div>
      <section class="card" style="margin-top:14px"><h3>Quick play</h3><div class="quick">${['wave2', 'pads', 'eat', 'yap', 'scratch', 'stretch', 'lookAround', 'love'].map(k => `<button class="btn ghost" data-play="${k}">${esc(Sc.CLIPS.find(x => x[0] === k)[1])}</button>`).join('')}</div></section>
      <section class="card new" style="margin-top:14px"><h3>New in 5.2</h3><ul>
        <li><b>A new cat</b> with drawn paws, toe bones, skinned ears, a dynamic tail and 42 animations.</li>
        <li><b>Flat look</b> with 11 patterns (tabby, spots, leopard, hearts…) and 7 textures.</li>
        <li><b>Real customization</b>: 9 coats, 9 eye styles, lashes, head + body types, tail styles, a silhouette.</li>
        <li><b>Pick her up</b> by the head or an ear: she swings, falls and puts her desk back.</li>
        <li><b>Scenes</b>: 7 themes, 6 chairs, desk buddies.</li>
        <li><b>Bouncy key pop-ups</b>, a size slider, mouse click + scroll reactions, heavy breathing after long typing.</li>
        <li><b>Fresh achievements</b>: everything starts at zero, and they are much harder now.</li></ul></section>`;
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
    el.querySelectorAll('[data-play]').forEach(b => b.onclick = () => play(b.dataset.play));
  }

  // ---- customize
  const SUBS = [['colours', 'Colours'], ['eyes', 'Eyes'], ['shape', 'Head + body'], ['tail', 'Tail'], ['sil', 'Outline + silhouette'], ['pattern', 'Pattern + texture']];
  function custom(el) {
    el.innerHTML = head('Customize', 'Every change shows in the preview at once and on your desktop a moment later.', '<button class="btn ghost sm" id="resetLook">Reset this tab</button>');
    const tabs = document.createElement('div'); tabs.className = 'tabs'; tabs.innerHTML = SUBS.map(([k, l]) => `<button class="tab ${k === sub ? 'on' : ''}" data-sub="${k}">${l}</button>`).join('');
    tabs.onclick = e => { const b = e.target.closest('[data-sub]'); if (b) { sub = b.dataset.sub; render(); } };
    el.appendChild(tabs);
    const L = () => C().look, T = () => C().tail, SI = () => C().sil, R = () => C().skin;
    const lookChange = k => { if (k !== 'variant' && ['fur', 'cream', 'pink', 'pad', 'eye'].includes(k)) L().variant = 'custom'; edit(); save(); };
    $('#resetLook').onclick = () => {
      if (sub === 'tail') C().tail = Sc.clone(Sc.tail); else if (sub === 'sil') C().sil = Sc.clone(Sc.sil); else if (sub === 'pattern') C().skin = Sc.clone(Sc.skin);
      else { const keep = Sc.clone(Sc.look); const groups = { colours: ['variant', 'fur', 'cream', 'pink', 'pad', 'eye'], shape: ['headType', 'headScale', 'bodyType', 'bodyW', 'bodyH', 'armStraight', 'breathMode', 'breathDepth'] };
        const ks = groups[sub] || Object.keys(keep).filter(k => !groups.colours.includes(k) && !groups.shape.includes(k)); ks.forEach(k => L()[k] = keep[k]);
        if (sub === 'colours') { C().tail.base = keep.fur; C().tail.tip = keep.cream; C().tail.stripes = 0; } }
      save(); render(); toast('Reset');
    };
    if (sub === 'colours') {
      const sw = (v) => `<span class="dots"><i style="background:${v[1]}"></i><i style="background:${v[2]}"></i><i style="background:${v[5]}"></i></span>`;
      el.appendChild(card('Coat', 'Pick a coat, then fine-tune any colour.', controls([{ k: 'variant', t: 'chips', o: Object.entries(Sc.VARIANTS).map(([k, v]) => [k, v[0], sw(v)]).concat([['custom', 'Custom', '']]) },
        { h: 'Colours' }, { k: 'fur', l: 'Fur', t: 'color' }, { k: 'cream', l: 'Muzzle + belly', t: 'color' }, { k: 'pink', l: 'Ears + nose', t: 'color' }, { k: 'pad', l: 'Paw pads', t: 'color' }, { k: 'eye', l: 'Eyes', t: 'color' }, { end: 1 }], L,
        k => { if (k === 'variant' && Sc.VARIANTS[L().variant]) { const v = Sc.VARIANTS[L().variant]; Object.assign(L(), { fur: v[1], cream: v[2], pink: v[3], pad: v[4], eye: v[5] }); Object.assign(C().tail, { base: v[1], tip: v[2], stripes: L().variant === 'orange' ? 4 : 0, stripeCol: L().variant === 'orange' ? '#b45f1c' : C().tail.stripeCol }); Sc.writeStats(s => { if (!s.coats.includes(L().variant)) s.coats.push(L().variant); }); render(); } lookChange(k); })));
    }
    if (sub === 'eyes') {
      el.appendChild(card('Eye style', 'A starting point. Every detail below can be tuned.', controls([{ k: 'eyeStyle', t: 'chips', o: Object.entries(Sc.EYES).map(([k, v]) => [k, v[0]]) }], L,
        k => { const st = Sc.EYES[L().eyeStyle]; Object.assign(L(), { lash: 'none', pupilColor: '#180E0D' }, st[1]); Sc.writeStats(s => { if (!s.eyes.includes(L().eyeStyle)) s.eyes.push(L().eyeStyle); }); lookChange(k); render(); })));
      const grid = document.createElement('div'); grid.className = 'grid g2'; grid.style.marginTop = '14px';
      grid.appendChild(card('Placement + iris', '', controls([{ h: 'Placement' }, { k: 'eyeSize', l: 'Size', t: 'range', min: .6, max: 1.4, step: .01 }, { k: 'eyeSpace', l: 'Spacing', t: 'range', min: -120, max: 120, step: 1 }, { k: 'eyeY', l: 'Height', t: 'range', min: -80, max: 80, step: 1 }, { k: 'eyeTilt', l: 'Tilt', t: 'range', min: -25, max: 25, step: .5 }, { end: 1 },
        { h: 'Iris' }, { k: 'irisSize', l: 'Iris size', t: 'range', min: 0, max: 1, step: .01 }, { k: 'irisGrad', l: 'Gradient', t: 'range', min: 0, max: 1, step: .05 }, { k: 'irisDark', l: 'Edge darkness', t: 'range', min: 0, max: 1, step: .05 }, { k: 'irisTex', l: 'Texture', t: 'range', min: 0, max: 1, step: .05 }, { k: 'outline', l: 'Outline', t: 'range', min: 0, max: 2.5, step: .05 }, { k: 'sclera', l: 'White around iris', t: 'check' }, { k: 'scleraColor', l: 'White colour', t: 'color' }, { end: 1 }], L, lookChange)));
      grid.appendChild(card('Pupil, shine + lashes', '', controls([{ h: 'Pupil' }, { k: 'pupil', l: 'Shape', t: 'select', o: Sc.PUPILS }, { k: 'pupilSize', l: 'Size', t: 'range', min: .1, max: 1, step: .01 }, { k: 'pupilW', l: 'Width', t: 'range', min: .15, max: 1.5, step: .01 }, { k: 'pupilColor', l: 'Colour', t: 'color' }, { end: 1 },
        { h: 'Highlights' }, { k: 'hl', l: 'Count', t: 'range', min: 0, max: 3, step: 1 }, { k: 'hlSize', l: 'Size', t: 'range', min: .2, max: 2, step: .05 }, { k: 'hlX', l: 'Left / right', t: 'range', min: -.8, max: .8, step: .01 }, { k: 'hlY', l: 'Up / down', t: 'range', min: -.8, max: .8, step: .01 }, { k: 'hlFixed', l: 'Stay put when looking', t: 'check' }, { end: 1 },
        { h: 'Eyelashes' }, { k: 'lash', l: 'Lashes', t: 'select', o: Sc.LASHES }, { k: 'lashLen', l: 'Length', t: 'range', min: .3, max: 2, step: .05 }, { k: 'lashW', l: 'Thickness', t: 'range', min: .3, max: 2.5, step: .05 }, { k: 'lashColor', l: 'Colour', t: 'color' }, { end: 1 }], L, k => { if (L().eyeStyle === 'design' && k !== 'lash' && !k.startsWith('lash')) { L().eyeStyle = 'cute'; } lookChange(k); })));
      el.appendChild(grid);
    }
    if (sub === 'shape') {
      const grid = document.createElement('div'); grid.className = 'grid g2';
      grid.appendChild(card('Head', '', controls([{ k: 'headType', t: 'chips', o: Sc.HEADS }, { k: 'headScale', l: 'Head size', t: 'range', min: .8, max: 1.25, step: .01 }], L, lookChange)));
      grid.appendChild(card('Body', '', controls([{ k: 'bodyType', t: 'chips', o: Sc.BODIES }, { k: 'bodyW', l: 'Width', t: 'range', min: .8, max: 1.25, step: .01 }, { k: 'bodyH', l: 'Height', t: 'range', min: .8, max: 1.2, step: .01 }], L, lookChange)));
      grid.appendChild(card('Arms', 'Lower = softer bend, higher = straighter.', controls([{ k: 'armStraight', l: 'Straighter arms', t: 'range', min: 0, max: .6, step: .01 }], L, lookChange)));
      grid.appendChild(card('Breathing', 'A soft breath while she rests. She holds still while you type.', controls([{ k: 'breathMode', t: 'seg', o: [['normal', 'Calm'], ['heavy', 'Deep']] }, { k: 'breathDepth', l: 'Depth', t: 'range', min: 0, max: 2.5, step: .05 }], L, lookChange)));
      el.appendChild(grid);
    }
    if (sub === 'tail') {
      el.appendChild(card('Tail', 'A living tail: it sways, lags behind her body and reacts to her mood.', controls([{ k: 'on', l: 'Show tail', t: 'check' }, { k: 'style', t: 'chips', o: Sc.TAILS },
        { h: 'Shape' }, { k: 'length', l: 'Length', t: 'range', min: .3, max: 1.6, step: .05 }, { k: 'thick', l: 'Thickness', t: 'range', min: .4, max: 2, step: .05 }, { k: 'taper', l: 'Taper', t: 'range', min: 0, max: .8, step: .05 }, { k: 'curl', l: 'Curl', t: 'range', min: 0, max: 1.6, step: .05 }, { k: 'fluff', l: 'Fluff', t: 'range', min: 0, max: 1, step: .05 }, { end: 1 },
        { h: 'Motion' }, { k: 'sway', l: 'Sway amount', t: 'range', min: 0, max: 2, step: .05 }, { k: 'speed', l: 'Sway speed', t: 'range', min: .2, max: 3, step: .05 }, { k: 'react', l: 'React to mood', t: 'check' }, { end: 1 },
        { h: 'Colour' }, { k: 'base', l: 'Colour', t: 'color' }, { k: 'tip', l: 'Tip colour', t: 'color' }, { k: 'tipLen', l: 'Tip length', t: 'range', min: 0, max: .5, step: .01 }, { k: 'stripes', l: 'Stripes', t: 'range', min: 0, max: 8, step: 1 }, { k: 'stripeCol', l: 'Stripe colour', t: 'color' }, { end: 1 },
        { h: 'Placement' }, { k: 'side', l: 'Side', t: 'seg', o: [['right', 'Right'], ['left', 'Left']] }, { k: 'x', l: 'Left / right', t: 'range', min: -150, max: 150, step: 1 }, { k: 'y', l: 'Up / down', t: 'range', min: -150, max: 150, step: 1 }, { end: 1 }], T,
        k => { if (k === 'style') { const [tp, fl] = Sc.TAIL_SHAPE[T().style]; T().taper = tp; T().fluff = fl; } edit(); save(); })));
    }
    if (sub === 'sil') {
      el.appendChild(card('Outlines', 'Dark lines: one slider for every line, one for just the outside edge of the cat.', controls([{ k: 'inkAll', l: 'All outlines', t: 'range', min: .4, max: 2.2, step: .05 }, { k: 'ink', l: 'Outside outline', t: 'range', min: 0, max: 30, step: 1 }], SI, () => { edit(); save(); })));
      const silC = card('Silhouette', 'A solid shape of the whole cat behind everything, like a sticker border or a drop shadow.', controls([{ k: 'thick', l: 'Thickness', t: 'range', min: 0, max: 60, step: 1 }, { k: 'on', l: 'Show silhouette', t: 'check' }, { k: 'color', l: 'Colour', t: 'color' },
        { k: 'opacity', l: 'Opacity', t: 'range', min: .1, max: 1, step: .05 },
        { h: 'Placement' }, { k: 'x', l: 'Offset X', t: 'range', min: -120, max: 120, step: 1 }, { k: 'y', l: 'Offset Y', t: 'range', min: -120, max: 120, step: 1 }, { k: 'rot', l: 'Rotation', t: 'range', min: -30, max: 30, step: .5 }, { k: 'scale', l: 'Scale', t: 'range', min: .8, max: 1.3, step: .01 }, { k: 'desk', l: 'Include desk', t: 'check' }, { end: 1 }], SI, () => { edit(); save(); })); silC.style.marginTop = '14px'; el.appendChild(silC);
    }
    if (sub === 'pattern') {
      const ch = () => { edit(); save(); };
      const P = [['none', 'None'], ['tabby', 'Tabby'], ['stripes', 'Stripes'], ['spots', 'Spots'], ['leopard', 'Leopard'], ['patches', 'Patches'], ['dots', 'Polka dots'], ['hearts', 'Hearts'], ['stars', 'Stars'], ['sparkle', 'Sparkles'], ['checker', 'Checker'], ['zigzag', 'Zigzag']];
      const X = [['none', 'None'], ['fur', 'Fur strands'], ['grain', 'Soft grain'], ['halftone', 'Halftone'], ['hatch', 'Hatching'], ['woven', 'Woven'], ['paper', 'Paper'], ['brush', 'Brush strokes']];
      el.appendChild(card('Pattern', 'Flat colours with a pattern printed on the fur. It moves with her.', controls([{ k: 'pattern', t: 'chips', o: P },
        { h: 'Pattern' }, { k: 'patAuto', l: 'Auto colour', t: 'check' }, { k: 'patColor', l: 'Colour', t: 'color' }, { k: 'patOpacity', l: 'Strength', t: 'range', min: .1, max: 1, step: .05 }, { k: 'patScale', l: 'Size', t: 'range', min: .4, max: 2.5, step: .05 }, { k: 'patAngle', l: 'Angle', t: 'range', min: -90, max: 90, step: 1 }, { end: 1 }], R,
        k => { if (k === 'patColor') R().patAuto = false; ch(); if (k === 'pattern' || k === 'patColor') render(); })));
      const t = card('Texture', 'A fine surface on top of the colour. Works with or without a pattern.', controls([{ k: 'texture', t: 'chips', o: X },
        { h: 'Texture' }, { k: 'texAmt', l: 'Strength', t: 'range', min: .05, max: 1, step: .05 }, { k: 'texScale', l: 'Size', t: 'range', min: .4, max: 3, step: .05 }, { k: 'texCream', l: 'Also on muzzle + belly', t: 'check' }, { end: 1 }], R, k => { ch(); if (k === 'texture') render(); }));
      t.style.marginTop = '14px'; el.appendChild(t);
    }
  }

  // ---- animations
  let animFilter = 'All';
  function anim(el) {
    const groups = ['All', 'Paws', 'Face', 'Ears', 'Moods'], off = new Set(C().behave.idleOff);
    el.innerHTML = head('Animations', `${Sc.CLIPS.length} animations. Press play to see one here and on your desktop. The switch keeps it in her idle rotation.`, '<button class="btn alt sm" id="shuffle">Surprise me</button>') +
      `<div class="tabs">${groups.map(g => `<button class="tab ${g === animFilter ? 'on' : ''}" data-g="${g}">${g}</button>`).join('')}</div><div class="anims" id="anims"></div>`;
    el.querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-g]'); if (b) { animFilter = b.dataset.g; render(); } };
    const list = Sc.CLIPS.filter(c => animFilter === 'All' || c[2] === animFilter);
    $('#anims').innerHTML = list.map(([k, l, g, pool]) => `<div class="anim"><span class="tag">${g}</span><b>${esc(l)}</b><div class="acts">
      <button class="play" data-play="${k}" aria-label="Play ${esc(l)}"><svg viewBox="0 0 10 10"><path d="M1 0l9 5-9 5z"/></svg></button>
      ${pool ? `<label class="idle">Idle <span class="sw" style="transform:scale(.8)"><input type="checkbox" data-pool="${pool}" ${off.has(pool) ? '' : 'checked'}><span></span></span></label>` : '<span class="idle">On demand</span>'}</div></div>`).join('');
    $('#anims').addEventListener('click', e => { const b = e.target.closest('[data-play]'); if (b) play(b.dataset.play); });
    $('#anims').addEventListener('change', e => { const i = e.target.closest('[data-pool]'); if (!i) return; const s = new Set(C().behave.idleOff); i.checked ? s.delete(i.dataset.pool) : s.add(i.dataset.pool); C().behave.idleOff = [...s]; save(); render(); });
    $('#anims').addEventListener('pointermove', e => { const a = e.target.closest('.anim'); if (a) { const r = a.getBoundingClientRect(); a.style.setProperty('--mx', (e.clientX - r.left) + 'px'); } });
    $('#shuffle').onclick = () => { const c = Sc.CLIPS[Math.floor(Math.random() * (Sc.CLIPS.length - 2))]; play(c[0]); toast('Playing: ' + c[1]); };
  }

  // ---- behaviour
  function scene(el) {
    const Sn = () => C().scene, T = Sc.SCENE_THEMES;
    el.innerHTML = head('Scene', 'Chair, keyboard, mouse, desk pad and a little desk buddy. A theme sets them all at once.');
    const sw = t => `<span class="dots"><i style="background:${t.kbCase}"></i><i style="background:${t.pad}"></i><i style="background:${t.accent}"></i></span>`;
    el.appendChild(card('Theme', 'Pick a look for the whole scene, then fine-tune anything below.', controls([{ k: 'theme', t: 'chips', o: Object.entries(T).map(([k, v]) => [k, v.label, sw(v)]).concat([['custom', 'Custom', '']]) }], Sn,
      () => { const t = T[Sn().theme]; if (t) { const { label, ...v } = t; Object.assign(Sn(), v); } save(); render(); })));
    const custom = () => { Sn().theme = 'custom'; save(); };
    const grid = document.createElement('div'); grid.className = 'grid g2'; grid.style.marginTop = '14px';
    grid.appendChild(card('Chair', '', controls([{ k: 'chair', t: 'chips', o: Sc.CHAIRS }, { k: 'chairMain', l: 'Main colour', t: 'color' }, { k: 'chairTrim', l: 'Trim colour', t: 'color' }], Sn, k => { custom(); if (k === 'chair') render(); })));
    grid.appendChild(card('Desk buddy', 'A tiny prop on the left of the pad.', controls([{ k: 'prop', t: 'chips', o: Sc.PROPS }], Sn, () => { custom(); render(); })));
    grid.appendChild(card('Keyboard + mouse', '', controls([{ k: 'kbCase', l: 'Keyboard case', t: 'color' }, { k: 'kbKey', l: 'Keys', t: 'color' }, { k: 'mouse', l: 'Mouse', t: 'color' }, { k: 'accent', l: 'Accent + key pop-ups', t: 'color' }], Sn, custom)));
    grid.appendChild(card('Desk pad', '', controls([{ k: 'pad', l: 'Pad colour', t: 'color' }], Sn, custom)));
    el.appendChild(grid);
  }
  function behave(el) {
    const Bh = () => C().behave, ch = () => { save(); };
    el.innerHTML = head('Behaviour', 'How she types, follows your mouse, idles and sleeps.');
    const grid = document.createElement('div'); grid.className = 'grid g2';
    grid.appendChild(card('Hands', 'Mouse + WASD is the gamer pose: one paw on the mouse, one on the keys.', controls([{ k: 'hands', t: 'seg', o: [['mouse', 'Mouse + WASD'], ['both', 'Both hands'], ['left', 'Left only'], ['right', 'Right only']] },
      { k: 'follow', l: 'Follow my mouse', t: 'check' }, { k: 'keyFx', l: 'Key pop-ups', t: 'check' }, { k: 'mouseFx', l: 'Click + scroll pop-ups', t: 'check' }], Bh, ch)));
    grid.appendChild(card('Idle + sleep', 'When you stop typing she plays animations, then gets bored, then naps.', controls([{ k: 'idleVar', l: 'Idle animations', t: 'check' }, { k: 'autoSleep', l: 'Fall asleep', t: 'check' },
      { k: 'sleepMin', l: 'Sleep after (min)', t: 'range', min: .5, max: 30, step: .5 }, { k: 'sleepStyle', l: 'Sleeping style', t: 'select', o: [['random', 'Surprise me'], ['nod', 'Nodding off'], ['droop', 'Head down'], ['tilt', 'Tilted snore'], ['bubble', 'Snot bubble'], ['paws', 'On her paws'], ['smile', 'Sweet dreams']] },
      { k: 'speed', l: 'Animation speed', t: 'range', min: .5, max: 1.5, step: .05 }], Bh, ch)));
    grid.appendChild(card('Pick her up', 'Grab her head or an ear and drag. She swings, keeps the keyboard and mouse, and falls when you let go.', controls([{ k: 'grab', l: 'Grab animations', t: 'check' }, { k: 'fall', l: 'Fall to the bottom of the screen', t: 'check' }], Bh, ch)));
    el.appendChild(grid);
  }

  // ---- layout
  let LY = { x: 0, y: 0, scale: 1, catShown: true };
  B.onLayout(u => { LY = { ...LY, ...u }; if (u.scale != null) showSize(u.scale, false); syncCatPill(); if (cur === 'layout') { const s = $('#scaleR'); if (s && !u.drag) { s.value = LY.scale; pct(s); $('#scaleV').textContent = Math.round(LY.scale * 100) + '%'; } } });
  function syncCatPill() { const p = $('#catToggle'); p.classList.toggle('on', LY.catShown !== false); p.querySelector('span').textContent = LY.catShown !== false ? 'Companion on' : 'Companion off'; }
  $('#catToggle').onclick = () => { LY.catShown = LY.catShown === false; B.layout('toggleCat', LY.catShown); syncCatPill(); };
  syncCatPill();
  async function layout(el) {
    const Ly = () => S.layout;
    el.innerHTML = head('Layout', 'Where she sits on your screen and how she behaves as a window.');
    const grid = document.createElement('div'); grid.className = 'grid g2';
    const size = card('Size + position', '', null);
    size.insertAdjacentHTML('beforeend', `<div class="row"><label>Size</label><div class="ctl"><input type="range" id="scaleR" min=".3" max="2.5" step=".05" value="${sizeR.value}"><span class="val" id="scaleV">${Math.round(sizeR.value * 100)}%</span></div></div>
      <div class="row" style="align-items:flex-start;margin-top:8px"><label>Snap to</label><div class="ctl"><div class="pos9">${['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'].map(p => `<button data-pos="${p}" aria-label="${p}"></button>`).join('')}</div></div></div>
      <div class="row" style="align-items:flex-start;margin-top:6px"><label>Nudge</label><div class="ctl"><div class="nudge"><span></span><button data-n="0,-10" aria-label="Up">↑</button><span></span><button data-n="-10,0" aria-label="Left">←</button><span></span><button data-n="10,0" aria-label="Right">→</button><span></span><button data-n="0,10" aria-label="Down">↓</button></div></div></div>
      <div class="row"><label>Display</label><div class="ctl"><select id="disp"></select></div></div>
      <div class="row"><label></label><div class="ctl"><button class="btn ghost sm" id="lyReset">Reset position + size</button></div></div>`);
    grid.appendChild(size);
    grid.appendChild(card('Window', '', controls([{ k: 'onTop', l: 'Always on top', t: 'check' }, { k: 'clickThrough', l: 'Click-through', t: 'check' }, { k: 'lock', l: 'Lock position', t: 'check' }, { k: 'opacity', l: 'Opacity', t: 'range', min: .2, max: 1, step: .05 }], Ly, () => save())));
    const gs = card('Green screen', 'For chroma key in OBS. Ctrl+Shift+G toggles it too.', controls([{ k: 'greenscreen', l: 'Green background', t: 'check' }], () => S.ui, () => save()));
    grid.appendChild(gs);
    el.appendChild(grid);
    const sr = $('#scaleR'); pct(sr); let st = null;
    sr.oninput = () => { pct(sr); $('#scaleV').textContent = Math.round(sr.value * 100) + '%'; showSize(+sr.value, true); };
    el.querySelectorAll('[data-pos]').forEach(b => b.onclick = () => B.layout('preset', b.dataset.pos));
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { const [dx, dy] = b.dataset.n.split(',').map(Number); B.layout('nudge', { dx, dy }); });
    $('#lyReset').onclick = () => B.layout('reset');
    const ds = await B.displays(); const sel = $('#disp'); if (sel) { sel.innerHTML = ds.map((d, i) => `<option value="${i}">${esc(d)}</option>`).join(''); sel.onchange = () => B.layout('display', +sel.value); }
  }

  // ---- achievements
  const TROPHY = '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>';
  function progress(el) {
    const c = ctx(), L = c.level, a = Sc.xpFor(L), b = Sc.xpFor(L + 1), f = (c.xp - a) / (b - a), R = 52, P = 2 * Math.PI * R;
    el.innerHTML = head('Achievements', 'Everything started again from zero in 5.0, and they are much harder now. 1 XP per key press or click.') + `
      <section class="card" style="display:flex;gap:22px;align-items:center"><div class="ring"><svg viewBox="0 0 120 120"><defs><linearGradient id="lg"><stop offset="0" stop-color="#8b6cff"/><stop offset="1" stop-color="#ff8fb1"/></linearGradient></defs>
        <circle class="bgc" cx="60" cy="60" r="${R}"/><circle class="fg" cx="60" cy="60" r="${R}" stroke-dasharray="${P}" stroke-dashoffset="${P * (1 - f)}"/></svg><div class="c"><div><b>${L}</b><small>LEVEL</small></div></div></div>
        <div style="flex:1" class="grid g3"><div class="stat"><span class="n">${fmt(c.xp)}</span><span class="l">XP since 5.0</span></div><div class="stat"><span class="n">${fmt(b - c.xp)}</span><span class="l">to level ${L + 1}</span></div><div class="stat"><span class="n">${Object.keys(S.progress.done).length}/${Sc.CHALLENGES.length}</span><span class="l">unlocked</span></div></div></section>
      <div class="grid g2" style="margin-top:14px">${Sc.CHALLENGES.map(([id, name, desc, fn]) => { const [cur, goal] = fn(c), done = !!S.progress.done[id], p = Math.min(1, cur / goal);
        return `<div class="ach ${done ? 'done' : ''}"><div class="ic">${TROPHY}</div><div class="tx"><b>${esc(name)}</b><p>${esc(desc)}</p><div class="pbar"><i style="width:${(p * 100).toFixed(1)}%"></i></div><span class="pct">${done ? 'Unlocked' : fmt(Math.min(cur, goal)) + ' / ' + fmt(goal)}</span></div></div>`; }).join('')}</div>`;
  }

  // ---- settings
  let UPD = null;
  const UM = { idle: 'Not checked yet.', checking: 'Checking for updates…', latest: 'You have the latest version.', ready: 'Update downloaded. Restart to install.', unconfigured: 'Updates are not set up in this build.', dev: 'Updates only work in the installed Windows app.', error: 'Could not check for updates.' };
  function settings(el) {
    el.innerHTML = head('Settings', 'App, updates, shortcuts and resets.');
    const grid = document.createElement('div'); grid.className = 'grid g2';
    grid.appendChild(card('App', '', controls([{ k: 'loginItem', l: 'Start with Windows', t: 'check' }, { k: 'autoUpdate', l: 'Download updates automatically', t: 'check' }], () => S.app, () => save())));
    grid.appendChild(card('Look of this window', '', controls([{ k: 'theme', l: 'Theme', t: 'seg', o: [['dark', 'Dark'], ['light', 'Light']] }], () => S.ui, () => { theme(); save(); })));
    const up = card('Updates', '', null); up.insertAdjacentHTML('beforeend', `<p id="updMsg" style="color:var(--dim);margin:0 0 10px"></p><div style="display:flex;gap:8px"><button class="btn ghost sm" id="bUpd">Check now</button><button class="btn sm" id="bUpdGo" style="display:none">Restart + install</button></div>`); grid.appendChild(up);
    const ks = card('Shortcuts', '', null); ks.insertAdjacentHTML('beforeend', `<table class="keys">${[['Show / hide this window', 'Ctrl+Shift+U'], ['Show / hide the cat', 'Ctrl+Shift+H'], ['Green screen on / off', 'Ctrl+Shift+G'], ['Bigger / smaller', 'Ctrl+Shift+Plus / Minus'], ['Quit', 'Ctrl+Shift+Q']].map(([d, k]) => `<tr><td>${d}</td><td>${k.split(' / ').map(x => `<kbd>${esc(x)}</kbd>`).join(' / ')}</td></tr>`).join('')}</table>`); grid.appendChild(ks);
    const rs = card('Reset', 'Achievements are never reset from here.', null); rs.insertAdjacentHTML('beforeend', `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost sm" id="rsCat">Reset her look</button><button class="btn danger sm" id="rsAll">Reset all settings</button><button class="btn danger sm" id="quit">Quit app</button></div>`); grid.appendChild(rs);
    const ab = card('About', '', null); ab.insertAdjacentHTML('beforeend', `<p style="color:var(--dim);margin:0">Streamies Studio <span id="verA"></span> by Majid Shazad. Your keys and mouse only animate the cat on this computer: nothing is stored or sent anywhere.</p>`); grid.appendChild(ab);
    el.appendChild(grid);
    $('#bUpd').onclick = () => B.update.check(); $('#bUpdGo').onclick = () => B.update.install();
    $('#rsCat').onclick = () => { const id = C().id; S.cats[0] = Sc.defaultState().cats[0]; S.cats[0].id = id; save(); toast('Her look is back to the original'); };
    $('#rsAll').onclick = () => { if (!confirmIn($('#rsAll'))) return; const p = S.progress; S = Sc.defaultState(); S.progress = p; save(); theme(); B.layout('reset'); render(); toast('All settings reset'); };
    $('#quit').onclick = () => { if (confirmIn($('#quit'))) B.quit(); };
    renderUpd(UPD);
  }
  const confirmIn = b => { if (b.dataset.sure) return true; b.dataset.sure = 1; const t = b.textContent; b.textContent = 'Click again to confirm'; setTimeout(() => { delete b.dataset.sure; b.textContent = t; }, 3000); return false; };
  function renderUpd(u) {
    if (!u) return; UPD = u; $('#ver').textContent = 'v' + u.version; const va = $('#verA'); if (va) va.textContent = 'v' + u.version;
    const m = $('#updMsg'); if (!m) return; let t = UM[u.state] || '';
    if (u.state === 'downloading') t = 'Downloading v' + u.latest + '… ' + u.percent + '%'; if (u.state === 'ready') t = 'v' + u.latest + ' is ready. Restart to install.'; if (u.state === 'error' && u.msg) t += ' (' + u.msg + ')';
    m.textContent = t; $('#bUpdGo').style.display = u.state === 'ready' ? '' : 'none'; $('#bUpd').disabled = ['checking', 'downloading', 'ready', 'unconfigured', 'dev'].includes(u.state);
  }
  B.update.get().then(renderUpd); B.update.onStatus(renderUpd);

  // ---------------------------------------------------------------- title bar
  $$('[data-win]').forEach(b => b.onclick = () => b.dataset.win === 'close' ? B.hide() : B.win(b.dataset.win));
  addEventListener('keydown', e => { if (e.altKey && /^[1-8]$/.test(e.key)) go(PAGES[+e.key - 1][0]); });

  go('home'); checkDone(true);
  if (up.fresh) toast('Welcome to Streamies Studio 5: a brand-new cat');
  window.Panel = { get state() { return S; }, go, play };
})();
