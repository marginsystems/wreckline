import type { Car } from './car.ts';
import { damp, dampAngle } from './math.ts';
import { headingOf } from './rivals.ts';
import { insideRect, slabHeightAt, TOWN, type Block, type Random, type Rect, type Town } from './town.ts';

export const CROWD = {
  count: 90,
  spectators: 14,
  spectatorReach: 45,
  looks: 8,
  builds: 3,
  radius: 0.3,
  pathInset: 2.45,
  laneSpread: 0.45,
  walkSpeed: [1.05, 1.55],
  fleeSpeed: 4.4,
  paceRate: 6,
  turnRate: 9,
  stepLength: 0.72,
  arrive: 0.35,
  cornerReach: 0.8,
  parkRoam: 0.45,
  parkEdge: 6,
  crossChance: 0.22,
  turnBack: 0.15,
  pauseChance: 0.12,
  pause: [0.8, 2.6],
  sample: 0.5,
  targetTries: 8,
  roamReach: 18,
  rejoinReach: 32,
  neighbourSlack: 1,
  retryDelay: 0.6,
  fleeRange: 15,
  fleeLane: 3.5,
  fleeMinSpeed: 5,
  fleeHorizon: 2.4,
  calmAfter: 1.8,
  hitSpeed: 3,
  hitHeight: 0.9,
  launchInherit: 1.1,
  launchScatter: 2,
  launchLift: 5,
  launchLiftPerSpeed: 0.22,
  launchLiftMax: 11,
  tumble: [5, 11],
  roll: 4,
  gravity: -22,
  townMargin: 1,
  respawn: [3, 6],
  respawnClear: 40,
  spawnTries: 60,
} as const;

export interface Striker {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly vx: number;
  readonly vz: number;
  readonly halfWidth: number;
  readonly halfLength: number;
}

export interface PedestrianHit {
  readonly striker: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly speed: number;
}

export type WalkerMode = 'walk' | 'flee' | 'flying' | 'gone';

export interface Walker {
  readonly id: number;
  readonly look: number;
  readonly build: number;
  readonly stride: number;
  mode: WalkerMode;
  x: number;
  y: number;
  z: number;
  heading: number;
  pace: number;
  phase: number;
  vx: number;
  vy: number;
  vz: number;
  tiltX: number;
  tiltZ: number;
  spinX: number;
  spinZ: number;
  targetX: number;
  targetZ: number;
  crossing: boolean;
  turn: number;
  lane: number;
  fleeX: number;
  fleeZ: number;
  dashX: number;
  dashZ: number;
  timer: number;
}

export interface Crowd {
  readonly walkers: Walker[];
  readonly blocks: readonly Block[];
  readonly keepClear: readonly Rect[];
}

interface Spot {
  readonly x: number;
  readonly z: number;
  readonly lane: number;
}

type Ground = (x: number, z: number) => boolean;

const CORNER_SIGNS: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, -1],
  [-1, 1],
];

const between = (random: Random, range: readonly [number, number]): number => range[0] + random() * (range[1] - range[0]);

function solidAt(town: Town, x: number, z: number): boolean {
  if (town.buildings.some((building) => insideRect(building, x, z, CROWD.radius))) return true;
  return town.pillars.some((pillar) => Math.hypot(x - pillar.x, z - pillar.z) < pillar.radius + CROWD.radius);
}

const keptClear = (keepClear: readonly Rect[], x: number, z: number): boolean => keepClear.some((rect) => insideRect(rect, x, z, CROWD.radius));

export function isFootpath(town: Town, keepClear: readonly Rect[], x: number, z: number): boolean {
  return town.slabs.some((slab) => insideRect(slab, x, z, -CROWD.radius)) && !solidAt(town, x, z) && !keptClear(keepClear, x, z);
}

export function isCrossing(town: Town, keepClear: readonly Rect[], x: number, z: number): boolean {
  const edge = town.size / 2 - CROWD.townMargin;
  return Math.abs(x) < edge && Math.abs(z) < edge && !solidAt(town, x, z) && !keptClear(keepClear, x, z);
}

function groundFor(crowd: Crowd, town: Town, walker: Walker): Ground {
  return walker.crossing ? (x, z) => isCrossing(town, crowd.keepClear, x, z) : (x, z) => isFootpath(town, crowd.keepClear, x, z);
}

function segmentClear(ground: Ground, x0: number, z0: number, x1: number, z1: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / CROWD.sample));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!ground(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) return false;
  }
  return true;
}

