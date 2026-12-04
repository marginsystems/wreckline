import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { createCrowd, stepCrowd } from '../../sim/pedestrians.ts';
import { buildTown, createRandom } from '../../sim/town.ts';
import { createPedestrianView, crowdGeometries, HAIR_VARIANTS, hairStyleOf, PEOPLE } from './pedestrian-view.ts';

const town = buildTown();

function instances(object: THREE.Object3D): THREE.InstancedMesh[] {
  return object.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
}

test('the whole crowd draws with a handful of instanced meshes', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = createPedestrianView(crowd);
  const meshes = instances(view.object);
  assert.equal(meshes.length, view.object.children.length);
  assert.equal(meshes.length, 7, 'head, hair, hat, torso, trim, arms and legs: one draw each');
  for (const mesh of meshes) {
    assert.ok(mesh.count >= crowd.walkers.length);
    assert.ok(mesh.instanceColor, 'each walker has its own colours');
  }
  assert.deepEqual(
    meshes.map((mesh) => mesh.castShadow),
    [false, false, false, true, true, false, true],
    'only the torso, its trim and the legs cast shadows',
  );
});

function influence(mesh: THREE.InstancedMesh, index: number, target: number): number {
  const texture = mesh.morphTexture;
  assert.ok(texture);
  const width = texture.image.width;
  const data = texture.image.data;
  assert.ok(data instanceof Float32Array);
  return data[index * width + 1 + target] ?? 0;
}

test('walkers wear different hair styles and some wear skirts, still in one draw per piece', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = createPedestrianView(crowd);
  const [, hair, , torso] = instances(view.object);
  assert.ok(hair && torso);
  const seen = new Set<string>();
  let skirts = 0;
  crowd.walkers.forEach((walker, i) => {
    const style = hairStyleOf(walker);
    seen.add(style);
    HAIR_VARIANTS.forEach((variant, k) => assert.equal(influence(hair, i, k), variant === style ? 1 : 0));
    const outfit = PEOPLE.outfits[walker.look % PEOPLE.outfits.length];
    const skirt = influence(torso, i, 0);
    assert.equal(skirt, outfit?.bottom.kind === 'skirt' ? 1 : 0);
    skirts += skirt;
  });
  assert.ok(seen.size >= 3, `${seen.size} hair styles`);
  assert.ok(skirts > 0 && skirts < crowd.walkers.length);
});

test('a crowd member stands about 1.75 m tall', () => {
  const shapes = crowdGeometries();
  shapes.head.computeBoundingBox();
  shapes.leg.computeBoundingBox();
  const crown = shapes.head.boundingBox?.max.y ?? 0;
  const sole = (shapes.leg.boundingBox?.min.y ?? 0) + PEOPLE.hipY;
  assert.ok(crown - sole > 1.72 && crown - sole < 1.8, `${crown - sole} m`);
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
