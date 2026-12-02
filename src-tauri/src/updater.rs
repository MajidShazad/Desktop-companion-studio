// Auto update: reads latest.json from this app's GitHub releases, downloads the new installer in the
// background, checks its SHA-256, and installs it silently when the user restarts from the panel.
use crate::Shared;
use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

const REPO: &str = match option_env!("UPDATE_REPO") {
    Some(r) => r,
    None => "MajidShazad/Desktop-companion-studio",
};

#[derive(Clone, Serialize)]
pub struct Upd {
    state: String,
    version: String,
    latest: String,
    percent: u32,
    msg: String,
    configured: bool,
}
pub struct Updater {
    st: Mutex<Upd>,
    file: Mutex<Option<PathBuf>>,
}
impl Updater {
    pub fn new(app: &AppHandle) -> Self {
        let live = !cfg!(debug_assertions) && cfg!(windows);
        Updater {
            st: Mutex::new(Upd {
                state: if REPO.is_empty() { "unconfigured" } else if live { "idle" } else { "dev" }.into(),
                version: app.package_info().version.to_string(),
                latest: String::new(),
                percent: 0,
                msg: String::new(),
                configured: !REPO.is_empty(),
            }),
            file: Mutex::new(None),
        }
    }
}

fn set(app: &AppHandle, f: impl FnOnce(&mut Upd)) {
    let u = app.state::<Updater>();
    let snap = {
        let mut g = u.st.lock().unwrap();
        f(&mut g);
        g.clone()
    };
    let _ = app.emit_to("panel", "update-status", snap);
}
fn ver(s: &str) -> Vec<u64> {
    s.trim_start_matches('v').split(['.', '-', '+']).take(3).map(|p| p.parse().unwrap_or(0)).collect()
}
fn auto_on(app: &AppHandle) -> bool {
    let st = app.state::<Shared>();
    let g = st.inner.lock().unwrap();
    g.s.pointer("/app/autoUpdate").and_then(Value::as_bool).unwrap_or(true)
}

pub fn start(app: AppHandle) {
    if app.state::<Updater>().st.lock().unwrap().state != "idle" {
        return;
    }
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(8));
        loop {
            if auto_on(&app) {
                check(&app);
            }
            std::thread::sleep(Duration::from_secs(6 * 3600));
        }
    });
}

fn check(app: &AppHandle) {
    {
        let u = app.state::<Updater>();
        let g = u.st.lock().unwrap();
        if ["checking", "downloading", "ready", "dev", "unconfigured"].contains(&g.state.as_str()) {
            return;
        }
    }
    set(app, |u| {
        u.state = "checking".into();
        u.msg.clear();
    });
    let app = app.clone();
    std::thread::spawn(move || {
        if let Err(e) = run(&app) {
            let m: String = e.chars().take(160).collect();
            set(&app, |u| {
                u.state = "error".into();
                u.msg = m;
            });
        }
    });
}

fn run(app: &AppHandle) -> Result<(), String> {
    let agent = ureq::AgentBuilder::new().timeout_connect(Duration::from_secs(20)).timeout_read(Duration::from_secs(60)).build();
    let url = format!("https://github.com/{REPO}/releases/latest/download/latest.json");
    let meta: Value = agent.get(&url).call().map_err(|e| e.to_string())?.into_json().map_err(|e| e.to_string())?;
    let latest = meta["version"].as_str().unwrap_or("").to_string();
    let current = app.package_info().version.to_string();
    if latest.is_empty() || ver(&latest) <= ver(&current) {
        set(app, |u| u.state = "latest".into());
        return Ok(());
    }
    let dl = meta["url"].as_str().ok_or("latest.json has no url")?;
    let want = meta["sha256"].as_str().ok_or("latest.json has no sha256")?.to_lowercase();
    set(app, |u| {
        u.state = "downloading".into();
        u.latest = latest.clone();
        u.percent = 0;
    });
    let resp = agent.get(dl).call().map_err(|e| e.to_string())?;
    let total: u64 = resp.header("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
    let dir = std::env::temp_dir().join("my-desktop-companion-update");
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join(format!("My-Desktop-Companion-Setup-{latest}.exe"));
    let mut out = std::fs::File::create(&path).map_err(|e| e.to_string())?;
    let mut r = resp.into_reader();
    let mut h = Sha256::new();
    let (mut got, mut last_pct, mut buf) = (0u64, 0u32, vec![0u8; 64 * 1024]);
    loop {
        let n = r.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        h.update(&buf[..n]);
        out.write_all(&buf[..n]).map_err(|e| e.to_string())?;
        got += n as u64;
        if total > 0 {
            let p = ((got * 100) / total) as u32;
            if p != last_pct {
                last_pct = p;
                set(app, |u| u.percent = p);
            }
        }
    }
    drop(out);
    let hex: String = h.finalize().iter().map(|b| format!("{b:02x}")).collect();
    if hex != want {
        let _ = std::fs::remove_file(&path);
        return Err("downloaded file did not match its checksum".into());
    }
    *app.state::<Updater>().file.lock().unwrap() = Some(path);
    set(app, |u| {
        u.state = "ready".into();
        u.percent = 100;
    });
    Ok(())
}

#[tauri::command]
pub fn update_get(u: State<Updater>) -> Upd {
    u.st.lock().unwrap().clone()
}
#[tauri::command]
pub fn update_check(app: AppHandle) {
    check(&app);
}
#[tauri::command]
pub fn update_install(app: AppHandle) {
    let file = app.state::<Updater>().file.lock().unwrap().clone();
    let Some(setup) = file else { return };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let exe = std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default();
        // wait for this app to close, install silently, then start the new version
        let line = format!(
            "/S /C \"ping -n 3 127.0.0.1 >nul & \"{}\" /S & start \"\" \"{}\"\"",
            setup.display(),
            exe
        );
        if std::process::Command::new("cmd").raw_arg(line).creation_flags(0x0800_0000).spawn().is_err() {
            return;
        }
    }
    #[cfg(not(windows))]
    let _ = setup;
    {
        let st = app.state::<Shared>();
        st.inner.lock().unwrap().quitting = true;
    }
    app.exit(0);
}
