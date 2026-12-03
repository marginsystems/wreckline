import { CAR, type CarInput, type CarState } from '../../sim/car.ts';
import type { PropKind } from '../../sim/props.ts';
import { ROSTER, type CarFrame } from '../../sim/roster.ts';
import { smoothstep } from '../../sim/math.ts';

export const FX = {
  gravity: -22,
  debrisMax: 220,
  dustMax: 72,
  starMax: 12,
  markMax: 480,
  debrisLife: 1.5,
  debrisLifeSpread: 0.5,
  debrisSpeed: 5.5,
  debrisLift: 6,
  debrisInherit: 0.45,
  debrisSpin: 14,
  debrisSize: [0.12, 0.26],
  debrisBounce: 0.35,
  debrisFriction: 0.7,
  debrisShrinkFrom: 0.7,
  dustLife: 0.7,
  dustCount: 3,
  dustSpread: 0.6,
  dustRise: 0.5,
  dustDrift: 1.1,
  dustSize: [0.15, 0.6],
  starLife: 0.4,
  starLift: 0.7,
  starSize: 1.6,
  starPopEnd: 0.25,
  starOvershoot: 1.25,
  markSpacing: 0.35,
  markWidth: 0.26,
  markLift: 0.03,
  markSlipLow: 3,
  markSlipHigh: 8,
  markHandbrakeSpeed: 6,
  markThreshold: 0.35,
  markMaxGap: 1.5,
  centre: 0.5,
  debrisStartLift: 0.3,
  debrisSpeedFloor: 0.4,
  debrisLiftFloor: 0.5,
  debrisRollSpin: 0.7,
  dustStagger: 0.05,
  dustSink: 0.3,
  dustFadeFrom: 0.6,
  starSettleEnd: 0.5,
  starFadeFrom: 0.7,
} as const;

export const DEBRIS_COLOURS: Readonly<Record<PropKind, readonly number[]>> = {
  cone: [0xf06a22, 0xf5f1e8],
  crate: [0xc08f52, 0x8f6233],
  barrel: [0xb8432a, 0xf0c23a],
  bin: [0x4a7d44, 0x355e31],
  hydrant: [0xd2402e, 0xe9b33a],
  mailbox: [0x2f5fa8, 0xf0ebe0],
  bench: [0xa86e3c, 0x2f3236],
  lamp: [0x8a9097, 0xfff2c4],
  parked: [0x9aa0a8, 0x26394c, 0xc5c9cd],
};

export const DEBRIS_COUNT: Readonly<Record<PropKind, number>> = {
  cone: 6,
  crate: 14,
  barrel: 9,
  bin: 9,
  hydrant: 10,
  mailbox: 9,
  bench: 12,
  lamp: 12,
  parked: 22,
};

export interface Debris {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  spin: number;
  size: number;
  colour: number;
  age: number;
  life: number;
}

export interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
}

export interface Star {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly turn: number;
  age: number;
}

export interface Mark {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  readonly y: number;
}

export interface Trail {
  x: number;
  z: number;
  live: boolean;
}

export interface FxState {
  readonly debris: Debris[];
  readonly puffs: Puff[];
  readonly stars: Star[];
  readonly marks: Mark[];
  markCursor: number;
  readonly trails: [Trail, Trail];
}

export type Random = () => number;

export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function createFx(): FxState {
  return { debris: [], puffs: [], stars: [], marks: [], markCursor: 0, trails: [{ x: 0, z: 0, live: false }, { x: 0, z: 0, live: false }] };
}

function push<T>(list: T[], item: T, max: number): void {
  if (list.length >= max) list.shift();
  list.push(item);
}

