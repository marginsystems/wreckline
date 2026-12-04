import { clamp, damp, mod, smoothstep } from '../../sim/math.ts';
import { CROWD, type WalkerMode } from '../../sim/pedestrians.ts';
import { hashUnit } from './crowd-paint.ts';

export const MOVE_NAMES = ['walk', 'jog', 'idle', 'talk', 'flinch', 'air'] as const;

export type MoveName = (typeof MOVE_NAMES)[number];

export interface MoveSpec {
  readonly frames: number;
  readonly loop: boolean;
  readonly offset: number;
}

export const MOVES: Readonly<Record<MoveName, MoveSpec>> = {
  walk: { frames: 16, loop: true, offset: 0 },
  jog: { frames: 12, loop: true, offset: 0.08 },
  idle: { frames: 10, loop: true, offset: 0 },
  talk: { frames: 12, loop: true, offset: 0 },
  flinch: { frames: 6, loop: false, offset: 0 },
  air: { frames: 8, loop: true, offset: 0 },
};

export const GAIT = {
  walkCycle: CROWD.stepLength * 2,
  jogCycle: 4.4,
  standPace: 0.15,
  walkPace: 0.7,
  jogFrom: 1.9,
  jogTo: 3.6,
  blendRate: 7,
  knockBlendRate: 22,
  talkShare: 0.45,
  airRate: 1.7,
  maxStride: 1.5,
  idleSpread: 30,
  faint: 1e-4,
  shortest: 1e-6,
  salts: { talk: 97, idle: 101 },
} as const;

export type Durations = Readonly<Record<MoveName, number>>;

export type Weights = Record<MoveName, number>;

export interface MoveLayout {
  readonly offsets: Readonly<Record<MoveName, number>>;
  readonly total: number;
}

export function moveLayout(): MoveLayout {
  const offsets: Weights = { walk: 0, jog: 0, idle: 0, talk: 0, flinch: 0, air: 0 };
  let total = 0;
  for (const name of MOVE_NAMES) {
    offsets[name] = total;
    total += MOVES[name].frames;
  }
  return { offsets, total };
}

export function sampleTimes(spec: MoveSpec, duration: number): number[] {
  const steps = spec.loop ? spec.frames : Math.max(1, spec.frames - 1);
  return Array.from({ length: spec.frames }, (_, k) => (k / steps) * duration);
}

export interface FramePair {
  readonly a: number;
  readonly b: number;
  readonly f: number;
}

export function framePair(u: number, spec: MoveSpec): FramePair {
  if (spec.frames <= 1) return { a: 0, b: 0, f: 0 };
  if (spec.loop) {
    const x = mod(u, 1) * spec.frames;
    const a = Math.floor(x) % spec.frames;
    return { a, b: (a + 1) % spec.frames, f: x - Math.floor(x) };
  }
  const x = clamp(u, 0, 1) * (spec.frames - 1);
  const a = Math.min(Math.floor(x), spec.frames - 2);
  return { a, b: a + 1, f: x - a };
}

export interface Mover {
  readonly id: number;
  readonly mode: WalkerMode;
  readonly pace: number;
  readonly phase: number;
}

export interface Motion {
  mode: WalkerMode;
  phase: number;
  cycle: number;
  clock: number;
  air: number;
  readonly talks: boolean;
  readonly weights: Weights;
}

const noWeights = (): Weights => ({ walk: 0, jog: 0, idle: 0, talk: 0, flinch: 0, air: 0 });

export function createMotion(mover: Mover, durations: Durations): Motion {
  const motion: Motion = {
    mode: mover.mode,
    phase: mover.phase,
    cycle: mod(mover.phase / (Math.PI * 2), 1),
    clock: hashUnit(mover.id, GAIT.salts.idle) * GAIT.idleSpread,
    air: 0,
    talks: hashUnit(mover.id, GAIT.salts.talk) < GAIT.talkShare,
    weights: noWeights(),
  };
  gaitTargets(mover, motion, durations, motion.weights);
  return motion;
}

export function gaitTargets(mover: Mover, motion: Motion, durations: Durations, out: Weights): void {
  Object.assign(out, noWeights());
  if (mover.mode === 'flying' || mover.mode === 'gone') {
    const flinching = motion.air < durations.flinch;
    out.flinch = flinching ? 1 : 0;
    out.air = flinching ? 0 : 1;
    return;
  }
  const moving = smoothstep(GAIT.standPace, GAIT.walkPace, mover.pace);
  const running = smoothstep(GAIT.jogFrom, GAIT.jogTo, mover.pace);
  out.walk = moving * (1 - running);
  out.jog = moving * running;
  if (motion.talks) out.talk = 1 - moving;
  else out.idle = 1 - moving;
}

export function normalise(weights: Weights): void {
  const sum = MOVE_NAMES.reduce((total, name) => total + weights[name], 0);
  if (sum <= 0) {
    weights.idle = 1;
    return;
  }
  for (const name of MOVE_NAMES) weights[name] /= sum;
}

const targets = noWeights();

export function stepMotion(motion: Motion, mover: Mover, dt: number, durations: Durations): void {
  const knocked = mover.mode === 'flying' && motion.mode !== 'flying';
  const revived = motion.mode === 'gone' && mover.mode !== 'gone';
  if (knocked) motion.air = 0;
  else motion.air += dt;
  motion.clock += dt;
  const stride = clamp(((mover.phase - motion.phase) * CROWD.stepLength) / Math.PI, 0, GAIT.maxStride);
  const running = smoothstep(GAIT.jogFrom, GAIT.jogTo, mover.pace);
  motion.cycle = mod(motion.cycle + stride / (GAIT.walkCycle + (GAIT.jogCycle - GAIT.walkCycle) * running), 1);
  motion.phase = mover.phase;
  motion.mode = mover.mode;
  gaitTargets(mover, motion, durations, targets);
  const rate = mover.mode === 'flying' ? GAIT.knockBlendRate : GAIT.blendRate;
  for (const name of MOVE_NAMES) motion.weights[name] = revived ? targets[name] : damp(motion.weights[name], targets[name], rate, dt);
  normalise(motion.weights);
}

export function moveTime(name: MoveName, motion: Motion, durations: Durations): number {
  const duration = Math.max(GAIT.shortest, durations[name]);
  switch (name) {
    case 'walk':
    case 'jog':
      return motion.cycle + MOVES[name].offset;
    case 'idle':
    case 'talk':
      return motion.clock / duration;
    case 'flinch':
      return motion.air / duration;
    case 'air':
      return (Math.max(0, motion.air - durations.flinch) * GAIT.airRate) / duration;
  }
}

export function writeInfluences(motion: Motion, durations: Durations, layout: MoveLayout, out: Float32Array, at: number): void {
  out.fill(0, at, at + layout.total);
  for (const name of MOVE_NAMES) {
    const weight = motion.weights[name];
    if (weight < GAIT.faint) continue;
    const { a, b, f } = framePair(moveTime(name, motion, durations), MOVES[name]);
    const base = at + layout.offsets[name];
    out[base + a] = (out[base + a] ?? 0) + weight * (1 - f);
    out[base + b] = (out[base + b] ?? 0) + weight * f;
  }
}
