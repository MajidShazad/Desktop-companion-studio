<div align="center">

<img src="assets/logo.png" alt="Streamies Studio logo" width="120">

<img src="assets/cover.png" alt="Streamies Studio" width="100%">

# 🐾 Streamies Studio

*Formerly My Desktop Companion.*

**A little cat that types along with you.**

A desktop pet for Windows that reacts to every key you press and every click — good company while you work, and a charming overlay for your stream.

[⬇️ **Download for Windows**](https://github.com/MajidShazad/Desktop-companion-studio/releases/latest) &nbsp;·&nbsp; [🌐 Website](https://majidshazad.github.io/Desktop-companion-studio/) &nbsp;·&nbsp; [🎵 TikTok](https://www.tiktok.com/@majidshazad2) &nbsp;·&nbsp; [📸 Instagram](https://www.instagram.com/themajidshazad)

![Platform](https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0A84FF?style=flat-square)
![Version](https://img.shields.io/github/v/release/MajidShazad/Desktop-companion-studio?style=flat-square&color=FFC629)
![Price](https://img.shields.io/badge/price-free-35D58A?style=flat-square)
![Auto-update](https://img.shields.io/badge/updates-automatic-8B7FD6?style=flat-square)

</div>

---

## ✨ What it does

- **A brand-new cat (v5)** — hand-drawn, with bending arms, real paws, skinned ears and a living tail
- **Types with you** — paws hit the keys as you type, one paw follows your mouse, and she reacts to clicks and scrolling
- **42 animations** — eating, yapping, stretching, grooming, kneading, naps and heavy breathing after a long typing burst
- **Make her yours** — 9 coats plus custom colours, 8 eye styles with lashes, head and body types, 7 tail styles and a sticker silhouette
- **Toon look on your GPU** — cel shading, gloss, rim light and textures, with Performance, Balanced and Ultra presets
- **Stream-ready** — transparent or green-screen overlay that drops straight into OBS
- **Hard achievements** — 15 challenges and a long level road, all starting from zero in v5
- **Anywhere you want** — resize, fade and drag her onto any monitor

## ⬇️ Download & install

1. Grab the latest installer from the [**Releases**](https://github.com/MajidShazad/Desktop-companion-studio/releases/latest) page, or from the [website](https://majidshazad.github.io/Desktop-companion-studio/).
2. Run the `.exe` — it installs in a few seconds.
3. If Windows shows **“Windows protected your PC”**, click **More info → Run anyway**. The app isn’t code-signed yet, so Windows shows this for any new app — it doesn’t mean anything is wrong.
4. Your cat appears on the desktop. Open the studio from the tray icon to customize it.

The app **updates itself automatically** whenever a new version ships.

## 🖥️ Requirements

- Windows 10 or 11 (64-bit)
- Light enough for low-spec PCs: since v4 the app runs on [Tauri](https://tauri.app) and the Windows WebView2 runtime instead of a bundled Chromium, so the installer is a fraction of the old size and it uses far less memory

## 🛠️ Build it yourself

```bash
npm ci
npm run dev      # run the app (Windows)
npm run build    # make the installer in src-tauri/target/release/bundle/nsis
```

You need [Rust](https://rustup.rs) and Node 20. The pages live in `web/`, the app itself in `src-tauri/`.

## 📜 What's new

See [CHANGELOG.md](CHANGELOG.md) for every release.

## 🗺️ Roadmap

This is a personal project in its first run — built in the open.

| Stage | What |
|---|---|
| **Now** | The reactive desktop cat — a brand-new character, 42 animations, deep customization, OBS-ready |
| **Next** | More widgets: clocks, alerts and overlays that react the same living way |
| **Exploring** | A drop-in stream-graphics library creators can add features to |
| **Open** | Viewer requests and feedback steer what gets built next |

## 💬 Feedback & ideas

Got a feature idea or found a bug? I’d genuinely love to hear it.

- 🎵 TikTok — [@majidshazad2](https://www.tiktok.com/@majidshazad2)
- 📸 Instagram — [@themajidshazad](https://www.instagram.com/themajidshazad)
- 🐛 Open an [issue](https://github.com/MajidShazad/Desktop-companion-studio/issues) right here on GitHub

## 👋 About

**Streamies Studio** is made by **Majid Shazad** — a designer with a background in stream graphics and animation, building digital products that offer variety and value.

It started as one reactive cat, but the goal is bigger: a toolkit of living companions, widgets and overlays for anyone who wants to bring their desktop and streams to life. Right now it’s in active testing and debugging — this is just the first run.

---

<div align="center">
<sub>© Majid Shazad · Free to use · Share it with anyone who wants the cat 🐈‍⬛</sub>
</div>
