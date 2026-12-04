import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ROSTER, WEAPON_LEVELS, type Loadout } from '../../sim/roster.ts';
import { FLEET, FLEET_KINDS, fleetBodyGeometry, fleetWheelGeometry, weaponParts, wheelSpot } from './fleet-shapes.ts';
import { WHEELS_PER_CAR } from './fleet-view.ts';
import { mergeParts } from './parts.ts';

const BARE: Loadout = { front: 0, side: 0, rear: 0 };
const FULL: Loadout = { front: WEAPON_LEVELS, side: WEAPON_LEVELS, rear: WEAPON_LEVELS };
const FIT = { across: 0.2, along: 0.3, fill: 0.95, roof: 1.4, weaponReach: 1.0, carTriangles: 10500, wheelTriangles: 800 } as const;

function bounds(geometry: THREE.BufferGeometry): THREE.Box3 {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  assert.ok(box);
  return box;
}

const vertices = (geometry: THREE.BufferGeometry): number => geometry.getAttribute('position').count;

test('the fleet covers six kinds', () => {
  assert.deepEqual([...FLEET_KINDS].sort(), Object.keys(ROSTER).sort());
});

test('each bare body fills its frame without spilling out of it', () => {
  for (const kind of FLEET_KINDS) {
    const frame = ROSTER[kind].frame;
    const box = bounds(fleetBodyGeometry(kind, 0xffffff, BARE));
    const ground = FLEET.wheelY - FLEET.suspensionRest - frame.wheelRadius;
    assert.ok(box.max.x <= frame.halfWidth + FIT.across && box.min.x >= -frame.halfWidth - FIT.across, `${kind} width`);
    assert.ok(box.max.z <= frame.halfLength + FIT.along && box.min.z >= -frame.halfLength - FIT.along, `${kind} length`);
    assert.ok(box.max.x >= frame.halfWidth * FIT.fill && box.max.z >= frame.halfLength * FIT.fill, `${kind} fills its frame`);
    assert.ok(box.min.y > ground, `${kind} clears the ground`);
    assert.ok(box.max.y <= FIT.roof && box.max.y > frame.halfHeight, `${kind} height`);
  }
});

test('the six silhouettes differ', () => {
  const sizes = FLEET_KINDS.map((kind) => {
    const size = bounds(fleetBodyGeometry(kind, 0xffffff, BARE)).getSize(new THREE.Vector3());
    return `${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)}`;
  });
  assert.equal(new Set(sizes).size, FLEET_KINDS.length);
});

test('weapon level 0 adds nothing and every level adds more', () => {
  for (const kind of FLEET_KINDS) {
    assert.equal(weaponParts(kind, BARE).length, 0, kind);
    for (const slot of ['front', 'side', 'rear'] as const) {
      let previous = 0;
      for (let level = 1; level <= WEAPON_LEVELS; level++) {
        const count = vertices(mergeParts(weaponParts(kind, { ...BARE, [slot]: level })));
        assert.ok(count > previous, `${kind} ${slot} ${level}`);
        previous = count;
      }
    }
  }
});

test('levels out of range clamp to the nearest real level', () => {
  const top = vertices(mergeParts(weaponParts('hornet', FULL)));
  assert.equal(vertices(mergeParts(weaponParts('hornet', { front: 9, side: 9, rear: 9 }))), top);
  assert.equal(weaponParts('hornet', { front: -2, side: -1, rear: 0 }).length, 0);
});

test('full weapons stay within reach of the frame', () => {
  for (const kind of FLEET_KINDS) {
    const frame = ROSTER[kind].frame;
    const box = bounds(fleetBodyGeometry(kind, 0xffffff, FULL));
    assert.ok(box.max.z <= frame.halfLength + FIT.weaponReach && box.min.z >= -frame.halfLength - FIT.weaponReach, `${kind} length`);
    assert.ok(box.max.x <= frame.halfWidth + FIT.weaponReach, `${kind} width`);
  }
});

test('wheel spots follow the physics wheel order', () => {
  const frame = ROSTER.brick.frame;
  assert.deepEqual(wheelSpot(frame, 0), { x: frame.wheelX, z: frame.wheelFrontZ, steers: true });
  assert.deepEqual(wheelSpot(frame, 1), { x: -frame.wheelX, z: frame.wheelFrontZ, steers: true });
  assert.deepEqual(wheelSpot(frame, 2), { x: frame.wheelX, z: frame.wheelRearZ, steers: false });
  assert.deepEqual(wheelSpot(frame, 3), { x: -frame.wheelX, z: frame.wheelRearZ, steers: false });
});

test('each frame roof sits at or just above the top of the drawn body', () => {
  for (const kind of FLEET_KINDS) {
    const spec = ROSTER[kind];
    const geometry = fleetBodyGeometry(kind, spec.paint, spec.loadout);
    geometry.computeBoundingBox();
    const top = geometry.boundingBox?.max.y ?? Number.NaN;
    assert.ok(spec.frame.roof >= top && spec.frame.roof - top < 0.1, `${kind} roof ${spec.frame.roof} against model top ${top.toFixed(2)}`);
  }
});

const triangles = (geometry: THREE.BufferGeometry): number => (geometry.index ? geometry.index.count : geometry.getAttribute('position').count) / 3;

test('each car with its loadout and four wheels stays within the triangle budget', () => {
  const wheel = triangles(fleetWheelGeometry());
  assert.ok(wheel <= FIT.wheelTriangles, `wheel ${wheel}`);
  for (const kind of FLEET_KINDS) {
    const spec = ROSTER[kind];
    const total = triangles(fleetBodyGeometry(kind, spec.paint, spec.loadout)) + wheel * WHEELS_PER_CAR;
    assert.ok(total <= FIT.carTriangles, `${kind} ${total}`);
  }
});

test('each body is one geometry with a colour on every vertex', () => {
  for (const kind of FLEET_KINDS) {
    const geometry = fleetBodyGeometry(kind, ROSTER[kind].paint, FULL);
    assert.equal(geometry.groups.length, 0, kind);
    assert.equal(geometry.getAttribute('color').count, geometry.getAttribute('position').count, kind);
  }
});
