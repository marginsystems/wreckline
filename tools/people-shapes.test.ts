import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REGION } from '../src/world/crowd-paint.ts';
import { bodyRegion, collarY, cutPiece, doubleSided, eyeRegion, landmarksOf, merge, pushCloth, PUSH, skirtPiece, smoothCloth, splitByRegion, vec, type Piece, type Vec3 } from './people-shapes.ts';

const JOINTS: Readonly<Record<string, Vec3>> = {
  Head: [0, 1.6, -0.02],
  neck_01: [0, 1.52, -0.04],
  upperarm_l: [0.21, 1.455, -0.06],
  lowerarm_l: [0.46, 1.455, -0.07],
  hand_l: [0.71, 1.455, -0.06],
  pelvis: [0, 0.95, -0.04],
  calf_l: [0.11, 0.54, -0.04],
  foot_l: [0.11, 0.086, -0.09],
};

const marks = landmarksOf((name) => JOINTS[name] ?? [0, 0, 0]);

function piece(positions: number[], indices: number[], regions?: number[]): Piece {
  const n = positions.length / 3;
  return {
    positions: Float32Array.from(positions),
    normals: Float32Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? 1 : 0)),
    joints: Uint16Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? Math.floor(i / 4) % 2 : 0)),
    weights: Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 0 ? 1 : 0)),
    regions: Uint8Array.from(regions ?? new Array<number>(n).fill(REGION.top)),
    indices: Uint32Array.from(indices),
  };
}

test('body points fall into everyday clothing regions', () => {
  const cases: [Vec3, number][] = [
    [[0, 1.7, 0.08], REGION.skin],
    [[0, 1.5, 0.06], REGION.skin],
    [[0.12, 1.3, 0.08], REGION.top],
    [[0.26, 1.46, 0], REGION.top],
    [[0.4, 1.46, 0], REGION.sleeve],
    [[0.75, 1.45, 0], REGION.skin],
    [[0.1, 0.85, 0.05], REGION.bottoms],
    [[0.1, 0.3, 0.02], REGION.shin],
    [[0.1, 0.05, 0.1], REGION.shoes],
  ];
  for (const [point, region] of cases) assert.equal(bodyRegion(point, marks), region, `${point}`);
});

test('the neckline scoops down at the front centre and rises to the shoulders', () => {
  assert.ok(collarY(0, marks) < marks.neckY);
  assert.ok(collarY(0.15, marks) > collarY(0, marks) + 0.1);
});

test('the eye looks forward through its pupil and iris', () => {
  const centre: Vec3 = [0.03, 1.7, 0.06];
  assert.equal(eyeRegion([0.03, 1.7, 0.075], centre), REGION.pupil);
  assert.equal(eyeRegion([0.036, 1.7, 0.074], centre), REGION.iris);
  assert.equal(eyeRegion([0.045, 1.7, 0.06], centre), REGION.sclera);
});

test('splitting by region gives each region its own copy of shared vertices', () => {
  const split = splitByRegion(Uint32Array.from([0, 1, 2, 2, 1, 3]), Uint8Array.from([REGION.top, REGION.skin]), 4);
  assert.equal(split.source.length, 6);
  assert.deepEqual(Array.from(split.regions), [REGION.top, REGION.top, REGION.top, REGION.skin, REGION.skin, REGION.skin]);
  assert.deepEqual(Array.from(split.seam), [0, 1, 1, 1, 1, 0]);
});

