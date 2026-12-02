import * as THREE from 'three';

export const RENDER = {
  pixelHeight: 360,
  minPixelHeight: 240,
  maxPixelScale: 4,
  fov: 62,
  near: 0.3,
  far: 520,
  sky: 0xd9a77a,
  horizon: 0xe8c39a,
  fogNear: 90,
  fogFar: 330,
  sunColor: 0xffe2b8,
  sunIntensity: 2.4,
  sunOffset: new THREE.Vector3(-60, 110, -40),
  skyLight: 0xbfd0e8,
  groundLight: 0x6b5340,
  hemiIntensity: 1.35,
  shadowSize: 1024,
  shadowReach: 70,
} as const;

export interface Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  follow(x: number, z: number): void;
  render(): void;
}

function skyTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createLinearGradient(0, 0, 0, 64);
    gradient.addColorStop(0, '#6f8fb4');
    gradient.addColorStop(0.55, '#d9a77a');
    gradient.addColorStop(1, '#e8c39a');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 2, 64);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(RENDER.horizon, RENDER.fogNear, RENDER.fogFar);

  const camera = new THREE.PerspectiveCamera(RENDER.fov, 1, RENDER.near, RENDER.far);

  scene.add(new THREE.HemisphereLight(RENDER.skyLight, RENDER.groundLight, RENDER.hemiIntensity));
  const sun = new THREE.DirectionalLight(RENDER.sunColor, RENDER.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(RENDER.shadowSize, RENDER.shadowSize);
  const reach = RENDER.shadowReach;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 400 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0015;
  scene.add(sun, sun.target);

  function resize(): void {
    const scale = Math.min(RENDER.maxPixelScale, Math.max(1, window.innerHeight / RENDER.pixelHeight));
    const height = Math.max(RENDER.minPixelHeight, Math.round(window.innerHeight / scale));
    const width = Math.round((window.innerWidth / window.innerHeight) * height);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  return {
    renderer,
    scene,
    camera,
    follow(x, z) {
      sun.target.position.set(x, 0, z);
      sun.position.set(x + RENDER.sunOffset.x, RENDER.sunOffset.y, z + RENDER.sunOffset.z);
    },
    render() {
      renderer.render(scene, camera);
    },
  };
}
