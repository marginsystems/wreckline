import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCrowd, CROWD, strikersOf, isCrossing, isFootpath, stepCrowd, type Crowd, type PedestrianHit, type Striker, type Walker } from './pedestrians.ts';
import { createArena, disposeArena, initPhysics } from './arena.ts';
import { RIVAL_KINDS, ROSTER } from './roster.ts';
import { buildTown, createRandom, insideRect, slabHeightAt, TOWN, type Rect } from './town.ts';

const town = buildTown();
const DT = 1 / 60;
const startGrid: Rect = { x: town.spawn.x, z: town.spawn.z, w: 18, d: 30 };

const striker = (over: Partial<Striker>): Striker => ({ id: 7, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, halfWidth: 0.95, halfLength: 2.1, ...over });

function run(crowd: Crowd, seconds: number, strikers: readonly Striker[], seed: number, each?: (hits: readonly PedestrianHit[]) => void): void {
  const random = createRandom(seed);
  for (let t = 0; t < seconds; t += DT) {
    const hits = stepCrowd(crowd, town, strikers, DT, random);
    each?.(hits);
  }
}

function first(crowd: Crowd): Walker {
  const walker = crowd.walkers[0];
  if (!walker) throw new Error('the crowd is empty');
  return walker;
}

function holdStill(walker: Walker, x: number, z: number): void {
  Object.assign(walker, { mode: 'walk', x, z, y: slabHeightAt(town, x, z), targetX: x, targetZ: z, crossing: false, timer: 5, pace: 0, vx: 0, vz: 0 });
}

test('the crowd starts on footpaths, outside buildings and the start grid', () => {
  const crowd = createCrowd(town, createRandom(3), [startGrid]);
  assert.equal(crowd.walkers.length, CROWD.count);
  for (const walker of crowd.walkers) {
    assert.equal(walker.mode, 'walk');
    assert.ok(isFootpath(town, [startGrid], walker.x, walker.z), `walker ${walker.id} at ${walker.x}, ${walker.z}`);
    assert.equal(walker.y, TOWN.curb);
    assert.ok(!town.buildings.some((building) => insideRect(building, walker.x, walker.z)));
  }
});

test('the crowd is the same every time for the same seed', () => {
  const a = createCrowd(town, createRandom(5), [startGrid]);
  const b = createCrowd(town, createRandom(5), [startGrid]);
  run(a, 10, [], 9);
  run(b, 10, [], 9);
  assert.deepEqual(a, b);
});

test('walkers stay on walkable ground, keep out of the start grid and sometimes cross roads', () => {
  const crowd = createCrowd(town, createRandom(11), [startGrid]);
  const start = crowd.walkers.map((walker) => ({ x: walker.x, z: walker.z }));
  let crossed = 0;
  run(crowd, 90, [], 12, () => {
    for (const walker of crowd.walkers) {
      if (walker.crossing) crossed++;
      if (walker.crossing) assert.ok(isCrossing(town, [startGrid], walker.x, walker.z), `walker ${walker.id} left the crossing`);
      else assert.ok(isFootpath(town, [startGrid], walker.x, walker.z), `walker ${walker.id} left the footpath at ${walker.x}, ${walker.z}`);
      assert.ok(!insideRect(startGrid, walker.x, walker.z));
      assert.equal(walker.y, slabHeightAt(town, walker.x, walker.z));
    }
  });
  assert.ok(crossed > 0, 'nobody crossed a road');
  const moved = crowd.walkers.filter((walker, i) => {
    const from = start[i];
    return from !== undefined && Math.hypot(walker.x - from.x, walker.z - from.z) > 5;
  });
  assert.ok(moved.length > CROWD.count * 0.6, `only ${moved.length} walkers moved`);
});

test('a slow car nudges into a walker without knocking them', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const walker = first(crowd);
  const hits: PedestrianHit[] = [];
  run(crowd, 0.5, [striker({ x: walker.x, z: walker.z, vz: 1 })], 4, (step) => hits.push(...step));
  assert.equal(hits.length, 0);
  assert.notEqual(walker.mode, 'flying');
});

