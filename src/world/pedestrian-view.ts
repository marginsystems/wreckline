import * as THREE from 'three';
import { clamp, damp, lerp } from '../../sim/math.ts';
import type { Crowd, Walker, WalkerMode } from '../../sim/pedestrians.ts';
import { toon } from '../render/toon.ts';
import { cylinder, mergeParts, part, type Part } from './parts.ts';

interface Outfit {
  readonly shirt: number;
  readonly trousers: number;
  readonly hat: number | null;
}

export const PEOPLE = {
  skins: [0xf3d2b3, 0xe2b58f, 0xc99366, 0xa5714a, 0x7d5236, 0xf0c9a0] as readonly number[],
  hairs: [0x2b211c, 0x5b3a23, 0x8c5c30, 0xcfa463, 0x9c9a96, 0x3c2b22, 0xa8492c] as readonly number[],
  outfits: [
    { shirt: 0xd9563a, trousers: 0x34486e, hat: null },
    { shirt: 0x3f8fb0, trousers: 0x3a3632, hat: 0xe0b33c },
    { shirt: 0xe6c44d, trousers: 0x4f5f3a, hat: null },
    { shirt: 0x6a9a54, trousers: 0x8a6a48, hat: 0x2f5fa8 },
    { shirt: 0xf1ebdf, trousers: 0x2f4f7a, hat: null },
    { shirt: 0x8a5aa6, trousers: 0x2c2c30, hat: 0xd2402e },
    { shirt: 0xe58a3a, trousers: 0x5a6270, hat: null },
    { shirt: 0x2f7a6a, trousers: 0xb8a582, hat: 0xf1ebdf },
  ] as readonly Outfit[],
  builds: [
    [0.93, 1.05, 0.93],
    [1, 1, 1],
    [1.14, 0.95, 1.1],
  ] as readonly (readonly [number, number, number])[],
  white: 0xffffff,
  ink: 0x3a3430,
  shoe: 0x5a524c,
  pivot: 0.95,
  shoulderX: 0.215,
  shoulderY: 1.4,
  hipX: 0.095,
  hipY: 0.92,
  ampPerSpeed: 0.34,
  ampMax: 1.1,
  ampRate: 8,
  armSwing: 0.85,
  armSpread: 0.07,
  bob: 0.03,
  runLean: 0.24,
  leanRate: 6,
  flailEase: 14,
  flailArm: 2.7,
  flailSpread: 0.55,
  flailWave: 0.5,
  flailSpeed: 17,
  flailLeg: 0.45,
  flailKick: 0.3,
  segments: 14,
} as const;

type Look = (typeof PEOPLE)['builds'][number];

function headParts(): readonly Part[] {
  const s = PEOPLE.segments;
  return [
    part(cylinder(0.05, 0.056, 0.14, 12), PEOPLE.white, [0, 1.5, 0]),
    part(new THREE.SphereGeometry(0.13, s + 2, 12), PEOPLE.white, [0, 1.62, 0]),
    part(new THREE.SphereGeometry(0.028, 10, 6), PEOPLE.white, [0, 1.605, 0.128]),
    part(new THREE.SphereGeometry(0.03, 10, 6), PEOPLE.white, [0.128, 1.615, 0]),
    part(new THREE.SphereGeometry(0.03, 10, 6), PEOPLE.white, [-0.128, 1.615, 0]),
    part(new THREE.SphereGeometry(0.019, 8, 6), PEOPLE.ink, [0.046, 1.645, 0.115]),
    part(new THREE.SphereGeometry(0.019, 8, 6), PEOPLE.ink, [-0.046, 1.645, 0.115]),
  ];
}

function hairParts(): readonly Part[] {
  return [
    part(new THREE.SphereGeometry(0.142, PEOPLE.segments + 2, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), PEOPLE.white, [0, 1.63, -0.012], [-0.38, 0, 0]),
    part(new THREE.SphereGeometry(0.09, 12, 8), PEOPLE.white, [0, 1.6, -0.075]),
  ];
}

function hatParts(): readonly Part[] {
  return [
    part(new THREE.SphereGeometry(0.146, PEOPLE.segments + 2, 8, 0, Math.PI * 2, 0, Math.PI / 2), PEOPLE.white, [0, 1.645, 0]),
    part(cylinder(0.11, 0.115, 0.022, 16), PEOPLE.white, [0, 1.652, 0.12]),
    part(new THREE.SphereGeometry(0.022, 8, 6), PEOPLE.ink, [0, 1.79, 0]),
  ];
}