function corners(block: Block, lane: number): readonly (readonly [number, number])[] {
  const inset = CROWD.pathInset + lane;
  const rx = block.w / 2 - inset;
  const rz = block.d / 2 - inset;
  return CORNER_SIGNS.map(([sx, sz]) => [block.x + sx * rx, block.z + sz * rz] as const);
}

function ringSpot(block: Block, lane: number, random: Random): Spot {
  const inset = CROWD.pathInset + lane;
  const rx = block.w / 2 - inset;
  const rz = block.d / 2 - inset;
  const side = Math.floor(random() * 4);
  const along = random() * 2 - 1;
  if (side === 0) return { x: block.x + rx, z: block.z + along * rz, lane };
  if (side === 1) return { x: block.x - rx, z: block.z + along * rz, lane };
  if (side === 2) return { x: block.x + along * rx, z: block.z + rz, lane };
  return { x: block.x + along * rx, z: block.z - rz, lane };
}

function aim(walker: Walker, x: number, z: number, crossing: boolean): true {
  walker.targetX = x;
  walker.targetZ = z;
  walker.crossing = crossing;
  return true;
}

function blockAt(crowd: Crowd, x: number, z: number): Block | undefined {
  return crowd.blocks.find((block) => insideRect(block, x, z));
}

function roam(crowd: Crowd, town: Town, walker: Walker, random: Random, area: Rect, reach: number): boolean {
  const footpath: Ground = (x, z) => isFootpath(town, crowd.keepClear, x, z);
  for (let i = 0; i < CROWD.targetTries; i++) {
    const x = area.x + (random() - 0.5) * area.w;
    const z = area.z + (random() - 0.5) * area.d;
    if (Math.hypot(x - walker.x, z - walker.z) > reach) continue;
    if (footpath(x, z) && segmentClear(footpath, walker.x, walker.z, x, z)) return aim(walker, x, z, false);
  }
  return false;
}

function crossRoad(crowd: Crowd, town: Town, walker: Walker, block: Block, corner: number, random: Random): boolean {
  const signs = CORNER_SIGNS[corner];
  if (!signs) return false;
  const [sx, sz] = signs;
  const axes = random() < 0.5 ? (['x', 'z'] as const) : (['z', 'x'] as const);
  const crossing: Ground = (x, z) => isCrossing(town, crowd.keepClear, x, z);
  for (const axis of axes) {
    const nx = axis === 'x' ? block.x + sx * (block.w + TOWN.road) : block.x;
    const nz = axis === 'z' ? block.z + sz * (block.d + TOWN.road) : block.z;
    const next = crowd.blocks.find((other) => Math.hypot(other.x - nx, other.z - nz) < CROWD.neighbourSlack);
    if (!next) continue;
    const inset = CROWD.pathInset + walker.lane;
    const tx = axis === 'x' ? next.x - sx * (next.w / 2 - inset) : next.x + sx * (next.w / 2 - inset);
    const tz = axis === 'z' ? next.z - sz * (next.d / 2 - inset) : next.z + sz * (next.d / 2 - inset);
    if (!isFootpath(town, crowd.keepClear, tx, tz)) continue;
    if (segmentClear(crossing, walker.x, walker.z, tx, tz)) return aim(walker, tx, tz, true);
  }
  return false;
}

function rejoin(crowd: Crowd, town: Town, walker: Walker): boolean {
  const crossing: Ground = (x, z) => isCrossing(town, crowd.keepClear, x, z);
  const options = crowd.blocks
    .flatMap((block) => corners(block, walker.lane))
    .map(([x, z]) => ({ x, z, gap: Math.hypot(x - walker.x, z - walker.z) }))
    .filter((option) => option.gap < CROWD.rejoinReach)
    .sort((a, b) => a.gap - b.gap);
  for (const option of options) {
    if (isFootpath(town, crowd.keepClear, option.x, option.z) && segmentClear(crossing, walker.x, walker.z, option.x, option.z)) return aim(walker, option.x, option.z, true);
  }
  return false;
}

