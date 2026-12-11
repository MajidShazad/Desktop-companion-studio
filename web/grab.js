/* Streamies Studio — pick her up. Grab the head (scruff) or an ear and she lifts out of her chair, hanging from that point:
   the body swings with gravity, legs dangle, and she keeps the mouse in one paw and the keyboard in the other. Let go and
   she falls (on the desktop: to the bottom of the screen), lands with a squash, reacts, the desk pops back in and she puts
   the keyboard and mouse back. Hovering over her gets small ear / tail / eye reactions. */
(() => {
  const NC = window.NewCat; if (!NC) return;
  const { svg, el, ST } = NC, $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, rnd = (a, b) => a + Math.random() * (b - a);
  const eOut = t => 1 - (1 - t) * (1 - t), pick = a => a[Math.floor(Math.random() * a.length)];
  const world = $('Layer_1'), stage = $('stage');

  // carried things get a wrapper so their own transforms keep working
  const wrap = (id, wid) => { const e = $(id), g = el('g', { id: wid }); e.before(g); g.appendChild(e); return g; };
  const kbC = wrap('keyboard', 'kbCarry'), msC = wrap('mouseG', 'msCarry');
  const KB_HOME = [1101, 1400], MS_HOME = [585, 1405];
  const scenery = () => [$('pad'), $('chair'), $('deskProp')].filter(Boolean);
  const feet = [...document.querySelectorAll('#body .feet')], HIPS = [[906, 1425], [1150, 1428]];

  const pt = (cx, cy) => { const m = svg.getScreenCTM(); if (!m) return [0, 0]; const p = new DOMPoint(cx, cy).matrixTransform(m.inverse()); return [p.x, p.y]; };
  const G = { on: false };     // grab state lives here; ST.grab mirrors it for the other modules
  let api = null, enabled = true, fallOn = true;

  const HOLD = {
    head: ['calm', 'grumpy', 'happy', 'scared'],
    ear: ['ow', 'annoyed', 'tearful'],
  };
  const LAND = ['dizzy', 'grumpy', 'proud', 'ouch', 'giggle'];

  // ---------------------------------------------------------------- start / move / end
  let down = null;
  function partAt(e) {
    const t = e.target; if (!t || !t.closest) return null;
    if (t.closest('#earLG')) return 'earL'; if (t.closest('#earRG')) return 'earR';
    if (t.closest('#headG,#pawTopL,#pawTopR')) return 'head';
    if (t.closest('#bodyG,#armL,#armR,#tail')) return 'head';          // body: she is lifted by the scruff
    return null;                                                        // desk, chair, keyboard: just move the window
  }
  function onDown(e) {
    if (e.button !== 0 || G.on && G.phase !== 'setup') return;
    const part = partAt(e);
    if (!api && !part) return;                                          // preview: only the cat can be picked up
    e.stopImmediatePropagation(); stage.setPointerCapture(e.pointerId);
    down = { part, x: e.clientX, y: e.clientY, sx: e.screenX, sy: e.screenY, moved: false, t: performance.now() };
    if (api) api.drag('start', e.screenX, e.screenY);
  }
  function onMove(e) {
    if (!down) { hover(e); return; }
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    if (api) api.drag('move', e.screenX, e.screenY);
    if (!down.moved && Math.hypot(dx, dy) > 6) { down.moved = true; if (down.part && enabled) begin(down.part, down.x, down.y); }
    if (G.on && G.phase === 'hold') {
      const sx = api ? e.screenX : e.clientX, sy = api ? e.screenY : e.clientY, now = performance.now();
      if (G.last) { const dtm = Math.max(8, now - G.last.t), vx = (sx - G.last.x) / dtm, vy = (sy - G.last.y) / dtm; G.push += (vx - G.vx) * 3.2; G.lift += (vy - G.vy) * 2; G.vx = vx; G.vy = vy; G.speed = lerp(G.speed, Math.hypot(vx, vy), .2); }
      G.last = { x: sx, y: sy, t: now };
      if (!api) { const p = pt(e.clientX, e.clientY); G.off = [p[0] - G.pivot0[0], Math.min(p[1] - G.pivot0[1], 40)]; }
    }
  }
  function onUp(e) {
    if (!down) return; const d = down; down = null;
    if (api) api.drag('end', e.screenX, e.screenY);
    if (G.on && G.phase === 'hold') release();
    else if (!d.moved && d.part) pet(d.part);
  }

  function begin(part, cx, cy) {
    const kind = part === 'head' ? 'head' : 'ear', side = part === 'earL' ? 'L' : part === 'earR' ? 'R' : null;
    let pv = pt(cx, cy); if (kind === 'ear') { const b = $('ear' + side + 'G').getBBox(); pv = [b.x + b.width / 2, b.y + b.height * .25]; }
    Object.assign(G, { on: true, phase: 'hold', kind, side, v: pick(HOLD[kind]), pivot0: pv, pivot: pv, ang: 0, angV: 0, push: 0, lift: 0, vx: 0, vy: 0, speed: 0, last: null, t: 0, legs: 0, carry: 0, desk: 1, off: [0, 0], vyF: 0, fallD: 0, sq: 0, dizzy: 0 });
    ST.grab = G; NC.resetPaws(); ST.clip = null; NC.wake(); ST.lastInput = performance.now();
    if (NC.tail && NC.tail.flick) NC.tail.flick(2);
  }
  function release() {
    G.phase = 'fall'; G.t = 0; G.vyF = 0; G.fallD = 0;
    if (api && fallOn) {
      const lowest = (() => { const m = svg.getScreenCTM(); return m ? new DOMPoint(1021, 1565).matrixTransform(m).y : innerHeight; })();
      const bottom = (screen.availTop || 0) + screen.availHeight;
      G.fallTo = Math.max(0, bottom - (window.screenY + lowest)); api.drag('start', 0, 0);
    } else G.fallTo = api ? 0 : null;
  }
  function land() { G.phase = 'land'; G.t = 0; G.v = pick(LAND); G.sq = 1; if (api && G.fallTo > 0) api.drag('end', 0, G.fallD); }

  // ---------------------------------------------------------------- per-frame: physics + pose
  function tick(pose, dt) {
    if (!G.on) return hoverPose(pose, dt);
    G.t += dt; const s = dt / 16.7;
    let P = {};
    if (G.phase === 'hold') {
      // pendulum from the grab point: gravity pulls her straight down, moving the mouse swings her
      G.angV += (-Math.sin(G.ang * Math.PI / 180) * 1.4 - G.angV * .08) * s + G.push * 1.6; G.push *= .5; G.ang = clamp(G.ang + G.angV * s, -55, 55);
      G.legs = Math.min(1, G.legs + dt / 260); G.carry = Math.min(1, G.carry + dt / 320); G.desk = Math.max(0, G.desk - dt / 220);
      G.dizzy = clamp(G.dizzy + (G.speed > 1.6 ? dt / 900 : -dt / 1500), 0, 1);
      P = holdFace(G.dizzy > .7 ? 'dizzy' : G.v);
    } else if (G.phase === 'fall') {
      G.ang *= Math.pow(.9, s); G.angV = 0; G.vyF += 1.25 * s; G.fallD += G.vyF * s;
      if (api && G.fallTo > 0) { const d = Math.min(G.fallTo, G.fallD * 1.3); api.drag('move', 0, d); if (d >= G.fallTo) land(); }
      else if (!api) { G.off[1] = Math.min(0, G.off[1] + G.vyF * s * 2.2); if (G.off[1] >= 0) land(); }
      else if (G.t > 220) land();
      P = { eyes: { pupil: .6 }, mouth: 'o', mouthOpen: 1, ears: { L: [-14, -16], R: [-14, -16] }, props: { sweat: 1 } };
    } else if (G.phase === 'land') {
      G.sq = Math.max(0, G.sq - dt / 260); G.ang *= .8; if (!api) G.off = [lerp(G.off[0], 0, Math.min(1, dt / 300)), 0];
      G.legs = Math.max(0, G.legs - dt / 700); G.desk = Math.min(1, Math.max(0, (G.t - 500) / 450));
      P = landFace(G.v, G.t);
      if (G.t > 1500) { G.phase = 'setup'; G.t = 0; }
    } else if (G.phase === 'setup') {
      G.desk = 1; G.legs = 0; G.off = [0, 0]; G.carry = Math.max(0, 1 - G.t / 700);
      P = { eyes: { look: [0, 12] }, mouth: G.t > 500 ? 'smile' : 'w' };
      if (G.t > 800) { G.on = false; ST.grab = null; NC.resetPaws(); applyScene(); return pose; }
    }
    // carried keyboard + mouse, paws holding them at her sides
    const c = eOut(G.carry);
    if (c > 0) {
      const L = [lerp(MS_HOME[0], 770, c), lerp(MS_HOME[1], 1340, c)], R = [lerp(KB_HOME[0], 1275, c), lerp(KB_HOME[1], 1345, c)];
      const wig = G.phase === 'hold' ? Math.sin(G.t / 140) * 6 * G.legs : 0;
      P.paws = { L: { P: [L[0], L[1] + wig], pose: 'front', v: 'a', rot: 14 * c, lift: 0, curl: .5 * c, sq: 1, toes: [.3, .3, .3, .3].map(x => x * c) }, R: { P: [R[0], R[1] - wig], pose: 'front', v: 'b', rot: -14 * c, lift: 0, curl: .5 * c, sq: 1, toes: [.3, .3, .3, .3].map(x => x * c) } };
      setCarry(kbC, KB_HOME, [R[0] + 40 * c, R[1] + 90 * c], -78 * c, lerp(1, .55, c));
      setCarry(msC, MS_HOME, [L[0] - 10 * c, L[1] + 30 * c], 24 * c, lerp(1, .85, c));
    } else { kbC.removeAttribute('transform'); msC.removeAttribute('transform'); }
    // body squash on landing, stretch while hanging
    P.body = { ...(P.body || {}), sq: G.phase === 'land' ? -1.4 * G.sq : 1.5 * G.legs * (G.phase === 'hold' ? 1 : 0) };
    // legs
    const kick = G.v === 'happy' || G.phase === 'fall' ? 1 : .25;
    feet.forEach((f, i) => { f.style.display = G.legs > .02 ? '' : 'none'; const a = Math.sin(G.t / (G.phase === 'fall' ? 70 : 220) + i * 2.1) * 14 * kick * G.legs - G.angV * 1.2, h = HIPS[i];
      f.setAttribute('transform', `translate(0 ${(-60 + 60 * G.legs).toFixed(1)}) rotate(${a.toFixed(1)} ${h[0]} ${h[1]})`); f.setAttribute('opacity', Math.min(1, G.legs * 1.5).toFixed(2)); });
    // the world: swing round the grab point (+ the preview's own lift / fall)
    const pv = G.pivot, T = `translate(${G.off[0].toFixed(1)} ${G.off[1].toFixed(1)}) rotate(${G.ang.toFixed(2)} ${pv[0].toFixed(1)} ${pv[1].toFixed(1)})`;
    world.setAttribute('transform', T); ST.worldT = T;
    for (const e of scenery()) { const k = eOut(G.desk); e.setAttribute('opacity', k.toFixed(2)); e.setAttribute('transform', k < 1 ? `translate(1021 1400) scale(${(.6 + .4 * k).toFixed(3)}) translate(-1021 -1400)` : ''); }
    if (!G.on) return pose;
    return NC.merge(pose, P);
  }
  function setCarry(g, home, to, rot, sc) { g.setAttribute('transform', `translate(${to[0].toFixed(1)} ${to[1].toFixed(1)}) rotate(${rot.toFixed(1)}) scale(${sc.toFixed(3)}) translate(${-home[0]} ${-home[1]})`); }
  function applyScene() { world.removeAttribute('transform'); ST.worldT = ''; kbC.removeAttribute('transform'); msC.removeAttribute('transform'); feet.forEach(f => { f.style.display = 'none'; f.removeAttribute('transform'); }); for (const e of scenery()) { e.removeAttribute('opacity'); e.removeAttribute('transform'); } }

  function holdFace(v) {
    const sd = G.side, ear = sd ? { [sd]: [-16, -24] } : { L: [18, 12], R: [18, 12] }, roll = sd ? (sd === 'L' ? -10 : 10) : 0;
    const F = {
      calm: { eyes: { lid: .5 }, mouth: 'w', props: { blush: .6 }, ears: ear },
      grumpy: { eyes: { lid: .42, tilt: 12, look: [10, 4] }, mouth: 'pout', props: { anger: 1 }, ears: { L: [26, 6], R: [26, 6] } },
      happy: { eyes: { closed: 'happy' }, mouth: 'cat3open', props: { blush: 1 }, ears: ear },
      scared: { eyes: { pupil: .55 }, mouth: 'wavy', props: { sweat: 1 }, ears: { L: [24, 8], R: [24, 8] } },
      ow: { eyes: { closed: 'sleep', which: sd || 'both' }, mouth: 'wavy', props: { sweat: 1 }, ears: ear },
      annoyed: { eyes: { lid: .4, tilt: 14, look: [sd === 'L' ? -14 : 14, -8] }, mouth: 'frown', props: { anger: 1 }, ears: ear },
      tearful: { eyes: { lid: .32, pupil: 1.12, look: [0, -10] }, mouth: 'frown', props: { sweat: 1, sparkle: 1 }, ears: ear },
      dizzy: { eyes: { closed: 'sleep' }, mouth: 'wavy', props: { question: 1 }, ears: { L: [20, 30], R: [20, 30] } },
    }[v] || {};
    return { ...F, head: { roll: roll + Math.sin(G.t / 180) * 2 } };
  }
  function landFace(v, t) {
    const q = t / 1500;
    const F = {
      dizzy: { eyes: { closed: 'sleep' }, mouth: 'wavy', props: { question: q > .2 ? 1 : 0 }, head: { roll: Math.sin(t / 120) * 9 * (1 - q) }, ears: { L: [16, 30], R: [16, 30] } },
      grumpy: { eyes: { lid: .45, tilt: 14 }, mouth: 'pout', props: { anger: 1 }, ears: { L: [30, 8], R: [30, 8] } },
      proud: { eyes: { closed: 'happy' }, mouth: 'smile', props: { sparkle: 1, blush: .6 }, head: { y: -10 * Math.abs(Math.sin(t / 200)) } },
      ouch: { eyes: { closed: 'sleep', which: 'L' }, mouth: 'frown', props: { sweat: 1 }, ears: { L: [10, 40], R: [6, 20] } },
      giggle: { eyes: { closed: 'happy' }, mouth: 'cat3open', props: { blush: 1 }, head: { y: -12 * Math.abs(Math.sin(t / 140)) } },
    }[v];
    return F || {};
  }

  // ---------------------------------------------------------------- hover + pet: small reactions, never more than one at a time
  let H = null, coolUntil = 0;
  const HOVER = ['earTwitch', 'tail', 'eyes', 'slowBlink', 'purr', 'earsBack'];
  function hover(e) {
    const now = performance.now(), part = partAt(e); if (!part || now < coolUntil || G.on || ST.sleep > .5 || ST.clip) return;
    coolUntil = now + rnd(2200, 3600);
    const k = pick(HOVER), side = pt(e.clientX, e.clientY)[0] < 1021 ? 'L' : 'R';
    H = { k, side, t: 0, dur: k === 'slowBlink' ? 1400 : k === 'purr' ? 1800 : 900 };
    if (k === 'tail' && NC.tail && NC.tail.flick) NC.tail.flick(1.6);
    if (k === 'earTwitch') NC.play(side === 'L' ? 'earFlickL' : 'earFlickR', true);
  }
  function pet(part) { H = { k: part === 'head' ? 'purr' : 'earsBack', side: part === 'earL' ? 'L' : 'R', t: 0, dur: 1800 }; ST.lastInput = performance.now(); NC.wake(); if (NC.tail && NC.tail.flick) NC.tail.flick(1); }
  function hoverPose(pose, dt) {
    if (!H) return pose; H.t += dt; const q = H.t / H.dur, w = Math.sin(Math.min(1, q) * Math.PI); if (q >= 1) { H = null; return pose; }
    const P = {};
    if (H.k === 'eyes') P.eyes = { pupil: 1 + .18 * w, look: [H.side === 'L' ? -14 * w : 14 * w, -4 * w] };
    if (H.k === 'slowBlink') P.eyes = { lid: .85 * w, look: [0, 0] };
    if (H.k === 'purr') { P.eyes = { lid: .55 * w }; P.props = { blush: .7 * w }; if (w > .3) P.mouth = 'smile'; P.head = { roll: Math.sin(H.t / 160) * 3 * w, y: -4 * w }; }
    if (H.k === 'earsBack') P.ears = { L: [20 * w, 8 * w], R: [20 * w, 8 * w] };
    return NC.merge(pose, P);
  }

  NC.pre.push(tick);
  stage.addEventListener('pointerdown', onDown, true);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp); stage.addEventListener('pointercancel', onUp);
  NC.grab = { attach(a) { api = a || null; }, set(o) { if (o) { enabled = o.grab !== false; fallOn = o.fall !== false; } }, get on() { return G.on; } };
})();
