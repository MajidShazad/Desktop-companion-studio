// My Desktop Companion: transparent always-on-top cat overlay + control panel.
// Privacy: keystrokes and mouse positions only animate the cat on this machine.
// Nothing is stored, logged or sent anywhere (the app makes no network requests).
const { app, BrowserWindow, screen, globalShortcut, ipcMain, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const Shared = require('./shared.js');
const { uIOhook, UiohookKey } = require('uiohook-napi');

if (!app.requestSingleInstanceLock()) { app.quit(); }
app.setAppUserModelId('com.typingcat.studio');

const BASE = { w: 620, h: 520 };
const SETTINGS = () => path.join(app.getPath('userData'), 'studio-settings.json');
let S = Shared.defaultState();
let win = null, panel = null, tray = null, catShown = true, overlayReady = false, saveT = null, quitting = false;

function load() { try { S = Shared.merge(Shared.defaultState(), JSON.parse(fs.readFileSync(SETTINGS(), 'utf8'))); } catch (e) {}
  if (!S.cats.length) S = Shared.defaultState();
  S.cats.forEach(Shared.upgradeCat); }
function save() { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.mkdirSync(path.dirname(SETTINGS()), { recursive: true }); fs.writeFileSync(SETTINGS(), JSON.stringify(S)); } catch (e) {} }, 400); }

const NAME = {};
for (const k in UiohookKey) NAME[UiohookKey[k]] = k;
const SPECIAL = { Ctrl: 'ControlLeft', CtrlRight: 'ControlRight', Shift: 'ShiftLeft', ShiftRight: 'ShiftRight',
  Alt: 'AltLeft', AltRight: 'AltRight', Meta: 'MetaLeft', MetaRight: 'MetaRight' };
const toCode = n => !n ? '' : /^[A-Z]$/.test(n) ? 'Key' + n : /^[0-9]$/.test(n) ? 'Digit' + n : SPECIAL[n] || n;
const live = w => w && !w.isDestroyed();
const send = m => { if (live(win)) win.webContents.send('in', m); if (live(panel) && panel.isVisible() && m.t === 'k') panel.webContents.send('in', m); };
const dip = e => process.platform === 'win32' ? screen.screenToDipPoint({ x: e.x, y: e.y }) : { x: e.x, y: e.y };
const pushCfg = () => { if (live(win) && overlayReady) win.webContents.send('cfg', Shared.cfgFromState(S)); };

function size() { return { w: Math.round(BASE.w * S.layout.scale), h: Math.round(BASE.h * S.layout.scale) }; }
function display() { const b = live(win) ? win.getBounds() : { x: 0, y: 0, width: 1, height: 1 }; return screen.getDisplayMatching(b); }
function clamp(x, y) { // keep at least part of the cat on some screen
  const { w, h } = size(), d = display().workArea;
  return { x: Math.round(Math.max(d.x - w / 2, Math.min(d.x + d.width - w / 2, x))), y: Math.round(Math.max(d.y - h / 2, Math.min(d.y + d.height - h / 2, y))) };
}
function applyBounds(anchor) { // anchor = {cx, by}: keep centre-bottom fixed while resizing
  if (!live(win)) return; const { w, h } = size();
  const x = anchor ? anchor.cx - w / 2 : win.getBounds().x, y = anchor ? anchor.by - h : win.getBounds().y;
  const p = clamp(x, y); win.setBounds({ x: p.x, y: p.y, width: w, height: h }); reportPos();
}
function reportPos(drag) { if (!live(win)) return; const b = win.getBounds(); S.layout.x = b.x; S.layout.y = b.y;
  if (live(panel)) panel.webContents.send('layout:update', { x: b.x, y: b.y, scale: S.layout.scale, catShown, drag: !!drag }); save(); }
function setScale(s) { s = Math.max(0.3, Math.min(2.5, Math.round(s * 100) / 100)); S.layout.scale = s;
  const b = win.getBounds(); applyBounds({ cx: b.x + b.width / 2, by: b.y + b.height }); }
