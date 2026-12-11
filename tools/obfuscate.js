/* Build-time code protection for Streamies Studio.
   Obfuscates the JavaScript that ships inside the installer so the distributed app
   cannot be read or copy-pasted. The committed source stays readable; CI runs this
   on its own checkout right before Tauri packages the app. */
const fs = require('fs'), path = require('path');
const O = require('javascript-obfuscator');
const root = path.join(__dirname, '..', 'web');

// Light profile: engine hot-loop and large data — protect names/strings, keep it fast.
const LIGHT = {
  compact: true, simplify: true, controlFlowFlattening: false, deadCodeInjection: false,
  stringArray: true, stringArrayThreshold: 0.6, stringArrayEncoding: [], splitStrings: false,
  numbersToExpressions: false, identifierNamesGenerator: 'mangled', renameGlobals: false,
  selfDefending: false, debugProtection: false, transformObjectKeys: false, unicodeEscapeSequence: false,
};
// Heavy profile: control-panel UI — stronger, not performance-critical.
const HEAVY = {
  ...LIGHT, controlFlowFlattening: true, controlFlowFlatteningThreshold: 0.6,
  stringArrayEncoding: ['base64'], stringArrayThreshold: 0.8, splitStrings: true, splitStringsChunkLength: 10,
  numbersToExpressions: true, stringArrayWrappersCount: 2, stringArrayWrappersType: 'function',
};
// Every file and inline <script> gets its own identifiersPrefix: they all share one page's global scope,
// and without it their string-array helpers (a, b, ...) overwrite each other and break the app.
let seq = 0;
const obf = (code, opts, target) => O.obfuscate(code, { ...opts, target, identifiersPrefix: 'o' + (seq++).toString(36) + '_' }).getObfuscatedCode();

function doFile(file, opts, target) {
  const p = path.join(root, file); let s = fs.readFileSync(p, 'utf8');
  const before = s.length; s = obf(s, opts, target); fs.writeFileSync(p, s);
  console.log(`  ${file}: ${(before / 1024) | 0}KB -> ${(s.length / 1024) | 0}KB`);
}
// Replace each inline <script>…</script> body, skipping pure data blobs.
function doHtml(file, defProfile) {
  const p = path.join(root, file); let s = fs.readFileSync(p, 'utf8'), n = 0, before = s.length;
  s = s.replace(/<script>([\s\S]*?)<\/script>/g, (m, body) => {
    const t = body.trimStart();
    if (/^(const THUMBS=|window\.DATA=)/.test(t)) return m;          // data only — leave alone
    const prof = /\(function \(root\)|Streamies Studio: Emotes|Streamies Studio: progress/.test(t) ? LIGHT : defProfile;  // shared.js UMD copy and the emotes pages stay light
    n++; return '<script>' + obf(body, prof, 'browser') + '</script>';
  });
  fs.writeFileSync(p, s);
  console.log(`  ${file}: ${n} script block(s), ${(before / 1024) | 0}KB -> ${(s.length / 1024) | 0}KB`);
}

console.log('Protecting app code…');
doFile('schema.js', LIGHT, 'browser');  // settings defaults, presets and achievement rules
doFile('bridge.js', LIGHT, 'browser');  // page <-> app bridge
doFile('rig.js', LIGHT, 'browser');     // cat rig and animation clips (runs every frame)
doFile('skin.js', LIGHT, 'browser');    // flat colours, patterns + textures
doFile('extras.js', LIGHT, 'browser');  // tail + silhouette
doFile('looks.js', LIGHT, 'browser');   // colours, eyes, head + body types
doFile('scene.js', LIGHT, 'browser');   // chair, keyboard / mouse themes, desk prop
doFile('grab.js', LIGHT, 'browser');    // pick up, swing, fall, land, hover
doFile('app.js', LIGHT, 'browser');     // overlay glue: input, drag, stats
doFile('panel.js', LIGHT, 'browser');   // control panel UI
// paws-data.js is pure path data and the pages have no inline scripts: both left alone.
console.log('Done.');
