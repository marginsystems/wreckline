import * as THREE from 'three';
import type { PropBody } from '../../sim/arena.ts';
import { PROP_KINDS, type PropKind } from '../../sim/props.ts';
import { toon } from '../render/toon.ts';
import { PROP_DETAIL, PROP_WHEEL, carBodyParts, wheelParts, type BodyStyle } from './car-shape.ts';
import { box, cylinder, mergeParts, part, type Part } from './parts.ts';

export const PROP_LOOK = {
  parkedPaints: [0x2f6aa0, 0xe0b85a, 0x4f8a55, 0x9aa0a8, 0xf0ebe0, 0x6a55a0, 0x2a2e33, 0x5fa3b0, 0xd07a3a] as readonly number[],
  bodyWhite: 0xffffff,
  glass: 0x26394c,
  tyre: 0x232120,
  rim: 0xc9c3b6,
  metal: 0x8a9097,
  dark: 0x3a3d42,
  lampHead: 0xfff2c4,
  chrome: 0xc5c9cd,
} as const;

const PARKED_BODY: BodyStyle = {
  length: 4.05,
  width: 1.78,
  bottom: -0.24,
  belt: 0.2,
  hoodDrop: 0.05,
  nose: 0.04,
  tail: 0.14,
  frontWheelZ: 1.3,
  rearWheelZ: -1.3,
  wheelCentreY: -0.32,
  archRadius: 0.42,
  cabinRear: -1.1,
  cabinFront: 0.6,
  roofRear: -0.86,
  roofFront: 0.14,
  roofHeight: 0.6,
  cabinInset: 0.18,
  round: 4,
  tumblehome: 0.08,
  cabinLean: 0.12,
  corner: 0.28,
  flare: 0.03,
  lamp: 'wide',
};

export function parkedParts(): readonly Part[] {
  const parts: Part[] = carBodyParts(PARKED_BODY, { paint: PROP_LOOK.bodyWhite, trim: 0x4a4744, glass: PROP_LOOK.glass, lamp: PROP_LOOK.lampHead, tail: 0xd8442e, chrome: PROP_LOOK.chrome, bumper: 0x4a4744, lip: PROP_LOOK.bodyWhite, roof: PROP_LOOK.bodyWhite }, PROP_DETAIL);
  for (const x of [0.8, -0.8]) for (const z of [PARKED_BODY.frontWheelZ, PARKED_BODY.rearWheelZ]) parts.push(...wheelParts(0.33, 0.24, { tyre: PROP_LOOK.tyre, rim: PROP_LOOK.rim, hub: PROP_LOOK.dark }, [x, PARKED_BODY.wheelCentreY, z], PROP_WHEEL));
  return parts;
}

