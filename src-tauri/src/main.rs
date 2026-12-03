// My Desktop Companion: transparent always-on-top companion overlay + control panel (Tauri 2).
// Privacy: keystrokes and mouse positions only animate the companion on this machine.
// Nothing is stored, logged or sent anywhere. The only network request is the update check
// against this app's own GitHub releases (and it can be turned off in Settings).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod input;
mod migrate;
mod updater;

use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::webview::PageLoadEvent;
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, State, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_autostart::ManagerExt as _;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const BASE_W: f64 = 620.0;
const BASE_H: f64 = 610.0; // taller than before so tall hats (wizard, chef, antenna) fit above the head

pub struct Inner {
    pub s: Value, // the saved settings, as the pages wrote them
    pub cat_shown: bool,
    pub quitting: bool,
    pub drag: Option<(PhysicalPosition<i32>, f64, f64, f64)>,
    pub save_gen: u64,
    pub tray: Option<TrayIcon>,
}
pub struct App {
    pub inner: Mutex<Inner>,
    pub settings_path: PathBuf,
    pub scale_bits: AtomicU64, // overlay's DPI scale factor, read by the input thread
    pub panel_shown: AtomicBool,
}
pub type Shared = Arc<App>;

// ---------- settings helpers
fn layout_f(s: &Value, k: &str, d: f64) -> f64 {
    s.pointer(&format!("/layout/{k}")).and_then(Value::as_f64).unwrap_or(d)
}
fn layout_b(s: &Value, k: &str, d: bool) -> bool {
    s.pointer(&format!("/layout/{k}")).and_then(Value::as_bool).unwrap_or(d)
}
fn app_b(s: &Value, k: &str, d: bool) -> bool {
    s.pointer(&format!("/app/{k}")).and_then(Value::as_bool).unwrap_or(d)
}
fn set_layout(s: &mut Value, k: &str, v: Value) {
    if !s.is_object() {
        *s = json!({});
    }
    let o = s.as_object_mut().unwrap();
    let l = o.entry("layout").or_insert_with(|| json!({}));
    if !l.is_object() {
        *l = json!({});
    }
    l.as_object_mut().unwrap().insert(k.into(), v);
}

fn schedule_save(app: &AppHandle) {
    let st = app.state::<Shared>().inner().clone();
    let gen = {
        let mut g = st.inner.lock().unwrap();
        g.save_gen += 1;
        g.save_gen
    };
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(400));
        let data = {
            let g = st.inner.lock().unwrap();
            if g.save_gen != gen {
                return;
            }
            g.s.to_string()
        };
        if let Some(dir) = st.settings_path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let tmp = st.settings_path.with_extension("json.tmp");
        if std::fs::write(&tmp, data).is_ok() {
            let _ = std::fs::rename(&tmp, &st.settings_path);
        }
    });
}

