import type { CarInput, CarState } from '../../sim/car.ts';
import type { PropKind } from '../../sim/props.ts';
import { ROUND, type RoundPhase } from '../../sim/round.ts';
import { clamp, smoothstep } from '../../sim/math.ts';
import type { SoundName } from './sound-specs.ts';

export const MIX = {
  master: 0.6,
  engineBus: 0.5,
  effectsBus: 0.5,
  hudBus: 0.4,
  loudnessTarget: 0.1,
  loudnessMinGain: 0.1,
  loudnessMaxGain: 3,
  compressorThreshold: -26,
  compressorKnee: 12,
  compressorRatio: 5,
  compressorAttack: 0.003,
  compressorRelease: 0.25,
  limiterThreshold: -8,
  limiterKnee: 0,
  limiterRatio: 20,
  limiterAttack: 0.001,
  limiterRelease: 0.1,
  engineTopSpeed: 36,
  engineIdleRate: 0.78,
  engineRateSpan: 0.72,
  engineThrottleRate: 0.12,
  engineAirRate: 0.18,
  engineBlendStart: 0.25,
  engineBlendEnd: 0.8,
  engineThrottleBlend: 0.25,
  engineHighRateScale: 0.75,
  engineIdleGain: 0.45,
  engineThrottleGain: 0.35,
  engineSpeedGain: 0.3,
  skidSlipLow: 2.5,
  skidSlipHigh: 9,
  skidHandbrakeSpeed: 6,
  skidHandbrakeGain: 0.85,
  skidMax: 0.75,
  smashSpeedLow: 4,
  smashSpeedHigh: 26,
  smashGainLow: 0.35,
  smashRateSpread: 0.08,
  impactLow: 6,
  impactHigh: 60,
  impactGainLow: 0.3,
  impactCooldown: 0.3,
  landMinSeconds: 0.25,
  landFullSeconds: 1.4,
  landGainLow: 0.3,
  comboRateStep: 0.06,
  comboRateBase: 0.94,
  maxVoices: 12,
  sampleRate: 44100,
  engineGlide: 0.08,
} as const;

export const SMASH_SOUNDS: Readonly<Record<PropKind, SoundName>> = {
  cone: 'smash-cone',
  crate: 'smash-crate',
  barrel: 'smash-barrel',
  bin: 'smash-bin',
  hydrant: 'smash-hydrant',
  mailbox: 'smash-mailbox',
  bench: 'smash-bench',
  lamp: 'smash-lamp',
  parked: 'smash-parked',
};

export interface EngineMix {
  readonly rate: number;
  readonly highRate: number;
  readonly lowGain: number;
  readonly highGain: number;
}

export function engineMix(car: Pick<CarState, 'speed' | 'airborne'>, input: Pick<CarInput, 'throttle'>): EngineMix {
  const load = clamp(car.speed / MIX.engineTopSpeed, 0, 1);
  const throttle = clamp(input.throttle, 0, 1);
  const free = car.airborne > 0 ? MIX.engineAirRate * throttle : 0;
  const rate = MIX.engineIdleRate + load * MIX.engineRateSpan + throttle * MIX.engineThrottleRate + free;
  const blend = smoothstep(MIX.engineBlendStart, MIX.engineBlendEnd, load + throttle * MIX.engineThrottleBlend);
  const level = MIX.engineIdleGain + throttle * MIX.engineThrottleGain + load * MIX.engineSpeedGain;
  return { rate, highRate: rate * MIX.engineHighRateScale, lowGain: level * (1 - blend), highGain: level * blend };
}

export function skidGain(car: Pick<CarState, 'speed' | 'forwardSpeed' | 'grounded'>, input: Pick<CarInput, 'handbrake'>): number {
  if (car.grounded === 0) return 0;
  const lateral = Math.sqrt(Math.max(0, car.speed * car.speed - car.forwardSpeed * car.forwardSpeed));
  const slip = smoothstep(MIX.skidSlipLow, MIX.skidSlipHigh, lateral);
  const handbrake = input.handbrake ? smoothstep(0, MIX.skidHandbrakeSpeed, car.speed) * MIX.skidHandbrakeGain : 0;
  return Math.max(slip, handbrake) * MIX.skidMax;
}

