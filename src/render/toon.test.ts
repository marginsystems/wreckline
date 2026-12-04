import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOON, toonRamp } from './toon.ts';

const bands = TOON.bands;

test('the light ramp holds flat bands with short soft steps between them', () => {
  const ramp = toonRamp(bands, 64, 0.025);
  assert.equal(ramp.length, 64);
  assert.ok(Math.abs((ramp[10] ?? 0) - 0.34) < 1e-9);
  assert.ok(Math.abs((ramp[38] ?? 0) - 0.7) < 1e-9);
  assert.ok(Math.abs((ramp[60] ?? 0) - 1) < 1e-9);
  const steps = ramp.slice(1).filter((shade, i) => Math.abs(shade - (ramp[i] ?? shade)) > 1e-9).length;
  assert.ok(steps >= 2 && steps <= 8, `${steps} soft texels`);
});

test('the light ramp only ever gets brighter towards the light', () => {
  const ramp = toonRamp(bands, 64, 0.025);
  ramp.forEach((shade, i) => assert.ok(i === 0 || shade >= (ramp[i - 1] ?? 0) - 1e-9));
});

test('with no softness the ramp steps hard at each band', () => {
  const ramp = toonRamp(bands, 8, 0);
  assert.deepEqual(ramp, [0.34, 0.34, 0.34, 0.34, 0.7, 0.7, 1, 1]);
});