// ---------- windows
fn overlay(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("overlay")
}
fn panel(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("panel")
}
pub fn panel_visible(app: &AppHandle) -> bool {
    app.state::<Shared>().panel_shown.load(Ordering::Relaxed)
}
fn scale_of(app: &AppHandle) -> f64 {
    let st = app.state::<Shared>();
    let g = st.inner.lock().unwrap();
    layout_f(&g.s, "scale", 1.0)
}
fn size(app: &AppHandle) -> (f64, f64) {
    let s = scale_of(app);
    ((BASE_W * s).round(), (BASE_H * s).round())
}
/// Work area (logical) of the monitor the overlay is on, or the primary one.
fn work_area(app: &AppHandle) -> (f64, f64, f64, f64) {
    let m = overlay(app)
        .and_then(|w| w.current_monitor().ok().flatten())
        .or_else(|| app.primary_monitor().ok().flatten());
    match m {
        Some(m) => {
            let sf = m.scale_factor();
            let a = m.work_area();
            (a.position.x as f64 / sf, a.position.y as f64 / sf, a.size.width as f64 / sf, a.size.height as f64 / sf)
        }
        None => (0.0, 0.0, 1920.0, 1040.0),
    }
}
fn win_pos(w: &WebviewWindow) -> (f64, f64) {
    let sf = w.scale_factor().unwrap_or(1.0);
    let p = w.outer_position().unwrap_or_default();
    (p.x as f64 / sf, p.y as f64 / sf)
}
/// Keep at least part of the companion on the screen.
fn clamp(app: &AppHandle, x: f64, y: f64) -> (f64, f64) {
    let (w, h) = size(app);
    let (dx, dy, dw, dh) = work_area(app);
    (
        (x.max(dx - w / 2.0).min(dx + dw - w / 2.0)).round(),
        (y.max(dy - h / 2.0).min(dy + dh - h / 2.0)).round(),
    )
}
fn place(app: &AppHandle, x: f64, y: f64, resize: bool) {
    if let Some(w) = overlay(app) {
        if resize {
            let (sw, sh) = size(app);
            let _ = w.set_size(LogicalSize::new(sw, sh));
        }
        let _ = w.set_position(LogicalPosition::new(x, y));
    }
    report_pos(app, false);
}
pub fn report_pos(app: &AppHandle, drag: bool) {
    let Some(w) = overlay(app) else { return };
    let (x, y) = win_pos(&w);
    let st = app.state::<Shared>();
    let (scale, shown) = {
        let mut g = st.inner.lock().unwrap();
        set_layout(&mut g.s, "x", json!(x));
        set_layout(&mut g.s, "y", json!(y));
        (layout_f(&g.s, "scale", 1.0), g.cat_shown)
    };
    let _ = app.emit_to("panel", "layout-update", json!({ "x": x, "y": y, "scale": scale, "catShown": shown, "drag": drag }));
    schedule_save(app);
}
/// Resize while keeping the centre-bottom of the companion where it is.
fn set_scale(app: &AppHandle, s: f64) {
    let s = ((s.clamp(0.3, 2.5)) * 100.0).round() / 100.0;
    let Some(w) = overlay(app) else { return };
    let (ow, oh) = size(app);
    let (x, y) = win_pos(&w);
    let (cx, by) = (x + ow / 2.0, y + oh);
    {
        let st = app.state::<Shared>();
        let mut g = st.inner.lock().unwrap();
        set_layout(&mut g.s, "scale", json!(s));
    }
    let (nw, nh) = size(app);
    let (px, py) = clamp(app, cx - nw / 2.0, by - nh);
    place(app, px, py, true);
}
fn preset(app: &AppHandle, p: &str) {
    let (dx, dy, dw, dh) = work_area(app);
    let (w, h) = size(app);
    let m = 16.0;
    let b = p.as_bytes();
    let x = match b.get(1) { Some(b'l') => dx + m, Some(b'c') => dx + (dw - w) / 2.0, _ => dx + dw - w - m };
    let y = match b.first() { Some(b't') => dy + m, Some(b'm') => dy + (dh - h) / 2.0, _ => dy + dh - h - m };
    place(app, x.round(), y.round(), false);
}
fn reset_layout(app: &AppHandle) {
    {
        let st = app.state::<Shared>();
        let mut g = st.inner.lock().unwrap();
        set_layout(&mut g.s, "scale", json!(1));
        set_layout(&mut g.s, "x", Value::Null);
        set_layout(&mut g.s, "y", Value::Null);
    }
    let (dx, dy, dw, dh) = primary_work_area(app);
    let (w, h) = size(app);
    place(app, dx + dw - w - 20.0, dy + dh - h - 20.0, true);
}
fn primary_work_area(app: &AppHandle) -> (f64, f64, f64, f64) {
    match app.primary_monitor().ok().flatten() {
        Some(m) => {
            let sf = m.scale_factor();
            let a = m.work_area();
            (a.position.x as f64 / sf, a.position.y as f64 / sf, a.size.width as f64 / sf, a.size.height as f64 / sf)
        }
        None => (0.0, 0.0, 1920.0, 1040.0),
    }
}
fn apply_window_flags(app: &AppHandle) {
    let Some(w) = overlay(app) else { return };
    let (on_top, click_through) = {
        let st = app.state::<Shared>();
        let g = st.inner.lock().unwrap();
        (layout_b(&g.s, "onTop", true), layout_b(&g.s, "clickThrough", false))
    };
    let _ = w.set_always_on_top(on_top);
    let _ = w.set_ignore_cursor_events(click_through);
}
fn apply_app(app: &AppHandle) {
    if cfg!(debug_assertions) {
        return; // never register a dev build to start with Windows
    }
    let want = {
        let st = app.state::<Shared>();
        let g = st.inner.lock().unwrap();
        app_b(&g.s, "loginItem", false)
    };
    let al = app.autolaunch();
    let is = al.is_enabled().unwrap_or(false);
    if want && !is {
        let _ = al.enable();
    } else if !want && is {
        let _ = al.disable();
    }
}
fn push_state_to_overlay(app: &AppHandle) {
    let s = {
        let st = app.state::<Shared>();
        let g = st.inner.lock().unwrap();
        g.s.clone()
    };
    let _ = app.emit_to("overlay", "state", s);
}
fn show_cat(app: &AppHandle, v: bool) {
    {
        let st = app.state::<Shared>();
        st.inner.lock().unwrap().cat_shown = v;
    }
    if let Some(w) = overlay(app) {
        let _ = if v { w.show() } else { w.hide() };
    }
    build_tray(app);
    let _ = app.emit_to("panel", "layout-update", json!({ "catShown": v }));
}
/// The panel only exists while it is open: closing it frees its whole WebView2 process
/// (well over 100 MB), so a companion sitting in the tray stays light.
pub fn show_panel(app: &AppHandle) {
    if let Some(p) = panel(app) {
        let _ = p.unminimize();
        let _ = p.show();
        let _ = p.set_focus();
        app.state::<Shared>().panel_shown.store(true, Ordering::Relaxed);
        build_tray(app);
        return;
    }
    let h = app.clone();
    let _ = app.run_on_main_thread(move || {
        if panel(&h).is_none() {
            let _ = create_panel(&h);
        }
    });
}
fn hide_panel(app: &AppHandle) {
    app.state::<Shared>().panel_shown.store(false, Ordering::Relaxed);
    if let Some(p) = panel(app) {
        let _ = p.destroy();
    }
    build_tray(app);
}
fn toggle_panel(app: &AppHandle) {
    if panel_visible(app) { hide_panel(app) } else { show_panel(app) }
}
fn quit(app: &AppHandle) {
    {
        let st = app.state::<Shared>();
        st.inner.lock().unwrap().quitting = true;
    }
    app.exit(0);
}

