/* My Desktop Companion: bridge between the pages and the Tauri (Rust) backend.
   Gives the pages the same window.catAPI (overlay) and window.studio (control panel)
   they used under Electron, so the page code itself did not have to change. */
(function () {
  var T = window.__TAURI__;
  if (!T || window.top !== window) return; // not in the app, or inside the panel's preview iframe
  var invoke = T.core.invoke;
  var me = T.webviewWindow.getCurrentWebviewWindow();
  var on = function (ev, cb) { me.listen(ev, function (e) { cb(e.payload); }); };
  var page = (location.pathname.split('/').pop() || 'index.html').toLowerCase();

  if (page === 'panel.html') {
    window.studio = {
      getState: function () { return invoke('state_get'); },
      setState: function (s) { invoke('state_set', { state: s }); },
      test: function (n, a) { invoke('test_anim', { n: n, a: a === undefined ? null : a }); },
      layout: function (c, a) { invoke('layout', { c: c, a: a === undefined ? null : a }); },
      displays: function () { return invoke('displays'); },
      onLayout: function (cb) { on('layout-update', cb); },
      update: {
        get: function () { return invoke('update_get'); },
        check: function () { invoke('update_check'); },
        install: function () { invoke('update_install'); },
        onStatus: function (cb) { on('update-status', cb); }
      },
      hide: function () { invoke('panel_hide'); },
      win: function (c) { invoke('win', { c: c }); },
      onInput: function (cb) { on('input', cb); },
      onRewards: function (cb) { on('rewards', cb); },
      quit: function () { invoke('app_quit'); }
    };
    return;
  }

  // Overlay: the cat. It builds its own config from the saved state, the way the old main process did.
  var cfgCb = null, last = null;
  var Sh = function () { return window.Shared; };
  function normalize(raw) {
    var Shared = Sh(), S = Shared.merge(Shared.defaultState(), raw || {});
    if (!S.cats || !S.cats.length) S = Shared.defaultState();
    S.cats.forEach(Shared.upgradeCat);
    return S;
  }
  function apply(raw) {
    last = raw;
    if (!Sh()) return;
    var S = normalize(raw), o = +((S.layout && S.layout.opacity) || 1);
    document.documentElement.style.opacity = String(Math.max(0.2, Math.min(1, o)));
    if (cfgCb) cfgCb(Sh().cfgFromState(S));
  }
  on('state', apply);

  // Rewards: every key press and click is worth 1 XP. Only the count leaves this page, every few seconds.
  var xpPend = 0, xpNow = -1;
  var lvl = function (xp) { return Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1; };
  on('input', function (m) { if (m && m.d && (m.t === 'k' || m.t === 'b')) xpPend++; });
  setInterval(function () {
    if (!xpPend) return;
    var n = xpPend; xpPend = 0;
    invoke('xp_add', { n: n }).then(function (xp) {
      if (xpNow >= 0 && lvl(xp) > lvl(xpNow)) window.dispatchEvent(new CustomEvent('catlevel', { detail: lvl(xp) }));
      xpNow = xp;
    }, function () { xpPend += n; });
  }, 4000);
  invoke('state_get').then(function (s) { xpNow = (s && s.rewards && +s.rewards.xp) || 0; });
  window.catAPI = {
    onInput: function (cb) { on('input', cb); },
    onConfig: function (cb) { cfgCb = cb; if (last) apply(last); },
    onTest: function (cb) { on('test', function (p) { cb(p.n, p.a === null ? undefined : p.a); }); },
    ready: function () { invoke('state_get').then(apply); invoke('overlay_ready'); },
    drag: function (ph, x, y) { invoke('cat_drag', { ph: ph, x: x, y: y }); }
  };
})();