test('cutting a triangle across a line puts new vertices on the line with blended weights', () => {
  const cut = cutPiece(piece([0, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2]), (p) => p[1]);
  assert.equal(cut.indices.length, 9);
  assert.equal(cut.regions.length, 5);
  const influences = [3, 4].map((i) => {
    assert.ok(Math.abs(vec(cut.positions, i)[1]) < 1e-6);
    const weights = Array.from(cut.weights.subarray(i * 4, i * 4 + 4));
    assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-6);
    return weights.filter((w) => w > 0).length;
  });
  assert.deepEqual(influences, [2, 1], 'the edge between two joints blends both, the edge on one joint keeps it');
  const twice = cutPiece(cutPiece(piece([0, -1, 0, 1, 1, 0, -1, 1, 0, 0, -1, 1], [0, 1, 2, 0, 3, 1]), (p) => p[1]), (p) => p[1]);
  assert.equal(new Set(Array.from(twice.indices)).size, twice.regions.length, 'shared edges share their new vertex');
});

test('clothes lift off the skin except along the seams', () => {
  const flat = piece([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2], [REGION.top, REGION.top, REGION.shoes]);
  const pushed = pushCloth(flat, Uint8Array.from([0, 1, 0]));
  assert.ok(Math.abs((pushed.positions[2] ?? 0) - (PUSH[REGION.top] ?? 0)) < 1e-7);
  assert.equal(pushed.positions[5], 0);
  assert.ok(Math.abs((pushed.positions[8] ?? 0) - (PUSH[REGION.shoes] ?? 0)) < 1e-7);
});

test('smoothing irons a bump out of a shirt but leaves its seams alone', () => {
  const ring: number[] = [];
  for (let k = 0; k < 6; k++) ring.push(Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3), 0);
  const indices: number[] = [];
  for (let k = 0; k < 6; k++) indices.push(6, k, (k + 1) % 6);
  const bumpy = piece([...ring, 0, 0, 0.3], indices);
  const seam = Uint8Array.from([1, 1, 1, 1, 1, 1, 0]);
  const smooth = smoothCloth(bumpy, seam);
  assert.ok(Math.abs(smooth.positions[20] ?? 1) < 0.05, `${smooth.positions[20]}`);
  assert.deepEqual(Array.from(smooth.positions.subarray(0, 18)), Array.from(bumpy.positions.subarray(0, 18)));
});

test('hair and skirts show both faces', () => {
  const one = piece([0, 0, 0, 1, 0, 0, 0, 1, 0], [0, 1, 2]);
  const both = doubleSided(one);
  assert.deepEqual(Array.from(both.indices), [0, 1, 2, 3, 5, 4]);
  assert.equal(both.normals[11], -1);
  assert.equal(merge([one, one]).indices[3], 3);
});

test('the skirt hangs from the waist to above the knee, flares out and follows the thighs', () => {
  const girth = (): { halfWidth: number; front: number; back: number } => ({ halfWidth: 0.17, front: 0.1, back: -0.12 });
  const skirt = skirtPiece(marks, girth, { pelvis: 1, left: 2, right: 3 });
  let top = -Infinity;
  let hem = Infinity;
  let waistWidth = 0;
  let hemWidth = 0;
  for (let i = 0; i < skirt.regions.length; i++) {
    const p = vec(skirt.positions, i);
    top = Math.max(top, p[1]);
    hem = Math.min(hem, p[1]);
  }
  for (let i = 0; i < skirt.regions.length; i++) {
    const p = vec(skirt.positions, i);
    if (Math.abs(p[1] - top) < 1e-6) waistWidth = Math.max(waistWidth, Math.abs(p[0]));
    if (Math.abs(p[1] - hem) < 1e-6) hemWidth = Math.max(hemWidth, Math.abs(p[0]));
    const weights = Array.from(skirt.weights.subarray(i * 4, i * 4 + 4));
    assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-6);
  }
  assert.ok(Math.abs(top - marks.waistY) < 0.02);
  assert.ok(hem > marks.kneeY && hem < marks.waistY - 0.2);
  assert.ok(hemWidth > waistWidth + 0.03);
  assert.ok(skirt.regions.every((region) => region === REGION.bottoms));
  const lastLeft = skirt.joints.lastIndexOf(2);
  assert.ok(lastLeft > 0 && (skirt.weights[lastLeft] ?? 0) > 0.3, 'the hem moves with the thighs');
});