fn build_tray(app: &AppHandle) {
    let shown = {
        let st = app.state::<Shared>();
        let g = st.inner.lock().unwrap();
        g.cat_shown
    };
    let pv = panel_visible(app);
    let menu = (|| -> tauri::Result<Menu<tauri::Wry>> {
        Menu::with_items(
            app,
            &[
                &MenuItem::with_id(app, "panel", if pv { "Hide panel" } else { "Show panel" }, true, None::<&str>)?,
                &MenuItem::with_id(app, "cat", if shown { "Hide companion" } else { "Show companion" }, true, None::<&str>)?,
                &MenuItem::with_id(app, "reset", "Reset position && size", true, None::<&str>)?,
                &PredefinedMenuItem::separator(app)?,
                &MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?,
            ],
        )
    })();
    let Ok(menu) = menu else { return };
    let st = app.state::<Shared>();
    // never hold the lock while talking to the tray: that runs on the UI thread
    let existing = st.inner.lock().unwrap().tray.clone();
    if let Some(t) = existing {
        let _ = t.set_menu(Some(menu));
        return;
    }
    let icon = app.default_window_icon().cloned();
    let mut b = TrayIconBuilder::with_id("main")
        .tooltip("My Desktop Companion")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id().as_ref() {
            "panel" => toggle_panel(app),
            "cat" => {
                let v = { app.state::<Shared>().inner.lock().unwrap().cat_shown };
                show_cat(app, !v)
            }
            "reset" => reset_layout(app),
            "quit" => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|t, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                toggle_panel(t.app_handle());
            }
        });
    if let Some(i) = icon {
        b = b.icon(i);
    }
    if let Ok(t) = b.build(app) {
        st.inner.lock().unwrap().tray = Some(t);
    }
}