function pickTarget(crowd: Crowd, town: Town, walker: Walker, random: Random): boolean {
  const block = isFootpath(town, crowd.keepClear, walker.x, walker.z) ? blockAt(crowd, walker.x, walker.z) : undefined;
  if (!block) return rejoin(crowd, town, walker);
  walker.crossing = false;
  const footpath: Ground = (x, z) => isFootpath(town, crowd.keepClear, x, z);
  const ring = corners(block, walker.lane);
  const corner = ring.findIndex(([x, z]) => Math.hypot(x - walker.x, z - walker.z) < CROWD.cornerReach);
  if (block.kind === 'park' && random() < CROWD.parkRoam) {
    const area: Rect = { x: block.x, z: block.z, w: block.w - 2 * CROWD.parkEdge, d: block.d - 2 * CROWD.parkEdge };
    if (roam(crowd, town, walker, random, area, block.w)) return true;
  }
  if (corner >= 0 && random() < CROWD.crossChance && crossRoad(crowd, town, walker, block, corner, random)) return true;
  if (corner >= 0) {
    if (random() < CROWD.turnBack) walker.turn = -walker.turn;
    const next = ring[(corner + walker.turn + ring.length) % ring.length];
    if (next && segmentClear(footpath, walker.x, walker.z, next[0], next[1])) return aim(walker, next[0], next[1], false);
  }
  const nearest = [...ring].sort((a, b) => Math.hypot(a[0] - walker.x, a[1] - walker.z) - Math.hypot(b[0] - walker.x, b[1] - walker.z));
  for (const [x, z] of nearest) {
    if (Math.hypot(x - walker.x, z - walker.z) < CROWD.cornerReach) continue;
    if (segmentClear(footpath, walker.x, walker.z, x, z)) return aim(walker, x, z, false);
  }
  return roam(crowd, town, walker, random, { x: walker.x, z: walker.z, w: 2 * CROWD.roamReach, d: 2 * CROWD.roamReach }, CROWD.roamReach);
}

export interface Gathering {
  readonly x: number;
  readonly z: number;
}

function spawnSpot(crowd: Crowd, town: Town, random: Random, strikers: readonly Striker[], gather: Gathering | null = null): Spot | null {
  const blocks = gather ? crowd.blocks.filter((block) => Math.hypot(block.x - gather.x, block.z - gather.z) < CROWD.spectatorReach + Math.max(block.w, block.d) / 2) : crowd.blocks;
  for (let i = 0; i < CROWD.spawnTries; i++) {
    const block = blocks[Math.floor(random() * blocks.length)];
    if (!block) return null;
    const spot = ringSpot(block, (random() * 2 - 1) * CROWD.laneSpread, random);
    if (!isFootpath(town, crowd.keepClear, spot.x, spot.z)) continue;
    if (gather && Math.hypot(spot.x - gather.x, spot.z - gather.z) > CROWD.spectatorReach) continue;
    if (strikers.some((striker) => Math.hypot(striker.x - spot.x, striker.z - spot.z) < CROWD.respawnClear)) continue;
    return spot;
  }
  return null;
}

function settle(crowd: Crowd, town: Town, walker: Walker, spot: Spot, random: Random): void {
  Object.assign(walker, {
    mode: 'walk',
    x: spot.x,
    z: spot.z,
    y: slabHeightAt(town, spot.x, spot.z),
    lane: spot.lane,
    heading: random() * Math.PI * 2,
    pace: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    tiltX: 0,
    tiltZ: 0,
    spinX: 0,
    spinZ: 0,
    crossing: false,
    turn: random() < 0.5 ? 1 : -1,
    timer: 0,
  });
  if (!pickTarget(crowd, town, walker, random)) walker.timer = CROWD.retryDelay;
}

export function createCrowd(town: Town, random: Random, keepClear: readonly Rect[], gather: Gathering | null = null): Crowd {
  const blocks = town.blocks.filter((block) => town.slabs.some((slab) => insideRect(slab, block.x, block.z)));
  const crowd: Crowd = { walkers: [], blocks, keepClear };
  for (let id = 0; id < CROWD.count; id++) {
    const walker: Walker = {
      id,
      look: Math.floor(random() * CROWD.looks),
      build: Math.floor(random() * CROWD.builds),
      stride: between(random, CROWD.walkSpeed),
      mode: 'gone',
      x: 0,
      y: 0,
      z: 0,
      heading: 0,
      pace: 0,
      phase: random() * Math.PI * 2,
      vx: 0,
      vy: 0,
      vz: 0,
      tiltX: 0,
      tiltZ: 0,
      spinX: 0,
      spinZ: 0,
      targetX: 0,
      targetZ: 0,
      crossing: false,
      turn: 1,
      lane: 0,
      fleeX: 0,
      fleeZ: 0,
      dashX: 0,
      dashZ: 0,
      timer: CROWD.retryDelay,
    };
    crowd.walkers.push(walker);
    const spot = (id < CROWD.spectators ? spawnSpot(crowd, town, random, [], gather) : null) ?? spawnSpot(crowd, town, random, []);
    if (spot) settle(crowd, town, walker, spot, random);
  }
  return crowd;
}