const SHAPES: Readonly<Record<PropKind, () => readonly Part[]>> = {
  cone: () => [
    part(box(0.46, 0.06, 0.46), 0xd2501f, [0, -0.33, 0]),
    part(cylinder(0.04, 0.2, 0.64, 16), 0xf06a22, [0, 0.02, 0]),
    part(cylinder(0.105, 0.135, 0.13, 16), 0xf5f1e8, [0, 0.06, 0]),
    part(cylinder(0.06, 0.08, 0.08, 16), 0xf5f1e8, [0, 0.22, 0]),
  ],
  crate: () => {
    const plank = 0xc08f52, frame = 0x8f6233;
    const parts: Part[] = [part(box(0.92, 0.92, 0.92), plank)];
    for (const y of [-0.44, 0.44]) {
      parts.push(part(box(1.0, 0.12, 0.12), frame, [0, y, 0.44]), part(box(1.0, 0.12, 0.12), frame, [0, y, -0.44]));
      parts.push(part(box(0.12, 0.12, 1.0), frame, [0.44, y, 0]), part(box(0.12, 0.12, 1.0), frame, [-0.44, y, 0]));
    }
    for (const x of [-0.44, 0.44]) for (const z of [-0.44, 0.44]) parts.push(part(box(0.12, 1.0, 0.12), frame, [x, 0, z]));
    parts.push(part(box(0.1, 1.15, 0.06), frame, [0, 0, 0.47], [0, 0, 0.78]), part(box(0.1, 1.15, 0.06), frame, [0, 0, -0.47], [0, 0, -0.78]));
    return parts;
  },
  barrel: () => [
    part(cylinder(0.3, 0.3, 0.9, 20), 0xb8432a),
    part(cylinder(0.32, 0.32, 0.06, 20), 0x7c2b1a, [0, 0.3, 0]),
    part(cylinder(0.32, 0.32, 0.06, 20), 0x7c2b1a, [0, -0.3, 0]),
    part(cylinder(0.31, 0.31, 0.14, 20), 0xf0c23a, [0, 0.08, 0]),
    part(cylinder(0.27, 0.27, 0.03, 20), 0x8c3320, [0, 0.46, 0]),
    part(cylinder(0.05, 0.05, 0.05, 12), 0x5c2214, [0.15, 0.48, 0]),
  ],
  bin: () => [
    part(cylinder(0.33, 0.29, 0.98, 18), 0x4a7d44, [0, -0.06, 0]),
    part(cylinder(0.36, 0.36, 0.1, 18), 0x355e31, [0, 0.47, 0]),
    part(box(0.2, 0.06, 0.06), 0x263f23, [0, 0.54, 0]),
    part(cylinder(0.34, 0.34, 0.05, 18), 0x355e31, [0, -0.2, 0]),
  ],
  hydrant: () => [
    part(cylinder(0.24, 0.26, 0.1, 16), 0xa93225, [0, -0.37, 0]),
    part(cylinder(0.15, 0.17, 0.6, 16), 0xd2402e, [0, -0.04, 0]),
    part(new THREE.SphereGeometry(0.16, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0xd2402e, [0, 0.26, 0]),
    part(cylinder(0.05, 0.06, 0.1, 12), 0xe9b33a, [0, 0.42, 0]),
    part(cylinder(0.07, 0.07, 0.42, 12), 0xd2402e, [0, 0.08, 0], [0, 0, Math.PI / 2]),
    part(cylinder(0.08, 0.08, 0.05, 12), 0xe9b33a, [0.22, 0.08, 0], [0, 0, Math.PI / 2]),
    part(cylinder(0.08, 0.08, 0.05, 12), 0xe9b33a, [-0.22, 0.08, 0], [0, 0, Math.PI / 2]),
  ],
  mailbox: () => [
    part(box(0.12, 0.62, 0.12), PROP_LOOK.dark, [0, -0.31, 0]),
    part(box(0.54, 0.4, 0.46), 0x2f5fa8, [0, 0.2, 0]),
    part(cylinder(0.27, 0.27, 0.46, 18), 0x2f5fa8, [0, 0.4, 0], [Math.PI / 2, 0, 0]),
    part(box(0.3, 0.04, 0.02), PROP_LOOK.dark, [0, 0.42, 0.24]),
    part(box(0.36, 0.14, 0.02), 0xf0ebe0, [0, 0.16, 0.24]),
  ],
  bench: () => {
    const wood = 0xa86e3c, iron = 0x2f3236;
    const parts: Part[] = [];
    for (const z of [-0.02, 0.12, 0.26]) parts.push(part(box(1.9, 0.06, 0.12), wood, [0, 0, z]));
    for (const y of [0.18, 0.32]) parts.push(part(box(1.9, 0.1, 0.05), wood, [0, y, -0.24], [-0.18, 0, 0]));
    for (const x of [-0.82, 0.82]) {
      parts.push(part(box(0.07, 0.42, 0.07), iron, [x, -0.21, 0.24]), part(box(0.07, 0.72, 0.07), iron, [x, -0.06, -0.2], [-0.18, 0, 0]));
      parts.push(part(box(0.07, 0.05, 0.5), iron, [x, 0.12, 0.06]));
    }
    return parts;
  },
  lamp: () => [
    part(cylinder(0.2, 0.24, 0.32, 12), PROP_LOOK.dark, [0, -2.44, 0]),
    part(cylinder(0.07, 0.1, 4.9, 12), PROP_LOOK.metal, [0, 0.1, 0]),
    part(cylinder(0.1, 0.1, 0.1, 12), PROP_LOOK.dark, [0, 1.2, 0]),
    part(new THREE.TorusGeometry(0.42, 0.045, 8, 14, Math.PI / 2), PROP_LOOK.metal, [0, 2.12, 0.42], [0, Math.PI / 2, 0]),
    part(box(0.07, 0.07, 0.5), PROP_LOOK.metal, [0, 2.54, 0.66]),
    part(new THREE.ConeGeometry(0.28, 0.24, 14), PROP_LOOK.dark, [0, 2.42, 0.98]),
    part(cylinder(0.16, 0.16, 0.06, 14), PROP_LOOK.lampHead, [0, 2.29, 0.98]),
  ],
  parked: parkedParts,
};

interface KindMesh {
  readonly meshes: readonly THREE.InstancedMesh[];
  readonly bodies: PropBody[];
}

function instanced(parts: readonly Part[], count: number, material: THREE.Material): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(mergeParts(parts), material, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function parkedInstances(parts: readonly Part[], count: number, material: THREE.Material): THREE.InstancedMesh[] {
  const paint = instanced(parts.filter((piece) => piece.colour === PROP_LOOK.bodyWhite), count, material);
  const colour = new THREE.Color();
  for (let i = 0; i < count; i++) paint.setColorAt(i, colour.set(PROP_LOOK.parkedPaints[(i * 7) % PROP_LOOK.parkedPaints.length] ?? 0xffffff));
  return [paint, instanced(parts.filter((piece) => piece.colour !== PROP_LOOK.bodyWhite), count, material)];
}

export interface PropView {
  readonly object: THREE.Object3D;
  bind(props: readonly PropBody[]): void;
  update(force?: boolean): void;
}

export function createPropView(props: readonly PropBody[]): PropView {
  const object = new THREE.Group();
  const material = toon({ vertexColors: true });
  const kinds = new Map<PropKind, KindMesh>();
  for (const kind of PROP_KINDS) {
    const count = props.filter((prop) => prop.kind === kind).length;
    if (count === 0) continue;
    const parts = SHAPES[kind]();
    const meshes = kind === 'parked' ? parkedInstances(parts, count, material) : [instanced(parts, count, material)];
    kinds.set(kind, { meshes, bodies: [] });
    object.add(...meshes);
  }
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);

  const view: PropView = {
    object,
    bind(next) {
      for (const entry of kinds.values()) entry.bodies.length = 0;
      for (const prop of next) kinds.get(prop.kind)?.bodies.push(prop);
      view.update(true);
    },
    update(force = false) {
      for (const { meshes, bodies } of kinds.values()) {
        let changed = false;
        bodies.forEach((prop, i) => {
          if (!force && prop.body.isSleeping()) return;
          const t = prop.body.translation();
          const r = prop.body.rotation();
          matrix.compose(position.set(t.x, t.y, t.z), rotation.set(r.x, r.y, r.z, r.w), scale);
          for (const mesh of meshes) mesh.setMatrixAt(i, matrix);
          changed = true;
        });
        if (changed) for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
  view.bind(props);
  return view;
}