function preset(p) { const d = display().workArea, { w, h } = size(), m = 16;
  const x = p[1] === 'l' ? d.x + m : p[1] === 'c' ? d.x + (d.width - w) / 2 : d.x + d.width - w - m;
  const y = p[0] === 't' ? d.y + m : p[0] === 'm' ? d.y + (d.height - h) / 2 : d.y + d.height - h - m;
  // the cat sits at the bottom of its window, so bottom presets hug the edge
  win.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h }); reportPos(); }
function applyWindowFlags() {
  if (!live(win)) return; const L = S.layout;
  win.setAlwaysOnTop(!!L.onTop, 'screen-saver'); win.setOpacity(Math.max(0.2, Math.min(1, L.opacity)));
  win.setIgnoreMouseEvents(!!L.clickThrough, { forward: true });
}
function applyApp() { try { app.setLoginItemSettings({ openAtLogin: !!S.app.loginItem }); } catch (e) {} }
function showCat(v) { catShown = v; if (live(win)) v ? win.showInactive() : win.hide(); buildTray(); if (live(panel)) panel.webContents.send('layout:update', { catShown }); }
function showPanel() { if (!live(panel)) return; panel.show(); panel.focus(); buildTray(); }
function hidePanel() { if (live(panel)) panel.hide(); buildTray(); }
const panelVisible = () => live(panel) && panel.isVisible();
function togglePanel() { panelVisible() ? hidePanel() : showPanel(); }

function createOverlay() {
  const wa = screen.getPrimaryDisplay().workArea, { w, h } = size();
  const x = S.layout.x != null ? S.layout.x : wa.x + wa.width - w - 20, y = S.layout.y != null ? S.layout.y : wa.y + wa.height - h - 20;
  win = new BrowserWindow({ width: w, height: h, x, y, transparent: true, frame: false, hasShadow: false, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: true, backgroundColor: '#00000000', title: 'My Desktop Companion', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, devTools: !app.isPackaged } });
  win.setMenuBarVisibility(false);
  win.webContents.session.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.on('moved', () => reportPos(true));
  win.loadFile('index.html'); applyWindowFlags();
}
function createPanel() {
  panel = new BrowserWindow({ width: 1240, height: 800, minWidth: 1060, minHeight: 680, show: false, frame: false, title: 'My Desktop Companion', backgroundColor: '#141519',
    autoHideMenuBar: true, icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, devTools: !app.isPackaged } });
  panel.setMenuBarVisibility(false);
  panel.webContents.session.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
  panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  panel.webContents.on('will-navigate', e => e.preventDefault());
  panel.on('close', e => { if (!quitting) { e.preventDefault(); hidePanel(); } });
  panel.loadFile('panel.html');
}
function buildTray() {
  const menu = Menu.buildFromTemplate([
    { label: panelVisible() ? 'Hide panel' : 'Show panel', click: togglePanel },
    { label: catShown ? 'Hide cat' : 'Show cat', click: () => showCat(!catShown) },
    { label: 'Reset position && size', click: resetLayout }, { type: 'separator' },
    { label: 'Quit', click: () => app.quit() }]);
  if (!tray) { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')).resize({ width: 16, height: 16 }));
    tray.setToolTip('My Desktop Companion'); tray.on('click', togglePanel); }
  tray.setContextMenu(menu);
}
function resetLayout() { S.layout.scale = 1; S.layout.x = null; S.layout.y = null; const wa = screen.getPrimaryDisplay().workArea, { w, h } = size();
  win.setBounds({ x: wa.x + wa.width - w - 20, y: wa.y + wa.height - h - 20, width: w, height: h }); reportPos(); }


