import RAPIER from '@dimforge/rapier3d-compat';
import type { Arena } from './arena.ts';
import { clamp, damp } from './math.ts';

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

export function boomHit(arena: Arena, from: Point, to: Point, blockerMass: number): number | null {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  if (length === 0) return null;
  const ray = new RAPIER.Ray(from, { x: dx / length, y: dy / length, z: dz / length });
  const hit = arena.world.castRay(ray, length, true, undefined, undefined, undefined, arena.car.body, (collider) => blocksCamera(collider, blockerMass));
  return hit === null ? null : hit.timeOfImpact;
}
