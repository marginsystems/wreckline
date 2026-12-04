import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CAST, type CastMember } from './crowd-paint.ts';
import { MOVE_NAMES, MOVES, moveLayout, sampleTimes, type Durations, type MoveName } from './crowd-motion.ts';

export const CAST_FILES = {
  directory: 'models/people',
  man: 'man.glb',
  woman: 'woman.glb',
  moves: 'moves.glb',
  body: 'body',
  hairPrefix: 'hair-',
  skirt: 'skirt',
  region: '_region',
  pelvis: 'pelvis',
} as const;

export const STANDING_MOVE: MoveName = 'idle';

export interface CrowdCast {
  readonly variants: readonly THREE.BufferGeometry[];
  readonly durations: Durations;
}

export interface CastFiles {
  readonly man: GLTF;
  readonly woman: GLTF;
  readonly moves: GLTF;
}

export function skinMatrices(bones: readonly THREE.Object3D[], inverses: readonly THREE.Matrix4[], bind: THREE.Matrix4, bindInverse: THREE.Matrix4, out: Float32Array): void {
  const m = new THREE.Matrix4();
  bones.forEach((bone, i) => {
    const inverse = inverses[i];
    if (!inverse) return;
    m.multiplyMatrices(bone.matrixWorld, inverse).premultiply(bindInverse).multiply(bind);
    out.set(m.elements, i * 16);
  });
}

export interface SkinData {
  readonly positions: ArrayLike<number>;
  readonly normals: ArrayLike<number>;
  readonly joints: ArrayLike<number>;
  readonly weights: ArrayLike<number>;
}

export function skinInto(matrices: Float32Array, data: SkinData, positions: Float32Array, normals: Float32Array): void {
  const count = positions.length / 3;
  const s = new Float32Array(12);
  for (let v = 0; v < count; v++) {
    s.fill(0);
    for (let k = 0; k < 4; k++) {
      const w = data.weights[v * 4 + k] ?? 0;
      if (w === 0) continue;
      const o = (data.joints[v * 4 + k] ?? 0) * 16;
      for (let c = 0; c < 4; c++) {
        s[c * 3] = (s[c * 3] ?? 0) + (matrices[o + c * 4] ?? 0) * w;
        s[c * 3 + 1] = (s[c * 3 + 1] ?? 0) + (matrices[o + c * 4 + 1] ?? 0) * w;
        s[c * 3 + 2] = (s[c * 3 + 2] ?? 0) + (matrices[o + c * 4 + 2] ?? 0) * w;
      }
    }
    const px = data.positions[v * 3] ?? 0;
    const py = data.positions[v * 3 + 1] ?? 0;
    const pz = data.positions[v * 3 + 2] ?? 0;
    const nx = data.normals[v * 3] ?? 0;
    const ny = data.normals[v * 3 + 1] ?? 0;
    const nz = data.normals[v * 3 + 2] ?? 0;
    for (let r = 0; r < 3; r++) {
      const x = s[r] ?? 0;
      const y = s[3 + r] ?? 0;
      const z = s[6 + r] ?? 0;
      positions[v * 3 + r] = x * px + y * py + z * pz + (s[9 + r] ?? 0);
      normals[v * 3 + r] = x * nx + y * ny + z * nz;
    }
    const length = Math.hypot(normals[v * 3] ?? 0, normals[v * 3 + 1] ?? 0, normals[v * 3 + 2] ?? 0) || 1;
    for (let r = 0; r < 3; r++) normals[v * 3 + r] = (normals[v * 3 + r] ?? 0) / length;
  }
}

function attributeArray(geometry: THREE.BufferGeometry, name: string): ArrayLike<number> {
  const attribute = geometry.getAttribute(name);
  if (!attribute) throw new Error(`the crowd mesh has no ${name}`);
  return Array.from({ length: attribute.count * attribute.itemSize }, (_, i) => attribute.getComponent(Math.floor(i / attribute.itemSize), i % attribute.itemSize));
}

function skinDataOf(mesh: THREE.SkinnedMesh): SkinData {
  const g = mesh.geometry;
  return { positions: attributeArray(g, 'position'), normals: attributeArray(g, 'normal'), joints: attributeArray(g, 'skinIndex'), weights: attributeArray(g, 'skinWeight') };
}

export function groundOf(frames: readonly Float32Array[], from: number, count: number): number {
  let low = Infinity;
  for (const frame of frames.slice(from, from + count)) for (let k = 1; k < frame.length; k += 3) low = Math.min(low, frame[k] ?? 0);
  return Number.isFinite(low) ? low : 0;
}

export interface BakeInput {
  readonly root: THREE.Object3D;
  readonly parts: readonly THREE.SkinnedMesh[];
  readonly clips: ReadonlyMap<MoveName, THREE.AnimationClip>;
  readonly pelvisScale: number;
}