// ---------- commands used by the pages (see web/bridge.js)
#[tauri::command]
fn state_get(st: State<Shared>) -> Value {
    let g = st.inner.lock().unwrap();
    if g.s.as_object().map(|o| o.is_empty()).unwrap_or(true) { Value::Null } else { g.s.clone() }
}
#[tauri::command]
fn state_set(app: AppHandle, st: State<Shared>, state: Value) {
    if !state.get("cats").map(Value::is_array).unwrap_or(false) {
        return;
    }
    {
        let mut g = st.inner.lock().unwrap();
        // position and size belong to the app, not the page
        let keep = ["x", "y", "scale"].map(|k| g.s.pointer(&format!("/layout/{k}")).cloned());
        // XP is earned by typing and clicking and is only ever changed by xp_add, never by the page
        let rewards = g.s.get("rewards").cloned();
        g.s = state;
        if let Some(o) = g.s.as_object_mut() {
            match rewards {
                Some(r) => { o.insert("rewards".into(), r); }
                None => { o.remove("rewards"); }
            }
        }
        for (k, v) in ["x", "y", "scale"].iter().zip(keep) {
            set_layout(&mut g.s, k, v.unwrap_or(if *k == "scale" { json!(1) } else { Value::Null }));
        }
    }
    apply_window_flags(&app);
    apply_app(&app);
    push_state_to_overlay(&app);
    schedule_save(&app);
}
/// Rewards: the overlay reports how many keys and clicks it saw (a few seconds' worth at a time).
/// Only the count is used; nothing about which keys were pressed is kept.
#[tauri::command]
fn xp_add(app: AppHandle, st: State<Shared>, n: u64) -> u64 {
    let n = n.min(400);
    let xp = {
        let mut g = st.inner.lock().unwrap();
        let cur = g.s.pointer("/rewards/xp").and_then(Value::as_u64).unwrap_or(0);
        let xp = cur.saturating_add(n);
        if let Some(o) = g.s.as_object_mut() {
            let r = o.entry("rewards").or_insert_with(|| json!({}));
            if !r.is_object() {
                *r = json!({});
            }
            r["xp"] = json!(xp);
        }
        xp
    };
    if n > 0 {
        let _ = app.emit_to("panel", "rewards", json!({ "xp": xp }));
        schedule_save(&app);
    }
    xp
}
#[tauri::command]
fn test_anim(app: AppHandle, n: Value, a: Value) {
    let _ = app.emit_to("overlay", "test", json!({ "n": n, "a": a }));
}
#[tauri::command]
fn layout(app: AppHandle, c: String, a: Value) {
    let Some(w) = overlay(&app) else { return };
    let (x, y) = win_pos(&w);
    match c.as_str() {
        "scale" => set_scale(&app, a.as_f64().unwrap_or(1.0)),
        "preset" => preset(&app, a.as_str().unwrap_or("br")),
        "nudge" => {
            let dx = a.get("dx").and_then(Value::as_f64).unwrap_or(0.0);
            let dy = a.get("dy").and_then(Value::as_f64).unwrap_or(0.0);
            let (px, py) = clamp(&app, x + dx, y + dy);
            place(&app, px, py, false);
        }
        "pos" => {
            let (px, py) = clamp(&app, a.get("x").and_then(Value::as_f64).unwrap_or(x), a.get("y").and_then(Value::as_f64).unwrap_or(y));
            place(&app, px, py, false);
        }
        "display" => {
            let i = a.as_u64().unwrap_or(0) as usize;
            if let Some(m) = app.available_monitors().ok().and_then(|v| v.into_iter().nth(i)) {
                let sf = m.scale_factor();
                let wa = m.work_area();
                let (sw, sh) = size(&app);
                let px = wa.position.x as f64 / sf + wa.size.width as f64 / sf - sw - 20.0;
                let py = wa.position.y as f64 / sf + wa.size.height as f64 / sf - sh - 20.0;
                place(&app, px, py, true);
            }
        }
        "reset" => reset_layout(&app),
        "toggleCat" => show_cat(&app, a.as_bool().unwrap_or(true)),
        _ => {}
    }
}
#[tauri::command]
fn displays(app: AppHandle) -> Vec<String> {
    let primary = app.primary_monitor().ok().flatten().map(|m| *m.position());
    app.available_monitors()
        .unwrap_or_default()
        .iter()
        .enumerate()
        .map(|(i, m)| {
            let sf = m.scale_factor();
            let main = if Some(*m.position()) == primary { " · main" } else { "" };
            format!("Display {} ({}×{}){}", i + 1, (m.size().width as f64 / sf).round(), (m.size().height as f64 / sf).round(), main)
        })
        .collect()
}
#[tauri::command]
fn overlay_ready(app: AppHandle) {
    push_state_to_overlay(&app);
}
#[tauri::command]
fn cat_drag(app: AppHandle, st: State<Shared>, ph: String, x: f64, y: f64) {
    let Some(w) = overlay(&app) else { return };
    {
        let g = st.inner.lock().unwrap();
        if layout_b(&g.s, "lock", false) {
            return;
        }
    }
    match ph.as_str() {
        "start" => {
            let p = w.outer_position().unwrap_or_default();
            let sf = w.scale_factor().unwrap_or(1.0);
            st.inner.lock().unwrap().drag = Some((p, x, y, sf));
        }
        "move" => {
            let d = st.inner.lock().unwrap().drag;
            if let Some((p, x0, y0, sf)) = d {
                let (lx, ly) = (p.x as f64 / sf + x - x0, p.y as f64 / sf + y - y0);
                let (cx, cy) = clamp(&app, lx, ly);
                let _ = w.set_position(LogicalPosition::new(cx, cy));
            }
        }
        _ => {
            st.inner.lock().unwrap().drag = None;
            report_pos(&app, false);
        }
    }
}
#[tauri::command]
async fn panel_hide(app: AppHandle) {
    hide_panel(&app);
}
#[tauri::command]
fn win(app: AppHandle, c: String) {
    let Some(p) = panel(&app) else { return };
    match c.as_str() {
        "min" => { let _ = p.minimize(); }
        "max" => {
            let _ = if p.is_maximized().unwrap_or(false) { p.unmaximize() } else { p.maximize() };
        }
        _ => {}
    }
}
#[tauri::command]
fn app_quit(app: AppHandle) {
    quit(&app);
}

