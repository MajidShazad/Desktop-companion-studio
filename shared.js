// Shared by the main process and the control panel: default settings, presets and the cat config builder.
(function (root) {
  const KB = {
    Cream: { key: '#F6F7F9', accent: '#FDBA0B', plate: '#3A3D47' }, Dark: { key: '#3A3D47', accent: '#FFC845', plate: '#1B1C22' },
    Pink: { key: '#FDE4EC', accent: '#FF6FA5', plate: '#6B3A55' }, Mint: { key: '#E4F7EF', accent: '#2DBE8F', plate: '#2F5D52' },
    Retro: { key: '#E9DFC7', accent: '#D9534F', plate: '#5B5B6B' }, Neon: { key: '#1E2230', accent: '#00E5FF', plate: '#0B0D14' },
    Ocean: { key: '#EAF3FF', accent: '#2F80ED', plate: '#27406B' } };
  const MS = {
    Pearl: { body: '#D7D9DD', press: '#FDBA0B', ink: '#191A20' }, Dark: { body: '#3A3D47', press: '#FFC845', ink: '#0B0B0B' },
    Rose: { body: '#C9788A', press: '#FF6FA5', ink: '#4A2331' }, Mint: { body: '#E4F7EF', press: '#2DBE8F', ink: '#2F5D52' },
    Gold: { body: '#F3DE9A', press: '#D9534F', ink: '#5B4A12' }, Indigo: { body: '#4B4A7A', press: '#8E8CFF', ink: '#14132B' } };
  const BREED_LIST = [{"id": "domestic_shorthair", "name": "Domestic Shorthair", "vars": {"fur": "#0B0B0B", "inner": "#0B0B0B", "eye": "#FFF7E6", "pupil": "#0B0B0B", "nose": "#FFC845", "whisker": "#0B0B0B", "outline": "#FFFFFF", "stripe": "none", "outlineW": 8}}, {"id": "domestic_longhair", "name": "Domestic Longhair", "vars": {"fur": "#FFF7E6", "inner": "#F6D5C6", "eye": "#FFFFFF", "pupil": "#0B0B0B", "nose": "#F29B8B", "whisker": "#3A3D47", "outline": "#C9CED8", "stripe": "none", "m1": "#FFF7E6", "outlineW": 8}}, {"id": "tabby", "name": "Tabby", "vars": {"fur": "#B8946A", "inner": "#E3B79A", "eye": "#FFF7E6", "pupil": "#0B0B0B", "nose": "#E4857A", "whisker": "#3A2A1E", "outline": "#FFFFFF", "stripe": "#5A4129", "m1": "#5A4129", "m2": "#F3E3C8", "outlineW": 8}}, {"id": "siamese", "name": "Siamese", "vars": {"fur": "#F3E2C4", "inner": "#C9A49A", "eye": "#8FC1E8", "pupil": "#0B0B0B", "nose": "#5A4034", "whisker": "#3E2C25", "outline": "#FFFFFF", "stripe": "none", "m1": "#6B5043", "eL": "#6B5043", "eR": "#6B5043", "armc": "#7A6050", "feetc": "#6B5043", "tailc": "#6B5043", "outlineW": 8}}, {"id": "persian", "name": "Persian", "vars": {"fur": "#F8BA55", "inner": "#F9D3A0", "eye": "#FFF7E6", "pupil": "#0B0B0B", "nose": "#E4857A", "whisker": "#5A3A12", "outline": "#FFFFFF", "stripe": "none", "m1": "#FFF7E6", "m2": "#F29A2E", "tailc": "#F8BA55", "outlineW": 8}}, {"id": "maine_coon", "name": "Maine Coon", "vars": {"fur": "#55555E", "inner": "#8D8591", "eye": "#FFF7E6", "pupil": "#0B0B0B", "nose": "#E4857A", "whisker": "#2A2A30", "outline": "#FFFFFF", "stripe": "#2C2C33", "m1": "#B9B6BF", "m2": "#2C2C33", "outlineW": 8}}, {"id": "bengal", "name": "Bengal", "vars": {"fur": "#E8A33C", "inner": "#F6CF9A", "eye": "#FFF7E6", "pupil": "#0B0B0B", "nose": "#E4572E", "whisker": "#4A2E10", "outline": "#FFFFFF", "stripe": "#6B3A10", "m1": "#6B3A10", "m2": "#C77B1E", "m3": "#F5C874", "m4": "#FFF2D6", "outlineW": 8}}, {"id": "russian_blue", "name": "Russian Blue", "vars": {"fur": "#707A8C", "inner": "#A9B0BF", "eye": "#D3EFC6", "pupil": "#0B0B0B", "nose": "#8E8FA0", "whisker": "#2F3440", "outline": "#FFFFFF", "stripe": "none", "outlineW": 8}}, {"id": "ragdoll", "name": "Ragdoll", "vars": {"fur": "#FBF3E6", "inner": "#F1CFC4", "eye": "#9CC8EE", "pupil": "#0B0B0B", "nose": "#E9958A", "whisker": "#5A4A44", "outline": "#C9CED8", "stripe": "none", "m1": "#8A7468", "m3": "#FFFFFF", "eL": "#8A7468", "eR": "#8A7468", "armc": "#FBF3E6", "feetc": "#FBF3E6", "tailc": "#8A7468", "outlineW": 8}}, {"id": "british_shorthair", "name": "British Shorthair", "vars": {"fur": "#80838C", "inner": "#B7B9C2", "eye": "#FFE3A6", "pupil": "#0B0B0B", "nose": "#C98F8F", "whisker": "#32343B", "outline": "#FFFFFF", "stripe": "none", "outlineW": 8}}, {"id": "scottish_fold", "name": "Scottish Fold", "vars": {"fur": "#F4F1EC", "inner": "#D9D4CE", "eye": "#FFFFFF", "pupil": "#0B0B0B", "nose": "#E9958A", "whisker": "#4A4C54", "outline": "#C9CED8", "stripe": "none", "m1": "#A7A9B2", "m2": "#A7A9B2", "eL": "#A7A9B2", "eR": "#A7A9B2", "outlineW": 8}}, {"id": "sphynx", "name": "Sphynx", "vars": {"fur": "#F2B8A2", "inner": "#E88F85", "eye": "#FFFFFF", "pupil": "#0B0B0B", "nose": "#D9776E", "whisker": "#C98378", "outline": "#FFFFFF", "stripe": "none", "m1": "#D99484", "outlineW": 8}}, {"id": "american_shorthair", "name": "American Shorthair", "vars": {"fur": "#A9ADB6", "inner": "#D3B2B0", "eye": "#FFF7E6", "pupil": "#0B0B0B", "nose": "#E4857A", "whisker": "#33353C", "outline": "#FFFFFF", "stripe": "#4B4E57", "m1": "#4B4E57", "m2": "#E6E7EB", "outlineW": 8}}, {"id": "calico", "name": "Calico", "vars": {"fur": "#FFF7E6", "inner": "#F6D5C6", "eye": "#FFFFFF", "pupil": "#0B0B0B", "nose": "#F29B8B", "whisker": "#3A3D47", "outline": "#C9CED8", "stripe": "none", "m1": "#17171B", "m2": "#F0922F", "eL": "#17171B", "eR": "#F0922F", "tailc": "#F0922F", "outlineW": 8}}, {"id": "tortoiseshell", "name": "Tortoiseshell", "vars": {"fur": "#2B221F", "inner": "#5A3E32", "eye": "#FFF7E6", "pupil": "#0B0B0B", "nose": "#E4857A", "whisker": "#1A1412", "outline": "#FFFFFF", "stripe": "none", "m1": "#D9822B", "m2": "#F2A93B", "m3": "#8A4B1E", "eL": "#2B221F", "eR": "#D9822B", "tailc": "#2B221F", "outlineW": 8}}];
  const breedById = id => BREED_LIST.find(b => b.id === id) || BREED_LIST[0];
  let seq = 0;
  const uid = () => 'c' + Date.now().toString(36) + (seq++).toString(36);
  function makeCat(name, breedId, kb, ms) {
    const b = breedById(breedId);
    return { id: uid(), name: name || b.name, breed: b.id, cat: { ...b.vars },
      keyboard: { ...KB[kb || 'Cream'], press: KB[kb || 'Cream'].accent }, mouse: { ...MS[ms || 'Pearl'] } };
  }
  function defaultState() {
    const c = makeCat('Default Cat', 'domestic_shorthair');
    return { cats: [c], active: c.id,
      layout: { scale: 1, lock: false, onTop: true, clickThrough: false, opacity: 1, x: null, y: null },
      behavior: { sleepSec: 20, pops: true, clips: true, moods: true },
      bgMode: 'transparent', bgColor: '#0b0b0f', app: { startHidden: false, loginItem: false, autoUpdate: true } };
  }
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  function merge(a, b) { if (!isObj(a) || !isObj(b)) return b === undefined ? a : b; const o = { ...a };
    for (const k in b) o[k] = isObj(a[k]) && isObj(b[k]) ? merge(a[k], b[k]) : b[k]; return o; }
  const activeCat = S => S.cats.find(c => c.id === S.active) || S.cats[0];
  const bgValue = S => S.bgMode === 'green' ? '#00b140' : S.bgMode === 'solid' ? S.bgColor : 'transparent';
  function cfgFromState(S) {
    const p = activeCat(S);
    return { breed: p.breed || 'domestic_shorthair', cat: p.cat, keyboard: p.keyboard, mouse: p.mouse, behavior: S.behavior, bg: bgValue(S), lock: S.layout.lock };
  }
  const api = { KB, MS, BREED_LIST, breedById, makeCat, defaultState, merge, cfgFromState, activeCat, bgValue, uid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Shared = api;
})(typeof window !== 'undefined' ? window : globalThis);
