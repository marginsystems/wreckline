import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createCrowd, stepCrowd } from '../../sim/pedestrians.ts';
import { buildTown, createRandom } from '../../sim/town.ts';
import { createPedestrianView } from './pedestrian-view.ts';

const town = buildTown();

function instances(object: THREE.Object3D): THREE.InstancedMesh[] {
  return object.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
}

test('the whole crowd draws with a handful of instanced meshes', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = createPedestrianView(crowd);
  const meshes = instances(view.object);
  assert.equal(meshes.length, view.object.children.length);
  assert.ok(meshes.length <= 8, `${meshes.length} meshes`);
  for (const mesh of meshes) {
    assert.ok(mesh.count >= crowd.walkers.length);
    assert.ok(mesh.instanceColor, 'each walker has its own colours');
  }
  assert.ok(meshes.filter((mesh) => mesh.castShadow).length <= 2, 'only the torso and legs cast shadows');
});

test('a knocked walker tumbles, then vanishes in a puff where they land', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = createPedestrianView(crowd);
  const walker = crowd.walkers[0];
  assert.ok(walker);
  const random = createRandom(4);
  stepCrowd(crowd, town, [{ id: 1, x: walker.x, z: walker.z - 1, yaw: 0, vx: 0, vz: 15, halfWidth: 0.95, halfLength: 2.1 }], 1 / 60, random);
  view.update(crowd, 1 / 60);
  const puffs: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < 300 && walker.mode === 'flying'; i++) {
    stepCrowd(crowd, town, [], 1 / 60, random);
    view.update(crowd, 1 / 60);
    puffs.push(...view.puffs());
  }
  assert.equal(walker.mode, 'gone');
  assert.equal(puffs.length, 1);
  assert.deepEqual(puffs[0], { x: walker.x, y: walker.y, z: walker.z });
  const matrix = new THREE.Matrix4();
  const head = instances(view.object)[0];
  assert.ok(head);
  head.getMatrixAt(0, matrix);
  assert.equal(matrix.determinant(), 0);
  view.update(crowd, 1 / 60);
  assert.equal(view.puffs().length, 0);
});

test('walking poses stay finite', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = createPedestrianView(crowd);
  const random = createRandom(5);
  for (let i = 0; i < 120; i++) {
    stepCrowd(crowd, town, [], 1 / 60, random);
    view.update(crowd, 1 / 60);
  }
  for (const mesh of instances(view.object)) assert.ok(Array.from(mesh.instanceMatrix.array).every(Number.isFinite));
});
