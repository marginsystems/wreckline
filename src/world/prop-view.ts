import * as THREE from 'three';
import type { PropBody } from '../../sim/arena.ts';
import { PROP_KINDS, type PropKind } from '../../sim/props.ts';
import { box, cylinder, mergeParts, part, type Part } from './parts.ts';

export const PROP_LOOK = {
  parkedPaints: [0x2f5d8a, 0xc9b27a, 0x3f6b48, 0x8a8f96, 0xe2ddd2, 0x5a4a7a, 0x1f2328, 0x6f8f9a, 0xb7a05a] as readonly number[],
  glass: 0x2a3138,
  tyre: 0x1c1b1a,
  metal: 0x7d8288,
  dark: 0x34373b,
  lampHead: 0xfff2c4,
} as const;

const SHAPES: Readonly<Record<PropKind, () => readonly Part[]>> = {
  cone: () => [
    part(box(0.44, 0.06, 0.44), 0xc0461c, [0, -0.33, 0]),
    part(cylinder(0.03, 0.2, 0.66, 8), 0xe8611f, [0, 0.03, 0]),
    part(cylinder(0.11, 0.14, 0.12, 8), 0xf2efe6, [0, 0.04, 0]),
  ],
  crate: () => [
    part(box(0.96, 0.96, 0.96), 0xb88a52),
    part(box(1, 0.12, 1), 0x8a6235, [0, 0.44, 0]),
    part(box(1, 0.12, 1), 0x8a6235, [0, -0.44, 0]),
    part(box(0.12, 1, 1.01), 0x8a6235),
    part(box(1.01, 1, 0.12), 0x8a6235),
  ],
  barrel: () => [
    part(cylinder(0.31, 0.31, 0.92, 10), 0xa33a24),
    part(cylinder(0.33, 0.33, 0.06, 10), 0x6e2617, [0, 0.22, 0]),
    part(cylinder(0.33, 0.33, 0.06, 10), 0x6e2617, [0, -0.22, 0]),
  ],
  bin: () => [
    part(box(0.68, 1.02, 0.68), 0x3f6b3a, [0, -0.04, 0]),
    part(box(0.74, 0.1, 0.74), 0x2f5229, [0, 0.5, 0]),
  ],
  hydrant: () => [
    part(cylinder(0.15, 0.19, 0.7, 8), 0xc23a2a, [0, -0.07, 0]),
    part(cylinder(0.05, 0.17, 0.18, 8), 0xa42f22, [0, 0.36, 0]),
    part(box(0.42, 0.1, 0.1), 0xd9a23b, [0, 0.08, 0]),
  ],
  mailbox: () => [
    part(box(0.12, 0.62, 0.12), PROP_LOOK.dark, [0, -0.31, 0]),
    part(box(0.6, 0.62, 0.5), 0x2f58a0, [0, 0.31, 0]),
    part(box(0.62, 0.06, 0.52), 0x24467f, [0, 0.6, 0]),
  ],
  bench: () => [
    part(box(1.9, 0.08, 0.42), 0x9a6a3c, [0, 0.0, 0.08]),
    part(box(1.9, 0.36, 0.06), 0x9a6a3c, [0, 0.24, -0.26]),
    part(box(0.08, 0.42, 0.5), PROP_LOOK.dark, [-0.8, -0.21, 0]),
    part(box(0.08, 0.42, 0.5), PROP_LOOK.dark, [0.8, -0.21, 0]),
  ],
  lamp: () => [
    part(cylinder(0.07, 0.11, 5.2, 6), PROP_LOOK.metal),
    part(box(0.08, 0.08, 1.1), PROP_LOOK.metal, [0, 2.5, 0.5]),
    part(box(0.3, 0.14, 0.5), PROP_LOOK.dark, [0, 2.44, 1.0]),
    part(box(0.24, 0.04, 0.42), PROP_LOOK.lampHead, [0, 2.36, 1.0]),
    part(cylinder(0.16, 0.18, 0.3, 6), PROP_LOOK.dark, [0, -2.45, 0]),
  ],
  parked: () => [
    part(box(1.8, 0.62, 4.1), 0xffffff, [0, -0.12, 0]),
    part(box(1.56, 0.46, 2.0), PROP_LOOK.glass, [0, 0.42, -0.2]),
    part(box(1.6, 0.06, 2.04), 0xffffff, [0, 0.66, -0.2]),
    part(box(1.82, 0.1, 0.12), PROP_LOOK.dark, [0, -0.32, 2.06]),
    part(box(1.82, 0.1, 0.12), PROP_LOOK.dark, [0, -0.32, -2.06]),
    ...[[0.82, 1.3], [-0.82, 1.3], [0.82, -1.3], [-0.82, -1.3]].map(([x, z]) => part(cylinder(0.33, 0.33, 0.26, 10), PROP_LOOK.tyre, [x ?? 0, -0.32, z ?? 0], [0, 0, Math.PI / 2])),
  ],
};

interface KindMesh {
  readonly mesh: THREE.InstancedMesh;
  readonly bodies: PropBody[];
}

export interface PropView {
  readonly object: THREE.Object3D;
  bind(props: readonly PropBody[]): void;
  update(force?: boolean): void;
}

export function createPropView(props: readonly PropBody[]): PropView {
  const object = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const kinds = new Map<PropKind, KindMesh>();
  for (const kind of PROP_KINDS) {
    const count = props.filter((prop) => prop.kind === kind).length;
    if (count === 0) continue;
    const mesh = new THREE.InstancedMesh(mergeParts(SHAPES[kind]()), material, count);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (kind === 'parked') {
      const colour = new THREE.Color();
      for (let i = 0; i < count; i++) mesh.setColorAt(i, colour.set(PROP_LOOK.parkedPaints[(i * 7) % PROP_LOOK.parkedPaints.length] ?? 0xffffff));
    }
    kinds.set(kind, { mesh, bodies: [] });
    object.add(mesh);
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
      for (const { mesh, bodies } of kinds.values()) {
        let changed = false;
        bodies.forEach((prop, i) => {
          if (!force && prop.body.isSleeping()) return;
          const t = prop.body.translation();
          const r = prop.body.rotation();
          matrix.compose(position.set(t.x, t.y, t.z), rotation.set(r.x, r.y, r.z, r.w), scale);
          mesh.setMatrixAt(i, matrix);
          changed = true;
        });
        if (changed) mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
  view.bind(props);
  return view;
}