// ---------- auto update (electron-updater). The feed URL is baked in at build time (update-config.json).
let autoUpdater = null, updTimer = null;
const upd = { state: 'idle', version: app.getVersion(), latest: '', percent: 0, msg: '', configured: false };
const pushUpd = () => { if (live(panel)) panel.webContents.send('update:status', upd); };
function setUpd(p) { Object.assign(upd, p); pushUpd(); }
function setupUpdater() {
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'update-config.json'), 'utf8')); } catch (e) {}
  upd.configured = !!(cfg.url || cfg.github);
  if (!upd.configured) { upd.state = 'unconfigured'; return; }
  if (!app.isPackaged || process.platform !== 'win32') { upd.state = 'dev'; return; }
  try {
    ({ autoUpdater } = require('electron-updater'));
    autoUpdater.autoDownload = true; autoUpdater.autoInstallOnAppQuit = true; autoUpdater.logger = null;
    if (cfg.github) { const [owner, repo] = cfg.github.split('/'); autoUpdater.setFeedURL({ provider: 'github', owner, repo }); }
    else autoUpdater.setFeedURL({ provider: 'generic', url: cfg.url });
    autoUpdater.on('checking-for-update', () => setUpd({ state: 'checking', msg: '' }));
    autoUpdater.on('update-available', i => setUpd({ state: 'downloading', latest: i.version, percent: 0 }));
    autoUpdater.on('download-progress', p => setUpd({ state: 'downloading', percent: Math.round(p.percent) }));
    autoUpdater.on('update-downloaded', i => setUpd({ state: 'ready', latest: i.version, percent: 100 }));
    autoUpdater.on('update-not-available', () => setUpd({ state: 'latest', msg: '' }));
    autoUpdater.on('error', e => setUpd({ state: 'error', msg: String((e && e.message) || e).slice(0, 160) }));
    updTimer = setInterval(() => { if (S.app.autoUpdate !== false) checkUpdate(); }, 6 * 3600 * 1000);
    setTimeout(() => { if (S.app.autoUpdate !== false) checkUpdate(); }, 8000);
  } catch (e) { setUpd({ state: 'error', msg: String(e.message || e).slice(0, 160) }); }
}
function checkUpdate() { if (!autoUpdater || ['checking', 'downloading', 'ready'].includes(upd.state)) return; autoUpdater.checkForUpdates().catch(e => setUpd({ state: 'error', msg: String(e.message || e).slice(0, 160) })); }
ipcMain.handle('update:get', () => upd);
ipcMain.on('update:check', checkUpdate);
ipcMain.on('update:install', () => { if (autoUpdater && upd.state === 'ready') { quitting = true; autoUpdater.quitAndInstall(false, true); } });

ipcMain.handle('state:get', () => S);
ipcMain.handle('displays', () => screen.getAllDisplays().map((d, i) => `Display ${i + 1} (${d.size.width}×${d.size.height})${d.id === screen.getPrimaryDisplay().id ? ' · main' : ''}`));
ipcMain.on('state:set', (_e, n) => {
  if (!n || !Array.isArray(n.cats)) return;
  const prevScale = S.layout.scale, pos = { x: S.layout.x, y: S.layout.y };
  S = Shared.merge(Shared.defaultState(), n); S.layout.x = pos.x; S.layout.y = pos.y; S.layout.scale = prevScale; // scale/position are owned by main
  if (n.layout && n.layout.scale) S.layout.scale = prevScale;
  applyWindowFlags(); applyApp(); pushCfg(); save();
});
ipcMain.on('test', (_e, n, a) => { if (live(win)) win.webContents.send('test', n, a); });
ipcMain.on('layout', (_e, c, a) => {
  if (!live(win)) return; const b = win.getBounds();
  if (c === 'scale') setScale(a);
  else if (c === 'preset') preset(a);
  else if (c === 'nudge') { const p = clamp(b.x + (a.dx || 0), b.y + (a.dy || 0)); win.setPosition(p.x, p.y); reportPos(); }
  else if (c === 'pos') { const p = clamp(a.x, a.y); win.setPosition(p.x, p.y); reportPos(); }
  else if (c === 'display') { const d = screen.getAllDisplays()[a]; if (d) { const { w, h } = size(); win.setBounds({ x: d.workArea.x + d.workArea.width - w - 20, y: d.workArea.y + d.workArea.height - h - 20, width: w, height: h }); reportPos(); } }
  else if (c === 'reset') resetLayout();
  else if (c === 'toggleCat') showCat(!!a);
});
ipcMain.on('overlay:ready', () => { overlayReady = true; pushCfg(); });
let earDrag = null; // grab the cat by the ear and carry the overlay around
ipcMain.on('cat:drag', (_e, ph, x, y) => {
  if (!live(win) || S.layout.lock) return;
  if (ph === 'start') earDrag = { b: win.getBounds(), x, y };
  else if (ph === 'move' && earDrag) { const p = clamp(earDrag.b.x + x - earDrag.x, earDrag.b.y + y - earDrag.y); win.setPosition(p.x, p.y); }
  else if (ph === 'end') { earDrag = null; reportPos(); }
});
ipcMain.on('panel:hide', hidePanel);
ipcMain.on('win', (_e, c) => { if (!live(panel)) return; if (c === 'min') panel.minimize(); else if (c === 'max') panel.isMaximized() ? panel.unmaximize() : panel.maximize(); });
ipcMain.on('app:quit', () => app.quit());
app.on('second-instance', () => showPanel());
app.on('before-quit', () => { quitting = true; });

