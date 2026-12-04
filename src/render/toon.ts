import * as THREE from 'three';

export interface ToonBand {
  readonly from: number;
  readonly shade: number;
}

export const TOON = {
  bands: [
    { from: 0, shade: 0.34 },
    { from: 0.5, shade: 0.7 },
    { from: 0.72, shade: 1 },
  ] as readonly ToonBand[],
  resolution: 64,
  softness: 0.025,
  rimColour: 0xfff1dc,
  rimStrength: 0.32,
  rimPower: 3,
  rimUpFadeStart: 0.45,
  rimUpFadeEnd: 0.85,
  anisotropy: 8,
} as const;

export function toonRamp(bands: readonly ToonBand[], resolution: number, softness: number): number[] {
  const ramp: number[] = [];
  for (let i = 0; i < resolution; i++) {
    const at = (i + 0.5) / resolution;
    let shade = bands[0]?.shade ?? 1;
    for (let b = 1; b < bands.length; b++) {
      const band = bands[b];
      const previous = bands[b - 1];
      if (!band || !previous) continue;
      const t = softness > 0 ? Math.min(1, Math.max(0, (at - band.from + softness / 2) / softness)) : at >= band.from ? 1 : 0;
      shade += (band.shade - previous.shade) * t * t * (3 - 2 * t);
    }
    ramp.push(shade);
  }
  return ramp;
}

let gradient: THREE.DataTexture | null = null;

export function toonGradient(): THREE.DataTexture {
  if (gradient) return gradient;
  const ramp = toonRamp(TOON.bands, TOON.resolution, TOON.softness);
  const data = new Uint8Array(ramp.map((shade) => Math.round(Math.min(1, Math.max(0, shade)) * 255)));
  const texture = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  gradient = texture;
  return texture;
}

const RIM_UNIFORMS = {
  rimColour: { value: new THREE.Color(TOON.rimColour) },
  rimShape: { value: new THREE.Vector4(TOON.rimStrength, TOON.rimPower, TOON.rimUpFadeStart, TOON.rimUpFadeEnd) },
};

const RIM_PARS = `
uniform vec3 rimColour;
uniform vec4 rimShape;
`;

const RIM_LIGHT = `
vec3 rimView = normalize(vViewPosition);
vec3 rimUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
float rimFacing = pow(max(1.0 - clamp(dot(normal, rimView), 0.0, 1.0), 0.0), rimShape.y);
float rimSide = 1.0 - smoothstep(rimShape.z, rimShape.w, dot(normal, rimUp));
outgoingLight += rimColour * diffuseColor.rgb * rimFacing * rimSide * rimShape.x;
#include <opaque_fragment>
`;

export function addRimLight(shader: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, RIM_UNIFORMS);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <gradientmap_pars_fragment>', `#include <gradientmap_pars_fragment>\n${RIM_PARS}`)
    .replace('#include <opaque_fragment>', RIM_LIGHT);
}

export interface ToonOptions {
  readonly map?: THREE.Texture;
  readonly color?: THREE.ColorRepresentation;
  readonly vertexColors?: boolean;
  readonly side?: THREE.Side;
}

export function toon(options: ToonOptions = {}): THREE.MeshToonMaterial {
  const material = new THREE.MeshToonMaterial({
    gradientMap: toonGradient(),
    color: options.color ?? 0xffffff,
    vertexColors: options.vertexColors ?? false,
    side: options.side ?? THREE.FrontSide,
    ...(options.map ? { map: options.map } : {}),
  });
  material.onBeforeCompile = addRimLight;
  material.customProgramCacheKey = () => 'toon-rim';
  return material;
}
