import RAPIER from '@dimforge/rapier3d-compat';
import type { Arena } from './arena.ts';
import { IDLE_INPUT, type Car, type CarInput } from './car.ts';
import { clamp, wrapAngle } from './math.ts';
import { nearestPickup, PICKUP_KINDS, type PickupKind, type Pickups } from './pickups.ts';

export const RIVAL = {
  retargetSeconds: 2.5,
  playerBias: 0.85,
  healthBias: 0.45,
  lookSeconds: 0.25,
  eyeHeight: 1,
  leadMax: 1.1,
  leadMinSpeed: 8,
  steerGain: 2.4,
  slowTurn: 1.5,
  slowSpeed: 9,
  slowBrake: 0.5,
  handbrakeTurn: 0.85,
  handbrakeSpeed: 13,
  boostAim: 0.12,
  boostDistance: 28,
  boostReserve: 0.35,
  ramDistance: 14,
  ramAim: 0.2,
  stuckSpeed: 1.2,
  stuckSeconds: 0.9,
  reverseSeconds: 1.1,
  waypointReach: 9,
  probeLength: 7,
  probeSpread: 0.55,
  probeClear: 4.5,
  probeMinSpeed: 5,
  avoidSteer: 1,
  finalLegTries: 4,
  hurtShare: 0.4,
  pickupReach: 70,
} as const;

const MENDING: readonly PickupKind[] = ['repair', 'armour'];

export const RIVAL_PICKUPS: readonly PickupKind[] = PICKUP_KINDS.filter((kind) => kind !== 'time');

export interface Waypoint {
  readonly x: number;
  readonly z: number;
}

export interface Brain {
  target: number | null;
  retarget: number;
  look: number;
  blocked: boolean;
  route: Waypoint[];
  stuck: number;
  reversing: number;
  reverseSteer: number;
}

export function createBrain(): Brain {
  return { target: null, retarget: 0, look: 0, blocked: false, route: [], stuck: 0, reversing: 0, reverseSteer: 0 };
}

export function headingOf(car: Car): number {
  const { qx, qy, qz, qw } = car.state;
  return Math.atan2(2 * (qx * qz + qw * qy), 1 - 2 * (qx * qx + qy * qy));
}

