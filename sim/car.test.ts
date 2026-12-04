import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { createArena, disposeArena, initPhysics, stepArena, type Arena } from './arena.ts';
import { BOOST_FULL, CAR, IDLE_INPUT, driveAcceleration, gearFor, gripYawRate, placeCar, steerCurveOf, wheelLockAngle, type CarInput } from './car.ts';
import { TOWN, type Ramp, type Slab, type Town, type Wall } from './town.ts';

before(() => initPhysics());

const FLOOR_IT: CarInput = { ...IDLE_INPUT, throttle: 1 };

function flat(slabs: readonly Slab[] = [], walls: readonly Wall[] = [], ramps: readonly Ramp[] = []): Town {
  return { size: 600, roadCentres: [], blocks: [], slabs, buildings: [], walls, pillars: [], props: [], ramps, spawn: { x: 0, z: 0, yaw: 0 } };
}

function run(arena: Arena, seconds: number, input: CarInput, each: (arena: Arena) => void = () => undefined): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    stepArena(arena, input);
    each(arena);
  }
}

function launch(arena: Arena, x: number, z: number, yaw: number, speed: number): void {
  placeCar(arena.car, x, z, yaw);
  run(arena, 0.5, IDLE_INPUT);
  arena.car.body.setLinvel({ x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed }, true);
}

test('the throttle pulls hard off the line and tops out at the top speed', () => {
  const next = driveAcceleration(FLOOR_IT, 0, false, 1, 1 / 60);
  assert.ok(next > 0.15);
  assert.equal(driveAcceleration(FLOOR_IT, CAR.topSpeed, false, 1, 1 / 60), CAR.topSpeed);
  const arena = createArena(flat());
  run(arena, 12, FLOOR_IT);
  const speed = arena.car.state.forwardSpeed;
  assert.ok(speed > CAR.topSpeed - 2 && speed <= CAR.topSpeed + 0.5, `${speed} m/s`);
  disposeArena(arena);
});

test('nitro raises the top speed and drains the bar', () => {
  const arena = createArena(flat());
  run(arena, 10, FLOOR_IT);
  arena.car.state.boost = BOOST_FULL;
  let fastest = 0;
  run(arena, 3, { ...FLOOR_IT, boost: true }, (a) => {
    fastest = Math.max(fastest, a.car.state.forwardSpeed);
  });
  assert.ok(fastest > CAR.topSpeed + 3, `${fastest} m/s with nitro`);
  assert.ok(arena.car.state.boost < BOOST_FULL - 0.5);
  disposeArena(arena);
});

test('full lock on the throttle grips through the turn instead of sliding', () => {
  const arena = createArena(flat());
  run(arena, 3, FLOOR_IT);
  let drifted = false;
  let widest = 0;
  run(arena, 1.5, { ...FLOOR_IT, steer: 1 }, (a) => {
    drifted ||= a.car.state.drifting;
    widest = Math.max(widest, Math.abs(a.car.state.slip));
  });
  assert.equal(drifted, false);
  assert.ok(widest < 0.2, `slip ${widest}`);
  disposeArena(arena);
});

function turningRadius(speed: number): number {
  const arena = createArena(flat());
  launch(arena, 150, -150, 0, speed);
  run(arena, 2, { ...IDLE_INPUT, throttle: 0.35, steer: 1 }, (a) => {
    const velocity = a.car.body.linvel();
    const now = Math.hypot(velocity.x, velocity.z);
    a.car.body.setLinvel({ x: (velocity.x * speed) / now, y: velocity.y, z: (velocity.z * speed) / now }, true);
  });
  const radius = arena.car.state.speed / Math.abs(arena.car.state.yawRate);
  disposeArena(arena);
  return radius;
}

test('full lock turns a town corner: a tight circle at low speed and about ten metres at 20 m/s', () => {
  assert.ok(turningRadius(6) < 4, `${turningRadius(6)} m at 6 m/s`);
  assert.ok(turningRadius(15) < 6.5, `${turningRadius(15)} m at 15 m/s`);
  assert.ok(turningRadius(20) < 11, `${turningRadius(20)} m at 20 m/s`);
});

test('grip yaw follows the wheel at low speed and the grip limit at high speed', () => {
  const lowSpeed = 2;
  assert.ok(Math.abs(gripYawRate(lowSpeed) - (lowSpeed * Math.tan(CAR.maxSteerAngle)) / CAR.wheelbase) < 0.01);
  const fast = 30;
  assert.ok(gripYawRate(fast) <= CAR.lateralAccelLimit / fast);
  assert.ok(gripYawRate(fast) > (CAR.lateralAccelLimit / fast) * 0.95);
  assert.ok(gripYawRate(10) <= CAR.maxYawRate);
  assert.equal(gripYawRate(0), 0);
});

