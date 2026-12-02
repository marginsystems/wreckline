import * as THREE from 'three';
import { CAR, type CarState } from '../../sim/car.ts';
import { toon } from '../render/toon.ts';
import { carBodyParts, wheelParts, type BodyStyle } from './car-shape.ts';
import { box, cylinder, mergeParts, part, type Part } from './parts.ts';

export const CAR_LOOK = {
  paint: 0xc23b22,
  trim: 0x2b2622,
  glass: 0x24384c,
  steel: 0xb9bdc2,
  spike: 0xe6e1d4,
  tyre: 0x232120,
  rim: 0xd8d2c4,
  hub: 0x5d6166,
  lamp: 0xfff2c8,
  tail: 0xe0402e,
  stripe: 0xf2e6cf,
  tyreWidth: 0.34,
} as const;

export const PLAYER_BODY: BodyStyle = {
  length: 4.2,
  width: 1.9,
  bottom: -0.3,
  belt: 0.22,
  hoodDrop: 0.06,
  nose: 0.08,
  tail: 0.18,
  frontWheelZ: CAR.wheelFrontZ,
  rearWheelZ: CAR.wheelRearZ,
  wheelCentreY: CAR.wheelY - CAR.suspensionRest,
  archRadius: CAR.wheelRadius + 0.1,
  cabinRear: -1.15,
  cabinFront: 0.62,
  roofRear: -0.9,
  roofFront: 0.12,
  roofHeight: 0.66,
  cabinInset: 0.2,
};

function spike(at: readonly [number, number, number], turn: readonly [number, number, number], length: number, radius: number): Part[] {
  return [
    part(new THREE.ConeGeometry(radius, length, 10), CAR_LOOK.spike, at, turn),
    part(cylinder(radius * 1.25, radius * 1.25, 0.05, 12), CAR_LOOK.steel, at, turn),
  ];
}

function armourParts(): Part[] {
  const front = PLAYER_BODY.length / 2;
  const halfWidth = PLAYER_BODY.width / 2;
  const parts: Part[] = [
    part(box(2.12, 0.3, 0.18), CAR_LOOK.steel, [0, -0.13, front + 0.12]),
    part(box(2.0, 0.08, 0.3), CAR_LOOK.trim, [0, 0.03, front + 0.04]),
    part(box(0.14, 0.5, 0.14), CAR_LOOK.steel, [0.62, 0.0, front + 0.1]),
    part(box(0.14, 0.5, 0.14), CAR_LOOK.steel, [-0.62, 0.0, front + 0.1]),
    part(box(0.6, 0.12, 0.9), CAR_LOOK.trim, [0, PLAYER_BODY.belt + 0.02, 1.15]),
    part(box(0.5, 0.06, 0.08), CAR_LOOK.steel, [0, PLAYER_BODY.belt + 0.1, 1.58]),
    part(box(0.36, 0.06, 2.1), CAR_LOOK.stripe, [0.32, PLAYER_BODY.belt + 0.005, 0.95]),
    part(box(0.36, 0.06, 2.1), CAR_LOOK.stripe, [-0.32, PLAYER_BODY.belt + 0.005, 0.95]),
    part(cylinder(0.05, 0.05, 1.58, 12), CAR_LOOK.steel, [0, PLAYER_BODY.roofHeight + 0.2, -0.55], [0, 0, Math.PI / 2]),
    part(cylinder(0.05, 0.05, 0.26, 12), CAR_LOOK.steel, [0.7, PLAYER_BODY.roofHeight + 0.08, -0.55]),
    part(cylinder(0.05, 0.05, 0.26, 12), CAR_LOOK.steel, [-0.7, PLAYER_BODY.roofHeight + 0.08, -0.55]),
    part(box(1.2, 0.14, 0.12), CAR_LOOK.trim, [0, PLAYER_BODY.roofHeight + 0.24, -0.55]),
    part(cylinder(0.08, 0.09, 0.5, 12), CAR_LOOK.steel, [0.48, -0.24, -front - 0.15], [Math.PI / 2, 0, 0]),
    part(cylinder(0.08, 0.09, 0.5, 12), CAR_LOOK.steel, [-0.48, -0.24, -front - 0.15], [Math.PI / 2, 0, 0]),
  ];
  for (const x of [-0.82, -0.28, 0.28, 0.82]) parts.push(...spike([x, -0.13, front + 0.46], [Math.PI / 2, 0, 0], 0.52, 0.1));
  for (const side of [1, -1]) {
    for (const z of [-0.2, 0.3]) parts.push(...spike([side * (halfWidth + 0.14), -0.1, z], [0, 0, -side * (Math.PI / 2)], 0.3, 0.07));
    for (const z of [CAR.wheelFrontZ, CAR.wheelRearZ]) {
      parts.push(part(box(0.16, 0.08, 1.12), CAR_LOOK.trim, [side * (halfWidth + 0.02), PLAYER_BODY.wheelCentreY + PLAYER_BODY.archRadius - 0.02, z]));
    }
  }
  return parts;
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
  const material = toon({ vertexColors: true });
  const object = new THREE.Group();
  const bodyColours = { paint: CAR_LOOK.paint, trim: CAR_LOOK.trim, glass: CAR_LOOK.glass, lamp: CAR_LOOK.lamp, tail: CAR_LOOK.tail, chrome: CAR_LOOK.steel };
  const body = new THREE.Mesh(mergeParts([...carBodyParts(PLAYER_BODY, bodyColours), ...armourParts()]), material);
  body.castShadow = true;
  body.receiveShadow = true;
  object.add(body);
  const wheelShape = mergeParts(wheelParts(CAR.wheelRadius, CAR_LOOK.tyreWidth, { tyre: CAR_LOOK.tyre, rim: CAR_LOOK.rim, hub: CAR_LOOK.hub }));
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
