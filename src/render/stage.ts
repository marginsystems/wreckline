import * as THREE from 'three';
import { InkPass } from './ink-pass.ts';
import { createSkyDome } from './sky-dome.ts';

export const RENDER = {
  maxPixelRatio: 2,
  fov: 62,
  near: 0.3,
  far: 620,
  horizon: 0xf0c89a,
  fogNear: 140,
  fogFar: 470,
  sunColor: 0xfff0d8,
  sunIntensity: 2.6,
  sunOffset: new THREE.Vector3(-70, 120, -45),
  skyLight: 0xcfe0f2,
  groundLight: 0x8a6c50,
  hemiIntensity: 1.25,
  exposure: 1.08,
  shadowSize: 2048,
  shadowReach: 80,
  shadowBias: -0.0006,
  shadowNormalBias: 0.04,
} as const;

export interface Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  follow(x: number, z: number): void;
  hideFromInk(object: THREE.Object3D): void;
  render(): void;
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = RENDER.exposure;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(RENDER.horizon);
  scene.fog = new THREE.Fog(RENDER.horizon, RENDER.fogNear, RENDER.fogFar);

  const camera = new THREE.PerspectiveCamera(RENDER.fov, 1, RENDER.near, RENDER.far);
  const sky = createSkyDome(RENDER.far * 0.9);
  scene.add(sky);

  scene.add(new THREE.HemisphereLight(RENDER.skyLight, RENDER.groundLight, RENDER.hemiIntensity));
  const sun = new THREE.DirectionalLight(RENDER.sunColor, RENDER.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(RENDER.shadowSize, RENDER.shadowSize);
  const reach = RENDER.shadowReach;
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 420 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = RENDER.shadowBias;
  sun.shadow.normalBias = RENDER.shadowNormalBias;
  scene.add(sun, sun.target);

  const ink = new InkPass();
  const unInked: THREE.Object3D[] = [sky];

  function resize(): void {
    const ratio = Math.min(RENDER.maxPixelRatio, window.devicePixelRatio || 1);
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    renderer.setPixelRatio(ratio);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    ink.setSize(width, height, ratio);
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
      sky.position.copy(camera.position);
    },
    hideFromInk(object) {
      unInked.push(object);
    },
    render() {
      ink.render(renderer, scene, camera, unInked);
    },
  };
}