export function emitSmash(fx: FxState, kind: PropKind, at: Point, car: Pick<CarState, 'vx' | 'vz'>, random: Random): void {
  const colours = DEBRIS_COLOURS[kind];
  for (let i = 0; i < DEBRIS_COUNT[kind]; i++) {
    const angle = random() * Math.PI * 2;
    const speed = FX.debrisSpeed * (FX.debrisSpeedFloor + random());
    push(
      fx.debris,
      {
        x: at.x,
        y: at.y + FX.debrisStartLift,
        z: at.z,
        vx: Math.cos(angle) * speed + car.vx * FX.debrisInherit,
        vy: FX.debrisLift * (FX.debrisLiftFloor + random()),
        vz: Math.sin(angle) * speed + car.vz * FX.debrisInherit,
        rx: random() * Math.PI,
        ry: random() * Math.PI,
        rz: random() * Math.PI,
        spin: (random() - FX.centre) * FX.debrisSpin,
        size: FX.debrisSize[0] + random() * (FX.debrisSize[1] - FX.debrisSize[0]),
        colour: colours[Math.floor(random() * colours.length)] ?? 0xffffff,
        age: 0,
        life: FX.debrisLife + random() * FX.debrisLifeSpread,
      },
      FX.debrisMax,
    );
  }
  emitDust(fx, at, random);
  emitStar(fx, at, random);
}

export function emitDust(fx: FxState, at: Point, random: Random): void {
  for (let i = 0; i < FX.dustCount; i++) {
    const angle = random() * Math.PI * 2;
    push(fx.puffs, { x: at.x + Math.cos(angle) * FX.dustSpread * random(), y: Math.max(0, at.y - FX.dustSink), z: at.z + Math.sin(angle) * FX.dustSpread * random(), vx: Math.cos(angle) * FX.dustDrift, vz: Math.sin(angle) * FX.dustDrift, age: -i * FX.dustStagger }, FX.dustMax);
  }
}

export function emitStar(fx: FxState, at: Point, random: Random): void {
  push(fx.stars, { x: at.x, y: at.y + FX.starLift, z: at.z, turn: random() * Math.PI, age: 0 }, FX.starMax);
}

export function emitBump(fx: FxState, at: Point, random: Random): void {
  emitDust(fx, at, random);
  emitStar(fx, at, random);
}

export function stepFx(fx: FxState, dt: number, floorAt: (x: number, z: number) => number): void {
  for (const piece of fx.debris) {
    piece.age += dt;
    piece.vy += FX.gravity * dt;
    piece.x += piece.vx * dt;
    piece.y += piece.vy * dt;
    piece.z += piece.vz * dt;
    piece.rx += piece.spin * dt;
    piece.rz += piece.spin * FX.debrisRollSpin * dt;
    const floor = floorAt(piece.x, piece.z) + piece.size / 2;
    if (piece.y < floor) {
      piece.y = floor;
      piece.vy = Math.abs(piece.vy) * FX.debrisBounce;
      piece.vx *= FX.debrisFriction;
      piece.vz *= FX.debrisFriction;
      piece.spin *= FX.debrisFriction;
    }
  }
  for (const puff of fx.puffs) {
    puff.age += dt;
    puff.x += puff.vx * dt;
    puff.z += puff.vz * dt;
    puff.y += FX.dustRise * dt;
  }
  for (const star of fx.stars) star.age += dt;
  removeWhere(fx.debris, (piece) => piece.age >= piece.life);
  removeWhere(fx.puffs, (puff) => puff.age >= FX.dustLife);
  removeWhere(fx.stars, (star) => star.age >= FX.starLife);
}

function removeWhere<T>(list: T[], gone: (item: T) => boolean): void {
  let kept = 0;
  for (const item of list) if (!gone(item)) list[kept++] = item;
  list.length = kept;
}

export function debrisScale(piece: Pick<Debris, 'age' | 'life' | 'size'>): number {
  const t = piece.age / piece.life;
  return piece.size * (1 - smoothstep(FX.debrisShrinkFrom, 1, t));
}

