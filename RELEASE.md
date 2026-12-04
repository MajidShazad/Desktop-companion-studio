# Streamies Studio: releases and updates

The app is built with Tauri 2: a small Rust program (`src-tauri/`) that shows the pages in `web/`
using Windows' built-in WebView2. GitHub builds and publishes every release; nothing has to be built by hand.

## Shipping a new version
1. Change `"version"` in `package.json` **and** `src-tauri/Cargo.toml` (for example 4.0.0 to 4.1.0). It must be higher than the last one.
2. Commit and push to `main`. That's it: GitHub sees a version it hasn't released yet and releases it.
   (Pushing a tag like `v4.1.0` works too.)
3. GitHub builds the Windows installer (about 10 minutes) and publishes it under Releases with:
   - `Streamies-Studio-Setup.exe`: always the newest installer. The website's download button points here, so it never needs editing.
   - `Streamies-Studio-Setup-<version>.exe`: the same file with its version in the name.
   - `My-Desktop-Companion-Setup.exe`: the same file under the name used before v4.5.0, so older links keep working.
   - `latest.json`: what the installed app checks for updates.
   - `latest.yml`: lets old v3.x (Electron) installs update themselves to v4.
4. Every installed app picks it up within hours, or straight away from Settings > Updates > Check for updates.

Pushing to `main` without changing the version, or to any other branch, only test-builds the app; the installer is attached to that workflow run as an artifact.

## How updates work
The app reads `releases/latest/download/latest.json`, downloads the new installer in the background,
checks its SHA-256, and installs it silently when the user presses "Restart & update". The repository must stay public.

## Moving from v3 (Electron) to v4 (Tauri)
- Old installs see v4 as a normal update and install it.
- On its first start, v4 copies the old cats and settings, then quietly uninstalls the old app so only one companion runs.

## Download link for buyers
`https://github.com/MajidShazad/Desktop-companion-studio/releases/latest/download/Streamies-Studio-Setup.exe`
(Links to `My-Desktop-Companion-Setup.exe` sent out before the rename still work.)
(Etsy's file limit is 20 MB, so put this link, or the website, in the PDF you deliver on Etsy.)

## About the name
The app was renamed from My Desktop Companion to Streamies Studio in v4.5.0. Inside Windows it still installs under its
old product name (`productName` in `src-tauri/tauri.conf.json`), so updates keep landing in the same folder and the
same settings. Changing `productName` would install a second copy next to the old one, so leave it unless a migration
step is added.

## Notes
- The installer is not code-signed, so Windows SmartScreen shows "More info > Run anyway" on first install. A code-signing certificate removes this.
- If a PC has no WebView2 (rare on Windows 10/11), the installer adds it automatically.
- The app contacts GitHub only to check for and download updates. It sends nothing you type.