app.whenReady().then(() => {
  load(); createOverlay(); createPanel(); buildTray(); applyApp(); setupUpdater();
  panel.webContents.on('did-finish-load', () => { if (!S.app.startHidden || process.env.CAT_SELFTEST) showPanel(); });

  const d = screen.getPrimaryDisplay().size;
  let lastMove = 0;
  uIOhook.on('keydown', e => send({ t: 'k', d: true, code: toCode(NAME[e.keycode]) }));
  uIOhook.on('keyup', e => send({ t: 'k', d: false, code: toCode(NAME[e.keycode]) }));
  uIOhook.on('mousemove', e => { const now = Date.now(); if (now - lastMove < 16) return; lastMove = now;
    const p = dip(e); send({ t: 'm', x: p.x, y: p.y, w: d.width, h: d.height }); });
  const BTN = { 1: 0, 2: 2, 3: 1 };
  uIOhook.on('mousedown', e => { const p = dip(e); send({ t: 'b', d: true, x: p.x, y: p.y, b: BTN[e.button] ?? 0 }); });
  uIOhook.on('mouseup', e => { const p = dip(e); send({ t: 'b', d: false, x: p.x, y: p.y, b: BTN[e.button] ?? 0 }); });
  uIOhook.start();

  const G = (a, f) => { try { globalShortcut.register(a, f); } catch (e) {} };
  G('CommandOrControl+Shift+G', () => send({ t: 'bg' }));
  G('CommandOrControl+Shift+Plus', () => setScale(S.layout.scale + 0.1));
  G('CommandOrControl+Shift+-', () => setScale(S.layout.scale - 0.1));
  G('CommandOrControl+Shift+U', togglePanel);
  G('CommandOrControl+Shift+H', () => showCat(!catShown));
  G('CommandOrControl+Shift+Q', () => app.quit());

  // Self-test for developers: CAT_SELFTEST=/dir renders overlay.png and panel.png, then exits.
  if (process.env.CAT_SELFTEST) {
    setTimeout(() => { send({ t: 'k', d: true, code: 'KeyQ' }); S.cats[1] && ipcMain.emit('state:set', {}, S); }, 900);
    setTimeout(async () => {
      fs.writeFileSync(path.join(process.env.CAT_SELFTEST, 'overlay.png'), (await win.webContents.capturePage()).toPNG());
      fs.writeFileSync(path.join(process.env.CAT_SELFTEST, 'panel.png'), (await panel.webContents.capturePage()).toPNG());
      app.quit();
    }, 7000);
  }
});
app.on('will-quit', () => { try { uIOhook.stop(); } catch (e) {} globalShortcut.unregisterAll(); });
app.on('window-all-closed', () => app.quit());