export function pickTarget(arena: Arena, me: number): number | null {
  const self = arena.cars[me];
  if (!self) return null;
  let best: number | null = null;
  let bestScore = Infinity;
  arena.cars.forEach((car, i) => {
    if (i === me || car.racer.wrecked) return;
    const gap = Math.hypot(car.state.x - self.state.x, car.state.z - self.state.z);
    const health = car.racer.health / car.spec.health;
    const score = gap * (i === 0 ? RIVAL.playerBias : 1) * (1 - RIVAL.healthBias + RIVAL.healthBias * health);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

function solidOnly(collider: RAPIER.Collider): boolean {
  const body = collider.parent();
  return body === null || body.isFixed();
}

function rayToSolid(arena: Arena, x: number, z: number, dx: number, dz: number, length: number): number | null {
  const ray = new RAPIER.Ray({ x, y: RIVAL.eyeHeight, z }, { x: dx, y: 0, z: dz });
  const hit = arena.world.castRay(ray, length, true, undefined, undefined, undefined, undefined, solidOnly);
  return hit === null ? null : hit.timeOfImpact;
}

export function lineOfSight(arena: Arena, from: Waypoint, to: Waypoint): boolean {
  const dx = to.x - from.x, dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 1) return true;
  return rayToSolid(arena, from.x, from.z, dx / length, dz / length, length) === null;
}

function nearestNode(centres: readonly number[], x: number, z: number): [number, number] {
  let ix = 0, iz = 0;
  centres.forEach((c, i) => {
    if (Math.abs(c - x) < Math.abs((centres[ix] ?? 0) - x)) ix = i;
    if (Math.abs(c - z) < Math.abs((centres[iz] ?? 0) - z)) iz = i;
  });
  return [ix, iz];
}

export type Clear = (from: Waypoint, to: Waypoint) => boolean;

const ALWAYS_CLEAR: Clear = () => true;

function finalNode(centres: readonly number[], to: Waypoint, clear: Clear): [number, number, boolean] {
  const nodes = centres.flatMap((x, i) => centres.map((z, j) => ({ i, j, x, z })));
  nodes.sort((a, b) => Math.hypot(a.x - to.x, a.z - to.z) - Math.hypot(b.x - to.x, b.z - to.z));
  const seen = nodes.slice(0, RIVAL.finalLegTries).find((node) => clear(node, to));
  if (seen) return [seen.i, seen.j, true];
  const [i, j] = nearestNode(centres, to.x, to.z);
  return [i, j, false];
}

export function roadRoute(centres: readonly number[], from: Waypoint, to: Waypoint, clear: Clear = ALWAYS_CLEAR): Waypoint[] {
  if (centres.length === 0) return [to];
  const [sx, sz] = nearestNode(centres, from.x, from.z);
  const [tx, tz, reachable] = finalNode(centres, to, clear);
  const at = (i: number, j: number): Waypoint => ({ x: centres[i] ?? 0, z: centres[j] ?? 0 });
  const route: Waypoint[] = [at(sx, sz)];
  const alongXFirst = Math.abs(to.x - from.x) >= Math.abs(to.z - from.z);
  if (alongXFirst) route.push(at(tx, sz));
  else route.push(at(sx, tz));
  route.push(at(tx, tz));
  if (reachable) route.push(to);
  return route.filter((point, i) => i === 0 || Math.hypot(point.x - (route[i - 1]?.x ?? 0), point.z - (route[i - 1]?.z ?? 0)) > 1);
}

function aimPoint(arena: Arena, self: Car, target: Car): Waypoint {
  const gap = Math.hypot(target.state.x - self.state.x, target.state.z - self.state.z);
  const lead = clamp(gap / Math.max(self.state.speed, RIVAL.leadMinSpeed), 0, RIVAL.leadMax);
  return { x: target.state.x + target.state.vx * lead, z: target.state.z + target.state.vz * lead };
}

function wanderPoint(arena: Arena, me: number): Waypoint {
  const centres = arena.town.roadCentres;
  const index = (me * 7) % Math.max(1, centres.length);
  const other = (me * 3 + 1) % Math.max(1, centres.length);
  return { x: centres[index] ?? 0, z: centres[other] ?? 0 };
}

function avoidance(arena: Arena, self: Car, yaw: number): number {
  if (self.state.speed < RIVAL.probeMinSpeed) return 0;
  const probe = (angle: number): number => rayToSolid(arena, self.state.x, self.state.z, Math.sin(yaw + angle), Math.cos(yaw + angle), RIVAL.probeLength) ?? RIVAL.probeLength;
  const ahead = probe(0);
  if (ahead > RIVAL.probeClear) return 0;
  return probe(RIVAL.probeSpread) >= probe(-RIVAL.probeSpread) ? RIVAL.avoidSteer : -RIVAL.avoidSteer;
}

function detour(pickups: Pickups | null, self: Car, hunting: boolean): Waypoint | null {
  if (!pickups) return null;
  const hurt = self.racer.health / self.spec.health < RIVAL.hurtShare;
  if (!hurt && hunting) return null;
  const spot = nearestPickup(pickups, self.state.x, self.state.z, hunting ? MENDING : RIVAL_PICKUPS);
  if (!spot || Math.hypot(spot.x - self.state.x, spot.z - self.state.z) > RIVAL.pickupReach) return null;
  return { x: spot.x, z: spot.z };
}

export function thinkRival(brain: Brain, arena: Arena, me: number, dt: number, pickups: Pickups | null = null): CarInput {
  const self = arena.cars[me];
  if (!self || self.racer.wrecked) return IDLE_INPUT;
  brain.retarget -= dt;
  const current = brain.target === null ? null : arena.cars[brain.target];
  if (brain.retarget <= 0 || !current || current.racer.wrecked) {
    brain.target = pickTarget(arena, me);
    brain.retarget = RIVAL.retargetSeconds;
  }
  const hunted = brain.target === null ? null : arena.cars[brain.target];
  const fetch = detour(pickups, self, hunted !== undefined && hunted !== null);
  const target = fetch ? null : hunted;
  const goal = fetch ?? (target ? aimPoint(arena, self, target) : wanderPoint(arena, me));
  const here = { x: self.state.x, z: self.state.z };

  brain.look -= dt;
  if (brain.look <= 0) {
    brain.look = RIVAL.lookSeconds;
    brain.blocked = !lineOfSight(arena, here, goal);
    brain.route = brain.blocked ? roadRoute(arena.town.roadCentres, here, goal, (a, b) => lineOfSight(arena, a, b)) : [];
  }
  while (brain.route.length > 1) {
    const next = brain.route[0];
    if (!next || Math.hypot(next.x - here.x, next.z - here.z) > RIVAL.waypointReach) break;
    brain.route.shift();
  }
  const aim = brain.blocked ? (brain.route[0] ?? goal) : goal;
  const gap = Math.hypot(aim.x - here.x, aim.z - here.z);
  const yaw = headingOf(self);
  const error = wrapAngle(Math.atan2(aim.x - here.x, aim.z - here.z) - yaw);

  if (brain.reversing > 0) {
    brain.reversing -= dt;
    return { throttle: 0, brake: 1, steer: brain.reverseSteer, handbrake: false, boost: false };
  }
  brain.stuck = self.state.speed < RIVAL.stuckSpeed ? brain.stuck + dt : 0;
  if (brain.stuck > RIVAL.stuckSeconds) {
    brain.stuck = 0;
    brain.reversing = RIVAL.reverseSeconds;
    brain.reverseSteer = error >= 0 ? -1 : 1;
  }

  const steer = clamp(error * RIVAL.steerGain + avoidance(arena, self, yaw), -1, 1);
  const sharp = Math.abs(error);
  const speed = self.state.speed;
  const ramming = target !== null && !brain.blocked && gap < RIVAL.ramDistance && sharp < RIVAL.ramAim;
  const cruising = sharp < RIVAL.boostAim && gap > RIVAL.boostDistance && self.state.boost > RIVAL.boostReserve;
  return {
    throttle: sharp > RIVAL.slowTurn && speed > RIVAL.slowSpeed ? 0 : 1,
    brake: sharp > RIVAL.slowTurn && speed > RIVAL.slowSpeed ? RIVAL.slowBrake : 0,
    steer,
    handbrake: sharp > RIVAL.handbrakeTurn && speed > RIVAL.handbrakeSpeed,
    boost: ramming || cruising,
  };
}