function torsoParts(): readonly Part[] {
  const s = PEOPLE.segments;
  return [
    part(cylinder(0.2, 0.168, 0.52, s).scale(1, 1, 0.68), PEOPLE.white, [0, 1.18, 0]),
    part(cylinder(0.172, 0.172, 0.06, s).scale(1, 1, 0.7), PEOPLE.ink, [0, 0.95, 0]),
    part(cylinder(0.072, 0.092, 0.05, 12), PEOPLE.white, [0, 1.455, 0]),
    part(new THREE.SphereGeometry(0.092, 12, 8), PEOPLE.white, [PEOPLE.shoulderX - 0.01, PEOPLE.shoulderY, 0]),
    part(new THREE.SphereGeometry(0.092, 12, 8), PEOPLE.white, [-PEOPLE.shoulderX + 0.01, PEOPLE.shoulderY, 0]),
  ];
}

function armParts(): readonly Part[] {
  return [part(cylinder(0.046, 0.04, 0.56, 12), PEOPLE.white, [0, -0.3, 0]), part(new THREE.SphereGeometry(0.054, 12, 8), PEOPLE.white, [0, -0.61, 0.006])];
}

function legParts(): readonly Part[] {
  return [
    part(cylinder(0.1, 0.094, 0.16, 12), PEOPLE.white, [0, -0.02, 0]),
    part(cylinder(0.086, 0.068, 0.78, 12), PEOPLE.white, [0, -0.44, 0]),
    part(new THREE.BoxGeometry(0.11, 0.08, 0.2), PEOPLE.shoe, [0, -0.88, 0.02]),
    part(new THREE.SphereGeometry(0.056, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1.1), PEOPLE.shoe, [0, -0.92, 0.12]),
  ];
}