function overlaps(striker: Striker, walker: Walker): boolean {
  const dx = walker.x - striker.x;
  const dz = walker.z - striker.z;
  const sin = Math.sin(striker.yaw);
  const cos = Math.cos(striker.yaw);
  const along = dx * sin + dz * cos;
  const across = dx * cos - dz * sin;
  return Math.abs(across) < striker.halfWidth + CROWD.radius && Math.abs(along) < striker.halfLength + CROWD.radius;
}

function knock(walker: Walker, striker: Striker, speed: number, random: Random): PedestrianHit {
  const carSpeed = Math.hypot(striker.vx, striker.vz);
  walker.mode = 'flying';
  walker.crossing = false;
  walker.pace = 0;
  walker.vx = striker.vx * CROWD.launchInherit + (random() - 0.5) * CROWD.launchScatter;
  walker.vz = striker.vz * CROWD.launchInherit + (random() - 0.5) * CROWD.launchScatter;
  walker.vy = Math.min(CROWD.launchLiftMax, CROWD.launchLift + carSpeed * CROWD.launchLiftPerSpeed);
  walker.heading = Math.atan2(-walker.vx, -walker.vz);
  walker.tiltX = 0;
  walker.tiltZ = 0;
  walker.spinX = -between(random, CROWD.tumble);
  walker.spinZ = (random() * 2 - 1) * CROWD.roll;
  return { striker: striker.id, x: walker.x, y: walker.y + CROWD.hitHeight, z: walker.z, speed };
}

function strike(walker: Walker, strikers: readonly Striker[], random: Random): PedestrianHit | null {
  for (const striker of strikers) {
    if (!overlaps(striker, walker)) continue;
    const speed = Math.hypot(striker.vx - walker.vx, striker.vz - walker.vz);
    if (speed > CROWD.hitSpeed) return knock(walker, striker, speed, random);
  }
  return null;
}

function threaten(walker: Walker, strikers: readonly Striker[]): void {
  for (const striker of strikers) {
    const speed = Math.hypot(striker.vx, striker.vz);
    if (speed < CROWD.fleeMinSpeed) continue;
    const ux = striker.vx / speed;
    const uz = striker.vz / speed;
    const dx = walker.x - striker.x;
    const dz = walker.z - striker.z;
    const ahead = dx * ux + dz * uz;
    if (ahead <= 0 || ahead > CROWD.fleeRange || ahead / speed > CROWD.fleeHorizon) continue;
    const side = dz * ux - dx * uz;
    if (Math.abs(side) > CROWD.fleeLane + striker.halfWidth) continue;
    const sign = side >= 0 ? 1 : -1;
    Object.assign(walker, { mode: 'flee', timer: CROWD.calmAfter, fleeX: -uz * sign, fleeZ: ux * sign, dashX: ux, dashZ: uz });
    return;
  }
}

function stride(walker: Walker, town: Town, ux: number, uz: number, reach: number, dt: number): void {
  walker.x += ux * reach;
  walker.z += uz * reach;
  walker.y = slabHeightAt(town, walker.x, walker.z);
  walker.vx = ux * walker.pace;
  walker.vz = uz * walker.pace;
  walker.phase += (reach * Math.PI) / CROWD.stepLength;
  walker.heading = dampAngle(walker.heading, Math.atan2(ux, uz), CROWD.turnRate, dt);
}

function idle(walker: Walker, dt: number): void {
  walker.pace = damp(walker.pace, 0, CROWD.paceRate, dt);
  walker.vx = 0;
  walker.vz = 0;
}

