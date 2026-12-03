import RAPIER from '@dimforge/rapier3d-compat';
import type { Arena } from './arena.ts';
import type { Car } from './car.ts';
import { clamp, damp } from './math.ts';
import { headingOf } from './rivals.ts';

export const OCCLUDER = {
  pad: 0.35,
  floor: 0.6,
  parallel: 1e-9,
} as const;

export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface BoomTuning {
  readonly margin: number;
  readonly minReach: number;
  readonly pullInRate: number;
  readonly easeOutRate: number;
  readonly trackWindow: number;
}

export interface Boom {
  readonly reach: number;
  readonly inFront: boolean;
}

export function boomTarget(length: number, hit: number | null, tuning: BoomTuning): number {
  if (hit === null) return length;
  return clamp(hit - tuning.margin, Math.min(tuning.minReach, length), length);
}

const settle = (reach: number, hit: number | null): Boom => ({ reach, inFront: hit === null || reach <= hit });

export function placeBoom(length: number, hit: number | null, tuning: BoomTuning): Boom {
  return settle(boomTarget(length, hit, tuning), hit);
}

export function stepBoom(boom: Boom, length: number, hit: number | null, tuning: BoomTuning, dt: number): Boom {
  const target = boomTarget(length, hit, tuning);
  const current = Math.min(boom.reach, length);
  const eased = damp(current, target, target < current ? tuning.pullInRate : tuning.easeOutRate, dt);
  const riding = hit !== null && boom.inFront && current - hit <= tuning.trackWindow;
  return settle(riding ? Math.min(eased, target) : eased, hit);
}

export function boomPoint(from: Point, to: Point, reach: number): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  if (length <= reach || length === 0) return to;
  const t = reach / length;
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
}

export function blocksCamera(collider: RAPIER.Collider, blockerMass: number): boolean {
  const body = collider.parent();
  return body === null || body.isFixed() || collider.mass() >= blockerMass;
}

export function isRaceCar(arena: Arena, collider: RAPIER.Collider): boolean {
  return arena.cars.some((car) => car.collider.handle === collider.handle);
}

function castBoom(arena: Arena, from: Point, to: Point, accept: (collider: RAPIER.Collider) => boolean): number | null {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  if (length === 0) return null;
  const ray = new RAPIER.Ray(from, { x: dx / length, y: dy / length, z: dz / length });
  const hit = arena.world.castRay(ray, length, true, undefined, undefined, undefined, arena.car.body, accept);
  return hit === null ? null : hit.timeOfImpact;
}

export function boomHit(arena: Arena, from: Point, to: Point, blockerMass: number): number | null {
  return castBoom(arena, from, to, (collider) => !isRaceCar(arena, collider) && blocksCamera(collider, blockerMass));
}

function slab(start: number, delta: number, low: number, high: number, span: readonly [number, number]): readonly [number, number] | null {
  if (Math.abs(delta) < OCCLUDER.parallel) return start >= low && start <= high ? span : null;
  const a = (low - start) / delta, b = (high - start) / delta;
  const enter = Math.max(span[0], Math.min(a, b)), leave = Math.min(span[1], Math.max(a, b));
  return enter <= leave ? [enter, leave] : null;
}

export function hidesBehind(car: Car, from: Point, to: Point): boolean {
  const yaw = headingOf(car);
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const local = (point: Point): Point => {
    const dx = point.x - car.state.x, dz = point.z - car.state.z;
    return { x: dx * cos - dz * sin, y: point.y - car.state.y, z: dx * sin + dz * cos };
  };
  const a = local(from), b = local(to);
  const frame = car.spec.frame;
  const across = slab(a.x, b.x - a.x, -frame.halfWidth - OCCLUDER.pad, frame.halfWidth + OCCLUDER.pad, [0, 1]);
  const along = across && slab(a.z, b.z - a.z, -frame.halfLength - OCCLUDER.pad, frame.halfLength + OCCLUDER.pad, across);
  return (along && slab(a.y, b.y - a.y, -OCCLUDER.floor, frame.roof, along)) !== null;
}

export function carInBoom(arena: Arena, from: Point, to: Point): boolean {
  return arena.cars.some((car) => car !== arena.car && hidesBehind(car, from, to));
}

export interface LiftTuning {
  readonly overCarLift: number;
  readonly liftRate: number;
  readonly dropRate: number;
  readonly liftHold: number;
}

export interface Lift {
  readonly height: number;
  readonly hold: number;
}

export const RESTING_LIFT: Lift = { height: 0, hold: 0 };

export function stepLift(lift: Lift, blocked: boolean, tuning: LiftTuning, dt: number): Lift {
  const hold = blocked ? tuning.liftHold : Math.max(0, lift.hold - dt);
  const rising = hold > 0;
  return { height: damp(lift.height, rising ? tuning.overCarLift : 0, rising ? tuning.liftRate : tuning.dropRate, dt), hold };
}
