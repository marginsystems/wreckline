import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PROP_KINDS } from '../../sim/props.ts';
import { COMPRESSOR, LIMITER, MIX, SMASH_SOUNDS, normaliseGain, sampleRms, comboRate, engineMix, impactVoice, landVoice, parseMuted, pickVariant, roundCues, skidGain, smashVoice, stealVoice } from './mix.ts';
import { SOUND_SPECS, soundFiles } from './sound-specs.ts';

test('engine idles low and climbs in pitch and into the high loop with speed', () => {
  const idle = engineMix({ speed: 0, airborne: 0 }, { throttle: 0 });
  const flat = engineMix({ speed: MIX.engineTopSpeed, airborne: 0 }, { throttle: 1 });
  assert.equal(idle.rate, MIX.engineIdleRate);
  assert.ok(idle.highGain < 0.01 && idle.lowGain > 0.4);
  assert.ok(flat.rate > idle.rate + 0.6);
  assert.ok(flat.highGain > 0.9 && flat.lowGain < 0.01);
});

test('engine revs free in the air under throttle', () => {
  const ground = engineMix({ speed: 20, airborne: 0 }, { throttle: 1 });
  const air = engineMix({ speed: 20, airborne: 0.4 }, { throttle: 1 });
  assert.ok(air.rate > ground.rate);
});

test('tyres are silent rolling straight and squeal when sliding sideways', () => {
  assert.equal(skidGain({ speed: 30, forwardSpeed: 30, grounded: 4 }, { handbrake: false }), 0);
  assert.equal(skidGain({ speed: 15, forwardSpeed: 5, grounded: 0 }, { handbrake: true }), 0);
  assert.equal(skidGain({ speed: 15, forwardSpeed: 5, grounded: 4 }, { handbrake: false }), MIX.skidMax);
  assert.ok(skidGain({ speed: 10, forwardSpeed: 10, grounded: 4 }, { handbrake: true }) > 0.5);
});

test('smashes and impacts get louder with speed and stay within the pitch spread', () => {
  const slow = smashVoice(2, 0);
  const fast = smashVoice(30, 1);
  assert.equal(slow.gain, MIX.smashGainLow);
  assert.equal(fast.gain, 1);
  assert.ok(Math.abs(slow.rate - 1) <= MIX.smashRateSpread + 1e-9 && Math.abs(fast.rate - 1) <= MIX.smashRateSpread + 1e-9);
  assert.equal(impactVoice(MIX.impactLow - 1, 0.5), null);
  assert.ok((impactVoice(MIX.impactHigh, 0.5)?.gain ?? 0) > 0.99);
});

test('only real jumps land with a thud', () => {
  assert.equal(landVoice(0.1), null);
  assert.ok((landVoice(2)?.gain ?? 0) > 0.99);
});

test('combo pitch rises with the multiplier', () => {
  assert.ok(comboRate(4) > comboRate(2));
});

test('a variant never repeats twice in a row', () => {
  for (const roll of [0, 0.3, 0.99]) {
    assert.notEqual(pickVariant(2, 0, roll), 0);
    assert.notEqual(pickVariant(3, 2, roll), 2);
  }
  assert.equal(pickVariant(1, 0, 0.5), 0);
});

test('voices reuse finished slots, grow to the limit, then steal the oldest', () => {
  assert.equal(stealVoice([5, 1, 9], 2), 1);
  assert.equal(stealVoice([5, 6], 2, 3), 2);
  assert.equal(stealVoice([5, 3, 9], 2, 3), 1);
});

test('the countdown beeps each second, then goes, ticks when low, and buzzes at the end', () => {
  assert.deepEqual(roundCues({ phase: 'ready', countdown: 3, timeLeft: 60 }, { phase: 'countdown', countdown: 2.98, timeLeft: 60 }), ['beep']);
  assert.deepEqual(roundCues({ phase: 'countdown', countdown: 3, timeLeft: 60 }, { phase: 'countdown', countdown: 2.98, timeLeft: 60 }), ['beep']);
  assert.deepEqual(roundCues({ phase: 'countdown', countdown: 2.01, timeLeft: 60 }, { phase: 'countdown', countdown: 1.99, timeLeft: 60 }), ['beep']);
  assert.deepEqual(roundCues({ phase: 'countdown', countdown: 1.5, timeLeft: 60 }, { phase: 'countdown', countdown: 1.48, timeLeft: 60 }), []);
  assert.deepEqual(roundCues({ phase: 'countdown', countdown: 0.01, timeLeft: 60 }, { phase: 'running', countdown: 0, timeLeft: 60 }), ['go']);
  assert.deepEqual(roundCues({ phase: 'running', countdown: 0, timeLeft: 30.01 }, { phase: 'running', countdown: 0, timeLeft: 29.99 }), []);
  assert.deepEqual(roundCues({ phase: 'running', countdown: 0, timeLeft: 5.01 }, { phase: 'running', countdown: 0, timeLeft: 4.99 }), ['tick']);
  assert.deepEqual(roundCues({ phase: 'running', countdown: 0, timeLeft: 0.01 }, { phase: 'over', countdown: 0, timeLeft: 0 }), ['time-up']);
});

test('every prop kind has a smash sound that is generated', () => {
  const names = new Set<string>(SOUND_SPECS.map((spec) => spec.name));
  for (const kind of PROP_KINDS) assert.ok(names.has(SMASH_SOUNDS[kind]), kind);
});

test('every sound has files on disk', async () => {
  const { existsSync } = await import('node:fs');
  for (const spec of SOUND_SPECS) for (const file of soundFiles(spec)) assert.ok(existsSync(new URL(`../../public/sounds/${file}`, import.meta.url)), file);
});

test('mute is remembered only when explicitly on', () => {
  assert.equal(parseMuted('1'), true);
  assert.equal(parseMuted(null), false);
  assert.equal(parseMuted('yes'), false);
});

test('sample loudness is measured as root mean square over every channel', () => {
  assert.equal(sampleRms([]), 0);
  assert.equal(sampleRms([new Float32Array([0.5, -0.5, 0.5, -0.5])]), 0.5);
  assert.ok(Math.abs(sampleRms([new Float32Array([1, 1]), new Float32Array([0, 0])]) - Math.SQRT1_2) < 1e-6);
});

test('loud samples are turned down and quiet ones up to one target, within limits', () => {
  assert.ok(Math.abs(normaliseGain(MIX.loudnessTarget * 2) - 0.5) < 1e-9);
  assert.ok(Math.abs(normaliseGain(MIX.loudnessTarget / 2) - 2) < 1e-9);
  assert.equal(normaliseGain(10), MIX.loudnessMinGain);
  assert.equal(normaliseGain(1e-6), MIX.loudnessMaxGain);
  assert.equal(normaliseGain(0), 1);
});

test('effects sit below the engine and the limiter clamps harder than the compressor', () => {
  assert.ok(MIX.effectsBus <= MIX.engineBus);
  assert.ok(MIX.master < 0.8);
  assert.ok(LIMITER.threshold > COMPRESSOR.threshold);
  assert.ok(LIMITER.ratio > COMPRESSOR.ratio);
  assert.ok(LIMITER.attack < COMPRESSOR.attack);
});