export interface Voice {
  readonly gain: number;
  readonly rate: number;
}

export function smashVoice(speed: number, wobble: number): Voice {
  const hit = smoothstep(MIX.smashSpeedLow, MIX.smashSpeedHigh, speed);
  return { gain: MIX.smashGainLow + (1 - MIX.smashGainLow) * hit, rate: 1 + (wobble * 2 - 1) * MIX.smashRateSpread };
}

export function impactVoice(impact: number, wobble: number): Voice | null {
  if (impact < MIX.impactLow) return null;
  const hit = smoothstep(MIX.impactLow, MIX.impactHigh, impact);
  return { gain: MIX.impactGainLow + (1 - MIX.impactGainLow) * hit, rate: 1 + (wobble * 2 - 1) * MIX.smashRateSpread };
}

export function landVoice(airSeconds: number): Voice | null {
  if (airSeconds < MIX.landMinSeconds) return null;
  const hit = smoothstep(MIX.landMinSeconds, MIX.landFullSeconds, airSeconds);
  return { gain: MIX.landGainLow + (1 - MIX.landGainLow) * hit, rate: 1 };
}

export function comboRate(multiplier: number): number {
  return MIX.comboRateBase + (multiplier - 1) * MIX.comboRateStep;
}

export function pickVariant(count: number, last: number, roll: number): number {
  if (count <= 1) return 0;
  const step = 1 + Math.floor(roll * (count - 1));
  return last < 0 ? Math.floor(roll * count) : (last + step) % count;
}

export function stealVoice(endTimes: readonly number[], now: number, max: number = MIX.maxVoices): number {
  const free = endTimes.findIndex((end) => end <= now);
  if (free >= 0) return free;
  if (endTimes.length < max) return endTimes.length;
  let oldest = 0;
  endTimes.forEach((end, i) => {
    if (end < (endTimes[oldest] ?? Infinity)) oldest = i;
  });
  return oldest;
}

export interface RoundSnapshot {
  readonly phase: RoundPhase;
  readonly countdown: number;
  readonly timeLeft: number;
}

export type RoundCue = 'beep' | 'go' | 'tick' | 'time-up';

export function roundCues(before: RoundSnapshot, after: RoundSnapshot): RoundCue[] {
  const cues: RoundCue[] = [];
  if (after.phase === 'countdown') {
    const started = before.phase !== 'countdown' || before.countdown >= ROUND.countdownSeconds;
    if (started || Math.ceil(after.countdown) < Math.ceil(before.countdown)) cues.push('beep');
  }
  if (before.phase === 'countdown' && after.phase === 'running') cues.push('go');
  if (before.phase === 'running' && after.phase === 'running' && after.timeLeft <= ROUND.lowTimeSeconds && Math.ceil(after.timeLeft) < Math.ceil(before.timeLeft)) cues.push('tick');
  if (before.phase === 'running' && after.phase === 'over') cues.push('time-up');
  return cues;
}

export function sampleRms(channels: readonly Float32Array[]): number {
  let sum = 0;
  let count = 0;
  for (const channel of channels) {
    for (const value of channel) sum += value * value;
    count += channel.length;
  }
  return count === 0 ? 0 : Math.sqrt(sum / count);
}

export function normaliseGain(rms: number): number {
  if (!(rms > 0)) return 1;
  return clamp(MIX.loudnessTarget / rms, MIX.loudnessMinGain, MIX.loudnessMaxGain);
}

export interface Dynamics {
  readonly threshold: number;
  readonly knee: number;
  readonly ratio: number;
  readonly attack: number;
  readonly release: number;
}

export const COMPRESSOR: Dynamics = { threshold: MIX.compressorThreshold, knee: MIX.compressorKnee, ratio: MIX.compressorRatio, attack: MIX.compressorAttack, release: MIX.compressorRelease };

export const LIMITER: Dynamics = { threshold: MIX.limiterThreshold, knee: MIX.limiterKnee, ratio: MIX.limiterRatio, attack: MIX.limiterAttack, release: MIX.limiterRelease };

export const MUTE_KEY = 'wreckline.muted';

export function parseMuted(stored: string | null): boolean {
  return stored === '1';
}
