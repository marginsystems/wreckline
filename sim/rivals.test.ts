import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createArena, disposeArena, initPhysics, stepArena } from './arena.ts';
import { IDLE_INPUT, placeCar } from './car.ts';
import { ROSTER } from './roster.ts';
import { RIVAL_PICKUPS, createBrain, lineOfSight, pickTarget, roadRoute, thinkRival } from './rivals.ts';
import type { Town, Wall } from './town.ts';

before(() => initPhysics());

function open(walls: readonly Wall[] = []): Town {
  return { size: 600, roadCentres: [-70, 0, 70], blocks: [], slabs: [], buildings: [], walls, pillars: [], props: [], ramps: [], spawn: { x: 0, z: 0, yaw: 0 } };
}

test('a rival targets the nearest live car, leaning towards the player', () => {
  const arena = createArena(open(), [ROSTER.brawler, ROSTER.hornet, ROSTER.brick]);
  const [player, hornet, brick] = arena.cars;
  if (!player || !hornet || !brick) throw new Error('three cars expected');
  placeCar(player, 0, 0, 0);
  placeCar(hornet, 40, 0, 0);
  placeCar(brick, 40, 30, 0);
  stepArena(arena, IDLE_INPUT);
  assert.equal(pickTarget(arena, 1), 2);
  placeCar(brick, 40, 39, 0);
  stepArena(arena, IDLE_INPUT);
  assert.equal(pickTarget(arena, 1), 0);
  player.racer.wrecked = true;
  assert.equal(pickTarget(arena, 1), 2);
  brick.racer.wrecked = true;
  assert.equal(pickTarget(arena, 1), null);
  disposeArena(arena);
});

test('a rival drives at its target and closes the gap', () => {
  const arena = createArena(open(), [ROSTER.brawler, ROSTER.stinger]);
  const [player, rival] = arena.cars;
  if (!player || !rival) throw new Error('two cars expected');
  placeCar(player, 0, 0, 0);
  placeCar(rival, 60, 50, Math.PI);
  const brain = createBrain();
  stepArena(arena, IDLE_INPUT);
  const start = Math.hypot(rival.state.x - player.state.x, rival.state.z - player.state.z);
  let closest = Infinity;
  for (let i = 0; i < 360; i++) {
    stepArena(arena, [IDLE_INPUT, thinkRival(brain, arena, 1, 1 / 60)]);
    closest = Math.min(closest, Math.hypot(rival.state.x - player.state.x, rival.state.z - player.state.z));
  }
  assert.ok(start > 70);
  assert.ok(closest < 6, `closest ${closest}`);
  disposeArena(arena);
});

test('a rival pinned against a wall backs out', () => {
  const arena = createArena(open([{ x: 0, z: 8, w: 30, d: 2, h: 4 }]), [ROSTER.brawler, ROSTER.bruiser]);
  const [player, rival] = arena.cars;
  if (!player || !rival) throw new Error('two cars expected');
  placeCar(player, 0, 40, 0);
  placeCar(rival, 0, 4.2, 0);
  const brain = createBrain();
  let reversed = false;
  for (let i = 0; i < 240; i++) {
    stepArena(arena, [IDLE_INPUT, thinkRival(brain, arena, 1, 1 / 60)]);
    reversed ||= rival.state.forwardSpeed < -1;
  }
  assert.ok(reversed);
  disposeArena(arena);
});

test('blocked rivals route along the road grid', () => {
  const arena = createArena(open([{ x: 0, z: 30, w: 40, d: 2, h: 6 }]));
  stepArena(arena, IDLE_INPUT);
  assert.equal(lineOfSight(arena, { x: 0, z: 0 }, { x: 0, z: 60 }), false);
  assert.equal(lineOfSight(arena, { x: 50, z: 0 }, { x: 50, z: 60 }), true);
  const route = roadRoute([-70, 0, 70], { x: 5, z: 3 }, { x: 68, z: 66 });
  assert.deepEqual(route.slice(0, 3), [{ x: 0, z: 0 }, { x: 70, z: 0 }, { x: 70, z: 70 }]);
  assert.deepEqual(route.at(-1), { x: 68, z: 66 });
  disposeArena(arena);
});

