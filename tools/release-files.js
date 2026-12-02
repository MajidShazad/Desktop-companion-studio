/* Collects the installer Tauri built and writes the update files next to it, in release/:
   - My-Desktop-Companion-Setup.exe          stable name, for the website's download button
   - My-Desktop-Companion-Setup-<ver>.exe    the same file, versioned
   - latest.json                             read by the app's updater (v4 and later)
   - latest.yml                              read by old Electron installs (v3.x), so they move to this version */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..');
const version = require(path.join(root, 'package.json')).version;
const { REPO = 'MajidShazad/Desktop-companion-studio', TAG = 'v' + version, IS_TAG } = process.env;
if (IS_TAG === 'true' && TAG !== 'v' + version) {
  console.error(`Tag ${TAG} does not match package.json version ${version}. Bump the version first.`);
  process.exit(1);
}
const dir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const exe = fs.readdirSync(dir).find(f => f.endsWith('-setup.exe'));
if (!exe) { console.error('No installer found in ' + dir); process.exit(1); }
const out = path.join(root, 'release'); fs.mkdirSync(out, { recursive: true });
const buf = fs.readFileSync(path.join(dir, exe));
const named = `My-Desktop-Companion-Setup-${version}.exe`;
fs.writeFileSync(path.join(out, named), buf);
fs.writeFileSync(path.join(out, 'My-Desktop-Companion-Setup.exe'), buf);
const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
const sha512 = crypto.createHash('sha512').update(buf).digest('base64');
const date = new Date().toISOString();
fs.writeFileSync(path.join(out, 'latest.json'), JSON.stringify({
  version, url: `https://github.com/${REPO}/releases/download/${TAG}/${named}`, sha256, size: buf.length, date }, null, 2));
fs.writeFileSync(path.join(out, 'latest.yml'),
  `version: ${version}\nfiles:\n  - url: ${named}\n    sha512: ${sha512}\n    size: ${buf.length}\npath: ${named}\nsha512: ${sha512}\nreleaseDate: '${date}'\n`);
console.log(`Release files for v${version} (${(buf.length / 1048576).toFixed(1)} MB):`, fs.readdirSync(out).join(', '));
