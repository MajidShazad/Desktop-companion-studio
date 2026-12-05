# Streamies Studio — PixiJS 3D Cat Lab

An isolated renderer experiment on `feature/pixi3d-cat-test`. It does not replace or modify the current Tauri app.

## Run

```bash
cd experiments/pixi3d-cat-test
npm install
npm run dev
```

Open the Vite URL printed in the terminal (default port 4178).

## Test scope

- Load a rigged GLB cat through PixiJS 3D.
- Orbit the camera through 360 degrees and zoom.
- Switch Idle, Walk, Trot, Run, Sit and Meow clips.
- Toggle toon materials and outline pass.
- Measure the preview frame rate.

## Test asset and license

Orange Tabby by vinish.dev:
https://vinish.dev/free-3d-models/cats

Licensed under Creative Commons Attribution 4.0 (CC BY 4.0). Required credit:
"Orange Tabby" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0.

The prototype loads the GLB from the publisher's public host, so the first load needs internet access. For a production build, download and bundle the asset with its credit notice after reviewing the license.

## Important

PixiJS 3D is still beta. This is a browser-based renderer prototype, not yet integrated into the Tauri overlay. Verify WebGL2 support, model loading, material conversion, frame pacing and memory usage before adopting it in production.
