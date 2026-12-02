import { PROPS, propFootprint, type PropKind } from './props.ts';

export const TOWN = {
  blockSize: 56,
  road: 14,
  inset: 3.5,
  curb: 0.16,
  alley: 7,
  wallHeight: 6,
  wallThickness: 2,
  lampSpacing: 16,
  propEdge: 1.4,
  parkedChance: 0.35,
  parkedSpacing: 7,
  parkedFromCurb: 1.6,
  spawnClearance: 26,
  treeSpacing: 9,
  minStorey: 2,
  maxStorey: 9,
  storeyHeight: 3.2,
  seed: 1999,
} as const;

export type BlockKind = 'buildings' | 'park' | 'lot' | 'plaza';

export const LAYOUT: readonly (readonly BlockKind[])[] = [
  ['buildings', 'buildings', 'lot', 'buildings', 'buildings'],
  ['buildings', 'park', 'buildings', 'buildings', 'lot'],
  ['buildings', 'buildings', 'plaza', 'buildings', 'buildings'],
  ['lot', 'buildings', 'buildings', 'park', 'buildings'],
  ['buildings', 'buildings', 'buildings', 'buildings', 'buildings'],
];

export interface Rect {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
}

export interface Block extends Rect {
  readonly kind: BlockKind;
}

export interface Building extends Rect {
  readonly h: number;
  readonly tint: number;
}

export interface Wall extends Rect {
  readonly h: number;
}

export interface Slab extends Rect {
  readonly kind: 'sidewalk' | 'grass';
}

export interface Ramp {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly length: number;
  readonly width: number;
  readonly height: number;
}

export interface Pillar {
  readonly kind: 'tree' | 'fountain';
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly height: number;
}

