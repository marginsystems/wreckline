import { BOOST_FULL, type Car } from './car.ts';
import { PROPS, propFootprint } from './props.ts';
import { WEAPON_LEVELS, type Loadout } from './roster.ts';
import { insideRect, slabHeightAt, TOWN, type BlockKind, type Random, type Rect, type Town } from './town.ts';

export type PickupKind = 'repair' | 'armour' | 'ram' | 'blades' | 'spikes' | 'nitro' | 'time';

export const PICKUP_KINDS: readonly PickupKind[] = ['repair', 'armour', 'ram', 'blades', 'spikes', 'nitro', 'time'];

export const PICKUP_LABELS: Readonly<Record<PickupKind, string>> = {
  repair: 'Repair',
  armour: 'Armour',
  ram: 'Ram',
  blades: 'Blades',
  spikes: 'Spikes',
  nitro: 'Nitro',
  time: '+Time',
};

type Site = 'intersection' | 'road' | 'plaza' | 'lot' | 'park' | 'alley';

const SITES: readonly Site[] = ['intersection', 'road', 'plaza', 'lot', 'park', 'alley'];

const BLOCK_SITES: Readonly<Record<BlockKind, Site>> = { buildings: 'alley', park: 'park', lot: 'lot', plaza: 'plaza' };

export const PICKUP = {
  count: 24,
  hover: 1.3,
  grabRadius: 3.2,
  respawnSeconds: 18,
  spacing: 20,
  clearance: 2.2,
  edgeMargin: 6,
  intersectionOffset: 4.2,
  intersectionInner: 0.55,
  laneOffset: 3,
  segmentEnd: 7,
  blockEdge: 5,
  blockStep: 1.5,
  attempts: 12,
  quotas: { intersection: 8, road: 7, plaza: 3, lot: 2, park: 2, alley: 2 } satisfies Record<Site, number>,
  weights: { repair: 5, nitro: 5, time: 3, armour: 3, ram: 2, blades: 2, spikes: 2 } satisfies Record<PickupKind, number>,
} as const;

export interface PickupSpot {
  readonly kind: PickupKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  available: boolean;
  respawn: number;
}

export interface Pickups {
  readonly spots: PickupSpot[];
}

export interface Grabber {
  readonly id: number;
  readonly x: number;
  readonly z: number;
}

