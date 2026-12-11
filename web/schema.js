/* Streamies Studio 5 — shared schema: defaults, presets, animation list, levels and achievements.
   Loaded by the control panel and the overlay so both agree on every setting. */
(function (root) {
  const look = { variant: 'tuxedo', fur: '#2B282C', cream: '#FCECDC', pink: '#EF8978', pad: '#F9AAA8', eye: '#62CA38',
    eyeStyle: 'design', eyeSize: 1, eyeSpace: 0, eyeY: 0, eyeTilt: 0, irisSize: 1, irisDark: .55, irisGrad: .6, irisTex: 0, outline: 1,
    pupil: 'round', pupilSize: .72, pupilW: 1, pupilColor: '#180E0D', sclera: false, scleraColor: '#ffffff', hl: 2, hlSize: 1, hlX: -.35, hlY: .4, hlFixed: true,
    lash: 'none', lashLen: 1, lashW: 1, lashColor: '#180E0D',
    headType: 'round', headScale: .9, bodyType: 'normal', bodyW: 1, bodyH: 1, armStraight: .25, breathMode: 'normal', breathDepth: 1 };
  const tail = { on: true, style: 'classic', length: 1, thick: 1, taper: .5, curl: 1, sway: .6, speed: 1, fluff: 0, base: '#2B282C', tip: '#FCECDC', tipLen: .16, stripes: 0, stripeCol: '#5a5560', side: 'right', x: 0, y: 0, react: true };
  const sil = { on: true, color: '#ffffff', thick: 16, x: 0, y: 0, rot: 0, scale: 1, opacity: 1, desk: false, ink: 0, inkAll: 1 };
  const SCENE_THEMES = {
    classic: { label: 'Classic', chair: 'office', chairMain: '#5b6270', chairTrim: '#8a93a3', accent: '#62FF38', kbCase: '#3A3640', kbKey: '#FFFFFF', mouse: '#2B282C', pad: '#E2995C', prop: 'mug' },
    gamer: { label: 'Gamer RGB', chair: 'gaming', chairMain: '#1c1c24', chairTrim: '#2c2c38', accent: '#39ff14', kbCase: '#16161c', kbKey: '#3a3a48', mouse: '#16161c', pad: '#1d1d26', prop: 'can' },
    kawaii: { label: 'Kawaii', chair: 'egg', chairMain: '#ffb3cf', chairTrim: '#fff0f6', accent: '#ff5fa8', kbCase: '#ffb3cf', kbKey: '#fff6fa', mouse: '#ffc8dc', pad: '#c9b6ff', prop: 'boba' },
    luxury: { label: 'Luxury', chair: 'luxury', chairMain: '#7a1f2b', chairTrim: '#5c1520', accent: '#f2c14e', kbCase: '#5a3a22', kbKey: '#fff8e7', mouse: '#2b1d14', pad: '#1f4d3a', prop: 'candle' },
    ocean: { label: 'Ocean', chair: 'office', chairMain: '#2b4c7e', chairTrim: '#5d86c2', accent: '#38d6ff', kbCase: '#2b4c7e', kbKey: '#eaf6ff', mouse: '#2b4c7e', pad: '#57b6d9', prop: 'plant' },
    retro: { label: 'Retro', chair: 'wooden', chairMain: '#b77a45', chairTrim: '#8a5530', accent: '#ff8a3d', kbCase: '#d9cfb8', kbKey: '#efe8d6', mouse: '#d9cfb8', pad: '#e07a3f', prop: 'books' },
    royal: { label: 'Royal', chair: 'throne', chairMain: '#5b2a86', chairTrim: '#e0b03a', accent: '#b98cff', kbCase: '#2a2350', kbKey: '#d9ceff', mouse: '#2a2350', pad: '#3b2f6b', prop: 'cactus' },
  };
  const CHAIRS = [['none', 'None'], ['office', 'Office'], ['gaming', 'Gaming'], ['luxury', 'Luxury'], ['wooden', 'Wooden'], ['egg', 'Egg'], ['throne', 'Throne']];
  const PROPS = [['none', 'None'], ['mug', 'Mug'], ['plant', 'Plant'], ['cactus', 'Cactus'], ['duck', 'Duck'], ['boba', 'Boba'], ['donut', 'Donut'], ['candle', 'Candle'], ['can', 'Energy can'], ['books', 'Books']];
  const scene = { theme: 'classic', chair: 'office', chairMain: '#5b6270', chairTrim: '#8a93a3', accent: '#62FF38', kbCase: '#3A3640', kbKey: '#FFFFFF', mouse: '#2B282C', pad: '#E2995C', prop: 'mug' };
  const skin = { pattern: 'none', patAuto: true, patColor: '#1c1a1e', patScale: 1, patAngle: 0, patOpacity: .55, texture: 'none', texAmt: .35, texScale: 1, texCream: false };
  const behave = { hands: 'mouse', follow: true, idleVar: true, idleOff: [], autoSleep: true, sleepMin: 2, sleepStyle: 'random', speed: 1, keyFx: true, mouseFx: true, grab: true, fall: true };

  const VARIANTS = {
    tuxedo: ['Tuxedo', '#2B282C', '#FCECDC', '#EF8978', '#F9AAA8', '#62CA38'], orange: ['Orange tabby', '#E0873A', '#FFF4E6', '#F28E7C', '#F7A29A', '#E8B33A'],
    grey: ['Silver grey', '#8A919C', '#F4F4F2', '#EFA1A0', '#F5B5B5', '#5DB8EE'], white: ['Snow white', '#F1EDE7', '#FFFFFF', '#F7A8AE', '#FFC2C6', '#69C6FF'],
    siamese: ['Cream point', '#E6D5BE', '#FFF8EE', '#E8A598', '#F2B5A8', '#4FA9F0'], brown: ['Chocolate', '#7A4E33', '#F6E3CC', '#E99A86', '#F3B19E', '#9CCC3A'],
    panther: ['Black panther', '#18171C', '#2C2A33', '#7A4A52', '#4A3A44', '#F2C94C'], pink: ['Bubblegum', '#F4A6C8', '#FFEAF4', '#FF7FAF', '#FFC0DA', '#9B6CFF'],
    mint: ['Mint', '#8FD3C1', '#F0FFF9', '#F49AA6', '#FFC2C8', '#FF8A65'],
  };
  const EYES = {
    design: ['Original', {}],
    cute: ['Cute', { irisSize: 1, irisGrad: .5, irisTex: 0, pupil: 'round', pupilSize: .74, pupilW: 1, sclera: false, hl: 3, hlSize: 1.25, hlX: -.35, hlY: .42, outline: 1 }],
    anime: ['Anime', { irisSize: 1, irisGrad: .95, irisDark: .75, irisTex: .2, pupil: 'oval', pupilSize: .62, pupilW: .62, sclera: false, hl: 3, hlSize: 1.1, hlX: -.4, hlY: .5, outline: 1.3, lash: 'anime' }],
    realistic: ['Realistic', { irisSize: .66, irisGrad: .7, irisDark: .6, irisTex: 1, pupil: 'slit', pupilSize: .8, pupilW: .3, sclera: true, hl: 1, hlSize: .6, hlX: -.3, hlY: .45, outline: .9 }],
    sparkle: ['Sparkle', { irisSize: 1, irisGrad: .7, irisTex: 0, pupil: 'star', pupilSize: .7, pupilW: 1, sclera: false, hl: 2, hlSize: .9, hlX: -.4, hlY: .45, outline: 1 }],
    love: ['Love struck', { irisSize: 1, irisGrad: .5, irisTex: 0, pupil: 'heart', pupilSize: .72, pupilW: 1, pupilColor: '#d9305a', sclera: false, hl: 2, hlSize: .9, outline: 1 }],
    button: ['Button', { irisSize: 0, pupil: 'round', pupilSize: .78, pupilW: 1, sclera: false, hl: 1, hlSize: .8, hlX: -.3, hlY: .4, outline: 1 }],
    sleepy: ['Sleepy', { irisSize: 1, irisGrad: .4, pupil: 'round', pupilSize: .55, pupilW: 1, sclera: false, hl: 1, hlSize: .7, outline: 1, lash: 'bottom' }],
    cat: ['Cat slit', { irisSize: 1, irisGrad: .8, irisDark: .7, irisTex: .5, pupil: 'slit', pupilSize: .86, pupilW: .26, sclera: false, hl: 2, hlSize: .8, hlX: -.35, hlY: .45, outline: 1.1 }],
  };
  const PUPILS = [['round', 'Round'], ['oval', 'Tall oval'], ['slit', 'Cat slit'], ['star', 'Star'], ['heart', 'Heart'], ['diamond', 'Diamond'], ['button', 'Button ring']];
  const LASHES = [['none', 'None'], ['classic', 'Classic'], ['flirty', 'Flirty top'], ['long', 'Long curl'], ['anime', 'Anime spikes'], ['bottom', 'Bottom'], ['both', 'Top + bottom']];
  const HEADS = [['round', 'Round'], ['wide', 'Wide'], ['tall', 'Tall oval'], ['chubby', 'Chubby cheeks'], ['kitten', 'Kitten'], ['small', 'Small'], ['bean', 'Bean']];
  const BODIES = [['normal', 'Normal'], ['slim', 'Slim'], ['chubby', 'Chubby'], ['tall', 'Tall'], ['short', 'Short + round'], ['kitten', 'Kitten']];
  const TAILS = [['classic', 'Classic curve'], ['question', 'Question mark'], ['hook', 'Hook tip'], ['fluffy', 'Fluffy'], ['thin', 'Long + thin'], ['short', 'Short bob'], ['wave', 'S-wave']];
  const TAIL_SHAPE = { classic: [.5, 0], question: [.45, 0], hook: [.45, 0], fluffy: [.35, .9], thin: [.6, 0], short: [.25, .35], wave: [.5, 0] };

  // every animation: name, label, group, idle-pool key (null = not part of the idle rotation)
  const CLIPS = [
    ['wave1', 'Wave', 'Paws', 'wave'], ['wave2', 'Wave both', 'Paws', 'wave'], ['pads', 'Show pads', 'Paws', 'pads'], ['pointFwd', 'Point', 'Paws', 'point'],
    ['pointUp', 'Point up', 'Paws', 'point'], ['pointSide', 'Point side', 'Paws', 'point'], ['pointLeft', 'Point left', 'Paws', 'point'], ['poke', 'Poke', 'Paws', 'point'],
    ['ok', 'OK sign', 'Paws', 'ok'], ['think', 'Thinking', 'Paws', 'think'], ['scared', 'Scared', 'Paws', null], ['groom', 'Grooming', 'Paws', 'groom'],
    ['lick', 'Lick paw', 'Paws', 'lick'], ['scratch', 'Scratch', 'Paws', 'scratch'], ['tap', 'Finger tap', 'Paws', 'tap'], ['mouseTap', 'Mouse finger tap', 'Paws', 'mouseTap'], ['knead', 'Knead', 'Paws', 'knead'],
    ['drum', 'Drum', 'Paws', 'drum'], ['stretch', 'Stretch', 'Paws', 'stretch'], ['eat', 'Eating', 'Paws', 'eat'],
    ['wink', 'Wink', 'Face', 'wink'], ['happy', 'Happy', 'Face', null], ['love', 'Love', 'Face', 'love'], ['surprised', 'Surprised', 'Face', null],
    ['talk', 'Talk', 'Face', 'talk'], ['yap', 'Yapping', 'Face', 'yap'], ['blep', 'Tongue out', 'Face', 'blep'], ['yawn', 'Wide yawn', 'Face', 'yawn'],
    ['lookLeft', 'Look left', 'Face', 'lookLeft'], ['lookRight', 'Look right', 'Face', 'lookRight'], ['lookAround', 'Look around', 'Face', 'lookAround'],
    ['nodUp', 'Head up', 'Face', 'nodUp'], ['nodDown', 'Head down', 'Face', null], ['tilt', 'Tilt', 'Face', 'tilt'],
    ['earFlickL', 'Ear flick L', 'Ears', 'earFlickL'], ['earFlickR', 'Ear flick R', 'Ears', 'earFlickR'], ['earPerk', 'Ears perk', 'Ears', null], ['earDroop', 'Ears droop', 'Ears', null],
    ['bored', 'Bored', 'Moods', 'bored'], ['annoyed', 'Annoyed', 'Moods', 'annoyed'], ['sleepy', 'Sleepy', 'Moods', 'sleepy'], ['sleep', 'Sleep', 'Moods', null], ['wake', 'Wake up', 'Moods', null],
  ];

  // ---------------------------------------------------------------- levels + achievements (hard on purpose)
  const PROGRESS_V = 5;
  const xpFor = n => n <= 1 ? 0 : Math.round(650 * Math.pow(n - 1, 1.75));      // level 10 ≈ 30k, level 25 ≈ 170k, level 50 ≈ 600k
  const levelOf = xp => { let n = 1; while (xpFor(n + 1) <= xp && n < 999) n++; return n; };
  const CHALLENGES = [
    ['warm', 'Warm-up', 'Press 5,000 keys and clicks', c => [c.xp, 5000]],
    ['crush', 'Keyboard crusher', 'Press 100,000 keys and clicks', c => [c.xp, 100000]],
    ['iron', 'Iron fingers', 'Press 500,000 keys and clicks', c => [c.xp, 500000]],
    ['myth', 'Mythic', 'Press 2,000,000 keys and clicks', c => [c.xp, 2000000]],
    ['lv10', 'Rising star', 'Reach level 10', c => [c.level, 10]],
    ['lv25', 'Veteran', 'Reach level 25', c => [c.level, 25]],
    ['lv50', 'Legend', 'Reach level 50', c => [c.level, 50]],
    ['speed', 'Speed demon', 'Hit 450 keys in one minute', c => [c.peakKpm, 450]],
    ['days', 'Regular', 'Stream or type on 30 different days', c => [c.days, 30]],
    ['night', 'Night owl', 'Press 5,000 keys between 2 and 5 am', c => [c.night, 5000]],
    ['show', 'Showtime', 'Watch 1,000 animations play', c => [c.clips, 1000]],
    ['zen', 'Zen master', 'Let your cat sleep for 10 hours in total', c => [Math.floor(c.sleepMs / 60000), 600]],
    ['style', 'Stylist', 'Change 100 customization settings', c => [c.edits, 100]],
    ['eyes', 'Eye collector', 'Try every eye style', c => [c.eyes, Object.keys(EYES).length]],
    ['coats', 'Fashion week', 'Try every colour variant', c => [c.coats, Object.keys(VARIANTS).length]],
  ];
  const STATS_KEY = 'streamies.stats.v5';
  const readStats = () => { try { return { days: {}, night: 0, peakKpm: 0, clips: 0, sleepMs: 0, edits: 0, eyes: [], coats: [], ...(JSON.parse(localStorage.getItem(STATS_KEY) || 'null') || {}) }; } catch (e) { return { days: {}, night: 0, peakKpm: 0, clips: 0, sleepMs: 0, edits: 0, eyes: [], coats: [] }; } };
  const writeStats = f => { const s = readStats(); f(s); try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch (e) {} return s; };

  const clone = o => JSON.parse(JSON.stringify(o));
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function merge(base, over) { if (!isObj(over)) return over === undefined ? base : over; const o = isObj(base) ? { ...base } : {}; for (const k in over) o[k] = isObj(over[k]) && isObj(o[k]) ? merge(o[k], over[k]) : over[k]; return o; }
  function defaultState() {
    return { v: 5, cats: [{ id: 'cat', name: 'Streamie', look: clone(look), tail: clone(tail), sil: clone(sil), skin: clone(skin), scene: clone(scene), behave: clone(behave) }],
      layout: { opacity: 1, onTop: true, clickThrough: false, lock: false }, app: { loginItem: false, autoUpdate: true }, ui: { bg: 'night', greenscreen: false }, progress: { v: PROGRESS_V, base: 0, done: {} } };
  }
  // anything from before 5.0 (old cats, skins, emotes, achievements) is replaced; layout and app settings are kept
  function upgrade(raw) {
    const D = defaultState();
    if (!raw || raw.v !== 5 || !Array.isArray(raw.cats) || !raw.cats[0] || !raw.cats[0].look) {
      const out = D; if (raw && raw.layout) out.layout = merge(D.layout, raw.layout); if (raw && raw.app) out.app = merge(D.app, raw.app);
      out.progress = { v: PROGRESS_V, base: (raw && raw.rewards && +raw.rewards.xp) || 0, done: {}, reset: Date.now() };
      return { state: out, fresh: true };
    }
    const pre51 = !raw.cats[0].skin;
    const S = merge(D, raw); S.cats = [merge(D.cats[0], raw.cats[0])];
    if (pre51) { const lk = S.cats[0].look; lk.headScale = Math.round((+lk.headScale || 1) * 90) / 100; }   // 5.1: flat look, face 10% smaller
    delete S.cats[0].toon; if (S.cats[0].look.breathMode === 'auto') S.cats[0].look.breathMode = 'normal';
    if (!S.progress || S.progress.v !== PROGRESS_V) S.progress = { v: PROGRESS_V, base: (raw.rewards && +raw.rewards.xp) || 0, done: {}, reset: Date.now() };
    return { state: S, fresh: false };
  }
  root.Schema = { look, tail, sil, skin, scene, SCENE_THEMES, CHAIRS, PROPS, behave, VARIANTS, EYES, PUPILS, LASHES, HEADS, BODIES, TAILS, TAIL_SHAPE, CLIPS, PROGRESS_V, xpFor, levelOf, CHALLENGES, STATS_KEY, readStats, writeStats, merge, clone, defaultState, upgrade };
})(window);
