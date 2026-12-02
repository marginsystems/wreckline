import * as THREE from 'three';

export const TOON = {
  steps: [0.32, 0.32, 0.7, 1] as readonly number[],
  anisotropy: 8,
} as const;

let gradient: THREE.DataTexture | null = null;

export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const data = new Uint8Array(TOON.steps.map((step) => Math.round(step * 255)));
  const texture = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  gradient = texture;
  return texture;
}

export interface ToonOptions {
  readonly map?: THREE.Texture;
  readonly color?: THREE.ColorRepresentation;
  readonly vertexColors?: boolean;
  readonly side?: THREE.Side;
}

export function toon(options: ToonOptions = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    gradientMap: toonGradient(),
    color: options.color ?? 0xffffff,
    vertexColors: options.vertexColors ?? false,
    side: options.side ?? THREE.FrontSide,
    ...(options.map ? { map: options.map } : {}),
  });
}
