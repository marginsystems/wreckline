import * as THREE from 'three';
import { clamp, damp, lerp } from '../../sim/math.ts';
import type { Crowd, Walker, WalkerMode } from '../../sim/pedestrians.ts';
import { toon } from '../render/toon.ts';
import { mergeParts, variantGeometry } from './parts.ts';
import { armParts, BODY, capParts, HAIR_STYLES, hairStyleParts, hairTuck, headParts, legParts, sharedHairParts, skirtParts, torsoShirtParts, torsoTrimParts, torsoTuck, type HairStyle } from './person-shapes.ts';

type Bottom = { readonly kind: 'trousers'; readonly colour: number } | { readonly kind: 'skirt'; readonly tights: number };

interface Outfit {
  readonly shirt: number;
  readonly bottom: Bottom;
  readonly hat: number | null;
}

export const PEOPLE = {
  skins: [0xf3d2b3, 0xe2b58f, 0xc99366, 0xa5714a, 0x7d5236, 0xf0c9a0] as readonly number[],
  hairs: [0x2b211c, 0x5b3a23, 0x8c5c30, 0xcfa463, 0x9c9a96, 0x3c2b22, 0xa8492c] as readonly number[],
  outfits: [
    { shirt: 0xd9563a, bottom: { kind: 'trousers', colour: 0x34486e }, hat: null },
    { shirt: 0x3f8fb0, bottom: { kind: 'trousers', colour: 0x3a3632 }, hat: 0xe0b33c },
    { shirt: 0xe6c44d, bottom: { kind: 'skirt', tights: 0x4a4440 }, hat: null },
    { shirt: 0x6a9a54, bottom: { kind: 'trousers', colour: 0x8a6a48 }, hat: 0x2f5fa8 },
    { shirt: 0xf1ebdf, bottom: { kind: 'trousers', colour: 0x2f4f7a }, hat: null },
    { shirt: 0x8a5aa6, bottom: { kind: 'trousers', colour: 0x2c2c30 }, hat: 0xd2402e },
    { shirt: 0xe58a3a, bottom: { kind: 'skirt', tights: 0x5a6270 }, hat: null },
    { shirt: 0x2f7a6a, bottom: { kind: 'trousers', colour: 0xb8a582 }, hat: 0xf1ebdf },
  ] as readonly Outfit[],
  builds: [
    [0.93, 1.05, 0.93],
    [1, 1, 1],
    [1.14, 0.95, 1.1],
  ] as readonly (readonly [number, number, number])[],
  skinPick: 5,
  hairPick: 3,
  stylePick: 7,
  white: 0xffffff,
  ink: 0x3a3430,
  shoe: 0x5a524c,
  sole: 0x2e2824,
  buckle: 0xb8ad9c,
  trim: 0xe0d9d0,
  pivot: 0.95,
  shoulderX: BODY.shoulderX,
  shoulderY: BODY.shoulderY,
  hipX: BODY.hipX,
  hipY: BODY.hipY,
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
} as const;

type Look = (typeof PEOPLE)['builds'][number];

export const HAIR_VARIANTS: readonly HairStyle[] = HAIR_STYLES.filter((style) => style !== 'crop');

export function crowdGeometries(): Readonly<Record<'head' | 'hair' | 'hat' | 'torso' | 'trim' | 'arm' | 'leg', THREE.BufferGeometry>> {
  const white = PEOPLE.white;
  return {
    head: mergeParts(headParts({ skin: white, ink: PEOPLE.ink })),
    hair: variantGeometry(
      sharedHairParts(white),
      HAIR_VARIANTS.map((style) => hairStyleParts(style, white)),
      hairTuck,
    ),
    hat: mergeParts(capParts(white, PEOPLE.ink)),
    torso: variantGeometry(torsoShirtParts(white), [skirtParts(white)], torsoTuck),
    trim: mergeParts(torsoTrimParts({ collar: PEOPLE.trim, belt: PEOPLE.ink, buckle: PEOPLE.buckle })),
    arm: mergeParts(armParts({ sleeve: white, hand: white, cuff: null })),
    leg: mergeParts(legParts({ trousers: white, shoe: PEOPLE.shoe, sole: PEOPLE.sole, boot: null })),
  };
}

export const hairStyleOf = (walker: Walker): HairStyle => HAIR_STYLES[(walker.id * PEOPLE.stylePick + walker.build) % HAIR_STYLES.length] ?? 'crop';

function instanced(geometry: THREE.BufferGeometry, count: number, material: THREE.Material, casts: boolean): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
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
  const shapes = crowdGeometries();
  const head = instanced(shapes.head, count, material, false);
  const hair = instanced(shapes.hair, count, material, false);
  const hat = instanced(shapes.hat, count, material, false);
  const torso = instanced(shapes.torso, count, material, true);
  const trim = instanced(shapes.trim, count, material, true);
  const arms = instanced(shapes.arm, count * 2, material, false);
  const legs = instanced(shapes.leg, count * 2, material, true);
  const meshes = [head, hair, hat, torso, trim, arms, legs];
  const object = new THREE.Group();
  object.name = 'pedestrians';
  object.add(...meshes);

  const colour = new THREE.Color();
  const paint = (mesh: THREE.InstancedMesh, index: number, value: number): void => {
    mesh.setColorAt(index, colour.set(value));
  };
  const morph = new THREE.Mesh();
  const choose = (mesh: THREE.InstancedMesh, index: number, variant: number, variants: number): void => {
    morph.morphTargetInfluences = Array.from({ length: variants }, (_, k) => (k === variant ? 1 : 0));
    mesh.setMorphAt(index, morph);
  };
  const outfitOf = (walker: Walker): Outfit => PEOPLE.outfits[walker.look % PEOPLE.outfits.length] ?? { shirt: PEOPLE.white, bottom: { kind: 'trousers', colour: PEOPLE.white }, hat: null };
  crowd.walkers.forEach((walker, i) => {
    const outfit = outfitOf(walker);
    const skin = PEOPLE.skins[(walker.id * PEOPLE.skinPick + walker.look) % PEOPLE.skins.length] ?? PEOPLE.white;
    const legColour = outfit.bottom.kind === 'trousers' ? outfit.bottom.colour : outfit.bottom.tights;
    paint(head, i, skin);
    paint(hair, i, PEOPLE.hairs[(walker.id * PEOPLE.hairPick + walker.build) % PEOPLE.hairs.length] ?? PEOPLE.white);
    paint(hat, i, outfit.hat ?? PEOPLE.white);
    paint(torso, i, outfit.shirt);
    paint(trim, i, PEOPLE.white);
    choose(hair, i, HAIR_VARIANTS.indexOf(hairStyleOf(walker)), HAIR_VARIANTS.length);
    choose(torso, i, outfit.bottom.kind === 'skirt' ? 0 : -1, 1);
    for (const side of [0, 1]) {
      paint(arms, i * 2 + side, skin);
      paint(legs, i * 2 + side, legColour);
    }
  });
  for (const mesh of [hair, torso]) if (mesh.morphTexture) mesh.morphTexture.needsUpdate = true;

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
    for (const mesh of [head, hair, hat, torso, trim]) mesh.setMatrixAt(i, hidden);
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
    trim.setMatrixAt(i, root);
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