test('the steering curve keeps full lock and is gentle near centre, and the wheels lock less at speed', () => {
  assert.equal(steerCurveOf(1), 1);
  assert.equal(steerCurveOf(-1), -1);
  assert.ok(steerCurveOf(0.5) < 0.5);
  assert.ok(wheelLockAngle(0) > wheelLockAngle(CAR.topSpeed));
  assert.equal(wheelLockAngle(0), CAR.maxSteerAngle);
});

test('braking hard at full lock never breaks into a drift', () => {
  for (const speed of [15, 22, 30]) {
    const arena = createArena(flat());
    launch(arena, 150, -150, 0, speed);
    let drifted = false;
    run(arena, 1, { ...IDLE_INPUT, brake: 1, steer: 1 }, (a) => {
      drifted ||= a.car.state.drifting;
    });
    assert.equal(drifted, false, `drifted from ${speed} m/s`);
    disposeArena(arena);
  }
});

test('braking into a turn steps the tail out a little without spinning', () => {
  const arena = createArena(flat());
  launch(arena, 0, 0, 0, 24);
  let widest = 0;
  run(arena, 1, { ...IDLE_INPUT, brake: 1, steer: 1 }, (a) => {
    if (a.car.state.speed > 8) widest = Math.max(widest, Math.abs(a.car.state.slip));
  });
  assert.ok(widest < 0.3, `slip ${widest}`);
  disposeArena(arena);
});

test('the handbrake starts a drift that ends once it is released and the wheel is straight', () => {
  const arena = createArena(flat());
  run(arena, 3, FLOOR_IT);
  let drifted = false;
  run(arena, 1, { ...FLOOR_IT, steer: 1, handbrake: true }, (a) => {
    drifted ||= a.car.state.drifting;
  });
  assert.ok(drifted);
  run(arena, 2, FLOOR_IT);
  assert.equal(arena.car.state.drifting, false);
  disposeArena(arena);
});

test('the handbrake drops rear grip and fills nitro faster than driving straight', () => {
  const arena = createArena(flat());
  run(arena, 3, FLOOR_IT);
  arena.car.state.boost = 0;
  run(arena, 1, FLOOR_IT);
  const straightGain = arena.car.state.boost;
  arena.car.state.boost = 0;
  let lowestGrip: number = CAR.gripFull;
  run(arena, 1, { ...FLOOR_IT, steer: 1, handbrake: true }, (a) => {
    lowestGrip = Math.min(lowestGrip, a.car.state.grip);
  });
  assert.ok(lowestGrip < CAR.gripFull / 3, `grip ${lowestGrip}`);
  assert.ok(arena.car.state.boost > straightGain * 2, `${arena.car.state.boost} vs ${straightGain}`);
  disposeArena(arena);
});

test('gears climb with speed and drop back with a margin', () => {
  assert.equal(gearFor(0, 0), 0);
  assert.equal(gearFor(CAR.topSpeed, 0), CAR.gearTopSpeeds.length - 1);
  const third = gearFor(18, 0);
  assert.equal(gearFor(14, third), third);
});

test('a curb is a bump: the car keeps its speed and no impact registers', () => {
  const sidewalk: Slab = { kind: 'sidewalk', x: 30, z: 0, w: 20, d: 40 };
  const arena = createArena(flat([sidewalk]));
  launch(arena, 0, 0, Math.PI / 2, 10);
  let impact = 0;
  run(arena, 2, { ...IDLE_INPUT, throttle: 0.4 }, (a) => {
    impact = Math.max(impact, a.car.state.impact);
  });
  assert.ok(arena.car.state.x > 25, `stopped at ${arena.car.state.x}`);
  assert.ok(arena.car.state.y > TOWN.curb, 'up on the sidewalk');
  assert.ok(arena.car.state.speed > 7, `${arena.car.state.speed} m/s`);
  assert.equal(impact, 0);
  disposeArena(arena);
});

test('a wall stops the car and registers a hard impact', () => {
  const arena = createArena(flat([], [{ x: 20, z: 0, w: 2, d: 30, h: 4 }]));
  launch(arena, 0, 0, Math.PI / 2, 16);
  let impact = 0;
  run(arena, 2, FLOOR_IT, (a) => {
    impact = Math.max(impact, a.car.state.impact);
  });
  assert.ok(impact > 60, `impact ${impact}`);
  assert.ok(arena.car.state.x < 19);
  disposeArena(arena);
});

test('ramps and landings do not count as impacts', () => {
  const arena = createArena(flat([], [], [{ x: 0, z: 40, yaw: 0, length: 10, width: 6, height: 2.4 }]));
  let impact = 0;
  run(arena, 6, FLOOR_IT, (a) => {
    impact = Math.max(impact, a.car.state.impact);
  });
  assert.ok(arena.car.state.z > 60);
  assert.ok(impact < 6, `impact ${impact}`);
  disposeArena(arena);
});