test('the last leg of a route only goes straight to the target from a corner that can see it', () => {
  const centres = [-70, 0, 70];
  const target = { x: 60, z: 50 };
  const hiddenFromNearest = (from: { x: number; z: number }): boolean => !(from.x === 70 && from.z === 70);
  const route = roadRoute(centres, { x: 0, z: 0 }, target, (from) => hiddenFromNearest(from));
  const last = route[route.length - 1];
  const corner = route[route.length - 2];
  assert.deepEqual(last, target);
  assert.ok(corner && !(corner.x === 70 && corner.z === 70), `came round via ${JSON.stringify(corner)}`);
  const blind = roadRoute(centres, { x: 0, z: 0 }, target, () => false);
  assert.ok(!blind.some((point) => point.x === target.x && point.z === target.z), 'no straight leg into a hidden target');
  assert.deepEqual(blind[blind.length - 1], { x: 70, z: 70 });
});

test('a badly hurt rival breaks off the hunt to fetch a repair, a healthy one keeps hunting', () => {
  const arena = createArena(open(), [ROSTER.brawler, ROSTER.hornet]);
  const [player, hornet] = arena.cars;
  if (!player || !hornet) throw new Error('two cars expected');
  placeCar(player, -30, 0, 0);
  placeCar(hornet, 0, 0, 0);
  stepArena(arena, IDLE_INPUT);
  const pickups = { spots: [{ kind: 'repair' as const, x: 30, y: 1.3, z: 0, available: true, respawn: 0 }] };
  const healthy = thinkRival(createBrain(), arena, 1, 1 / 60, pickups);
  assert.ok(healthy.steer < 0, `healthy steer ${healthy.steer}`);
  hornet.racer.health = hornet.spec.health * 0.2;
  const hurt = thinkRival(createBrain(), arena, 1, 1 / 60, pickups);
  assert.ok(hurt.steer > 0, `hurt steer ${hurt.steer}`);
  disposeArena(arena);
});

test('a rival with nobody left to hunt goes for the nearest pickup of any kind', () => {
  const arena = createArena(open(), [ROSTER.brawler, ROSTER.hornet]);
  const [player, hornet] = arena.cars;
  if (!player || !hornet) throw new Error('two cars expected');
  placeCar(player, -30, 0, 0);
  placeCar(hornet, 0, 0, 0);
  stepArena(arena, IDLE_INPUT);
  player.racer.wrecked = true;
  const pickups = { spots: [{ kind: 'nitro' as const, x: 30, y: 1.3, z: 0, available: true, respawn: 0 }] };
  const input = thinkRival(createBrain(), arena, 1, 1 / 60, pickups);
  assert.ok(input.steer > 0, `steer ${input.steer}`);
  disposeArena(arena);
});

test('rivals never go out of their way for a time pickup, which only helps the player', () => {
  assert.ok(!RIVAL_PICKUPS.includes('time'));
  const arena = createArena(open(), [ROSTER.brawler, ROSTER.hornet]);
  const [player, hornet] = arena.cars;
  if (!player || !hornet) throw new Error('two cars expected');
  placeCar(player, -30, 0, 0);
  placeCar(hornet, 0, 0, 0);
  stepArena(arena, IDLE_INPUT);
  player.racer.wrecked = true;
  const pickups = { spots: [{ kind: 'time' as const, x: 30, y: 1.3, z: 0, available: true, respawn: 0 }] };
  const input = thinkRival(createBrain(), arena, 1, 1 / 60, pickups);
  assert.ok(input.steer <= 0, `steer ${input.steer}`);
  disposeArena(arena);
});
