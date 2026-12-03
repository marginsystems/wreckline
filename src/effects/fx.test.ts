import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAR } from '../../sim/car.ts';
import { createRandom } from '../../sim/town.ts';
import { ROSTER } from '../../sim/roster.ts';

const FRAME = ROSTER.brawler.frame;
import { PROP_KINDS } from '../../sim/props.ts';
import { DEBRIS_COLOURS, DEBRIS_COUNT, FX, clearFx, createFx, debrisScale, emitBump, emitDust, emitSmash, puffScale, rearWheels, skidStrength, starScale, stepFx, trackSkids } from './fx.ts';

const flat = (): number => 0;
const still = { vx: 0, vz: 0 };

test('a smash throws debris, dust and one starburst', () => {
  const fx = createFx();
  emitSmash(fx, 'crate', { x: 2, y: 0.5, z: 3 }, still, createRandom(1));
  assert.equal(fx.debris.length, DEBRIS_COUNT.crate);
  assert.equal(fx.puffs.length, FX.dustCount);
  assert.equal(fx.stars.length, 1);
  for (const piece of fx.debris) assert.ok(DEBRIS_COLOURS.crate.includes(piece.colour));
});

test('every prop kind has debris colours and a count', () => {
  for (const kind of PROP_KINDS) {
    assert.ok(DEBRIS_COLOURS[kind].length > 0, kind);
    assert.ok(DEBRIS_COUNT[kind] > 0, kind);
  }
});

test('debris flies up, falls, bounces on the floor and is gone after its life', () => {
  const fx = createFx();
  emitSmash(fx, 'barrel', { x: 0, y: 0.5, z: 0 }, still, createRandom(2));
  const start = fx.debris.map((piece) => piece.y);
  stepFx(fx, 0.05, flat);
  assert.ok(fx.debris.every((piece, i) => piece.y > (start[i] ?? 0)));
  for (let i = 0; i < 40; i++) stepFx(fx, 1 / 60, flat);
  for (const piece of fx.debris) assert.ok(piece.y >= piece.size / 2 - 1e-9);
  for (let i = 0; i < 200; i++) stepFx(fx, 1 / 60, flat);
  assert.equal(fx.debris.length, 0);
  assert.equal(fx.puffs.length, 0);
  assert.equal(fx.stars.length, 0);
});

test('debris inherits some of the car speed', () => {
  const fx = createFx();
  emitSmash(fx, 'cone', { x: 0, y: 0.5, z: 0 }, { vx: 0, vz: 30 }, createRandom(3));
  const meanVz = fx.debris.reduce((sum, piece) => sum + piece.vz, 0) / fx.debris.length;
  assert.ok(meanVz > 5);
});

test('pools are capped, oldest first', () => {
  const fx = createFx();
  const random = createRandom(4);
  for (let i = 0; i < 40; i++) emitSmash(fx, 'parked', { x: i, y: 0.5, z: 0 }, still, random);
  assert.equal(fx.debris.length, FX.debrisMax);
  assert.equal(fx.stars.length, FX.starMax);
  assert.equal(fx.stars[FX.starMax - 1]?.x, 39);
});

test('the starburst pops past full size, settles and shrinks away', () => {
  const peak = starScale({ age: FX.starLife * FX.starPopEnd });
  assert.ok(peak > FX.starSize);
  assert.ok(Math.abs(starScale({ age: FX.starLife * 0.6 }) - FX.starSize) < 0.01);
  assert.equal(starScale({ age: FX.starLife }), 0);
  assert.equal(starScale({ age: 0 }), 0);
});

test('dust grows then shrinks away, and staggered puffs wait their turn', () => {
  assert.equal(puffScale({ age: -0.05 }), 0);
  assert.ok(puffScale({ age: FX.dustLife * 0.5 }) > puffScale({ age: FX.dustLife * 0.1 }));
  assert.equal(puffScale({ age: FX.dustLife }), 0);
  assert.equal(debrisScale({ age: 0, life: 1, size: 0.2 }), 0.2);
  assert.equal(debrisScale({ age: 1, life: 1, size: 0.2 }), 0);
});

test('skids mark only when sliding or handbraking on the ground', () => {
  assert.equal(skidStrength({ speed: 20, forwardSpeed: 20, grounded: 4 }, { handbrake: false }), 0);
  assert.equal(skidStrength({ speed: 20, forwardSpeed: 5, grounded: 0 }, { handbrake: false }), 0);
  assert.equal(skidStrength({ speed: 20, forwardSpeed: 5, grounded: 4 }, { handbrake: false }), 1);
  assert.equal(skidStrength({ speed: 10, forwardSpeed: 10, grounded: 4 }, { handbrake: true }), 1);
});

test('rear wheels sit behind and either side of the car, turning with it', () => {
  const [left, right] = rearWheels({ x: 10, y: 1, z: 20, qx: 0, qy: 0, qz: 0, qw: 1 });
  assert.ok(Math.abs(left.x - (10 + FRAME.wheelX)) < 1e-9 && Math.abs(right.x - (10 - FRAME.wheelX)) < 1e-9);
  assert.ok(Math.abs(left.z - (20 + FRAME.wheelRearZ)) < 1e-9);
  const half = Math.SQRT1_2;
  const [turned] = rearWheels({ x: 0, y: 1, z: 0, qx: 0, qy: half, qz: 0, qw: half });
  assert.ok(Math.abs(turned.x - FRAME.wheelRearZ) < 1e-9);
  assert.ok(Math.abs(turned.z + CAR.wheelX) < 1e-9);
});

test('skid marks lay down segments while sliding and break when the slide stops', () => {
  const fx = createFx();
  const at = (z: number): [{ x: number; y: number; z: number }, { x: number; y: number; z: number }] => [{ x: 1, y: 0, z }, { x: -1, y: 0, z }];
  for (let i = 0; i <= 10; i++) trackSkids(fx, at(i * 0.2), 1, flat);
  const laid = fx.marks.length;
  assert.ok(laid >= 8);
  assert.ok(fx.marks.every((mark) => mark.y === FX.markLift));
  trackSkids(fx, at(3), 0, flat);
  trackSkids(fx, at(3.2), 1, flat);
  trackSkids(fx, at(3.4), 1, flat);
  assert.ok(fx.marks.every((mark) => !(mark.z0 < 3 && mark.z1 > 3)));
  for (let i = 0; i < FX.markMax * 2; i++) trackSkids(fx, at(10 + i * FX.markSpacing), 1, flat);
  assert.equal(fx.marks.length, FX.markMax);
  clearFx(fx);
  assert.equal(fx.marks.length, 0);
});

test('a bumped pedestrian throws dust and a star but no debris', () => {
  const fx = createFx();
  emitBump(fx, { x: 1, y: 0.9, z: 1 }, createRandom(3));
  assert.equal(fx.debris.length, 0);
  assert.equal(fx.puffs.length, FX.dustCount);
  assert.equal(fx.stars.length, 1);
  emitDust(fx, { x: 0, y: 0, z: 0 }, createRandom(4));
  assert.equal(fx.puffs.length, FX.dustCount * 2);
  assert.equal(fx.stars.length, 1);
});
