import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createArena, disposeArena, initPhysics } from './arena.ts';
import { ROSTER, WEAPON_LEVELS } from './roster.ts';
import { resetPickups, applyPickup, createPickups, describePickup, grabbersOf, nearestPickup, PICKUP_EFFECT, PICKUP, PICKUP_KINDS, PICKUP_LABELS, stepPickups, type PickupSpot, type Pickups } from './pickups.ts';
import { buildTown, createRandom, insideRect, slabHeightAt, type Rect } from './town.ts';

const town = buildTown();
const startGrid: Rect = { x: town.spawn.x, z: town.spawn.z, w: 12, d: 30 };
const make = (seed = 3): Pickups => createPickups(town, createRandom(seed), [startGrid]);

function spot(kind: PickupSpot['kind'], x: number, z: number): PickupSpot {
  return { kind, x, y: PICKUP.hover, z, available: true, respawn: 0 };
}

test('the town gets about two dozen pickups, the same ones for the same seed', () => {
  const pickups = make();
  assert.equal(pickups.spots.length, PICKUP.count);
  assert.deepEqual(make(), pickups);
  assert.notDeepEqual(make(4), pickups);
});

test('spots stay out of buildings, pillars, ramps and the start grid', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    for (const { x, z } of make(seed).spots) {
      assert.ok(!town.buildings.some((building) => insideRect(building, x, z, PICKUP.clearance - 0.01)), `spot at ${x}, ${z} is inside a building`);
      assert.ok(!insideRect(startGrid, x, z, PICKUP.clearance - 0.01), `spot at ${x}, ${z} is on the start grid`);
      assert.ok(!town.pillars.some((pillar) => Math.hypot(x - pillar.x, z - pillar.z) < pillar.radius + PICKUP.clearance - 0.01));
      assert.ok(!town.ramps.some((ramp) => Math.hypot(x - ramp.x, z - ramp.z) < ramp.length / 2));
      assert.ok(Math.abs(x) < town.size / 2 && Math.abs(z) < town.size / 2);
    }
  }
});

test('spots hover over the ground they stand on and spread across the town', () => {
  const { spots } = make();
  for (const { x, y, z } of spots) assert.equal(y, slabHeightAt(town, x, z) + PICKUP.hover);
  assert.ok(spots.some(({ x, z }) => slabHeightAt(town, x, z) === 0));
  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) {
      const a = spots[i], b = spots[j];
      if (!a || !b) continue;
      assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= PICKUP.spacing, 'two spots crowd each other');
    }
  }
  const roads = spots.filter(({ x, z }) => town.roadCentres.some((road) => Math.abs(x - road) < 7 || Math.abs(z - road) < 7));
  const blocks = spots.filter(({ x, z }) => town.blocks.some((block) => insideRect(block, x, z)));
  assert.ok(roads.length >= 10, `${roads.length} spots on roads`);
  assert.ok(blocks.length >= 5, `${blocks.length} spots in plazas, lots, parks and alleys`);
});

test('every kind shows up, with repair and nitro the most common', () => {
  const { spots } = make();
  const count = (kind: PickupSpot['kind']): number => spots.filter((candidate) => candidate.kind === kind).length;
  for (const kind of PICKUP_KINDS) {
    assert.ok(count(kind) >= 1, `no ${kind}`);
    assert.ok(PICKUP_LABELS[kind].length > 0);
  }
  for (const kind of ['ram', 'blades', 'spikes', 'armour', 'time'] as const) {
    assert.ok(count('repair') > count(kind));
    assert.ok(count('nitro') > count(kind));
  }
});

test('a grabber inside the radius takes the pickup and one outside does not', () => {
  const pickups: Pickups = { spots: [spot('nitro', 0, 0), spot('repair', 50, 0)] };
  const grabs = stepPickups(pickups, [{ id: 7, x: PICKUP.grabRadius - 0.1, z: 0 }, { id: 8, x: 50 + PICKUP.grabRadius + 0.1, z: 0 }], 0.016);
  assert.deepEqual(grabs, [{ grabber: 7, kind: 'nitro', x: 0, y: PICKUP.hover, z: 0 }]);
  assert.equal(pickups.spots[0]?.available, false);
  assert.equal(pickups.spots[1]?.available, true);
});

test('two grabbers on one spot in the same step make a single grab, to the nearer one', () => {
  const pickups: Pickups = { spots: [spot('blades', 0, 0)] };
  const grabs = stepPickups(pickups, [{ id: 1, x: 1.5, z: 0 }, { id: 2, x: 0.5, z: 0 }], 0.016);
  assert.equal(grabs.length, 1);
  assert.equal(grabs[0]?.grabber, 2);
  assert.deepEqual(stepPickups(pickups, [{ id: 1, x: 0, z: 0 }], 0.016), []);
});

