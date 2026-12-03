import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createArena, disposeArena, initPhysics, stepArena } from './arena.ts';
import { IDLE_INPUT, placeCar } from './car.ts';
import { ROSTER } from './roster.ts';
import { boomHit, boomPoint, carInBoom, RESTING_LIFT, stepLift, type Lift, type LiftTuning, boomTarget, placeBoom, stepBoom, type Boom, type BoomTuning } from './camera-boom.ts';
import type { PropPlacement, Town } from './town.ts';

before(() => initPhysics());

const TUNING: BoomTuning = { margin: 0.45, minReach: 1.2, pullInRate: 26, easeOutRate: 2.6, trackWindow: 0.6 };
const FRAME = 1 / 60;
const BLOCKER_MASS = 150;

function run(reach: number, length: number, hit: number | null, seconds: number): number[] {
  const path: number[] = [];
  let boom: Boom = { reach, inFront: true };
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    boom = stepBoom(boom, length, hit, TUNING, FRAME);
    path.push(boom.reach);
  }
  return path;
}

const last = (path: readonly number[]): number => path[path.length - 1] ?? Number.NaN;

test('a clear boom keeps the full length', () => {
  assert.equal(boomTarget(9, null, TUNING), 9);
  assert.equal(last(run(9, 9, null, 1)), 9);
});

test('a hit pulls the camera in to the hit minus the margin, quickly but not in one frame', () => {
  const path = run(9, 9, 4, 0.4);
  const first = path[0] ?? Number.NaN;
  assert.ok(first < 9 && first > 4, `first frame at ${first}`);
  assert.ok(Math.abs(last(path) - (4 - TUNING.margin)) < 0.02, `settled at ${last(path)}`);
  for (let i = 1; i < path.length; i++) assert.ok((path[i] ?? 0) <= (path[i - 1] ?? 0));
});

test('the camera eases back out more slowly than it pulls in, without overshooting', () => {
  const path = run(3, 9, null, 2.5);
  const first = path[0] ?? Number.NaN;
  assert.ok(first - 3 < 0.3, `first frame moved ${first - 3}`);
  assert.ok(last(path) > 8.9, `after 2.5 s at ${last(path)}`);
  assert.ok(path.every((reach) => reach <= 9));
  const pulled = run(9, 9, 3 + TUNING.margin, 0.1);
  assert.ok(9 - last(pulled) > last(run(3, 9, null, 0.1)) - 3);
});

test('a wall sweeping in keeps the camera a margin in front of it, however fast it closes', () => {
  for (const speed of [4, 10, 25, 40]) {
    let boom = placeBoom(9, null, TUNING);
    for (let i = 0; i < 60; i++) {
      const hit = Math.max(9 - i * FRAME * speed, TUNING.minReach + TUNING.margin);
      boom = stepBoom(boom, 9, hit, TUNING, FRAME);
      assert.ok(boom.reach <= hit - TUNING.margin + 1e-9, `${speed} m/s, frame ${i}: camera at ${boom.reach}, wall at ${hit}`);
    }
  }
});

test('an occluder that appears mid-boom is eased in to, then tracked as it closes', () => {
  let boom = placeBoom(9, null, TUNING);
  boom = stepBoom(boom, 9, 5, TUNING, FRAME);
  assert.ok(boom.reach > 5 && boom.reach < 9, `first frame at ${boom.reach}`);
  assert.equal(boom.inFront, false);
  for (let i = 0; i < 30; i++) boom = stepBoom(boom, 9, 5, TUNING, FRAME);
  assert.equal(boom.inFront, true);
  for (let i = 1; i <= 30; i++) {
    const hit = Math.max(5 - i * FRAME * 30, TUNING.minReach + TUNING.margin);
    const before = boom.reach;
    boom = stepBoom(boom, 9, hit, TUNING, FRAME);
    assert.ok(boom.reach <= hit - TUNING.margin + 1e-9, `frame ${i}: camera at ${boom.reach}, occluder at ${hit}`);
    assert.ok(before - boom.reach <= 30 * FRAME + 1e-9, `frame ${i} jumped ${before - boom.reach}`);
  }
});

test('a hit below the minimum reach eases in to the minimum without snapping', () => {
  const boom = stepBoom(placeBoom(9, null, TUNING), 9, 0.2, TUNING, FRAME);
  assert.ok(boom.reach > TUNING.minReach && boom.reach < 9, `first frame at ${boom.reach}`);
});

test('a hit right at the pivot stops at the minimum reach', () => {
  assert.equal(boomTarget(9, 0.2, TUNING), TUNING.minReach);
  assert.equal(boomTarget(0.8, 0.2, TUNING), 0.8);
});

test('the boom point lies on the line from the pivot', () => {
  assert.deepEqual(boomPoint({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -8 }, 3), { x: 0, y: 1, z: -3 });
  const far = { x: 2, y: 3, z: 4 };
  assert.equal(boomPoint({ x: 0, y: 0, z: 0 }, far, 20), far);
});

