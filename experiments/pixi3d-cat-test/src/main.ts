import { Application, Assets } from 'pixi.js';
import {
  AmbientLight,
  DirectionalLight,
  Model3D,
  View3D,
  type Scene3DSource,
} from '@pixi/3d';
import { OrbitCamera, OutlinePass, ToonMaterial } from '@pixi/3d/extras';
import './style.css';

const MODEL_URL = 'https://vinish-models.pages.dev/cats/orange-tabby.glb';
const viewport = document.querySelector<HTMLDivElement>('#viewport')!;
const loading = document.querySelector<HTMLDivElement>('#loading')!;
const status = document.querySelector<HTMLSpanElement>('#status')!;
const fpsLabel = document.querySelector<HTMLSpanElement>('#fps')!;
const toonToggle = document.querySelector<HTMLButtonElement>('#toonToggle')!;
const spinToggle = document.querySelector<HTMLButtonElement>('#spinToggle');

let app: Application;
let view: View3D;
let cat: Model3D;
let orbit: OrbitCamera;
let autoRotate = true;
let toonEnabled = false;
let activeAnimation = '';
let frameCount = 0;
let fpsWindowStart = performance.now();

function setStatus(message: string, isError = false) {
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function setActiveAnimation(name: string) {
  if (!cat?.player) return;
  const clips = cat.animationLabels;
  if (!clips.includes(name)) {
    setStatus(`Clip unavailable: ${name}`, true);
    return;
  }
  cat.player.stop();
  cat.player.play(name);
  activeAnimation = name;
  document.querySelectorAll<HTMLButtonElement>('[data-anim]').forEach((button) => {
    button.classList.toggle('active', button.dataset.anim === name);
  });
  setStatus(`Playing ${name}`);
}

function setToon(enabled: boolean) {
  if (!cat) return;
  toonEnabled = enabled;
  if (enabled) {
    // Keep each model's original base-colour texture while replacing its lighting model.
    cat.materials = (sourceMaterial: any) => new ToonMaterial({
      baseColor: 0xffffff,
      baseColorTexture: sourceMaterial.textures?.baseColor,
    });
    view.passes = [new OutlinePass({ width: 0.012, color: 0x211a35 })];
  } else {
    cat.materials = undefined;
    view.passes = [];
  }
  toonToggle.classList.toggle('enabled', enabled);
  setStatus(enabled ? 'Toon shading enabled' : `Playing ${activeAnimation || 'default pose'}`);
}

function resetCamera() {
  view.camera.position.set(0, 0.9, 2.9);
  orbit.target.set(0, 0.35, 0);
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
    app.canvas.addEventListener('wheel', (event) => event.preventDefault(), { passive: false });

    view = new View3D({
      autoResize: true,
      environment: { skyColor: 0xe7e8ff, groundColor: 0x8e789f, intensity: 0.7 },
    });
    app.stage.addChild(view);

    const sun = new DirectionalLight({ color: 0xfff1dc, intensity: 2.5 });
    sun.position.set(-3, 5, 4);
    sun.lookAt({ x: 0, y: 0.3, z: 0 });
    const fill = new AmbientLight({ color: 0xd8d5ff, intensity: 1.1 });
    view.root.addChild(sun, fill);

    view.camera.position.set(0, 0.9, 2.9);
    orbit = new OrbitCamera({
      view,
      target: { x: 0, y: 0.35, z: 0 },
      autoRotate,
      enableDamping: true,
      minDistance: 1.3,
      maxDistance: 5.5,
      maxPolarAngle: Math.PI * 0.48,
    });

    setStatus('Loading GLB model…');
    const source = await Assets.load<Scene3DSource>(MODEL_URL);
    cat = new Model3D({ source, castShadow: false, receiveShadow: false });
    if (cat.height > 0) cat.scale.set(0.95 / cat.height);
    view.root.addChild(cat);

    const clips = cat.animationLabels;
    document.querySelectorAll<HTMLButtonElement>('[data-anim]').forEach((button) => {
      button.disabled = !clips.includes(button.dataset.anim ?? '');
      button.addEventListener('click', () => setActiveAnimation(button.dataset.anim!));
    });

    if (clips.length) setActiveAnimation(clips.includes('Idle') ? 'Idle' : clips[0]);
    else setStatus('Model loaded — no animation clips found');

    loading.classList.add('hidden');
    toonToggle.disabled = false;
    setStatus(clips.length ? `Character ready · ${clips.length} clips` : 'Character ready');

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

toonToggle.disabled = true;
toonToggle.addEventListener('click', () => setToon(!toonEnabled));
spinToggle?.addEventListener('click', () => {
  autoRotate = !autoRotate;
  if (orbit) orbit.autoRotate = autoRotate;
  spinToggle.classList.toggle('enabled', autoRotate);
});
document.querySelector<HTMLButtonElement>('#frontBtn')?.addEventListener('click', resetCamera);
document.querySelector<HTMLButtonElement>('#resetBtn')?.addEventListener('click', resetCamera);

void start();
