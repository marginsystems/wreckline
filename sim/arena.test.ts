import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { ARENA, createArena, disposeArena, gridArea, gridSlots, initPhysics, startAreas, starterSpot, stepArena, type Arena, type CarHit, type SmashHit } from './arena.ts';
import { IDLE_INPUT, placeCar, type CarInput } from './car.ts';
import { RIVAL_KINDS, ROSTER } from './roster.ts';
import { insideRect } from './town.ts';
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

const LINEUP = [ROSTER.brawler, ...RIVAL_KINDS.map((kind) => ROSTER[kind])];

test('six cars line up in two columns behind the spawn without touching', () => {
  const spawn = { x: 10, z: -20, yaw: 0 };
  const slots = gridSlots(spawn, LINEUP.length);
  const area = gridArea(spawn, LINEUP.length);
  assert.equal(new Set(slots.map((slot) => slot.x.toFixed(2))).size, 2);
  for (const [i, slot] of slots.entries()) {
    assert.ok(slot.z <= spawn.z);
    assert.ok(insideRect(area, slot.x, slot.z));
    for (const other of slots.slice(i + 1)) assert.ok(Math.hypot(other.x - slot.x, other.z - slot.z) > 5);
  }
  const arena = createArena(strip(), LINEUP);
  drive(arena, 1, IDLE_INPUT);
  assert.equal(arena.cars.length, LINEUP.length);
  assert.ok(arena.cars.every((car) => car.racer.health === car.spec.health && car.state.grounded === 4));
  disposeArena(arena);
});

function ram(speed: number): { hits: CarHit[]; arena: Arena } {
  const arena = createArena(strip(), [ROSTER.brawler, ROSTER.hornet]);
  const [attacker, victim] = arena.cars;
  if (!attacker || !victim) throw new Error('two cars expected');
  placeCar(attacker, 0, 0, 0);
  placeCar(victim, 0, 14, Math.PI / 2);
  drive(arena, 0.5, IDLE_INPUT);
  attacker.body.setLinvel({ x: 0, y: 0, z: speed }, true);
  const hits: CarHit[] = [];
  for (let i = 0; i < 120; i++) hits.push(...stepArena(arena, [IDLE_INPUT, IDLE_INPUT]).carHits);
  return { hits, arena };
}

test('a nose hit into a side wounds the victim far more than the attacker', () => {
  const { hits, arena } = ram(16);
  const dealt = hits.filter((hit) => hit.attacker === 0).reduce((sum, hit) => sum + hit.damage, 0);
  const taken = hits.filter((hit) => hit.victim === 0).reduce((sum, hit) => sum + hit.damage, 0);
  assert.ok(dealt > 20, `dealt ${dealt}`);
  assert.ok(taken < dealt / 3, `took ${taken}`);
  assert.equal(hits.find((hit) => hit.attacker === 0)?.zone, 'front');
  assert.ok((arena.cars[1]?.racer.health ?? 0) < ROSTER.hornet.health - 20);
  disposeArena(arena);
});

test('a gentle nudge does no damage, and a car with no health left is wrecked', () => {
  const nudge = ram(2.5);
  assert.deepEqual(nudge.hits, []);
  disposeArena(nudge.arena);
  const { arena } = ram(4);
  const victim = arena.cars[1];
  if (!victim) throw new Error('victim expected');
  victim.racer.health = 1;
  const attacker = arena.cars[0];
  if (!attacker) throw new Error('attacker expected');
  placeCar(attacker, 0, 0, 0);
  placeCar(victim, 0, 14, Math.PI / 2);
  drive(arena, 0.5, IDLE_INPUT);
  attacker.body.setLinvel({ x: 0, y: 0, z: 16 }, true);
  const hits: CarHit[] = [];
  for (let i = 0; i < 120; i++) hits.push(...stepArena(arena, [IDLE_INPUT, IDLE_INPUT]).carHits);
  assert.ok(hits.some((hit) => hit.victim === 1 && hit.wrecked));
  assert.equal(victim.racer.wrecked, true);
  assert.equal(victim.racer.health, 0);
  disposeArena(arena);
});

test('the flag starter stands ahead of the front row, clear of every car, facing the grid', () => {
  const town = buildTown();
  const spot = starterSpot(town.spawn);
  const slots = gridSlots(town.spawn, 6);
  const forward = { x: Math.sin(town.spawn.yaw), z: Math.cos(town.spawn.yaw) };
  const ahead = (spot.x - town.spawn.x) * forward.x + (spot.z - town.spawn.z) * forward.z;
  assert.ok(Math.abs(ahead - ARENA.starterAhead) < 1e-9);
  for (const slot of slots) assert.ok(Math.hypot(slot.x - spot.x, slot.z - spot.z) > 4);
  assert.ok(Math.abs(Math.cos(spot.yaw - town.spawn.yaw) + 1) < 1e-9);
  const areas = startAreas(town.spawn, 6);
  assert.ok(areas.some((area) => insideRect(area, spot.x, spot.z)));
  for (const slot of slots) assert.ok(areas.some((area) => insideRect(area, slot.x, slot.z)));
});