export interface PickupGrab {
  readonly grabber: number;
  readonly kind: PickupKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

interface Point {
  readonly x: number;
  readonly z: number;
}

function shuffle<T>(random: Random, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = out[i], b = out[j];
    if (a === undefined || b === undefined) continue;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

interface Circle {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

interface Obstacles {
  readonly limit: number;
  readonly rects: readonly Rect[];
  readonly circles: readonly Circle[];
}

function obstaclesOf(town: Town, keepClear: readonly Rect[]): Obstacles {
  const reach = PICKUP.clearance;
  const rects = [...town.buildings, ...keepClear].map((rect): Rect => ({ x: rect.x, z: rect.z, w: rect.w + 2 * reach, d: rect.d + 2 * reach }));
  const circles: Circle[] = [
    ...town.ramps.map((ramp) => ({ x: ramp.x, z: ramp.z, r: Math.hypot(ramp.length, ramp.width) / 2 + reach })),
    ...town.pillars.map((pillar) => ({ x: pillar.x, z: pillar.z, r: pillar.radius + reach })),
    ...town.props.map((prop) => ({ x: prop.x, z: prop.z, r: propFootprint(PROPS[prop.kind]) + reach })),
  ];
  return { limit: town.size / 2 - PICKUP.edgeMargin, rects, circles };
}

function obstaclesNear(obstacles: Obstacles, area: Rect): Obstacles {
  return {
    limit: obstacles.limit,
    rects: obstacles.rects.filter((rect) => Math.abs(rect.x - area.x) <= (rect.w + area.w) / 2 && Math.abs(rect.z - area.z) <= (rect.d + area.d) / 2),
    circles: obstacles.circles.filter((circle) => insideRect(area, circle.x, circle.z, circle.r)),
  };
}

function isClear(obstacles: Obstacles, x: number, z: number): boolean {
  if (Math.abs(x) > obstacles.limit || Math.abs(z) > obstacles.limit) return false;
  if (obstacles.rects.some((rect) => insideRect(rect, x, z))) return false;
  return !obstacles.circles.some((circle) => (x - circle.x) ** 2 + (z - circle.z) ** 2 < circle.r * circle.r);
}

function firstClear(obstacles: Obstacles, propose: () => Point): Point | null {
  for (let i = 0; i < PICKUP.attempts; i++) {
    const point = propose();
    if (isClear(obstacles, point.x, point.z)) return point;
  }
  return null;
}

function intersectionSites(town: Town, obstacles: Obstacles, random: Random): Point[] {
  const points: Point[] = [];
  for (const x of town.roadCentres) {
    for (const z of town.roadCentres) {
      const point = firstClear(obstacles, () => {
        const angle = random() * Math.PI * 2;
        const radius = PICKUP.intersectionOffset * (PICKUP.intersectionInner + (1 - PICKUP.intersectionInner) * random());
        return { x: x + Math.cos(angle) * radius, z: z + Math.sin(angle) * radius };
      });
      if (point) points.push(point);
    }
  }
  return points;
}

function roadSites(town: Town, obstacles: Obstacles, random: Random, blockCentres: readonly number[]): Point[] {
  const points: Point[] = [];
  const reach = TOWN.blockSize / 2 - PICKUP.segmentEnd;
  for (const road of town.roadCentres) {
    for (const centre of blockCentres) {
      for (const vertical of [true, false]) {
        const point = firstClear(obstacles, () => {
          const along = centre + (random() * 2 - 1) * reach;
          const lateral = road + (random() * 2 - 1) * PICKUP.laneOffset;
          return vertical ? { x: lateral, z: along } : { x: along, z: lateral };
        });
        if (point) points.push(point);
      }
    }
  }
  return points;
}

function blockSites(town: Town, obstacles: Obstacles, random: Random): Record<Site, Point[]> {
  const sites: Record<Site, Point[]> = { intersection: [], road: [], plaza: [], lot: [], park: [], alley: [] };
  const reach = TOWN.blockSize / 2 - PICKUP.blockEdge;
  const steps = Math.floor((2 * reach) / PICKUP.blockStep);
  for (const block of town.blocks) {
    const local = obstaclesNear(obstacles, block);
    const clear: Point[] = [];
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps; j++) {
        const x = block.x - reach + i * PICKUP.blockStep;
        const z = block.z - reach + j * PICKUP.blockStep;
        if (isClear(local, x, z)) clear.push({ x, z });
      }
    }
    sites[BLOCK_SITES[block.kind]].push(...shuffle(random, clear));
  }
  return sites;
}

function kindDeck(random: Random, count: number): PickupKind[] {
  const total = PICKUP_KINDS.reduce((sum, kind) => sum + PICKUP.weights[kind], 0);
  const shares = PICKUP_KINDS.map((kind) => {
    const exact = (count * PICKUP.weights[kind]) / total;
    return { kind, whole: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = count - shares.reduce((sum, share) => sum + share.whole, 0);
  for (const share of [...shares].sort((a, b) => b.rest - a.rest)) {
    if (left <= 0) break;
    share.whole += 1;
    left -= 1;
  }
  return shuffle(random, shares.flatMap((share) => Array.from({ length: share.whole }, () => share.kind)));
}

export function createPickups(town: Town, random: Random, keepClear: readonly Rect[]): Pickups {
  const blockCentres = [...new Set(town.blocks.map((block) => block.x))].sort((a, b) => a - b);
  const obstacles = obstaclesOf(town, keepClear);
  const pools = blockSites(town, obstacles, random);
  pools.intersection = shuffle(random, intersectionSites(town, obstacles, random));
  pools.road = shuffle(random, roadSites(town, obstacles, random, blockCentres));
  const chosen: Point[] = [];
  const fits = (point: Point): boolean => chosen.every((other) => Math.hypot(other.x - point.x, other.z - point.z) >= PICKUP.spacing);
  for (const site of SITES) {
    let taken = 0;
    for (const point of pools[site]) {
      if (taken >= PICKUP.quotas[site] || chosen.length >= PICKUP.count) break;
      if (!fits(point)) continue;
      chosen.push(point);
      taken += 1;
    }
  }
  for (const site of SITES) {
    for (const point of pools[site]) {
      if (chosen.length >= PICKUP.count) break;
      if (fits(point)) chosen.push(point);
    }
  }
  const kinds = kindDeck(random, chosen.length);
  const spots = chosen.map((point, i): PickupSpot => ({
    kind: kinds[i] ?? 'repair',
    x: point.x,
    y: slabHeightAt(town, point.x, point.z) + PICKUP.hover,
    z: point.z,
    available: true,
    respawn: 0,
  }));
  return { spots };
}

export function stepPickups(pickups: Pickups, grabbers: readonly Grabber[], dt: number): PickupGrab[] {
  const grabs: PickupGrab[] = [];
  for (const spot of pickups.spots) {
    if (!spot.available) {
      spot.respawn = Math.max(0, spot.respawn - dt);
      if (spot.respawn > 0) continue;
      spot.available = true;
    }
    let taker: Grabber | null = null;
    let nearest = Infinity;
    for (const grabber of grabbers) {
      const distance = Math.hypot(grabber.x - spot.x, grabber.z - spot.z);
      if (distance > PICKUP.grabRadius || distance >= nearest) continue;
      taker = grabber;
      nearest = distance;
    }
    if (!taker) continue;
    spot.available = false;
    spot.respawn = PICKUP.respawnSeconds;
    grabs.push({ grabber: taker.id, kind: spot.kind, x: spot.x, y: spot.y, z: spot.z });
  }
  return grabs;
}

export function nearestPickup(pickups: Pickups, x: number, z: number, kinds: readonly PickupKind[]): PickupSpot | null {
  let best: PickupSpot | null = null;
  let nearest = Infinity;
  for (const spot of pickups.spots) {
    if (!spot.available || !kinds.includes(spot.kind)) continue;
    const distance = Math.hypot(spot.x - x, spot.z - z);
    if (distance >= nearest) continue;
    best = spot;
    nearest = distance;
  }
  return best;
}

export const PICKUP_EFFECT = {
  repairShare: 0.4,
  armourStep: 0.2,
  armourMaxBonus: 0.6,
  timeSeconds: 8,
} as const;

export type PickupEffect =
  | { readonly kind: 'repair'; readonly healed: number }
  | { readonly kind: 'armour'; readonly armour: number; readonly gained: number }
  | { readonly kind: 'weapon'; readonly zone: keyof Loadout; readonly level: number; readonly gained: boolean }
  | { readonly kind: 'nitro' }
  | { readonly kind: 'time'; readonly seconds: number };

const WEAPON_ZONES: Readonly<Record<'ram' | 'blades' | 'spikes', keyof Loadout>> = { ram: 'front', blades: 'side', spikes: 'rear' };

export function applyPickup(car: Car, kind: PickupKind): PickupEffect {
  const racer = car.racer;
  if (kind === 'repair') {
    const before = racer.health;
    racer.health = Math.min(car.spec.health, racer.health + car.spec.health * PICKUP_EFFECT.repairShare);
    return { kind: 'repair', healed: racer.health - before };
  }
  if (kind === 'armour') {
    const before = racer.armour;
    racer.armour = Math.min(car.spec.armour + PICKUP_EFFECT.armourMaxBonus, racer.armour + PICKUP_EFFECT.armourStep);
    return { kind: 'armour', armour: racer.armour, gained: racer.armour - before };
  }
  if (kind === 'nitro') {
    car.state.boost = BOOST_FULL;
    return { kind: 'nitro' };
  }
  if (kind === 'time') return { kind: 'time', seconds: PICKUP_EFFECT.timeSeconds };
  const zone = WEAPON_ZONES[kind];
  const before = racer.loadout[zone];
  racer.loadout[zone] = Math.min(WEAPON_LEVELS, before + 1);
  return { kind: 'weapon', zone, level: racer.loadout[zone], gained: racer.loadout[zone] > before };
}

const ZONE_WEAPONS: Readonly<Record<keyof Loadout, string>> = { front: 'Ram', side: 'Blades', rear: 'Spikes' };

export function describePickup(effect: PickupEffect): string {
  if (effect.kind === 'repair') return Math.round(effect.healed) > 0 ? `Repair +${Math.round(effect.healed)}` : 'Repair maxed';
  if (effect.kind === 'armour') return effect.gained > 0 ? `Armour ×${effect.armour.toFixed(1)}` : 'Armour maxed';
  if (effect.kind === 'weapon') return effect.gained ? `${ZONE_WEAPONS[effect.zone]} level ${effect.level}` : `${ZONE_WEAPONS[effect.zone]} maxed`;
  if (effect.kind === 'nitro') return 'Nitro full';
  return `+${effect.seconds}s`;
}

export function grabbersOf(cars: readonly Car[]): Grabber[] {
  return cars.flatMap((car, id) => (car.racer.wrecked ? [] : [{ id, x: car.state.x, z: car.state.z }]));
}

export function resetPickups(pickups: Pickups): void {
  for (const spot of pickups.spots) {
    spot.available = true;
    spot.respawn = 0;
  }
}
