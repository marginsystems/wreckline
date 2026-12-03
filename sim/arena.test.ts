import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createArena, disposeArena, initPhysics, stepArena, type Arena, type SmashHit } from './arena.ts';
import { IDLE_INPUT, type CarInput } from './car.ts';
import type { PropKind } from './props.ts';
import { buildTown, type PropPlacement, type Ramp, type Town } from './town.ts';

before(() => initPhysics());

function strip(props: readonly PropPlacement[] = [], ramps: readonly Ramp[] = []): Town {
  return { size: 400, roadCentres: [], blocks: [], slabs: [], buildings: [], walls: [], pillars: [], props, ramps, spawn: { x: 0, z: 0, yaw: 0 } };
}

function drive(arena: Arena, seconds: number, input: CarInput): { smashed: PropKind[]; hits: SmashHit[]; air: number } {
  const smashed: PropKind[] = [];
  const hits: SmashHit[] = [];
  let air = 0;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const events = stepArena(arena, input);
    smashed.push(...events.smashed);
    hits.push(...events.hits);
    air = Math.max(air, events.landedAir);
  }
  return { smashed, hits, air };
}

const FLOOR_IT: CarInput = { throttle: 1, brake: 0, steer: 0, handbrake: false, boost: false };

test('the car settles on its wheels and stays put', () => {
  const arena = createArena(strip());
  drive(arena, 1.5, IDLE_INPUT);
  const car = arena.car.state;
  assert.equal(car.grounded, 4);
  assert.ok(car.upY > 0.99);
  assert.ok(car.speed < 0.05);
  disposeArena(arena);
});

test('the car gets up to speed quickly and brakes hard', () => {
  const arena = createArena(strip());
  drive(arena, 3.5, FLOOR_IT);
  assert.ok(arena.car.state.forwardSpeed > 24, `${arena.car.state.forwardSpeed} m/s after 3.5 s`);
  drive(arena, 2.5, { ...IDLE_INPUT, brake: 1 });
  assert.ok(arena.car.state.forwardSpeed < 2);
  disposeArena(arena);
});

test('a full-lock turn at speed changes heading without rolling the car', () => {
  const arena = createArena(strip());
  drive(arena, 2.5, FLOOR_IT);
  let lowestUp = 1;
  for (let i = 0; i < 90; i++) {
    stepArena(arena, { ...FLOOR_IT, steer: 1 });
    lowestUp = Math.min(lowestUp, arena.car.state.upY);
  }
  const { qy, qw } = arena.car.state;
  const yaw = 2 * Math.atan2(qy, qw);
  assert.ok(Math.abs(yaw) > 1, `turned ${yaw} rad`);
  assert.ok(lowestUp > 0.8, `rolled to ${lowestUp}`);
  disposeArena(arena);
});

test('props at rest are not counted, props the car hits are', () => {
  const arena = createArena(strip([{ kind: 'crate', x: 0, z: 25, yaw: 0 }, { kind: 'lamp', x: 30, z: 0, yaw: 0 }]));
  const { smashed, hits } = drive(arena, 4, FLOOR_IT);
  assert.deepEqual(smashed, ['crate']);
  assert.equal(hits.length, 1);
  assert.equal(hits[0]?.kind, 'crate');
  assert.ok(Math.abs((hits[0]?.z ?? 0) - 25) < 6);
  disposeArena(arena);
});

test('a ramp launches the car into the air and the landing is reported', () => {
  const arena = createArena(strip([], [{ x: 0, z: 40, yaw: 0, length: 10, width: 6, height: 2.4 }]));
  const { air } = drive(arena, 5, FLOOR_IT);
  assert.ok(air > 0.6, `airborne ${air} s`);
  disposeArena(arena);
});

test('the real town builds into a physics world', () => {
  const arena = createArena(buildTown());
  const { smashed } = drive(arena, 1, IDLE_INPUT);
  assert.deepEqual(smashed, []);
  disposeArena(arena);
});
