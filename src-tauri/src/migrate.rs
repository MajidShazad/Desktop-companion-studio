// One-time move from the old Electron build (Typing Cat Studio / v3.x) to this one:
// keep the user's cats and settings, then remove the old app so two companions never run at once.
use std::path::Path;

/// Copy the old app's settings file if this is the first run of the new app.
pub fn import_old_settings(dst: &Path) {
    #[cfg(windows)]
    {
        let Ok(appdata) = std::env::var("APPDATA") else { return };
        for name in ["Typing Cat Studio", "typing-cat-studio", "My Desktop Companion"] {
            let src = Path::new(&appdata).join(name).join("studio-settings.json");
            if src.is_file() {
                if let Some(dir) = dst.parent() {
                    let _ = std::fs::create_dir_all(dir);
                }
                let _ = std::fs::copy(&src, dst);
                return;
            }
        }
    }
    #[cfg(not(windows))]
    let _ = dst;
}

/// Silently uninstall the old Electron app, if it is installed.
pub fn remove_old_electron_app() {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        use std::process::Command;
        const NO_WINDOW: u32 = 0x0800_0000;
        let Ok(local) = std::env::var("LOCALAPPDATA") else { return };
        let dir = Path::new(&local).join("Programs").join("typing-cat-studio");
        let un = dir.join("Uninstall Typing Cat Studio.exe");
        if !un.is_file() {
            return;
        }
        let exe = std::env::current_exe().map(|p| p.display().to_string()).unwrap_or_default();
        std::thread::spawn(move || {
            let _ = Command::new(&un).arg("/S").creation_flags(NO_WINDOW).status();
            std::thread::sleep(std::time::Duration::from_secs(20));
            // its old login entry
            let _ = Command::new("reg")
                .args(["delete", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run", "/v", "com.typingcat.studio", "/f"])
                .creation_flags(NO_WINDOW)
                .status();
            // both apps used the shortcut name "My Desktop Companion": put ours back if the old uninstaller took it
            let ps = format!(
                "$w=New-Object -ComObject WScript.Shell; foreach($d in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))){{ $l=Join-Path $d 'My Desktop Companion.lnk'; if(!(Test-Path -LiteralPath $l)){{ $s=$w.CreateShortcut($l); $s.TargetPath='{}'; $s.Save() }} }}",
                exe.replace('\'', "''")
            );
            let _ = Command::new("powershell")
                .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &ps])
                .creation_flags(NO_WINDOW)
                .status();
        });
    }
}
