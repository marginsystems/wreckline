import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { lathe, loft, roundProfile, sectionRing, sideAt, smoothCurve, sweep, topAt, type Section } from './loft.ts';

const SECTION: Section = { halfWidth: 1, bottom: -0.3, shoulder: 0, top: 0.4, tuck: 0.05, tumble: 0.1, crown: 0.03, lowerPower: 5, upperPower: 4 };
const STEPS = { lower: 3, upper: 6 } as const;
const CLOSE = 1e-4;

function signedVolume(geometry: THREE.BufferGeometry): number {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const p = flat.getAttribute('position');
  let volume = 0;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    volume += a.dot(b.clone().cross(c)) / 6;
  }
  return volume;
}

test('a section ring is mirrored left to right and runs counterclockwise seen from the front', () => {
  const ring = sectionRing(SECTION, 0, STEPS);
  assert.equal(ring.length, 2 * (STEPS.lower + STEPS.upper));
  let area = 0;
  ring.forEach((point, i) => {
    const next = ring[(i + 1) % ring.length] ?? point;
    area += point.x * next.y - next.x * point.y;
    const mirror = ring[(ring.length - i) % ring.length] ?? point;
    assert.ok(Math.abs(point.x + mirror.x) < CLOSE && Math.abs(point.y - mirror.y) < CLOSE, `point ${i}`);
  });
  assert.ok(area > 0);
});

test('a section keeps the shoulder widest, pulls the deck in and tucks the sill under', () => {
  const ring = sectionRing(SECTION, 0, STEPS);
  const widest = Math.max(...ring.map((point) => point.x));
  assert.ok(Math.abs(widest - SECTION.halfWidth) < CLOSE);
  assert.ok(sideAt(SECTION, SECTION.top - 0.05) < SECTION.halfWidth - SECTION.tumble / 2);
  assert.ok(sideAt(SECTION, SECTION.bottom + 0.01) < SECTION.halfWidth - SECTION.tuck / 2);
  assert.ok(Math.abs(topAt(SECTION, 0) - SECTION.top) < CLOSE);
  assert.ok(topAt(SECTION, 0.6) < SECTION.top);
});

test('lofts and sweeps close into solids whose faces point outward', () => {
  const rings = [-1, 0, 1].map((z) => sectionRing(SECTION, z, STEPS));
  assert.ok(signedVolume(loft(rings)) > 0);
  const path = [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 0.5), new THREE.Vector3(1, 0, 0)];
  assert.ok(signedVolume(sweep(path, roundProfile(0.2, 0.1, 8, 3), new THREE.Vector3(0, 1, 0))) > 0);
  const ring: [number, number][] = [[0, -0.1], [0.3, -0.1], [0.3, 0.1], [0, 0.1]];
  assert.ok(signedVolume(lathe(ring, 12)) > 0);
});

test('a smooth curve passes through its knots without overshooting them', () => {
  const curve = smoothCurve([[0, 0], [1, 1], [2, 1], [3, 0]]);
  assert.ok(Math.abs(curve(1) - 1) < CLOSE && Math.abs(curve(3)) < CLOSE);
  for (let x = 0; x <= 3; x += 0.05) assert.ok(curve(x) <= 1 + CLOSE && curve(x) >= -CLOSE, `x ${x.toFixed(2)}`);
  assert.equal(curve(-5), 0);
});
