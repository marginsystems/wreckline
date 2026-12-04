import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CROWD } from '../../sim/pedestrians.ts';
import { createMotion, framePair, GAIT, moveLayout, MOVE_NAMES, MOVES, sampleTimes, stepMotion, writeInfluences, type Durations, type Mover } from './crowd-motion.ts';

const durations: Durations = { walk: 1.33, jog: 0.93, idle: 2.5, talk: 2.93, flinch: 0.33, air: 2.5 };

interface Body {
  id: number;
  mode: Mover['mode'];
  pace: number;
  phase: number;
}

const walker = (id = 1): Body => ({ id, mode: 'walk', pace: 0, phase: 0 });

function run(body: Body, seconds: number, pace: number, dt = 1 / 60): ReturnType<typeof createMotion> {
  const motion = createMotion(body, durations);
  for (let t = 0; t < seconds; t += dt) {
    body.pace = pace;
    body.phase += (pace * dt * Math.PI) / CROWD.stepLength;
    stepMotion(motion, body, dt, durations);
  }
  return motion;
}

test('the morph layout lines every move up one after another', () => {
  const layout = moveLayout();
  assert.equal(layout.total, MOVE_NAMES.reduce((sum, name) => sum + MOVES[name].frames, 0));
  assert.equal(layout.offsets.walk, 0);
  assert.equal(layout.offsets.jog, MOVES.walk.frames);
});

test('loops sample evenly short of the end, one-shots include the last pose', () => {
  assert.deepEqual(sampleTimes({ frames: 4, loop: true, offset: 0 }, 2), [0, 0.5, 1, 1.5]);
  assert.deepEqual(sampleTimes({ frames: 3, loop: false, offset: 0 }, 2), [0, 1, 2]);
});

test('frame pairs blend neighbours and wrap loops', () => {
  const loop = { frames: 4, loop: true, offset: 0 };
  assert.deepEqual(framePair(0.375, loop), { a: 1, b: 2, f: 0.5 });
  const wrap = framePair(0.9, loop);
  assert.equal(wrap.a, 3);
  assert.equal(wrap.b, 0);
  const once = { frames: 3, loop: false, offset: 0 };
  assert.deepEqual(framePair(2, once), { a: 1, b: 2, f: 1 });
  assert.deepEqual(framePair(-1, once), { a: 0, b: 1, f: 0 });
});

test('a standing person idles or talks, a walker walks, a fleeing person jogs', () => {
  const standing = run(walker(), 2, 0);
  assert.ok(standing.weights.idle + standing.weights.talk > 0.99);
  const walking = run(walker(), 2, 1.3);
  assert.ok(walking.weights.walk > 0.95, `${walking.weights.walk}`);
  const fleeing = run(walker(), 2, CROWD.fleeSpeed);
  assert.ok(fleeing.weights.jog > 0.95, `${fleeing.weights.jog}`);
});

test('some people talk while they stand and some just wait', () => {
  const talkers = Array.from({ length: 200 }, (_, id) => createMotion(walker(id), durations).talks).filter(Boolean).length;
  assert.ok(talkers > 50 && talkers < 150, `${talkers} talkers`);
});

test('the walk cycle advances one loop every two steps of ground covered', () => {
  const body = walker();
  const motion = createMotion(body, durations);
  const start = motion.cycle;
  const dt = 1 / 60;
  let covered = 0;
  while (covered < GAIT.walkCycle / 2) {
    body.pace = 1.2;
    body.phase += (1.2 * dt * Math.PI) / CROWD.stepLength;
    covered += 1.2 * dt;
    stepMotion(motion, body, dt, durations);
  }
  const advanced = (motion.cycle - start + 1) % 1;
  assert.ok(Math.abs(advanced - 0.5) < 0.02, `${advanced}`);
});

test('the walk cycle does not race when the body stands still', () => {
  const body = walker();
  const motion = createMotion(body, durations);
  const start = motion.cycle;
  for (let i = 0; i < 120; i++) stepMotion(motion, body, 1 / 60, durations);
  assert.equal(motion.cycle, start);
});

test('a knocked person flinches, then flails in the air', () => {
  const body = walker();
  const motion = run(body, 1, 1.3);
  body.mode = 'flying';
  body.pace = 0;
  stepMotion(motion, body, 1 / 60, durations);
  for (let t = 0; t < 0.15; t += 1 / 60) stepMotion(motion, body, 1 / 60, durations);
  assert.ok(motion.weights.flinch > 0.9, `flinch ${motion.weights.flinch}`);
  for (let t = 0; t < 0.6; t += 1 / 60) stepMotion(motion, body, 1 / 60, durations);
  assert.ok(motion.weights.air > 0.9, `air ${motion.weights.air}`);
});

test('a person who comes back snaps straight into their stance', () => {
  const body = walker();
  const motion = run(body, 1, 1.3);
  body.mode = 'flying';
  for (let t = 0; t < 1; t += 1 / 60) stepMotion(motion, body, 1 / 60, durations);
  body.mode = 'gone';
  stepMotion(motion, body, 1 / 60, durations);
  body.mode = 'walk';
  body.pace = 0;
  stepMotion(motion, body, 1 / 60, durations);
  assert.ok(motion.weights.idle + motion.weights.talk > 0.999);
});

test('influences always add up to one and touch at most two frames per move', () => {
  const layout = moveLayout();
  const out = new Float32Array(layout.total + 3);
  for (const pace of [0, 0.4, 1.2, 2.5, CROWD.fleeSpeed]) {
    const motion = run(walker(3), 0.7, pace);
    writeInfluences(motion, durations, layout, out, 2);
    const used = Array.from(out.subarray(2, 2 + layout.total));
    const sum = used.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-3, `pace ${pace}: ${sum}`);
    for (const name of MOVE_NAMES) {
      const frames = used.slice(layout.offsets[name], layout.offsets[name] + MOVES[name].frames);
      assert.ok(frames.filter((w) => w > 0).length <= 2);
    }
    assert.equal(out[0], 0);
    assert.equal(out[layout.total + 2], 0);
  }
});
