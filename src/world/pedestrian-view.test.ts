import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { createCrowd, stepCrowd, type Crowd } from '../../sim/pedestrians.ts';
import { buildTown, createRandom } from '../../sim/town.ts';
import { CAST_FILES, castFrom, type CrowdCast } from './crowd-bake.ts';
import { moveLayout } from './crowd-motion.ts';
import { CAST, castOf } from './crowd-paint.ts';
import { createPedestrianView, crowdMaterial, CROWD_SHADER, paintCrowd, type PedestrianView } from './pedestrian-view.ts';

const town = buildTown();

async function load(file: string): Promise<GLTF> {
  const bytes = readFileSync(`public/${CAST_FILES.directory}/${file}`);
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

const cast: CrowdCast = castFrom({ man: await load(CAST_FILES.man), woman: await load(CAST_FILES.woman), moves: await load(CAST_FILES.moves) });

function instances(object: THREE.Object3D): THREE.InstancedMesh[] {
  return object.children.filter((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh);
}

async function dressed(crowd: Crowd): Promise<PedestrianView> {
  const view = createPedestrianView(crowd, Promise.resolve(cast));
  await setImmediate();
  return view;
}

test('the whole crowd draws with one instanced mesh per cast member', async () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = await dressed(crowd);
  const meshes = instances(view.object);
  assert.equal(meshes.length, view.object.children.length);
  assert.ok(meshes.length <= CAST.length && meshes.length >= CAST.length - 1, `${meshes.length} meshes`);
  assert.equal(meshes.reduce((sum, mesh) => sum + mesh.count, 0), crowd.walkers.length);
  assert.equal(new Set(meshes.map((mesh) => mesh.material)).size, 1, 'one shared material');
  for (const mesh of meshes) {
    assert.ok(mesh.castShadow);
    assert.ok(mesh.geometry.getAttribute('crowdRow') instanceof THREE.InstancedBufferAttribute);
    assert.ok(mesh.morphTexture);
    assert.equal(mesh.morphTexture.image.width, moveLayout().total + 1);
  }
  const rows = meshes.flatMap((mesh) => Array.from(mesh.geometry.getAttribute('crowdRow').array));
  assert.deepEqual([...rows].sort((a, b) => a - b), crowd.walkers.map((_, i) => i));
  for (const mesh of meshes) {
    const variant = CAST.findIndex((member) => mesh.name.endsWith(member.hair));
    for (const row of mesh.geometry.getAttribute('crowdRow').array) {
      const walker = crowd.walkers[row];
      assert.ok(walker);
      assert.equal(castOf(walker), variant);
    }
  }
});

test('the crowd keeps moving before its models arrive', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = createPedestrianView(crowd, new Promise<CrowdCast>(() => undefined));
  const random = createRandom(5);
  for (let i = 0; i < 30; i++) {
    stepCrowd(crowd, town, [], 1 / 60, random);
    view.update(crowd, 1 / 60);
  }
  assert.equal(view.object.children.length, 0);
});

test('every visible person blends whole poses: the morph weights add up to one', async () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = await dressed(crowd);
  const random = createRandom(5);
  for (let i = 0; i < 120; i++) {
    stepCrowd(crowd, town, [], 1 / 60, random);
    view.update(crowd, 1 / 60);
  }
  for (const mesh of instances(view.object)) {
    assert.ok(Array.from(mesh.instanceMatrix.array).every(Number.isFinite));
    const texture = mesh.morphTexture;
    assert.ok(texture);
    const data = texture.image.data;
    assert.ok(data instanceof Float32Array);
    const width = texture.image.width;
    for (let row = 0; row < mesh.count; row++) {
      assert.equal(data[row * width], 1);
      const sum = Array.from(data.subarray(row * width + 1, (row + 1) * width)).reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 1e-3, `row ${row}: ${sum}`);
    }
  }
});

test('a knocked walker tumbles, then vanishes in a puff where they land', async () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const view = await dressed(crowd);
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
  const mesh = instances(view.object).find((candidate) => Array.from(candidate.geometry.getAttribute('crowdRow').array).includes(0));
  assert.ok(mesh);
  const slot = Array.from(mesh.geometry.getAttribute('crowdRow').array).indexOf(0);
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(slot, matrix);
  assert.equal(matrix.determinant(), 0);
  view.update(crowd, 1 / 60);
  assert.equal(view.puffs().length, 0);
});

test('the crowd material paints each region from the palette on top of the toon shading', () => {
  const palette = new THREE.DataTexture();
  const toonLib = THREE.ShaderLib.toon;
  assert.ok(toonLib);
  const shader = {
    uniforms: THREE.UniformsUtils.clone(toonLib.uniforms),
    vertexShader: toonLib.vertexShader,
    fragmentShader: toonLib.fragmentShader,
  };
  paintCrowd(shader, palette);
  for (const piece of [CROWD_SHADER.vertexPars, CROWD_SHADER.vertexMain]) assert.ok(shader.vertexShader.includes(piece), piece);
  for (const piece of [CROWD_SHADER.fragmentPars, CROWD_SHADER.fragmentMain]) assert.ok(shader.fragmentShader.includes(piece), piece);
  assert.equal(shader.uniforms.crowdPalette?.value, palette);
  assert.equal(crowdMaterial(palette).customProgramCacheKey(), CROWD_SHADER.cacheKey);
});
