import * as THREE from 'three';
import type { Crowd, Walker, WalkerMode } from '../../sim/pedestrians.ts';
import { addRimLight, toon } from '../render/toon.ts';
import type { CrowdCast } from './crowd-bake.ts';
import { createMotion, moveLayout, stepMotion, writeInfluences, type Durations, type Motion } from './crowd-motion.ts';
import { buildOf, castOf, CAST, paletteOf, paletteRow, REGION_COUNT } from './crowd-paint.ts';

export const PEOPLE = {
  pivot: 0.95,
  standingDurations: { walk: 1, jog: 1, idle: 1, talk: 1, flinch: 1, air: 1 } satisfies Durations,
  shadows: true,
} as const;

export const CROWD_SHADER = {
  cacheKey: 'toon-rim-crowd',
  vertexPars: 'attribute float region;\nattribute float crowdRow;\nuniform sampler2D crowdPalette;\nvarying vec3 vPaint;',
  vertexMain: 'vPaint = texelFetch(crowdPalette, ivec2(int(region + 0.5), int(crowdRow + 0.5)), 0).rgb;',
  fragmentPars: 'varying vec3 vPaint;',
  fragmentMain: 'diffuseColor.rgb *= vPaint;',
} as const;

export interface PedestrianView {
  readonly object: THREE.Object3D;
  update(crowd: Crowd, dt: number): void;
  puffs(): readonly { x: number; y: number; z: number }[];
}

export function paletteTexture(walkers: readonly Walker[]): THREE.DataTexture {
  const data = new Float32Array(REGION_COUNT * Math.max(1, walkers.length) * 4);
  const colour = new THREE.Color();
  walkers.forEach((walker, row) => {
    paletteRow(paletteOf(walker)).forEach((hex, region) => {
      colour.set(hex);
      data.set([colour.r, colour.g, colour.b, 1], (row * REGION_COUNT + region) * 4);
    });
  });
  const texture = new THREE.DataTexture(data, REGION_COUNT, Math.max(1, walkers.length), THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export interface ShaderSource {
  readonly uniforms: { [name: string]: THREE.IUniform };
  vertexShader: string;
  fragmentShader: string;
}

export function paintCrowd(shader: ShaderSource, palette: THREE.Texture): void {
  shader.uniforms.crowdPalette = { value: palette };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${CROWD_SHADER.vertexPars}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${CROWD_SHADER.vertexMain}`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${CROWD_SHADER.fragmentPars}`)
    .replace('#include <color_fragment>', `#include <color_fragment>\n${CROWD_SHADER.fragmentMain}`);
}

export function crowdMaterial(palette: THREE.Texture): THREE.MeshToonMaterial {
  const material = toon();
  material.onBeforeCompile = (shader) => {
    addRimLight(shader);
    paintCrowd(shader, palette);
  };
  material.customProgramCacheKey = () => CROWD_SHADER.cacheKey;
  return material;
}

interface Slot {
  readonly mesh: THREE.InstancedMesh;
  readonly index: number;
  readonly weights: Float32Array;
  readonly stride: number;
}

export interface DressedCrowd {
  readonly meshes: readonly THREE.InstancedMesh[];
  readonly slots: readonly Slot[];
}

export function dressCrowd(walkers: readonly Walker[], cast: CrowdCast): DressedCrowd {
  const layout = moveLayout();
  const stride = layout.total + 1;
  const material = crowdMaterial(paletteTexture(walkers));
  const groups = CAST.map((_, variant) => walkers.map((walker, row) => ({ walker, row })).filter(({ walker }) => castOf(walker) === variant));
  const slots: Slot[] = [];
  const meshes: THREE.InstancedMesh[] = [];
  groups.forEach((members, variant) => {
    const geometry = cast.variants[variant];
    if (!geometry || members.length === 0) return;
    const dressed = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) dressed.setAttribute(name, attribute);
    dressed.setIndex(geometry.getIndex());
    dressed.morphAttributes = geometry.morphAttributes;
    dressed.morphTargetsRelative = geometry.morphTargetsRelative;
    dressed.setAttribute('crowdRow', new THREE.InstancedBufferAttribute(Float32Array.from(members.map(({ row }) => row)), 1));
    const mesh = new THREE.InstancedMesh(dressed, material, members.length);
    mesh.name = `pedestrians-${CAST[variant]?.body ?? 'person'}-${CAST[variant]?.hair ?? variant}`;
    mesh.castShadow = PEOPLE.shadows;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const weights = new Float32Array(stride * members.length);
    mesh.morphTexture = new THREE.DataTexture(weights, stride, members.length, THREE.RedFormat, THREE.FloatType);
    mesh.morphTexture.needsUpdate = true;
    meshes.push(mesh);
    members.forEach(({ row }, index) => {
      slots[row] = { mesh, index, weights, stride };
    });
  });
  return { meshes, slots };
}

export function createPedestrianView(crowd: Crowd, cast: Promise<CrowdCast>): PedestrianView {
  const object = new THREE.Group();
  object.name = 'pedestrians';
  let durations: Durations = PEOPLE.standingDurations;
  let dressed: DressedCrowd | null = null;
  let motions: Motion[] = crowd.walkers.map((walker) => createMotion(walker, durations));
  const lastModes: WalkerMode[] = crowd.walkers.map((walker) => walker.mode);
  const landed: { x: number; y: number; z: number }[] = [];
  const layout = moveLayout();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const root = new THREE.Matrix4();
  const unpivot = new THREE.Matrix4().makeTranslation(0, -PEOPLE.pivot, 0);
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  const pose = (walker: Walker, slot: Slot, motion: Motion): void => {
    if (walker.mode === 'gone') {
      slot.mesh.setMatrixAt(slot.index, hidden);
      return;
    }
    const build = buildOf(walker);
    rotation.setFromEuler(euler.set(walker.tiltX, walker.heading, walker.tiltZ, 'YXZ'));
    root.compose(position.set(walker.x, walker.y + PEOPLE.pivot, walker.z), rotation, scale.set(build[0], build[1], build[2])).multiply(unpivot);
    slot.mesh.setMatrixAt(slot.index, root);
    const at = slot.index * slot.stride;
    slot.weights[at] = 1;
    writeInfluences(motion, durations, layout, slot.weights, at + 1);
  };

  cast
    .then((loaded) => {
      durations = loaded.durations;
      motions = crowd.walkers.map((walker) => createMotion(walker, durations));
      dressed = dressCrowd(crowd.walkers, loaded);
      object.add(...dressed.meshes);
      view.update(crowd, 0);
    })
    .catch((error: unknown) => {
      console.error('the pedestrians did not load', error);
    });

  const view: PedestrianView = {
    object,
    update(next, dt) {
      landed.length = 0;
      next.walkers.forEach((walker, i) => {
        if (lastModes[i] === 'flying' && walker.mode === 'gone') landed.push({ x: walker.x, y: walker.y, z: walker.z });
        lastModes[i] = walker.mode;
        const motion = motions[i];
        if (!motion) return;
        stepMotion(motion, walker, dt, durations);
        const slot = dressed?.slots[i];
        if (slot) pose(walker, slot, motion);
      });
      for (const mesh of dressed?.meshes ?? []) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.morphTexture) mesh.morphTexture.needsUpdate = true;
      }
    },
    puffs: () => landed,
  };
  return view;
}