test('a taken spot comes back after the respawn time', () => {
  const pickups: Pickups = { spots: [spot('time', 0, 0)] };
  stepPickups(pickups, [{ id: 1, x: 0, z: 0 }], 0.1);
  const away = [{ id: 1, x: 100, z: 100 }];
  let elapsed = 0;
  while (elapsed < PICKUP.respawnSeconds - 0.5) {
    stepPickups(pickups, away, 0.1);
    elapsed += 0.1;
  }
  assert.equal(pickups.spots[0]?.available, false);
  for (let i = 0; i < 10; i++) stepPickups(pickups, away, 0.1);
  assert.equal(pickups.spots[0]?.available, true);
  assert.equal(pickups.spots[0]?.respawn, 0);
  assert.equal(stepPickups(pickups, [{ id: 3, x: 0, z: 0 }], 0.1).length, 1);
});

test('nearestPickup filters by kind and skips taken spots', () => {
  const near = spot('repair', 5, 0);
  const far = spot('repair', 40, 0);
  const other = spot('spikes', 1, 0);
  const pickups: Pickups = { spots: [near, far, other] };
  assert.equal(nearestPickup(pickups, 0, 0, ['repair']), near);
  assert.equal(nearestPickup(pickups, 0, 0, ['repair', 'spikes']), other);
  assert.equal(nearestPickup(pickups, 0, 0, ['nitro']), null);
  near.available = false;
  assert.equal(nearestPickup(pickups, 0, 0, ['repair']), far);
  far.available = false;
  assert.equal(nearestPickup(pickups, 0, 0, ['repair']), null);
});

test('pickups repair, armour, arm and refuel the car that takes them, within limits', async () => {
  await initPhysics();
  const arena = createArena(buildTown(), [ROSTER.brawler, ROSTER.hornet]);
  const [car, rival] = arena.cars;
  assert.ok(car && rival);
  car.racer.health = 10;
  const repair = applyPickup(car, 'repair');
  assert.equal(car.racer.health, 10 + car.spec.health * PICKUP_EFFECT.repairShare);
  assert.equal(describePickup(repair), `Repair +${car.spec.health * PICKUP_EFFECT.repairShare}`);
  for (let i = 0; i < 5; i++) applyPickup(car, 'repair');
  assert.equal(car.racer.health, car.spec.health);
  for (let i = 0; i < 10; i++) applyPickup(car, 'armour');
  assert.ok(Math.abs(car.racer.armour - (car.spec.armour + PICKUP_EFFECT.armourMaxBonus)) < 1e-9);
  assert.equal(describePickup(applyPickup(car, 'armour')), 'Armour maxed');
  const ram = applyPickup(car, 'ram');
  assert.deepEqual(ram, { kind: 'weapon', zone: 'front', level: car.spec.loadout.front + 1, gained: true });
  assert.equal(car.racer.loadout.front, car.spec.loadout.front + 1);
  applyPickup(rival, 'blades');
  assert.equal(rival.racer.loadout.side, rival.spec.loadout.side + 1);
  assert.equal(car.racer.loadout.side, car.spec.loadout.side);
  for (let i = 0; i < 5; i++) applyPickup(car, 'spikes');
  assert.equal(car.racer.loadout.rear, WEAPON_LEVELS);
  assert.equal(describePickup(applyPickup(car, 'spikes')), 'Spikes maxed');
  car.state.boost = 0;
  assert.equal(describePickup(applyPickup(car, 'nitro')), 'Nitro full');
  assert.equal(car.state.boost, 1);
  assert.deepEqual(applyPickup(car, 'time'), { kind: 'time', seconds: PICKUP_EFFECT.timeSeconds });
  assert.equal(ROSTER.brawler.loadout.front, car.spec.loadout.front);
  rival.racer.wrecked = true;
  assert.deepEqual(grabbersOf(arena.cars).map((grabber) => grabber.id), [0]);
  disposeArena(arena);
});

test('a new round puts every pickup back', () => {
  const pickups = createPickups(buildTown(), createRandom(2), []);
  const first = pickups.spots[0];
  assert.ok(first);
  stepPickups(pickups, [{ id: 0, x: first.x, z: first.z }], 1 / 60);
  assert.equal(first.available, false);
  resetPickups(pickups);
  assert.ok(pickups.spots.every((spot) => spot.available && spot.respawn === 0));
});