// ---------- startup
fn create_overlay(app: &AppHandle) -> tauri::Result<()> {
    let (x, y, have) = {
        let st = app.state::<Shared>();
        let g = st.inner.lock().unwrap();
        let x = g.s.pointer("/layout/x").and_then(Value::as_f64);
        let y = g.s.pointer("/layout/y").and_then(Value::as_f64);
        (x.unwrap_or(0.0), y.unwrap_or(0.0), x.is_some() && y.is_some())
    };
    let (w, h) = size(app);
    let (x, y) = if have {
        (x, y)
    } else {
        let (dx, dy, dw, dh) = primary_work_area(app);
        (dx + dw - w - 20.0, dy + dh - h - 20.0)
    };
    let win = WebviewWindowBuilder::new(app, "overlay", WebviewUrl::App("index.html".into()))
        .title("My Desktop Companion")
        .inner_size(w, h)
        .position(x, y)
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .build()?;
    let st = app.state::<Shared>();
    st.scale_bits.store(win.scale_factor().unwrap_or(1.0).to_bits(), Ordering::Relaxed);
    let h2 = app.clone();
    win.on_window_event(move |e| match e {
        WindowEvent::Moved(_) => {
            let busy = h2.state::<Shared>().inner.lock().unwrap().drag.is_some();
            if !busy {
                report_pos(&h2, true);
            }
        }
        WindowEvent::ScaleFactorChanged { scale_factor, .. } => {
            h2.state::<Shared>().scale_bits.store(scale_factor.to_bits(), Ordering::Relaxed);
        }
        _ => {}
    });
    Ok(())
}
fn create_panel(app: &AppHandle) -> tauri::Result<()> {
    let win = WebviewWindowBuilder::new(app, "panel", WebviewUrl::App("panel.html".into()))
        .title("My Desktop Companion")
        .inner_size(1240.0, 800.0)
        .min_inner_size(1060.0, 680.0)
        .decorations(false)
        .visible(false)
        .center()
        .background_color(tauri::window::Color(0x14, 0x15, 0x19, 0xff))
        .on_page_load(move |w, p| {
            if p.event() == PageLoadEvent::Finished {
                show_panel(w.app_handle());
            }
        })
        .build()?;
    let h2 = app.clone();
    win.on_window_event(move |e| {
        // Alt+F4 or the taskbar's close: let it go, it is the same as hiding to the tray
        if let WindowEvent::Destroyed = e {
            h2.state::<Shared>().panel_shown.store(false, Ordering::Relaxed);
            build_tray(&h2);
        }
    });
    Ok(())
}
fn register_shortcuts(app: &AppHandle) {
    let gs = app.global_shortcut();
    let reg = |k: &str, f: fn(&AppHandle)| {
        let _ = gs.on_shortcut(k, move |app, _s, e| {
            if e.state == ShortcutState::Pressed {
                f(app)
            }
        });
    };
    reg("CommandOrControl+Shift+G", |a| { let _ = a.emit_to("overlay", "input", json!({ "t": "bg" })); });
    reg("CommandOrControl+Shift+Equal", |a| set_scale(a, scale_of(a) + 0.1));
    reg("CommandOrControl+Shift+Minus", |a| set_scale(a, scale_of(a) - 0.1));
    reg("CommandOrControl+Shift+U", toggle_panel);
    reg("CommandOrControl+Shift+H", |a| {
        let v = { a.state::<Shared>().inner.lock().unwrap().cat_shown };
        show_cat(a, !v)
    });
    reg("CommandOrControl+Shift+Q", quit);
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_panel(app)))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(tauri_plugin_autostart::MacosLauncher::LaunchAgent, None))
        .invoke_handler(tauri::generate_handler![
            state_get, state_set, xp_add, test_anim, layout, displays, overlay_ready, cat_drag, panel_hide, win, app_quit,
            updater::update_get, updater::update_check, updater::update_install
        ])
        .setup(|app| {
            let h = app.handle().clone();
            let dir = app.path().app_data_dir()?;
            let settings_path = dir.join("studio-settings.json");
            let first_run = !settings_path.exists();
            if first_run {
                migrate::import_old_settings(&settings_path);
            }
            let s = std::fs::read_to_string(&settings_path)
                .ok()
                .and_then(|t| serde_json::from_str::<Value>(&t).ok())
                .filter(Value::is_object)
                .unwrap_or_else(|| json!({}));
            app.manage::<Shared>(Arc::new(App {
                inner: Mutex::new(Inner { s, cat_shown: true, quitting: false, drag: None, save_gen: 0, tray: None }),
                settings_path,
                scale_bits: AtomicU64::new(1f64.to_bits()),
                panel_shown: AtomicBool::new(false),
            }));
            app.manage(updater::Updater::new(&h));
            create_overlay(&h)?;
            apply_window_flags(&h);
            let start_hidden = {
                let st = h.state::<Shared>();
                let g = st.inner.lock().unwrap();
                app_b(&g.s, "startHidden", false)
            };
            if !start_hidden {
                create_panel(&h)?;
            }
            build_tray(&h);
            apply_app(&h);
            register_shortcuts(&h);
            input::start(h.clone());
            updater::start(h.clone());
            if first_run {
                migrate::remove_old_electron_app();
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building My Desktop Companion")
        .run(|app, e| {
            if let tauri::RunEvent::ExitRequested { api, code, .. } = e {
                // closing every window must not quit; only Quit does (the app lives in the tray)
                let quitting = app.state::<Shared>().inner.lock().unwrap().quitting;
                if code.is_none() && !quitting {
                    api.prevent_exit();
                }
            }
        });
}
