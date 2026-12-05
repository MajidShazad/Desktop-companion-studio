import { Application, Assets } from 'pixi.js';
import { AmbientLight, DirectionalLight, Model3D, View3D } from '@pixi/3d';
import type { Scene3DSource } from '@pixi/3d';
import { OrbitCamera, OutlinePass, ToonMaterial } from '@pixi/3d/extras';
import './style.css';

const MODEL_URL = 'https://vinish-models.pages.dev/cats/orange-tabby.glb';
const viewport = document.querySelector<HTMLDivElement>('#viewport')!;
const loading = document.querySelector<HTMLDivElement>('#loading')!;
const status = document.querySelector<HTMLSpanElement>('#status')!;
const fpsLabel = document.querySelector<HTMLSpanElement>('#fps')!;
const toonToggle = document.querySelector<HTMLButtonElement>('#toonToggle')!;
const spinToggle = document.querySelector<HTMLButtonElement>('#spinToggle')!;

let app: Application;
let view: View3D;
let cat: Model3D;
let autoRotate = true;
let toonEnabled = false;
let activeAnimation = 'Idle';
let frameCount = 0;
let fpsWindowStart = performance.now();

function setStatus(message: string, isError = false) {
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function setActiveAnimation(name: string) {
  if (!cat) return;
  try {
    cat.player?.play(name);
    activeAnimation = name;
    document.querySelectorAll<HTMLButtonElement>('[data-anim]').forEach((button) => {
      button.classList.toggle('active', button.dataset.anim === name);
    });
    setStatus(`Playing ${name}`);
  } catch (error) {
    console.warn(`Animation clip "${name}" is unavailable`, error);
    setStatus(`Clip unavailable: ${name}`, true);
  }
}

function setToon(enabled: boolean) {
  if (!cat) return;
  toonEnabled = enabled;
  if (enabled) {
    // The material callback runs once per source material. Keep its base-colour map.
    cat.materials = (sourceMaterial: any) => new ToonMaterial({
      baseColor: sourceMaterial.baseColor ?? 0xffffff,
      baseColorTexture: sourceMaterial.textures?.baseColor,
      bands: 3,
      rimIntensity: 0.12,
    });
    view.passes = [new OutlinePass({ width: 0.018, color: 0x211a35 })];
  } else {
    cat.materials = undefined;
    view.passes = [];
  }
  toonToggle.classList.toggle('enabled', enabled);
  setStatus(enabled ? 'Toon shading enabled' : `Playing ${activeAnimation}`);
}

function resetCamera() {
  view.camera.position.set(0, 0.9, 2.9);
  view.camera.lookAt({ x: 0, y: 0.35, z: 0 });
}

async function start() {
  try {
    app = new Application();
    await app.init({
      preference: 'webgl',
      antialias: true,
      backgroundAlpha: 0,
      resizeTo: viewport,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    viewport.prepend(app.canvas);
    app.canvas.setAttribute('aria-label', 'Interactive 3D cat preview');

    view = new View3D({
      autoResize: true,
      environment: { skyColor: 0xe7e8ff, groundColor: 0x8e789f, intensity: 0.7 },
    });
    app.stage.addChild(view);
    view.passes = [];

    const sun = new DirectionalLight({ color: 0xfff1dc, intensity: 2.5 });
    sun.position.set(-3, 5, 4);
    sun.lookAt({ x: 0, y: 0.3, z: 0 });
    const fill = new AmbientLight({ color: 0xd8d5ff, intensity: 1.1 });
    view.root.addChild(sun, fill);

    view.camera.position.set(0, 0.9, 2.9);
    view.camera.lookAt({ x: 0, y: 0.35, z: 0 });
    new OrbitCamera({ view, autoRotate: true });

    setStatus('Loading GLB model…');
    const source = await Assets.load<Scene3DSource>(MODEL_URL);
    cat = new Model3D({ source });
    if (cat.height > 0) cat.scale.set(0.95 / cat.height);
    view.root.addChild(cat);

    const animationButtons = document.querySelectorAll<HTMLButtonElement>('[data-anim]');
    animationButtons.forEach((button) => {
      button.addEventListener('click', () => setActiveAnimation(button.dataset.anim!));
    });

    // The source model's first clip is used as the initial preview animation.
    const firstClip = (source as any).animations?.[0]?.name ?? 'Idle';
    setActiveAnimation(firstClip);
    loading.classList.add('hidden');
    setStatus('Character ready');

    app.ticker.add(() => {
      frameCount++;
      const now = performance.now();
      if (now - fpsWindowStart >= 1000) {
        fpsLabel.textContent = `FPS ${Math.round(frameCount * 1000 / (now - fpsWindowStart))}`;
        frameCount = 0;
        fpsWindowStart = now;
      }
    });
  } catch (error) {
    console.error(error);
    loading.innerHTML = '<strong>Could not load the cat model</strong><span>Check your connection or open the model source link below.</span>';
    setStatus('Model load failed', true);
  }
}

toonToggle.addEventListener('click', () => setToon(!toonEnabled));
spinToggle.addEventListener('click', () => {
  autoRotate = !autoRotate;
  spinToggle.classList.toggle('enabled', autoRotate);
  // OrbitCamera reads this option; recreate only the camera controller state on toggle.
  setStatus(autoRotate ? 'Auto rotation enabled' : 'Auto rotation paused');
});
document.querySelector<HTMLButtonElement>('#frontBtn')?.addEventListener('click', resetCamera);
document.querySelector<HTMLButtonElement>('#resetBtn')?.addEventListener('click', resetCamera);

void start();
