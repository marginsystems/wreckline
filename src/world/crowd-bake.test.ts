import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { CAST_FILES, castFrom, groundOf, skinInto } from './crowd-bake.ts';
import { moveLayout, MOVES, type MoveName } from './crowd-motion.ts';
import { CAST, REGION } from './crowd-paint.ts';

async function load(file: string): Promise<GLTF> {
  const bytes = readFileSync(`public/${CAST_FILES.directory}/${file}`);
  return new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '');
}

const files = { man: await load(CAST_FILES.man), woman: await load(CAST_FILES.woman), moves: await load(CAST_FILES.moves) };
const cast = castFrom(files);
const layout = moveLayout();

function frameBox(geometry: THREE.BufferGeometry, move: MoveName, frame: number): THREE.Box3 {
  const base = geometry.getAttribute('position');
  const delta = geometry.morphAttributes.position?.[layout.offsets[move] + frame];
  assert.ok(delta);
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (let i = 0; i < base.count; i++) box.expandByPoint(p.set(base.getX(i) + delta.getX(i), base.getY(i) + delta.getY(i), base.getZ(i) + delta.getZ(i)));
  return box;
}

test('skinning blends joint matrices by weight and keeps normals unit length', () => {
  const identity = new THREE.Matrix4();
  const moved = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 2, 0);
  const matrices = new Float32Array(32);
  matrices.set(identity.elements, 0);
  matrices.set(moved.elements, 16);
  const positions = new Float32Array(6);
  const normals = new Float32Array(6);
  skinInto(matrices, { positions: [1, 0, 0, 1, 0, 0], normals: [1, 0, 0, 1, 0, 0], joints: [0, 0, 0, 0, 1, 0, 0, 0], weights: [1, 0, 0, 0, 1, 0, 0, 0] }, positions, normals);
  assert.deepEqual(Array.from(positions.subarray(0, 3)), [1, 0, 0]);
  assert.ok(Math.abs((positions[3] ?? 0) - 0) < 1e-6 && Math.abs((positions[4] ?? 0) - 2) < 1e-6 && Math.abs((positions[5] ?? 0) + 1) < 1e-6);
  assert.ok(Math.abs(Math.hypot(normals[3] ?? 0, normals[4] ?? 0, normals[5] ?? 0) - 1) < 1e-6);
});

test('the ground is the lowest point of the standing frames', () => {
  const frames = [Float32Array.from([0, 1, 0, 0, -0.5, 0]), Float32Array.from([0, 0.2, 0]), Float32Array.from([0, -2, 0])];
  assert.equal(groundOf(frames, 0, 2), -0.5);
});

test('the people files stay small', () => {
  const total = [CAST_FILES.man, CAST_FILES.woman, CAST_FILES.moves].reduce((sum, file) => sum + statSync(`public/${CAST_FILES.directory}/${file}`).size, 0);
  assert.ok(total < 2 * 1024 * 1024, `${total} bytes`);
});

test('every cast member is one mesh of 5 to 8.5 thousand triangles with every frame baked', () => {
  assert.equal(cast.variants.length, CAST.length);
  for (const geometry of cast.variants) {
    const triangles = (geometry.getIndex()?.count ?? 0) / 3;
    assert.ok(triangles > 5000 && triangles < 8500, `${triangles} triangles`);
    assert.ok(geometry.morphTargetsRelative);
    assert.equal(geometry.morphAttributes.position?.length, layout.total);
    assert.equal(geometry.morphAttributes.normal?.length, layout.total);
  }
});

test('everyone has a face, hair, clothes and shoes', () => {
  for (const geometry of cast.variants) {
    const regions = new Set<number>();
    const region = geometry.getAttribute('region');
    for (let i = 0; i < region.count; i++) regions.add(Math.round(region.getX(i)));
    for (const code of Object.values(REGION)) assert.ok(regions.has(code), `region ${code} is missing`);
  }
});

test('people stand about 1.65 to 1.85 m tall with feet on the ground and arms down', () => {
  for (const geometry of cast.variants) {
    for (let frame = 0; frame < MOVES.idle.frames; frame++) {
      const box = frameBox(geometry, 'idle', frame);
      assert.ok(box.max.y > 1.62 && box.max.y < 1.9, `height ${box.max.y}`);
      assert.ok(box.min.y > -0.01 && box.min.y < 0.03, `sole ${box.min.y}`);
      assert.ok(Math.max(box.max.x, -box.min.x) < 0.5, `arms out to ${box.max.x}`);
    }
  }
});

test('walking keeps a foot on the ground and swings the legs from front to back', () => {
  for (const geometry of cast.variants) {
    const lows = Array.from({ length: MOVES.walk.frames }, (_, frame) => frameBox(geometry, 'walk', frame).min.y);
    assert.ok(Math.max(...lows) < 0.04 && Math.min(...lows) > -0.04, `${lows.map((y) => y.toFixed(2))}`);
    const reach = Array.from({ length: MOVES.walk.frames }, (_, frame) => frameBox(geometry, 'walk', frame).max.z);
    assert.ok(Math.max(...reach) > 0.35, 'a foot reaches forward');
  }
});
