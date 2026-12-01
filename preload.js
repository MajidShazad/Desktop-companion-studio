const { contextBridge, ipcRenderer } = require('electron');
const on = (ch, cb) => ipcRenderer.on(ch, (_e, ...a) => cb(...a));
contextBridge.exposeInMainWorld('catAPI', {
  onInput: cb => on('in', cb), onConfig: cb => on('cfg', cb), onTest: cb => on('test', cb),
  ready: () => ipcRenderer.send('overlay:ready'),
  drag: (ph, x, y) => ipcRenderer.send('cat:drag', ph, x, y) });
contextBridge.exposeInMainWorld('studio', {
  getState: () => ipcRenderer.invoke('state:get'),
  setState: s => ipcRenderer.send('state:set', s),
  test: (n, a) => ipcRenderer.send('test', n, a),
  layout: (c, a) => ipcRenderer.send('layout', c, a),
  displays: () => ipcRenderer.invoke('displays'),
  onLayout: cb => on('layout:update', cb),
  update: { get: () => ipcRenderer.invoke('update:get'), check: () => ipcRenderer.send('update:check'), install: () => ipcRenderer.send('update:install'), onStatus: cb => on('update:status', cb) },
  hide: () => ipcRenderer.send('panel:hide'),
  win: c => ipcRenderer.send('win', c),
  onInput: cb => on('in', cb),
  quit: () => ipcRenderer.send('app:quit') });