function lot(props: readonly PropPlacement[]): Town {
  return {
    size: 400,
    roadCentres: [],
    blocks: [],
    slabs: [],
    buildings: [{ x: 0, z: -12, w: 10, d: 4, h: 12, tint: 0 }],
    walls: [],
    pillars: [],
    props,
    ramps: [],
    spawn: { x: 0, z: 0, yaw: 0 },
  };
}

const PIVOT = { x: 0, y: 1.2, z: 0 };

test('the boom ray stops at a building face and ignores the car itself', () => {
  const arena = createArena(lot([]));
  const hit = boomHit(arena, PIVOT, { x: 0, y: 1.2, z: -16 }, BLOCKER_MASS);
  assert.ok(hit !== null && Math.abs(hit - 10) < 0.01, `hit at ${hit}`);
  assert.equal(boomHit(arena, PIVOT, { x: 0, y: 1.2, z: 8 }, BLOCKER_MASS), null);
  assert.equal(boomHit(arena, { x: 0, y: 0.2, z: 0 }, { x: 0, y: 0.2, z: 5 }, BLOCKER_MASS), null);
  disposeArena(arena);
});

test('parked cars and lamp posts block the boom, cones do not', () => {
  const cone = createArena(lot([{ kind: 'cone', x: 0, z: 4, yaw: 0 }]));
  assert.equal(boomHit(cone, { x: 0, y: 0.4, z: 0 }, { x: 0, y: 0.4, z: 8 }, BLOCKER_MASS), null);
  disposeArena(cone);
  const parked = createArena(lot([{ kind: 'parked', x: 0, z: 5, yaw: 0 }]));
  const car = boomHit(parked, PIVOT, { x: 0, y: 0.8, z: 9 }, BLOCKER_MASS);
  assert.ok(car !== null && car > 2 && car < 4, `parked car hit at ${car}`);
  disposeArena(parked);
  const lamp = createArena(lot([{ kind: 'lamp', x: 0, z: 5, yaw: 0 }]));
  const post = boomHit(lamp, PIVOT, { x: 0, y: 3, z: 9 }, BLOCKER_MASS);
  assert.ok(post !== null && post > 4.5 && post < 5, `lamp hit at ${post}`);
  disposeArena(lamp);
});

const LIFT: LiftTuning = { overCarLift: 3, liftRate: 6, dropRate: 2.5, liftHold: 0.6 };

test('a rival right behind the player does not block the boom but is seen hiding the player', () => {
  const arena = createArena(lot([]), [ROSTER.brawler, ROSTER.brick]);
  const [player, brick] = arena.cars;
  assert.ok(player && brick);
  placeCar(player, 0, 6, 0);
  placeCar(brick, 0, 1.2, 0);
  stepArena(arena, IDLE_INPUT);
  const y = player.state.y;
  const sight = { x: 0, y: y + 0.3, z: 6 };
  const camera = { x: 0, y: y + 2.9, z: -1.4 };
  assert.equal(boomHit(arena, { x: 0, y: y + 1.2, z: 6 }, camera, BLOCKER_MASS), null);
  assert.equal(carInBoom(arena, sight, camera), true);
  assert.equal(carInBoom(arena, sight, { x: 0, y: y + 5.9, z: -1.4 }), false, 'the lifted line looks over the van');
  assert.equal(carInBoom(arena, sight, { x: 7, y: y + 2.9, z: 0 }), false, 'a line off to the side is clear');
  placeCar(brick, 0, -4, 0);
  stepArena(arena, IDLE_INPUT);
  assert.equal(carInBoom(arena, sight, camera), false, 'a rival well behind the camera hides nothing');
  disposeArena(arena);
});

test('the camera eases up over a car, holds, then eases back down with no jump', () => {
  let lift: Lift = RESTING_LIFT;
  const heights: number[] = [];
  for (let i = 0; i < 90; i++) {
    lift = stepLift(lift, true, LIFT, FRAME);
    heights.push(lift.height);
  }
  assert.ok((heights[0] ?? 0) < LIFT.overCarLift * 0.2, 'first frame moves a little');
  assert.ok(Math.abs(lift.height - LIFT.overCarLift) < 0.05);
  const top = lift.height;
  for (let i = 0; i < Math.round(LIFT.liftHold / FRAME) - 1; i++) lift = stepLift(lift, false, LIFT, FRAME);
  assert.ok(lift.height >= top - 1e-9, 'held while the line has just cleared');
  const falling: number[] = [];
  for (let i = 0; i < 240; i++) {
    lift = stepLift(lift, false, LIFT, FRAME);
    falling.push(lift.height);
  }
  const steps = falling.map((h, i) => (i === 0 ? top - h : (falling[i - 1] ?? h) - h));
  assert.ok(Math.max(...steps) < LIFT.overCarLift * 0.1, 'no single-frame drop');
  assert.ok(lift.height < 0.05);
});