function walk(crowd: Crowd, town: Town, walker: Walker, dt: number, random: Random): void {
  if (walker.timer > 0) {
    walker.timer -= dt;
    idle(walker, dt);
    if (walker.timer <= 0 && !pickTarget(crowd, town, walker, random)) walker.timer = CROWD.retryDelay;
    return;
  }
  const dx = walker.targetX - walker.x;
  const dz = walker.targetZ - walker.z;
  const gap = Math.hypot(dx, dz);
  if (gap < CROWD.arrive) {
    if (random() < CROWD.pauseChance) walker.timer = between(random, CROWD.pause);
    else if (!pickTarget(crowd, town, walker, random)) walker.timer = CROWD.retryDelay;
    return;
  }
  walker.pace = damp(walker.pace, walker.stride, CROWD.paceRate, dt);
  const reach = Math.min(gap, walker.pace * dt);
  if (!groundFor(crowd, town, walker)(walker.x + (dx / gap) * reach, walker.z + (dz / gap) * reach)) {
    idle(walker, dt);
    if (!pickTarget(crowd, town, walker, random)) walker.timer = CROWD.retryDelay;
    return;
  }
  stride(walker, town, dx / gap, dz / gap, reach, dt);
}

function flee(crowd: Crowd, town: Town, walker: Walker, dt: number, random: Random): void {
  walker.timer -= dt;
  if (walker.timer <= 0) {
    walker.mode = 'walk';
    walker.timer = 0;
    if (!pickTarget(crowd, town, walker, random)) walker.timer = CROWD.retryDelay;
    return;
  }
  walker.pace = damp(walker.pace, CROWD.fleeSpeed, CROWD.paceRate, dt);
  const reach = walker.pace * dt;
  const ground = groundFor(crowd, town, walker);
  const diagonal = Math.hypot(walker.fleeX + walker.dashX, walker.fleeZ + walker.dashZ);
  const options: readonly (readonly [number, number])[] = [
    [walker.fleeX, walker.fleeZ],
    [(walker.fleeX + walker.dashX) / diagonal, (walker.fleeZ + walker.dashZ) / diagonal],
    [walker.dashX, walker.dashZ],
    [Math.sign(walker.fleeX), 0],
    [0, Math.sign(walker.fleeZ)],
  ];
  for (const [ox, oz] of options) {
    if (ox === 0 && oz === 0) continue;
    if (!ground(walker.x + ox * reach, walker.z + oz * reach)) continue;
    stride(walker, town, ox, oz, reach, dt);
    return;
  }
  idle(walker, dt);
}

function fly(town: Town, walker: Walker, dt: number, random: Random): void {
  walker.vy += CROWD.gravity * dt;
  const nx = walker.x + walker.vx * dt;
  const nz = walker.z + walker.vz * dt;
  const edge = town.size / 2 - CROWD.townMargin;
  if (town.buildings.some((building) => insideRect(building, nx, nz)) || Math.abs(nx) > edge || Math.abs(nz) > edge) {
    walker.vx = 0;
    walker.vz = 0;
  } else {
    walker.x = nx;
    walker.z = nz;
  }
  walker.y += walker.vy * dt;
  walker.tiltX += walker.spinX * dt;
  walker.tiltZ += walker.spinZ * dt;
  const ground = slabHeightAt(town, walker.x, walker.z);
  if (walker.vy >= 0 || walker.y > ground) return;
  Object.assign(walker, { mode: 'gone', y: ground, vx: 0, vy: 0, vz: 0, spinX: 0, spinZ: 0, timer: between(random, CROWD.respawn) });
}

function revive(crowd: Crowd, town: Town, walker: Walker, strikers: readonly Striker[], dt: number, random: Random): void {
  walker.timer -= dt;
  if (walker.timer > 0) return;
  const spot = spawnSpot(crowd, town, random, strikers);
  if (spot) settle(crowd, town, walker, spot, random);
  else walker.timer = CROWD.retryDelay;
}

export function stepCrowd(crowd: Crowd, town: Town, strikers: readonly Striker[], dt: number, random: Random): PedestrianHit[] {
  const hits: PedestrianHit[] = [];
  for (const walker of crowd.walkers) {
    if (walker.mode === 'flying') {
      fly(town, walker, dt, random);
      continue;
    }
    if (walker.mode === 'gone') {
      revive(crowd, town, walker, strikers, dt, random);
      continue;
    }
    const hit = strike(walker, strikers, random);
    if (hit) {
      hits.push(hit);
      continue;
    }
    threaten(walker, strikers);
    if (walker.mode === 'flee') flee(crowd, town, walker, dt, random);
    else walk(crowd, town, walker, dt, random);
  }
  return hits;
}

export function strikersOf(cars: readonly Car[]): Striker[] {
  return cars.map((car, id) => ({ id, x: car.state.x, z: car.state.z, yaw: headingOf(car), vx: car.state.vx, vz: car.state.vz, halfWidth: car.spec.frame.halfWidth, halfLength: car.spec.frame.halfLength }));
}
