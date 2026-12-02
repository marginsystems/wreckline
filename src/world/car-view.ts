import * as THREE from 'three';
import { CAR, type CarState } from '../../sim/car.ts';
import { box, cylinder, mergeParts, part, type Part } from './parts.ts';

export const CAR_LOOK = {
  paint: 0xa8321f,
  paintDark: 0x7a2416,
  glass: 0x1d232b,
  steel: 0xa7acb2,
  spike: 0xd8d6cf,
  tyre: 0x1b1a19,
  hub: 0x8d9298,
  lamp: 0xfff0c0,
  tail: 0xd8342a,
  tyreWidth: 0.34,
} as const;

function spike(at: readonly [number, number, number], turn: readonly [number, number, number], length = 0.42, radius = 0.09): Part {
  return part(new THREE.ConeGeometry(radius, length, 5), CAR_LOOK.spike, at, turn);
}

function bodyParts(): readonly Part[] {
  const front = CAR.halfLength;
  const parts: Part[] = [
    part(box(1.9, 0.46, 4.1), CAR_LOOK.paint, [0, -0.08, 0]),
    part(box(1.92, 0.14, 4.14), CAR_LOOK.paintDark, [0, -0.28, 0]),
    part(box(1.84, 0.12, 1.4), CAR_LOOK.paint, [0, 0.19, 1.3], [-0.08, 0, 0]),
    part(box(1.56, 0.46, 1.7), CAR_LOOK.glass, [0, 0.38, -0.35]),
    part(box(1.6, 0.08, 1.5), CAR_LOOK.paint, [0, 0.64, -0.45]),
    part(box(1.94, 0.08, 0.9), CAR_LOOK.paintDark, [0, 0.22, -1.6]),
    part(box(2.12, 0.26, 0.22), CAR_LOOK.steel, [0, -0.12, front + 0.06]),
    part(box(0.18, 0.5, 0.16), CAR_LOOK.steel, [0.7, 0.05, front + 0.02]),
    part(box(0.18, 0.5, 0.16), CAR_LOOK.steel, [-0.7, 0.05, front + 0.02]),
    part(box(0.36, 0.12, 0.04), CAR_LOOK.lamp, [0.62, 0.02, front - 0.03]),
    part(box(0.36, 0.12, 0.04), CAR_LOOK.lamp, [-0.62, 0.02, front - 0.03]),
    part(box(0.4, 0.1, 0.04), CAR_LOOK.tail, [0.6, 0.02, -front + 0.03]),
    part(box(0.4, 0.1, 0.04), CAR_LOOK.tail, [-0.6, 0.02, -front + 0.03]),
    part(cylinder(0.07, 0.07, 0.3, 6), CAR_LOOK.steel, [0.45, -0.24, -front - 0.05], [Math.PI / 2, 0, 0]),
    part(cylinder(0.07, 0.07, 0.3, 6), CAR_LOOK.steel, [-0.45, -0.24, -front - 0.05], [Math.PI / 2, 0, 0]),
  ];
  for (const x of [-0.85, -0.3, 0.3, 0.85]) parts.push(spike([x, -0.12, front + 0.38], [Math.PI / 2, 0, 0], 0.5));
  for (const side of [1, -1]) {
    for (const z of [0.9, -0.2, -1.3]) parts.push(spike([side * 1.02, -0.12, z], [0, 0, -side * (Math.PI / 2)], 0.3, 0.07));
  }
  return parts;
}

function wheelGeometry(): THREE.BufferGeometry {
  const r = CAR.wheelRadius;
  return mergeParts([
    part(cylinder(r, r, CAR_LOOK.tyreWidth, 10), CAR_LOOK.tyre, [0, 0, 0], [0, 0, Math.PI / 2]),
    part(cylinder(r * 0.55, r * 0.55, CAR_LOOK.tyreWidth + 0.02, 6), CAR_LOOK.hub, [0, 0, 0], [0, 0, Math.PI / 2]),
  ]);
}

const WHEEL_SPOTS: readonly (readonly [number, number])[] = [
  [CAR.wheelX, CAR.wheelFrontZ],
  [-CAR.wheelX, CAR.wheelFrontZ],
  [CAR.wheelX, CAR.wheelRearZ],
  [-CAR.wheelX, CAR.wheelRearZ],
];

export interface CarView {
  readonly object: THREE.Object3D;
  update(state: CarState): void;
}

export function createCarView(): CarView {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const object = new THREE.Group();
  const body = new THREE.Mesh(mergeParts(bodyParts()), material);
  body.castShadow = true;
  body.receiveShadow = true;
  object.add(body);
  const wheelShape = wheelGeometry();
  const wheels = WHEEL_SPOTS.map(([x, z]) => {
    const steer = new THREE.Group();
    steer.position.set(x, CAR.wheelY - CAR.suspensionRest, z);
    const spin = new THREE.Mesh(wheelShape, material);
    spin.castShadow = true;
    steer.add(spin);
    object.add(steer);
    return { steer, spin };
  });

  return {
    object,
    update(state) {
      object.position.set(state.x, state.y, state.z);
      object.quaternion.set(state.qx, state.qy, state.qz, state.qw);
      wheels.forEach(({ steer, spin }, i) => {
        const pose = state.wheels[i];
        if (!pose) return;
        steer.position.y = CAR.wheelY - pose.suspension;
        steer.rotation.y = pose.steer;
        spin.rotation.x = pose.spin;
      });
    },
  };
}
