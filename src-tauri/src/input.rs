// Global keyboard and mouse: only used to animate the companion. Nothing is stored or sent anywhere.
use crate::{panel_visible, Shared};
use rdev::{Button, EventType, Key};
use serde_json::json;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

/// rdev key -> KeyboardEvent.code, the names the pages already understand.
fn code(k: Key) -> String {
    use Key::*;
    let s = match k {
        Alt => "AltLeft", AltGr => "AltRight", Backspace => "Backspace", CapsLock => "CapsLock",
        ControlLeft => "ControlLeft", ControlRight => "ControlRight", Delete => "Delete", DownArrow => "ArrowDown",
        End => "End", Escape => "Escape", F1 => "F1", F2 => "F2", F3 => "F3", F4 => "F4", F5 => "F5", F6 => "F6",
        F7 => "F7", F8 => "F8", F9 => "F9", F10 => "F10", F11 => "F11", F12 => "F12", Home => "Home",
        LeftArrow => "ArrowLeft", MetaLeft => "MetaLeft", MetaRight => "MetaRight", PageDown => "PageDown",
        PageUp => "PageUp", Return => "Enter", RightArrow => "ArrowRight", ShiftLeft => "ShiftLeft",
        ShiftRight => "ShiftRight", Space => "Space", Tab => "Tab", UpArrow => "ArrowUp", PrintScreen => "PrintScreen",
        ScrollLock => "ScrollLock", Pause => "Pause", NumLock => "NumLock", BackQuote => "Backquote",
        Num1 => "Digit1", Num2 => "Digit2", Num3 => "Digit3", Num4 => "Digit4", Num5 => "Digit5", Num6 => "Digit6",
        Num7 => "Digit7", Num8 => "Digit8", Num9 => "Digit9", Num0 => "Digit0", Minus => "Minus", Equal => "Equal",
        KeyQ => "KeyQ", KeyW => "KeyW", KeyE => "KeyE", KeyR => "KeyR", KeyT => "KeyT", KeyY => "KeyY",
        KeyU => "KeyU", KeyI => "KeyI", KeyO => "KeyO", KeyP => "KeyP", LeftBracket => "BracketLeft",
        RightBracket => "BracketRight", KeyA => "KeyA", KeyS => "KeyS", KeyD => "KeyD", KeyF => "KeyF",
        KeyG => "KeyG", KeyH => "KeyH", KeyJ => "KeyJ", KeyK => "KeyK", KeyL => "KeyL", SemiColon => "Semicolon",
        Quote => "Quote", BackSlash => "Backslash", IntlBackslash => "IntlBackslash", KeyZ => "KeyZ",
        KeyX => "KeyX", KeyC => "KeyC", KeyV => "KeyV", KeyB => "KeyB", KeyN => "KeyN", KeyM => "KeyM",
        Comma => "Comma", Dot => "Period", Slash => "Slash", Insert => "Insert", KpReturn => "NumpadEnter",
        KpMinus => "NumpadSubtract", KpPlus => "NumpadAdd", KpMultiply => "NumpadMultiply",
        KpDivide => "NumpadDivide", Kp0 => "Numpad0", Kp1 => "Numpad1", Kp2 => "Numpad2", Kp3 => "Numpad3",
        Kp4 => "Numpad4", Kp5 => "Numpad5", Kp6 => "Numpad6", Kp7 => "Numpad7", Kp8 => "Numpad8",
        Kp9 => "Numpad9", KpDelete => "NumpadDecimal", Function => "Fn", Unknown(_) => "",
    };
    s.to_string()
}

pub fn start(app: AppHandle) {
    std::thread::spawn(move || {
        let st = app.state::<Shared>().inner().clone();
        let (sw, sh) = app
            .primary_monitor()
            .ok()
            .flatten()
            .map(|m| (m.size().width as f64 / m.scale_factor(), m.size().height as f64 / m.scale_factor()))
            .unwrap_or((1920.0, 1080.0));
        let mut last_move = Instant::now() - Duration::from_secs(1);
        let (mut mx, mut my) = (0.0f64, 0.0f64);
        // The hook callback must return fast (Windows drops slow hooks), so events go to a worker thread.
        let (tx, rx) = std::sync::mpsc::channel::<(serde_json::Value, bool)>();
        let app2 = app.clone();
        std::thread::spawn(move || {
            for (m, key) in rx {
                let _ = app2.emit_to("overlay", "input", m.clone());
                if key && panel_visible(&app2) {
                    let _ = app2.emit_to("panel", "input", m);
                }
            }
        });
        let send = move |_app: &AppHandle, m: serde_json::Value, key: bool| {
            let _ = tx.send((m, key));
        };
        let res = rdev::listen(move |e| {
            // the hook reports physical pixels; the pages work in CSS (logical) pixels
            let sf = f64::from_bits(st.scale_bits.load(Ordering::Relaxed)).max(0.5);
            match e.event_type {
                EventType::KeyPress(k) => send(&app, json!({ "t": "k", "d": true, "code": code(k) }), true),
                EventType::KeyRelease(k) => send(&app, json!({ "t": "k", "d": false, "code": code(k) }), true),
                EventType::MouseMove { x, y } => {
                    mx = x / sf;
                    my = y / sf;
                    if last_move.elapsed() < Duration::from_millis(16) {
                        return;
                    }
                    last_move = Instant::now();
                    send(&app, json!({ "t": "m", "x": mx, "y": my, "w": sw, "h": sh }), false);
                }
                EventType::Wheel { delta_y, .. } => {
                    if delta_y != 0 {
                        send(&app, json!({ "t": "w", "dy": delta_y }), false);
                    }
                }
                EventType::ButtonPress(b) | EventType::ButtonRelease(b) => {
                    let d = matches!(e.event_type, EventType::ButtonPress(_));
                    let n = match b { Button::Left => 0, Button::Right => 2, Button::Middle => 1, _ => return };
                    send(&app, json!({ "t": "b", "d": d, "x": mx, "y": my, "b": n }), false);
                }
                _ => {}
            }
        });
        if let Err(err) = res {
            eprintln!("input hook failed: {err:?}");
        }
    });
}
