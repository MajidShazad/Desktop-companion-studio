/* Build-time code protection for My Desktop Companion.
   Obfuscates the JavaScript that ships inside the installer so the distributed app
   cannot be read or copy-pasted. The committed source stays readable; CI runs this
   on its own checkout right before electron-builder packages the app. */
const fs = require('fs'), path = require('path');
const O = require('javascript-obfuscator');
const root = path.join(__dirname, '..');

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
const obf = (code, opts, target) => O.obfuscate(code, { ...opts, target }).getObfuscatedCode();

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
    const prof = /\(function \(root\)/.test(t) ? LIGHT : defProfile;  // the shared.js UMD copy stays light
    n++; return '<script>' + obf(body, prof, 'browser') + '</script>';
  });
  fs.writeFileSync(p, s);
  console.log(`  ${file}: ${n} script block(s), ${(before / 1024) | 0}KB -> ${(s.length / 1024) | 0}KB`);
}

console.log('Protecting app code…');
doFile('shared.js', LIGHT, 'node');     // required by the main process
doHtml('index.html', LIGHT);            // overlay engine (animation loop) — keep fast
doHtml('panel.html', HEAVY);            // control panel UI
console.log('Done.');
