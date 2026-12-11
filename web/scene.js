/* Streamies Studio — the scene around the cat: chair behind her, keyboard / mouse / pad colours, a tiny desk prop,
   and whole-scene themes that set all of it at once (plus the key pop-up colour). Flat shapes, ink outlines. */
(() => {
  const NC = window.NewCat; if (!NC) return;
  const { el } = NC, $ = id => document.getElementById(id), INK = '#180E0D';
  const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const shade = (h, k) => '#' + hex(h).map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k).toString(16).padStart(2, '0')).join('');

  const Sc = window.Schema, THEMES = Sc.SCENE_THEMES, CHAIRS = Sc.CHAIRS, PROPS = Sc.PROPS;

  // ---------------------------------------------------------------- chair (behind the tail and the body)
  const chairG = el('g', { id: 'chair', 'pointer-events': 'none' }); $('tail').before(chairG);
  const O = `stroke="${INK}" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"`;
  const arms = (a, b) => `<path d="M612 1300v-110" stroke="${INK}" stroke-width="34" stroke-linecap="round"/><path d="M612 1300v-110" stroke="${shade(b, -.2)}" stroke-width="16" stroke-linecap="round"/><path d="M1430 1300v-110" stroke="${INK}" stroke-width="34" stroke-linecap="round"/><path d="M1430 1300v-110" stroke="${shade(b, -.2)}" stroke-width="16" stroke-linecap="round"/><rect x="560" y="1160" width="104" height="40" rx="20" fill="${b}" ${O}/><rect x="1378" y="1160" width="104" height="40" rx="20" fill="${b}" ${O}/>`;
  const CH = {
    office: (a, b) => `${arms(a, b)}<path d="M700 1300V900q0-140 140-140h362q140 0 140 140v400z" fill="${a}" ${O}/><path d="M760 1260V930q0-110 110-110h302q110 0 110 110v330z" fill="${b}" stroke="${shade(a, -.3)}" stroke-width="6"/>
      <g stroke="${shade(b, -.18)}" stroke-width="5">${[860, 940, 1020, 1100, 1180].map(x => `<path d="M${x} 840v410"/>`).join('')}${[900, 980, 1060, 1140, 1220].map(y => `<path d="M770 ${y}h502"/>`).join('')}</g>`,
    gaming: (a, b, c) => `${arms(a, b)}<path d="M640 1300l20-360q-60-40-60-150q0-120 110-150l90-20q50 90 221 90t221-90l90 20q110 30 110 150q0 110-60 150l20 360z" fill="${a}" ${O}/>
      <path d="M700 1290l18-330q-44-30-44-140q0-70 60-96" fill="none" stroke="${c}" stroke-width="22" stroke-linecap="round"/><path d="M1342 1290l-18-330q44-30 44-140q0-70-60-96" fill="none" stroke="${c}" stroke-width="22" stroke-linecap="round"/>
      <path d="M800 1290V900q0-60 60-60h322q60 0 60 60v390" fill="${b}" ${O}/><g fill="${shade(b, -.25)}">${[930, 1000, 1070, 1140, 1210].map(y => `<rect x="830" y="${y}" width="382" height="12" rx="6"/>`).join('')}</g>`,
    luxury: (a, b, c) => `${arms(a, b)}<path d="M650 1300V880q-70-20-80-120q-6-90 80-110q40-120 371-120t371 120q86 20 80 110q-10 100-80 120v420z" fill="${a}" ${O}/>
      <path d="M720 1280V880q0-180 301-180t301 180v400z" fill="${b}" stroke="${c}" stroke-width="8"/>${[[800, 900], [1021, 860], [1242, 900], [760, 1040], [910, 1000], [1132, 1000], [1282, 1040], [800, 1180], [1242, 1180]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="${c}" stroke="${INK}" stroke-width="5"/>`).join('')}
      <path d="M650 880q-70-20-80-120" fill="none" stroke="${c}" stroke-width="9"/><path d="M1392 880q70-20 80-120" fill="none" stroke="${c}" stroke-width="9"/>`,
    wooden: (a, b) => `<path d="M690 1300V820" ${O} stroke-width="44"/><path d="M1352 1300V820" ${O} stroke-width="44"/><path d="M690 1300V820" stroke="${a}" stroke-width="22" stroke-linecap="round"/><path d="M1352 1300V820" stroke="${a}" stroke-width="22" stroke-linecap="round"/>
      ${[770, 850, 1192, 1272].map(x => `<path d="M${x} 1290V860" stroke="${INK}" stroke-width="30" stroke-linecap="round"/><path d="M${x} 1290V860" stroke="${b}" stroke-width="15" stroke-linecap="round"/>`).join('')}
      <path d="M650 860q371-130 742 0l-10 60q-361-110-722 0z" fill="${a}" ${O}/>${arms(a, b)}`,
    egg: (a, b) => `<ellipse cx="1021" cy="1010" rx="520" ry="470" fill="${a}" ${O}/><ellipse cx="1021" cy="1060" rx="430" ry="400" fill="${b}" ${O}/><path d="M640 1150q381 140 762 0" fill="none" stroke="${shade(b, -.12)}" stroke-width="10"/>`,
    throne: (a, b, c) => `<path d="M640 1300V800l70-120 60 90 70-170 80 150 101-200 101 200 80-150 70 170 60-90 70 120v500z" fill="${b}" ${O}/><path d="M720 1290V860q0-100 120-110h362q120 10 120 110v430z" fill="${a}" ${O}/>
      ${[[710, 690], [840, 600], [1021, 560], [1202, 600], [1332, 690]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="16" fill="${c}" stroke="${INK}" stroke-width="6"/>`).join('')}${arms(b, a)}`,
  };

  // ---------------------------------------------------------------- tiny desk prop (left of the pad)
  const propG = el('g', { id: 'deskProp', 'pointer-events': 'none' }); $('mouseG').before(propG);
  const PR = {
    mug: c => `<path d="M-40-90h70v80q0 12-12 12h-46q-12 0-12-12z" fill="#fff" ${O} stroke-width="9"/><path d="M30-70q34 0 34 26t-34 26" fill="none" stroke="${INK}" stroke-width="9"/><path d="M-40-60h70" stroke="${c}" stroke-width="14"/><path d="M-20-104q-10-14 0-26M2-104q-10-14 0-26" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" opacity=".5"/>`,
    plant: () => `<path d="M-30-40h60l-8 40h-44z" fill="#d9774a" ${O} stroke-width="9"/><path d="M0-40q-50-30-36-80q30 20 36 80q-8-60 30-96q14 50-30 96" fill="#5fb85a" ${O} stroke-width="8"/>`,
    cactus: () => `<path d="M-28-34h56l-6 34h-44z" fill="#e2995c" ${O} stroke-width="9"/><path d="M-14-34v-60q0-16 14-16t14 16v60M14-70h12q10 0 10-10v-14M-14-60h-10q-10 0-10-10v-12" fill="#6cc27a" ${O} stroke-width="8"/><circle cx="0" cy="-114" r="7" fill="#ff7ab6" stroke="${INK}" stroke-width="4"/>`,
    duck: () => `<ellipse cx="0" cy="-26" rx="44" ry="28" fill="#ffd43b" ${O} stroke-width="8"/><circle cx="18" cy="-66" r="24" fill="#ffd43b" ${O} stroke-width="8"/><path d="M38-66l22 6-22 8z" fill="#ff8a3d" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><circle cx="24" cy="-72" r="4" fill="${INK}"/>`,
    boba: c => `<path d="M-30-100h60l-8 100h-44z" fill="${c}" fill-opacity=".45" ${O} stroke-width="8"/><path d="M-34-100h68" stroke="${INK}" stroke-width="10" stroke-linecap="round"/><path d="M8-100l14-40" stroke="${INK}" stroke-width="10" stroke-linecap="round"/>${[[-14, -14], [2, -10], [14, -18], [-6, -26]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#3a2418"/>`).join('')}`,
    donut: c => `<ellipse cx="0" cy="-26" rx="48" ry="26" fill="#d99a5b" ${O} stroke-width="8"/><path d="M-42-34q42-30 84 0q-10 12-42 12t-42-12z" fill="${c}" stroke="${INK}" stroke-width="6"/><ellipse cx="0" cy="-34" rx="12" ry="5" fill="#7a4a24"/>`,
    candle: c => `<path d="M-24-80h48v80h-48z" fill="#fff8e7" ${O} stroke-width="8"/><path d="M0-80v-12" stroke="${INK}" stroke-width="5"/><path d="M0-122q14 14 0 30q-14-16 0-30z" fill="${c}" stroke="${INK}" stroke-width="5"/>`,
    can: c => `<rect x="-24" y="-96" width="48" height="96" rx="8" fill="#1d1d26" ${O} stroke-width="8"/><path d="M-24-62h48M-24-30h48" stroke="${c}" stroke-width="9"/><path d="M-6-80l10-8-4 14 10-6" fill="none" stroke="${c}" stroke-width="5" stroke-linejoin="round"/>`,
    books: c => `<rect x="-46" y="-34" width="92" height="34" rx="4" fill="${c}" ${O} stroke-width="8"/><rect x="-40" y="-64" width="82" height="30" rx="4" fill="#6fb7f2" ${O} stroke-width="8"/><rect x="-34" y="-92" width="70" height="28" rx="4" fill="#ffd43b" ${O} stroke-width="8"/>`,
  };

  // ---------------------------------------------------------------- colours of keyboard, mouse and pad
  const style = el('style', {}); NC.svg.appendChild(style);
  const DEF = { theme: 'classic', ...THEMES.classic };
  let S = { ...DEF };
  function apply() {
    const a = S.chairMain, b = S.chairTrim, c = S.accent;
    chairG.innerHTML = CH[S.chair] ? CH[S.chair](a, b, c) : '';
    propG.innerHTML = PR[S.prop] ? `<g transform="translate(418 1338) scale(.95)">${PR[S.prop](c)}</g>` : '';
    const k = S.kbCase, key = S.kbKey;
    style.textContent = `#keyboard .st11{fill:${shade(k, -.28)}}#keyboard .st12{fill:${k}}#keyboard .st15{fill:${key}}#keyboard .st14{fill:${shade(key, -.16)}}#keyboard .st17{fill:${shade(key, -.05)}}
      #keyboard .st16{stroke:${shade(key, .7)}}#mouse_body{fill:${S.mouse}}#mouse_lines polygon{fill:${c}}#pad .st7{fill:${S.pad}}#pad .st8{stroke:${shade(S.pad, .3)}}
      .key.lit .st15,.key.lit .st17{fill:${shade(c, .55)}}`;
    NC.ST.pop = { main: c, dark: shade(c, -.4), light: shade(c, .6) };
  }
  function set(o) { S = { ...DEF, ...(o || {}) }; apply(); }
  apply();
  NC.scene = { set, get: () => ({ ...S }), THEMES, CHAIRS, PROPS, parts: { chairG, propG } };
})();
