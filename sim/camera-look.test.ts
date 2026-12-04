import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LOOK, RESTING_LOOK, stepLook, type Look } from './camera-look.ts';

const FRAME = 1 / 60;

function hold(look: Look, pixels: number, seconds: number, each: (look: Look) => void = () => undefined): Look {
  let next = look;
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    next = stepLook(next, i === 0 ? pixels : 0, FRAME);
    each(next);
  }
  return next;
}

test('moving the mouse right swings the view right, and left swings it left', () => {
  const right = hold(RESTING_LOOK, 100, 0.5);
  const left = hold(RESTING_LOOK, -100, 0.5);
  assert.ok(right.offset < -0.4, `${right.offset}`);
  assert.ok(left.offset > 0.4, `${left.offset}`);
  assert.ok(Math.abs(right.offset + left.offset) < 1e-9);
});

test('the view swing stops at the limit however far the mouse goes', () => {
  const far = hold(RESTING_LOOK, 100000, 0.6);
  assert.ok(Math.abs(far.offset + LOOK.maxOffset) < 0.02, `${far.offset}`);
});

test('the view stays put while the mouse rests briefly, then springs back behind the car', () => {
  const swung = hold(RESTING_LOOK, 200, 0.5);
  const held = hold(swung, 0, LOOK.holdSeconds - 0.6);
  assert.ok(Math.abs(held.offset - swung.offset) < 0.01);
  let overshoot = 0;
  const back = hold(held, 0, 2.5, (look) => {
    overshoot = Math.max(overshoot, look.offset);
  });
  assert.ok(Math.abs(back.offset) < 0.01, `${back.offset}`);
  assert.ok(overshoot < 0.15, `overshoot ${overshoot}`);
});

test('the swing moves smoothly instead of jumping in one frame', () => {
  const first = stepLook(RESTING_LOOK, 200, FRAME);
  assert.ok(Math.abs(first.offset) < Math.abs(first.aim) / 2, `${first.offset} of ${first.aim}`);
});

test('a long frame stays stable', () => {
  const look = stepLook(stepLook(RESTING_LOOK, 300, 0.25), 0, 0.25);
  assert.ok(Number.isFinite(look.offset) && Math.abs(look.offset) <= LOOK.maxOffset * 1.2, `${look.offset}`);
});