test('a fast car knocks a walker flying and reports which car hit them', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const walker = first(crowd);
  const random = createRandom(4);
  const hits = stepCrowd(crowd, town, [striker({ x: walker.x, z: walker.z - 1, vz: 14 })], DT, random);
  const hit = hits.find((entry) => entry.striker === 7);
  assert.ok(hit);
  assert.ok(hit.speed > CROWD.hitSpeed);
  assert.equal(walker.mode, 'flying');
  assert.ok(walker.vz > 14);
  assert.ok(walker.vy > 0);
});

test('a walker runs out of the way of a car coming at them', () => {
  const block = town.blocks.find((entry) => entry.kind === 'buildings' && !insideRect(entry, startGrid.x, startGrid.z, 20));
  assert.ok(block);
  const crowd = createCrowd(town, createRandom(3), []);
  const walker = first(crowd);
  const x = block.x + block.w / 2 - CROWD.pathInset;
  holdStill(walker, x, block.z);
  const car = striker({ x: x + 9.5, z: block.z + 1, yaw: -Math.PI / 2, vx: -12 });
  run(crowd, 0.6, [car], 5);
  assert.equal(walker.mode, 'flee');
  assert.ok(Math.abs(walker.z - car.z) > 2.2, `only ${Math.abs(walker.z - car.z)} m from the car's path`);
  assert.ok(isFootpath(town, [], walker.x, walker.z));
  run(crowd, CROWD.calmAfter + 0.5, [], 6);
  assert.equal(walker.mode, 'walk');
});

test('a knocked walker lands, is gone, and comes back far from every car', () => {
  const crowd = createCrowd(town, createRandom(3), []);
  const walker = first(crowd);
  stepCrowd(crowd, town, [striker({ x: walker.x, z: walker.z - 1, vz: 16 })], DT, createRandom(4));
  assert.equal(walker.mode, 'flying');
  let flight = 0;
  const random = createRandom(8);
  while (walker.mode === 'flying' && flight < 5) {
    stepCrowd(crowd, town, [], DT, random);
    flight += DT;
  }
  assert.equal(walker.mode, 'gone');
  assert.ok(flight > 0.3, `landed after ${flight} s`);
  assert.equal(walker.y, slabHeightAt(town, walker.x, walker.z));
  const parked = striker({ x: walker.x, z: walker.z });
  let waited = 0;
  while (walker.mode === 'gone' && waited < 15) {
    stepCrowd(crowd, town, [parked], DT, random);
    waited += DT;
  }
  assert.equal(walker.mode, 'walk');
  assert.ok(waited >= CROWD.respawn[0] - DT);
  assert.ok(Math.hypot(walker.x - parked.x, walker.z - parked.z) > CROWD.respawnClear);
  assert.ok(isFootpath(town, [], walker.x, walker.z));
});

test('every car in the race is a striker with its own size, heading and speed', async () => {
  await initPhysics();
  const lineup = [ROSTER.brawler, ...RIVAL_KINDS.map((kind) => ROSTER[kind])];
  const arena = createArena(town, lineup);
  const strikers = strikersOf(arena.cars);
  assert.equal(strikers.length, lineup.length);
  strikers.forEach((striker, i) => {
    const spec = lineup[i];
    assert.ok(spec);
    assert.equal(striker.id, i);
    assert.equal(striker.halfLength, spec.frame.halfLength);
    assert.ok(Math.abs(striker.yaw - town.spawn.yaw) < 1e-3);
  });
  disposeArena(arena);
});

test('spectators gather on the footpaths near the start line', () => {
  const gather = { x: town.spawn.x, z: town.spawn.z };
  const crowd = createCrowd(town, createRandom(5), [startGrid], gather);
  const near = crowd.walkers.filter((walker) => Math.hypot(walker.x - gather.x, walker.z - gather.z) <= CROWD.spectatorReach);
  assert.ok(near.length >= CROWD.spectators, `${near.length} near the start`);
  for (const walker of near) assert.ok(isFootpath(town, [startGrid], walker.x, walker.z));
});