export interface PropPlacement {
  readonly kind: PropKind;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface Spawn {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface Town {
  readonly size: number;
  readonly roadCentres: readonly number[];
  readonly blocks: readonly Block[];
  readonly slabs: readonly Slab[];
  readonly buildings: readonly Building[];
  readonly walls: readonly Wall[];
  readonly ramps: readonly Ramp[];
  readonly pillars: readonly Pillar[];
  readonly props: readonly PropPlacement[];
  readonly spawn: Spawn;
}

export type Random = () => number;

export function createRandom(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pitch = (): number => TOWN.blockSize + TOWN.road;

export const townSize = (): number => LAYOUT.length * pitch() + TOWN.road;

export function blockCentre(index: number): number {
  return -townSize() / 2 + TOWN.road + TOWN.blockSize / 2 + index * pitch();
}

export function roadCentre(index: number): number {
  return -townSize() / 2 + TOWN.road / 2 + index * pitch();
}

export const insideRect = (rect: Rect, x: number, z: number, margin = 0): boolean =>
  Math.abs(x - rect.x) <= rect.w / 2 + margin && Math.abs(z - rect.z) <= rect.d / 2 + margin;

interface Builder {
  readonly random: Random;
  readonly slabs: Slab[];
  readonly buildings: Building[];
  readonly ramps: Ramp[];
  readonly pillars: Pillar[];
  readonly props: PropPlacement[];
}

const pick = <T>(random: Random, items: readonly T[], fallback: T): T => items[Math.floor(random() * items.length)] ?? fallback;

function edgeProps(b: Builder, block: Block, extras: readonly PropKind[]): void {
  const half = TOWN.blockSize / 2 - TOWN.propEdge;
  const count = Math.floor(TOWN.blockSize / TOWN.lampSpacing);
  const sides: readonly (readonly [number, number, number, number, number])[] = [
    [1, 0, 0, 1, Math.PI / 2],
    [-1, 0, 0, 1, Math.PI / 2],
    [0, 1, 1, 0, 0],
    [0, -1, 1, 0, 0],
  ];
  for (const [nx, nz, tx, tz, yaw] of sides) {
    for (let i = 0; i <= count; i++) {
      const along = -half + 2 + (i * (2 * half - 4)) / count;
      const x = block.x + nx * half + tx * along;
      const z = block.z + nz * half + tz * along;
      b.props.push({ kind: 'lamp', x, z, yaw });
      if (i === count) continue;
      const between = along + (2 * half - 4) / count / 2;
      b.props.push({ kind: pick(b.random, extras, 'bin'), x: block.x + nx * half + tx * between, z: block.z + nz * half + tz * between, yaw });
    }
  }
}

function buildingBlock(b: Builder, block: Block): void {
  b.slabs.push({ kind: 'sidewalk', x: block.x, z: block.z, w: block.w, d: block.d });
  edgeProps(b, block, ['hydrant', 'bin', 'mailbox', 'bench', 'bin']);
  const inner = TOWN.blockSize - 2 * TOWN.inset;
  const alleyAt = (): number | null => (b.random() < 0.7 ? (b.random() - 0.5) * inner * 0.3 : null);
  const alleyX = alleyAt();
  const alleyZ = alleyAt();
  const cuts = (at: number | null): readonly (readonly [number, number])[] =>
    at === null ? [[-inner / 2, inner / 2]] : [[-inner / 2, at - TOWN.alley / 2], [at + TOWN.alley / 2, inner / 2]];
  for (const [x0, x1] of cuts(alleyX)) {
    for (const [z0, z1] of cuts(alleyZ)) {
      const storeys = TOWN.minStorey + Math.floor(b.random() * (TOWN.maxStorey - TOWN.minStorey + 1));
      b.buildings.push({ x: block.x + (x0 + x1) / 2, z: block.z + (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: storeys * TOWN.storeyHeight, tint: b.random() });
    }
  }
  const kinds: readonly PropKind[] = ['crate', 'barrel', 'bin', 'crate'];
  for (let i = 0; i < 4; i++) {
    const along = (b.random() - 0.5) * (inner - 6);
    const yaw = b.random() * Math.PI;
    const kind = pick(b.random, kinds, 'crate');
    if (alleyX !== null) b.props.push({ kind, x: block.x + alleyX, z: block.z + along, yaw });
    else if (alleyZ !== null) b.props.push({ kind, x: block.x + along, z: block.z + alleyZ, yaw });
  }
}

function parkBlock(b: Builder, block: Block): void {
  b.slabs.push({ kind: 'grass', x: block.x, z: block.z, w: block.w, d: block.d });
  edgeProps(b, block, ['bench', 'bin', 'bench']);
  const half = TOWN.blockSize / 2 - 6;
  for (let x = -half; x <= half; x += TOWN.treeSpacing) {
    for (let z = -half; z <= half; z += TOWN.treeSpacing) {
      if (b.random() < 0.45) continue;
      const jx = (b.random() - 0.5) * 3, jz = (b.random() - 0.5) * 3;
      b.pillars.push({ kind: 'tree', x: block.x + x + jx, z: block.z + z + jz, radius: 0.35, height: 5 + b.random() * 4 });
    }
  }
}

function lotBlock(b: Builder, block: Block): void {
  const rows = [-14, -4, 6, 16];
  for (const row of rows) {
    for (let x = -22; x <= 22; x += 3.4) {
      if (b.random() < 0.5) continue;
      b.props.push({ kind: 'parked', x: block.x + x, z: block.z + row, yaw: b.random() < 0.5 ? 0 : Math.PI });
    }
  }
  for (let i = 0; i < 10; i++) {
    b.props.push({ kind: pick(b.random, ['crate', 'barrel', 'cone'], 'crate'), x: block.x - 24 + b.random() * 48, z: block.z - 25 + b.random() * 4, yaw: b.random() * Math.PI });
  }
  b.ramps.push({ x: block.x, z: block.z + 24, yaw: Math.PI / 2, length: 9, width: 5, height: 1.8 });
}

function plazaBlock(b: Builder, block: Block): void {
  b.pillars.push({ kind: 'fountain', x: block.x, z: block.z, radius: 4.5, height: 1.1 });
  b.ramps.push({ x: block.x - 16, z: block.z, yaw: 0, length: 10, width: 6, height: 2.4 });
  b.ramps.push({ x: block.x + 16, z: block.z, yaw: Math.PI, length: 10, width: 6, height: 2.4 });
  b.ramps.push({ x: block.x, z: block.z - 18, yaw: Math.PI / 2, length: 8, width: 5, height: 1.6 });
  for (let ring = 0; ring < 12; ring++) {
    const angle = (ring / 12) * Math.PI * 2;
    b.props.push({ kind: ring % 3 === 0 ? 'barrel' : 'cone', x: block.x + Math.cos(angle) * 8, z: block.z + Math.sin(angle) * 8, yaw: angle });
  }
  for (let i = 0; i < 8; i++) {
    b.props.push({ kind: 'crate', x: block.x + 18 + (i % 2) * 1.1, z: block.z - 20 + Math.floor(i / 2) * 1.1, yaw: 0 });
  }
}

function roadProps(b: Builder, spawn: Spawn): void {
  const count = LAYOUT.length;
  const half = TOWN.blockSize / 2 - 4;
  for (let road = 0; road <= count; road++) {
    for (let block = 0; block < count; block++) {
      for (const along of [-1, 1]) {
        for (let s = -half; s <= half; s += TOWN.parkedSpacing) {
          if (b.random() > TOWN.parkedChance) continue;
          const offset = along * (TOWN.road / 2 - TOWN.parkedFromCurb);
          const vertical = b.random() < 0.5;
          const x = vertical ? roadCentre(road) + offset : blockCentre(block) + s;
          const z = vertical ? blockCentre(block) + s : roadCentre(road) + offset;
          if (Math.hypot(x - spawn.x, z - spawn.z) < TOWN.spawnClearance) continue;
          if (Math.abs(x) > townSize() / 2 - 4 || Math.abs(z) > townSize() / 2 - 4) continue;
          b.props.push({ kind: 'parked', x, z, yaw: vertical ? 0 : Math.PI / 2 });
        }
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const x = roadCentre(1 + Math.floor(b.random() * (count - 1)));
    const z = roadCentre(1 + Math.floor(b.random() * (count - 1)));
    if (Math.hypot(x - spawn.x, z - spawn.z) < TOWN.spawnClearance) continue;
    for (let c = 0; c < 6; c++) {
      const angle = (c / 6) * Math.PI * 2;
      b.props.push({ kind: 'cone', x: x + Math.cos(angle) * 3, z: z + Math.sin(angle) * 3, yaw: 0 });
    }
  }
}

function overlapsSolid(b: Builder, placement: PropPlacement): boolean {
  const reach = propFootprint(PROPS[placement.kind]);
  if (b.buildings.some((building) => insideRect(building, placement.x, placement.z, reach))) return true;
  if (b.ramps.some((ramp) => Math.hypot(placement.x - ramp.x, placement.z - ramp.z) < ramp.length / 2 + reach + 1)) return true;
  return b.pillars.some((pillar) => Math.hypot(placement.x - pillar.x, placement.z - pillar.z) < pillar.radius + reach + 0.3);
}

function separate(props: readonly PropPlacement[]): PropPlacement[] {
  const kept: PropPlacement[] = [];
  for (const prop of props) {
    const reach = propFootprint(PROPS[prop.kind]);
    if (kept.some((other) => Math.hypot(other.x - prop.x, other.z - prop.z) < reach + propFootprint(PROPS[other.kind]) + 0.1)) continue;
    kept.push(prop);
  }
  return kept;
}

export function buildTown(seed: number = TOWN.seed): Town {
  const b: Builder = { random: createRandom(seed), slabs: [], buildings: [], ramps: [], pillars: [], props: [] };
  const blocks: Block[] = [];
  LAYOUT.forEach((row, rowIndex) => {
    row.forEach((kind, column) => {
      blocks.push({ kind, x: blockCentre(column), z: blockCentre(rowIndex), w: TOWN.blockSize, d: TOWN.blockSize });
    });
  });
  for (const block of blocks) {
    if (block.kind === 'buildings') buildingBlock(b, block);
    else if (block.kind === 'park') parkBlock(b, block);
    else if (block.kind === 'lot') lotBlock(b, block);
    else plazaBlock(b, block);
  }
  const centre = Math.floor(LAYOUT.length / 2);
  const spawn: Spawn = { x: roadCentre(centre), z: blockCentre(centre) - TOWN.blockSize / 2, yaw: 0 };
  roadProps(b, spawn);
  const size = townSize();
  const half = size / 2;
  const t = TOWN.wallThickness;
  const walls: Wall[] = [
    { x: 0, z: half + t / 2, w: size + 2 * t, d: t, h: TOWN.wallHeight },
    { x: 0, z: -half - t / 2, w: size + 2 * t, d: t, h: TOWN.wallHeight },
    { x: half + t / 2, z: 0, w: t, d: size, h: TOWN.wallHeight },
    { x: -half - t / 2, z: 0, w: t, d: size, h: TOWN.wallHeight },
  ];
  const props = separate(b.props.filter((placement) => !overlapsSolid(b, placement)));
  const roadCentres = Array.from({ length: LAYOUT.length + 1 }, (_, i) => roadCentre(i));
  return { size, roadCentres, blocks, slabs: b.slabs, buildings: b.buildings, walls, ramps: b.ramps, pillars: b.pillars, props, spawn };
}

export function slabHeightAt(town: Town, x: number, z: number): number {
  return town.slabs.some((slab) => insideRect(slab, x, z)) ? TOWN.curb : 0;
}