function instanced(parts: readonly Part[], count: number, material: THREE.Material, casts: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(mergeParts(parts), material, count);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

interface Pose {
  amp: number;
  lean: number;
  flail: number;
  last: WalkerMode;
}

export interface PedestrianView {
  readonly object: THREE.Object3D;
  update(crowd: Crowd, dt: number): void;
  puffs(): readonly { x: number; y: number; z: number }[];
}

export function createPedestrianView(crowd: Crowd): PedestrianView {
  const count = crowd.walkers.length;
  const material = toon({ vertexColors: true });
  const head = instanced(headParts(), count, material, false);
  const hair = instanced(hairParts(), count, material, false);
  const hat = instanced(hatParts(), count, material, false);
  const torso = instanced(torsoParts(), count, material, true);
  const arms = instanced(armParts(), count * 2, material, false);
  const legs = instanced(legParts(), count * 2, material, true);
  const meshes = [head, hair, hat, torso, arms, legs];
  const object = new THREE.Group();
  object.name = 'pedestrians';
  object.add(...meshes);

  const colour = new THREE.Color();
  const paint = (mesh: THREE.InstancedMesh, index: number, value: number): void => {
    mesh.setColorAt(index, colour.set(value));
  };
  const outfitOf = (walker: Walker): Outfit => PEOPLE.outfits[walker.look % PEOPLE.outfits.length] ?? { shirt: PEOPLE.white, trousers: PEOPLE.white, hat: null };
  crowd.walkers.forEach((walker, i) => {
    const outfit = outfitOf(walker);
    const skin = PEOPLE.skins[(walker.id * 5 + walker.look) % PEOPLE.skins.length] ?? PEOPLE.white;
    paint(head, i, skin);
    paint(hair, i, PEOPLE.hairs[(walker.id * 3 + walker.build) % PEOPLE.hairs.length] ?? PEOPLE.white);
    paint(hat, i, outfit.hat ?? PEOPLE.white);
    paint(torso, i, outfit.shirt);
    for (const side of [0, 1]) {
      paint(arms, i * 2 + side, skin);
      paint(legs, i * 2 + side, outfit.trousers);
    }
  });

  const poses: Pose[] = crowd.walkers.map((walker) => ({ amp: 0, lean: 0, flail: walker.mode === 'flying' ? 1 : 0, last: walker.mode }));
  const landed: { x: number; y: number; z: number }[] = [];
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const root = new THREE.Matrix4();
  const limb = new THREE.Matrix4();
  const unpivot = new THREE.Matrix4().makeTranslation(0, -PEOPLE.pivot, 0);
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const turn = new THREE.Euler(0, 0, 0, 'ZXY');
  const offset = new THREE.Vector3();
  const unit = new THREE.Vector3(1, 1, 1);
  let clock = 0;

  const setLimb = (mesh: THREE.InstancedMesh, index: number, x: number, y: number, pitch: number, spread: number): void => {
    rotation.setFromEuler(turn.set(pitch, 0, spread, 'ZXY'));
    limb.compose(offset.set(x, y, 0), rotation, unit);
    mesh.setMatrixAt(index, limb.premultiply(root));
  };

  const hide = (i: number): void => {
    for (const mesh of [head, hair, hat, torso]) mesh.setMatrixAt(i, hidden);
    for (const side of [0, 1]) {
      arms.setMatrixAt(i * 2 + side, hidden);
      legs.setMatrixAt(i * 2 + side, hidden);
    }
  };

  const pose = (walker: Walker, i: number, state: Pose, dt: number): void => {
    state.amp = damp(state.amp, Math.min(PEOPLE.ampMax, walker.pace * PEOPLE.ampPerSpeed), PEOPLE.ampRate, dt);
    state.lean = damp(state.lean, walker.mode === 'flee' ? PEOPLE.runLean : 0, PEOPLE.leanRate, dt);
    state.flail = damp(state.flail, walker.mode === 'flying' ? 1 : 0, PEOPLE.flailEase, dt);
    const swing = Math.sin(walker.phase) * state.amp;
    const bob = Math.abs(Math.cos(walker.phase)) * PEOPLE.bob * clamp(state.amp, 0, 1) * (1 - state.flail);
    const build: Look = PEOPLE.builds[walker.build] ?? [1, 1, 1];
    rotation.setFromEuler(euler.set(walker.tiltX + state.lean, walker.heading, walker.tiltZ, 'YXZ'));
    root.compose(position.set(walker.x, walker.y + PEOPLE.pivot + bob, walker.z), rotation, scale.set(build[0], build[1], build[2])).multiply(unpivot);
    head.setMatrixAt(i, root);
    torso.setMatrixAt(i, root);
    hair.setMatrixAt(i, outfitOf(walker).hat === null ? root : hidden);
    hat.setMatrixAt(i, outfitOf(walker).hat === null ? hidden : root);
    const wave = clock * PEOPLE.flailSpeed + walker.id;
    const flailLeft = -PEOPLE.flailArm + Math.sin(wave) * PEOPLE.flailWave;
    const flailRight = -PEOPLE.flailArm + Math.sin(wave + Math.PI) * PEOPLE.flailWave;
    const f = state.flail;
    setLimb(arms, i * 2, PEOPLE.shoulderX, PEOPLE.shoulderY, lerp(-swing * PEOPLE.armSwing, flailLeft, f), lerp(PEOPLE.armSpread, PEOPLE.flailSpread, f));
    setLimb(arms, i * 2 + 1, -PEOPLE.shoulderX, PEOPLE.shoulderY, lerp(swing * PEOPLE.armSwing, flailRight, f), -lerp(PEOPLE.armSpread, PEOPLE.flailSpread, f));
    setLimb(legs, i * 2, PEOPLE.hipX, PEOPLE.hipY, lerp(swing, Math.sin(wave) * PEOPLE.flailKick, f), lerp(0, PEOPLE.flailLeg, f));
    setLimb(legs, i * 2 + 1, -PEOPLE.hipX, PEOPLE.hipY, lerp(-swing, Math.sin(wave + Math.PI) * PEOPLE.flailKick, f), -lerp(0, PEOPLE.flailLeg, f));
  };

  const view: PedestrianView = {
    object,
    update(next, dt) {
      clock += dt;
      landed.length = 0;
      next.walkers.forEach((walker, i) => {
        const state = poses[i];
        if (!state || i >= count) return;
        if (state.last === 'flying' && walker.mode === 'gone') landed.push({ x: walker.x, y: walker.y, z: walker.z });
        state.last = walker.mode;
        if (walker.mode === 'gone') {
          hide(i);
          state.amp = 0;
          state.lean = 0;
          state.flail = 0;
        } else {
          pose(walker, i, state, dt);
        }
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
    puffs: () => landed,
  };
  view.update(crowd, 0);
  return view;
}
