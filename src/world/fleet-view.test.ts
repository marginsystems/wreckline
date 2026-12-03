import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ROSTER, RIVAL_KINDS } from '../../sim/roster.ts';
import { FLEET } from './fleet-shapes.ts';
import { WHEELS_PER_CAR, conditionTint, createFleetView, type CarPose, type FleetCar } from './fleet-view.ts';

const CLOSE = 1e-6;

const fleet = (): FleetCar[] => ['brawler' as const, ...RIVAL_KINDS].map((kind) => ({ kind, paint: ROSTER[kind].paint, loadout: ROSTER[kind].loadout }));

function meshes(object: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) found.push(child);
  });
  return found;
}

function wheelsOf(object: THREE.Object3D): THREE.InstancedMesh {
  const found = meshes(object).find((mesh): mesh is THREE.InstancedMesh => mesh instanceof THREE.InstancedMesh);
  assert.ok(found);
  return found;
}

test('the fleet is one body per car plus one wheel mesh with four wheels per car', () => {
  const cars = fleet();
  const view = createFleetView(cars);
  assert.equal(meshes(view.object).length, cars.length + 1);
  assert.equal(wheelsOf(view.object).count, cars.length * WHEELS_PER_CAR);
});

test('update places each wheel on its car, lowered by its suspension and scaled to its radius', () => {
  const view = createFleetView([{ kind: 'bruiser', paint: 0x123456, loadout: { front: 0, side: 0, rear: 0 } }]);
  const wheel = { steer: 0.3, spin: 1.2, suspension: 0.2 };
  const pose: CarPose = { x: 5, y: 1, z: -3, qx: 0, qy: 0, qz: 0, qw: 1, wheels: [wheel, wheel, wheel, wheel] };
  view.update([pose]);
  const frame = ROSTER.bruiser.frame;
  const matrix = new THREE.Matrix4();
  wheelsOf(view.object).getMatrixAt(1, matrix);
  const at = new THREE.Vector3(), turn = new THREE.Quaternion(), scale = new THREE.Vector3();
  matrix.decompose(at, turn, scale);
  assert.ok(at.distanceTo(new THREE.Vector3(5 - frame.wheelX, 1 + FLEET.wheelY - wheel.suspension, -3 + frame.wheelFrontZ)) < CLOSE);
  assert.ok(Math.abs(scale.x - frame.wheelRadius / FLEET.wheelBaseRadius) < CLOSE);
  const front = new THREE.Euler().setFromQuaternion(turn, 'YXZ');
  assert.ok(Math.abs(front.y - wheel.steer) < CLOSE);
  wheelsOf(view.object).getMatrixAt(3, matrix);
  matrix.decompose(at, turn, scale);
  assert.ok(Math.abs(new THREE.Euler().setFromQuaternion(turn, 'YXZ').y) < CLOSE);
});

test('setLoadout rebuilds only the body it names', () => {
  const view = createFleetView(fleet());
  const bodies = meshes(view.object).filter((mesh) => !(mesh instanceof THREE.InstancedMesh));
  const before = bodies.map((body) => body.geometry.getAttribute('position').count);
  view.setLoadout(1, { front: 3, side: 3, rear: 3 });
  const after = bodies.map((body) => body.geometry.getAttribute('position').count);
  assert.ok((after[1] ?? 0) > (before[1] ?? 0));
  assert.deepEqual(after.filter((_, i) => i !== 1), before.filter((_, i) => i !== 1));
});

test('damage darkens the paint and a wreck is darkest', () => {
  const fresh = conditionTint(1, false), hurt = conditionTint(0.5, false), dead = conditionTint(0, false), wreck = conditionTint(0, true);
  assert.equal(fresh.getHex(), 0xffffff);
  assert.ok(hurt.r < fresh.r && dead.r < hurt.r && wreck.r < dead.r);
  assert.equal(conditionTint(2, false).getHex(), fresh.getHex());
});

test('setCondition tints the body material', () => {
  const view = createFleetView(fleet());
  view.setCondition(2, 0.25, false);
  const body = meshes(view.object)[2];
  assert.ok(body && body.material instanceof THREE.MeshToonMaterial);
  assert.equal(body.material.color.getHex(), conditionTint(0.25, false).getHex());
});
