import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { PICKUP, PICKUP_KINDS, type PickupKind, type PickupSpot, type Pickups } from '../../sim/pickups.ts';
import { createPickupView, PICKUP_LOOK } from './pickup-view.ts';

const spot = (kind: PickupKind, x: number): PickupSpot => ({ kind, x, y: PICKUP.hover, z: 0, available: true, respawn: 0 });

const pickups = (): Pickups => ({ spots: PICKUP_KINDS.map((kind, i) => spot(kind, i * 20)) });

function tokens(view: ReturnType<typeof createPickupView>): THREE.BatchedMesh {
  const mesh = view.object.children.find((child) => child.name === 'pickup-tokens');
  assert.ok(mesh instanceof THREE.BatchedMesh);
  return mesh;
}

function tokenSize(view: ReturnType<typeof createPickupView>, kind: PickupKind): number {
  const matrix = new THREE.Matrix4();
  tokens(view).getMatrixAt(PICKUP_KINDS.indexOf(kind), matrix);
  return new THREE.Vector3().setFromMatrixScale(matrix).x / PICKUP_LOOK.tokenSize;
}

test('every token draws from one batched mesh, plus one glow mesh kept out of the ink pass', () => {
  const view = createPickupView(pickups());
  assert.equal(view.object.children.length, 2);
  const batch = tokens(view);
  assert.equal(batch.instanceCount, PICKUP_KINDS.length);
  assert.ok(batch.geometry.getAttribute('position').count > 100 * PICKUP_KINDS.length, 'every kind has a real shape');
  assert.ok(view.object.children.includes(view.unInked));
  assert.ok(view.unInked instanceof THREE.InstancedMesh);
  assert.equal(view.unInked.count, PICKUP_KINDS.length);
});

test('a taken token shrinks away and a respawned one springs back without a one-frame swap', () => {
  const state = pickups();
  const view = createPickupView(state);
  const nitro = state.spots.find((candidate) => candidate.kind === 'nitro');
  assert.ok(nitro);
  assert.ok(Math.abs(tokenSize(view, 'nitro') - 1) < 1e-6);
  nitro.available = false;
  view.update(state, 1 / 60);
  const firstFrame = tokenSize(view, 'nitro');
  assert.ok(firstFrame > 0.8 && firstFrame < 1, `${firstFrame} after one frame`);
  for (let i = 0; i < 90; i++) view.update(state, 1 / 60);
  assert.ok(tokenSize(view, 'nitro') < 0.01);
  nitro.available = true;
  view.update(state, 1 / 60);
  const popping = tokenSize(view, 'nitro');
  assert.ok(popping > 0 && popping < 0.2, `${popping} after one frame`);
  let peak = 0;
  for (let i = 0; i < 120; i++) {
    view.update(state, 1 / 60);
    peak = Math.max(peak, tokenSize(view, 'nitro'));
  }
  assert.ok(peak > 1, 'the pop overshoots like a bouncy spring');
  assert.ok(Math.abs(tokenSize(view, 'nitro') - 1) < 0.01);
  assert.ok(Math.abs(tokenSize(view, 'repair') - 1) < 1e-6);
});
