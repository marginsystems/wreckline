import * as THREE from 'three';
import { ROSTER, type CarKind, type Loadout } from '../../sim/roster.ts';
import { toon } from '../render/toon.ts';
import { FLEET, fleetBodyGeometry, fleetWheelGeometry, wheelSpot } from './fleet-shapes.ts';

export interface WheelPose {
  readonly steer: number;
  readonly spin: number;
  readonly suspension: number;
}

export interface CarPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly qx: number;
  readonly qy: number;
  readonly qz: number;
  readonly qw: number;
  readonly wheels: readonly WheelPose[];
}

export interface FleetCar {
  readonly kind: CarKind;
  readonly paint: number;
  readonly loadout: Readonly<Loadout>;
}

export interface FleetView {
  readonly object: THREE.Object3D;
  update(poses: readonly CarPose[]): void;
  setLoadout(index: number, loadout: Readonly<Loadout>): void;
  setCondition(index: number, health: number, wrecked: boolean): void;
}

export const CONDITION = {
  fresh: 0xffffff,
  scorched: 0x5e5650,
  wrecked: 0x2c2826,
  wreckDrop: 0.12,
  wreckTilt: 0.07,
  wreckPitch: -0.04,
} as const;

export const WHEELS_PER_CAR = 4;

const REST_WHEEL: WheelPose = { steer: 0, spin: 0, suspension: FLEET.suspensionRest };

export function conditionTint(health: number, wrecked: boolean, out: THREE.Color = new THREE.Color()): THREE.Color {
  if (wrecked) return out.set(CONDITION.wrecked);
  const damage = 1 - Math.max(0, Math.min(1, health));
  return out.set(CONDITION.fresh).lerp(new THREE.Color(CONDITION.scorched), damage);
}

const wheelEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const wheelTurn = new THREE.Quaternion();
const wheelAt = new THREE.Vector3();
const wheelScale = new THREE.Vector3();

export function wheelMatrix(car: THREE.Matrix4, kind: CarKind, index: number, wheel: WheelPose, out: THREE.Matrix4): THREE.Matrix4 {
  const frame = ROSTER[kind].frame;
  const spot = wheelSpot(frame, index);
  wheelEuler.set(wheel.spin, spot.steers ? wheel.steer : 0, 0, 'YXZ');
  wheelTurn.setFromEuler(wheelEuler);
  wheelAt.set(spot.x, FLEET.wheelY - wheel.suspension, spot.z);
  const scale = frame.wheelRadius / FLEET.wheelBaseRadius;
  wheelScale.set(scale, scale, scale);
  return out.compose(wheelAt, wheelTurn, wheelScale).premultiply(car);
}

const sameLoadout = (a: Readonly<Loadout>, b: Readonly<Loadout>): boolean => a.front === b.front && a.side === b.side && a.rear === b.rear;

interface FleetSlot {
  readonly car: FleetCar;
  readonly group: THREE.Group;
  readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshToonMaterial>;
  loadout: Readonly<Loadout>;
}

export function createFleetView(cars: readonly FleetCar[]): FleetView {
  const object = new THREE.Group();
  const slots: FleetSlot[] = cars.map((car) => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(fleetBodyGeometry(car.kind, car.paint, car.loadout), toon({ vertexColors: true }));
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);
    object.add(group);
    return { car, group, body, loadout: { ...car.loadout } };
  });

  const wheels = new THREE.InstancedMesh(fleetWheelGeometry(), toon({ vertexColors: true }), Math.max(1, cars.length * WHEELS_PER_CAR));
  wheels.count = cars.length * WHEELS_PER_CAR;
  wheels.castShadow = true;
  wheels.frustumCulled = false;
  wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  object.add(wheels);

  const carMatrix = new THREE.Matrix4();
  const instance = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const unit = new THREE.Vector3(1, 1, 1);

  const placeWheels = (index: number, kind: CarKind, poses: readonly WheelPose[]): void => {
    for (let w = 0; w < WHEELS_PER_CAR; w++) {
      wheels.setMatrixAt(index * WHEELS_PER_CAR + w, wheelMatrix(carMatrix, kind, w, poses[w] ?? REST_WHEEL, instance));
    }
  };

  slots.forEach((slot, i) => {
    carMatrix.identity();
    placeWheels(i, slot.car.kind, []);
  });
  wheels.instanceMatrix.needsUpdate = true;

  return {
    object,
    update(poses) {
      slots.forEach((slot, i) => {
        const pose = poses[i];
        if (!pose) return;
        at.set(pose.x, pose.y, pose.z);
        turn.set(pose.qx, pose.qy, pose.qz, pose.qw);
        slot.group.position.copy(at);
        slot.group.quaternion.copy(turn);
        carMatrix.compose(at, turn, unit);
        placeWheels(i, slot.car.kind, pose.wheels);
      });
      wheels.instanceMatrix.needsUpdate = true;
    },
    setLoadout(index, loadout) {
      const slot = slots[index];
      if (!slot || sameLoadout(slot.loadout, loadout)) return;
      slot.loadout = { ...loadout };
      const old = slot.body.geometry;
      slot.body.geometry = fleetBodyGeometry(slot.car.kind, slot.car.paint, slot.loadout);
      old.dispose();
    },
    setCondition(index, health, wrecked) {
      const slot = slots[index];
      if (!slot) return;
      conditionTint(health, wrecked, slot.body.material.color);
      slot.body.position.y = wrecked ? -CONDITION.wreckDrop : 0;
      slot.body.rotation.set(wrecked ? CONDITION.wreckPitch : 0, 0, wrecked ? CONDITION.wreckTilt : 0);
    },
  };
}
