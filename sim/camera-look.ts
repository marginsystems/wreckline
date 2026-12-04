import { clamp } from './math.ts';

export const LOOK = {
  radiansPerPixel: 0.005,
  maxOffset: 2,
  holdSeconds: 1.2,
  followStiffness: 260,
  followDamping: 32,
  returnStiffness: 38,
  returnDamping: 11,
  maxStep: 1 / 120,
} as const;

export interface LookTuning {
  readonly radiansPerPixel: number;
  readonly maxOffset: number;
  readonly holdSeconds: number;
  readonly followStiffness: number;
  readonly followDamping: number;
  readonly returnStiffness: number;
  readonly returnDamping: number;
  readonly maxStep: number;
}

export interface Look {
  readonly aim: number;
  readonly offset: number;
  readonly velocity: number;
  readonly idle: number;
}

export const RESTING_LOOK: Look = { aim: 0, offset: 0, velocity: 0, idle: Number.POSITIVE_INFINITY };

export function stepLook(look: Look, pixels: number, dt: number, tuning: LookTuning = LOOK): Look {
  const idle = pixels === 0 ? look.idle + dt : 0;
  const returning = idle > tuning.holdSeconds;
  const base = look.idle > tuning.holdSeconds ? look.offset : look.aim;
  const aim = returning ? 0 : clamp(base - pixels * tuning.radiansPerPixel, -tuning.maxOffset, tuning.maxOffset);
  const stiffness = returning ? tuning.returnStiffness : tuning.followStiffness;
  const damping = returning ? tuning.returnDamping : tuning.followDamping;
  let offset = look.offset;
  let velocity = look.velocity;
  let left = dt;
  while (left > 0) {
    const step = Math.min(left, tuning.maxStep);
    velocity += (stiffness * (aim - offset) - damping * velocity) * step;
    offset += velocity * step;
    left -= step;
  }
  return { aim, offset, velocity, idle };
}