export function bakeParts(input: BakeInput): THREE.BufferGeometry[] {
  const first = input.parts[0];
  if (!first) return [];
  const skeleton = first.skeleton;
  const pelvis = input.root.getObjectByName(CAST_FILES.pelvis);
  const datas = input.parts.map(skinDataOf);
  const frames = datas.map(() => ({ positions: [] as Float32Array[], normals: [] as Float32Array[] }));
  const matrices = new Float32Array(skeleton.bones.length * 16);
  const mixer = new THREE.AnimationMixer(input.root);
  for (const name of MOVE_NAMES) {
    const clip = input.clips.get(name);
    if (!clip) throw new Error(`the crowd moves have no ${name}`);
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    for (const time of sampleTimes(MOVES[name], clip.duration)) {
      mixer.setTime(time);
      pelvis?.position.multiplyScalar(input.pelvisScale);
      input.root.updateMatrixWorld(true);
      skinMatrices(skeleton.bones, skeleton.boneInverses, first.bindMatrix, first.bindMatrixInverse, matrices);
      datas.forEach((data, i) => {
        const positions = new Float32Array(data.positions.length);
        const normals = new Float32Array(data.normals.length);
        skinInto(matrices, data, positions, normals);
        frames[i]?.positions.push(positions);
        frames[i]?.normals.push(normals);
      });
    }
    action.stop();
    mixer.uncacheAction(clip);
  }
  const lift = -groundOf(frames[0]?.positions ?? [], moveLayout().offsets[STANDING_MOVE], MOVES[STANDING_MOVE].frames);
  for (const part of frames) for (const frame of part.positions) for (let k = 1; k < frame.length; k += 3) frame[k] = (frame[k] ?? 0) + lift;
  return input.parts.map((part, i) => {
    const data = datas[i];
    const baked = frames[i];
    const region = part.geometry.getAttribute(CAST_FILES.region);
    if (!data || !baked || !region) throw new Error('the crowd mesh has no regions');
    const geometry = new THREE.BufferGeometry();
    const base = Float32Array.from(data.positions);
    const normal = Float32Array.from(data.normals);
    geometry.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('region', new THREE.BufferAttribute(Float32Array.from({ length: region.count }, (_, k) => region.getX(k)), 1));
    const index = part.geometry.getIndex();
    if (index) geometry.setIndex(Array.from({ length: index.count }, (_, k) => index.getX(k)));
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = baked.positions.map((frame) => new THREE.BufferAttribute(frame.map((v, k) => v - (base[k] ?? 0)), 3));
    geometry.morphAttributes.normal = baked.normals.map((frame) => new THREE.BufferAttribute(frame.map((v, k) => v - (normal[k] ?? 0)), 3));
    return geometry;
  });
}

function skinnedMeshes(scene: THREE.Object3D): Map<string, THREE.SkinnedMesh> {
  const found = new Map<string, THREE.SkinnedMesh>();
  scene.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh) found.set(object.name, object);
  });
  return found;
}

function restHeight(scene: THREE.Object3D): number {
  const pelvis = scene.getObjectByName(CAST_FILES.pelvis);
  if (!pelvis) throw new Error('the crowd skeleton has no pelvis');
  return pelvis.position.z;
}

function partsOf(member: CastMember): string[] {
  return [CAST_FILES.body, `${CAST_FILES.hairPrefix}${member.hair}`, ...(member.skirt ? [CAST_FILES.skirt] : [])];
}

export function castFrom(files: CastFiles): CrowdCast {
  const clips = new Map<MoveName, THREE.AnimationClip>();
  for (const clip of files.moves.animations) {
    const name = MOVE_NAMES.find((move) => move === clip.name);
    if (name) clips.set(name, clip);
  }
  const durations = Object.fromEntries(MOVE_NAMES.map((name) => [name, clips.get(name)?.duration ?? 1])) as Record<MoveName, number>;
  const restOfMoves = restHeight(files.moves.scene);
  const baked = new Map<string, THREE.BufferGeometry>();
  for (const body of ['man', 'woman'] as const) {
    const scene = files[body].scene;
    const meshes = skinnedMeshes(scene);
    const names = [...new Set(CAST.filter((member) => member.body === body).flatMap(partsOf))];
    const parts = names.map((name) => {
      const mesh = meshes.get(name);
      if (!mesh) throw new Error(`the ${body} has no ${name}`);
      return mesh;
    });
    scene.updateMatrixWorld(true);
    const geometries = bakeParts({ root: scene, parts, clips, pelvisScale: restHeight(scene) / restOfMoves });
    names.forEach((name, i) => {
      const geometry = geometries[i];
      if (geometry) baked.set(`${body}/${name}`, geometry);
    });
  }
  const variants = CAST.map((member) => {
    const pieces = partsOf(member).map((name) => baked.get(`${member.body}/${name}`));
    const merged = mergeGeometries(pieces.filter((piece): piece is THREE.BufferGeometry => piece !== undefined), false);
    if (!merged) throw new Error(`could not dress the ${member.body} with ${member.hair} hair`);
    merged.morphTargetsRelative = true;
    return merged;
  });
  return { variants, durations };
}

export async function loadCrowdCast(base: string): Promise<CrowdCast> {
  const loader = new GLTFLoader();
  const url = (file: string): string => new URL(`${CAST_FILES.directory}/${file}`, base).href;
  const [man, woman, moves] = await Promise.all([loader.loadAsync(url(CAST_FILES.man)), loader.loadAsync(url(CAST_FILES.woman)), loader.loadAsync(url(CAST_FILES.moves))]);
  return castFrom({ man, woman, moves });
}