export function puffScale(puff: Pick<Puff, 'age'>): number {
  if (puff.age <= 0) return 0;
  const t = puff.age / FX.dustLife;
  const grow = FX.dustSize[0] + (FX.dustSize[1] - FX.dustSize[0]) * Math.sqrt(t);
  return grow * (1 - smoothstep(FX.dustFadeFrom, 1, t));
}

export function starScale(star: Pick<Star, 'age'>): number {
  const t = star.age / FX.starLife;
  const pop = t < FX.starPopEnd ? (t / FX.starPopEnd) * FX.starOvershoot : FX.starOvershoot - (FX.starOvershoot - 1) * smoothstep(FX.starPopEnd, FX.starSettleEnd, t);
  return FX.starSize * pop * (1 - smoothstep(FX.starFadeFrom, 1, t));
}

export function skidStrength(car: Pick<CarState, 'speed' | 'forwardSpeed' | 'grounded'>, input: Pick<CarInput, 'handbrake'>): number {
  if (car.grounded === 0) return 0;
  const lateral = Math.sqrt(Math.max(0, car.speed * car.speed - car.forwardSpeed * car.forwardSpeed));
  const slip = smoothstep(FX.markSlipLow, FX.markSlipHigh, lateral);
  const handbrake = input.handbrake ? smoothstep(0, FX.markHandbrakeSpeed, car.speed) : 0;
  return Math.max(slip, handbrake);
}

export function rearWheels(car: Pick<CarState, 'x' | 'y' | 'z' | 'qx' | 'qy' | 'qz' | 'qw'>, frame: Pick<CarFrame, 'wheelX' | 'wheelRearZ' | 'wheelRadius'> = ROSTER.brawler.frame): [Point, Point] {
  const { qx, qy, qz, qw } = car;
  const rotate = (lx: number, ly: number, lz: number): Point => {
    const ix = qw * lx + qy * lz - qz * ly;
    const iy = qw * ly + qz * lx - qx * lz;
    const iz = qw * lz + qx * ly - qy * lx;
    const iw = -qx * lx - qy * ly - qz * lz;
    return {
      x: car.x + ix * qw + iw * -qx + iy * -qz - iz * -qy,
      y: car.y + iy * qw + iw * -qy + iz * -qx - ix * -qz,
      z: car.z + iz * qw + iw * -qz + ix * -qy - iy * -qx,
    };
  };
  const down = CAR.wheelY - CAR.suspensionRest - frame.wheelRadius;
  return [rotate(frame.wheelX, down, frame.wheelRearZ), rotate(-frame.wheelX, down, frame.wheelRearZ)];
}

export function trackSkids(fx: FxState, wheels: readonly [Point, Point], strength: number, floorAt: (x: number, z: number) => number): void {
  wheels.forEach((wheel, i) => {
    const trail = fx.trails[i];
    if (!trail) return;
    if (strength < FX.markThreshold) {
      trail.live = false;
      return;
    }
    if (!trail.live) {
      Object.assign(trail, { x: wheel.x, z: wheel.z, live: true });
      return;
    }
    const gap = Math.hypot(wheel.x - trail.x, wheel.z - trail.z);
    if (gap > FX.markMaxGap) {
      Object.assign(trail, { x: wheel.x, z: wheel.z });
      return;
    }
    if (gap < FX.markSpacing) return;
    const mark: Mark = { x0: trail.x, z0: trail.z, x1: wheel.x, z1: wheel.z, y: floorAt(wheel.x, wheel.z) + FX.markLift };
    if (fx.marks.length < FX.markMax) fx.marks.push(mark);
    else fx.marks[fx.markCursor] = mark;
    fx.markCursor = (fx.markCursor + 1) % FX.markMax;
    Object.assign(trail, { x: wheel.x, z: wheel.z });
  });
}

export function clearFx(fx: FxState): void {
  fx.debris.length = 0;
  fx.puffs.length = 0;
  fx.stars.length = 0;
  fx.marks.length = 0;
  fx.markCursor = 0;
  for (const trail of fx.trails) trail.live = false;
}
