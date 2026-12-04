import { REGION } from '../src/world/crowd-paint.ts';

export type Vec3 = readonly [number, number, number];

export interface Piece {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly joints: Uint16Array;
  readonly weights: Float32Array;
  readonly regions: Uint8Array;
  readonly indices: Uint32Array;
}

export const CUT = {
  headRise: 0.03,
  collarDrop: 0.035,
  collarHalfWidth: 0.085,
  collarRise: 1.5,
  armMargin: 0.035,
  armDrop: 0.17,
  sleeveShare: 0.42,
  wristInset: 0.02,
  waistRise: 0.07,
  kneeRise: 0.06,
  ankleRise: 0.035,
  irisCos: 0.86,
  cutClamp: 0.02,
  influences: 4,
  pupilCos: 0.965,
  weldGrid: 1e5,
} as const;

export const PUSH: Readonly<Record<number, number>> = {
  [REGION.top]: 0.007,
  [REGION.sleeve]: 0.004,
  [REGION.bottoms]: 0.008,
  [REGION.shin]: 0.005,
  [REGION.shoes]: 0.012,
};

export const SMOOTH = {
  regions: [REGION.top, REGION.sleeve, REGION.bottoms, REGION.shin] as readonly number[],
  iterations: 12,
  shrink: 0.5,
  inflate: -0.53,
} as const;

export const EMPHASIS = {
  head: 2.6,
  hands: 1.8,
  blend: 0.06,
} as const;

export interface Landmarks {
  readonly headY: number;
  readonly neckY: number;
  readonly shoulderX: number;
  readonly elbowX: number;
  readonly elbowY: number;
  readonly wristX: number;
  readonly wrist: Vec3;
  readonly waistY: number;
  readonly kneeY: number;
  readonly ankleY: number;
  readonly headCentre: Vec3;
}

export function landmarksOf(joint: (name: string) => Vec3): Landmarks {
  const head = joint('Head');
  const neck = joint('neck_01');
  const shoulder = joint('upperarm_l');
  const elbow = joint('lowerarm_l');
  const wrist = joint('hand_l');
  const pelvis = joint('pelvis');
  const knee = joint('calf_l');
  const ankle = joint('foot_l');
  return {
    headY: head[1],
    neckY: neck[1],
    shoulderX: Math.abs(shoulder[0]),
    elbowX: Math.abs(elbow[0]),
    elbowY: elbow[1],
    wristX: Math.abs(wrist[0]),
    wrist,
    waistY: pelvis[1] + CUT.waistRise,
    kneeY: knee[1],
    ankleY: ankle[1],
    headCentre: [head[0], head[1] + (head[1] - neck[1]), head[2]],
  };
}

export function isArm(p: Vec3, m: Landmarks): boolean {
  return Math.abs(p[0]) > m.shoulderX + CUT.armMargin && p[1] > m.elbowY - CUT.armDrop;
}

export const collarY = (ax: number, m: Landmarks): number => m.neckY - CUT.collarDrop + CUT.collarRise * CUT.collarDrop * (ax / CUT.collarHalfWidth) ** 2;

export const sleeveX = (m: Landmarks): number => m.shoulderX + CUT.sleeveShare * (m.elbowX - m.shoulderX);

export function bodyRegion(p: Vec3, m: Landmarks): number {
  const ax = Math.abs(p[0]);
  const y = p[1];
  if (isArm(p, m)) {
    if (ax > m.wristX - CUT.wristInset) return REGION.skin;
    if (ax > sleeveX(m)) return REGION.sleeve;
    return REGION.top;
  }
  if (y > m.neckY + CUT.headRise || y > collarY(ax, m)) return REGION.skin;
  if (y > m.waistY) return REGION.top;
  if (y > m.kneeY + CUT.kneeRise) return REGION.bottoms;
  if (y > m.ankleY + CUT.ankleRise) return REGION.shin;
  return REGION.shoes;
}

export type Field = (p: Vec3) => number;

export function cutFields(m: Landmarks): Field[] {
  return [
    (p) => p[1] - collarY(Math.abs(p[0]), m),
    (p) => p[1] - (m.neckY + CUT.headRise),
    (p) => p[1] - m.waistY,
    (p) => p[1] - (m.kneeY + CUT.kneeRise),
    (p) => p[1] - (m.ankleY + CUT.ankleRise),
    (p) => Math.abs(p[0]) - sleeveX(m),
    (p) => Math.abs(p[0]) - (m.wristX - CUT.wristInset),
  ];
}

export function eyeRegion(p: Vec3, centre: Vec3): number {
  const dx = p[0] - centre[0];
  const dy = p[1] - centre[1];
  const dz = p[2] - centre[2];
  const facing = dz / Math.max(1e-9, Math.hypot(dx, dy, dz));
  if (facing > CUT.pupilCos) return REGION.pupil;
  if (facing > CUT.irisCos) return REGION.iris;
  return REGION.sclera;
}

export function vec(array: Float32Array, i: number): Vec3 {
  return [array[i * 3] ?? 0, array[i * 3 + 1] ?? 0, array[i * 3 + 2] ?? 0];
}

export function triangleRegions(indices: Uint32Array, regions: Uint8Array): Uint8Array {
  const out = new Uint8Array(indices.length / 3);
  for (let t = 0; t < out.length; t++) {
    const a = regions[indices[t * 3] ?? 0] ?? 0;
    const b = regions[indices[t * 3 + 1] ?? 0] ?? 0;
    const c = regions[indices[t * 3 + 2] ?? 0] ?? 0;
    out[t] = b === c ? b : a;
  }
  return out;
}

export interface Split {
  readonly source: Uint32Array;
  readonly regions: Uint8Array;
  readonly seam: Uint8Array;
  readonly indices: Uint32Array;
}

export function splitByRegion(indices: Uint32Array, triRegions: Uint8Array, vertexCount: number): Split {
  const seen = new Map<number, number>();
  const source: number[] = [];
  const regions: number[] = [];
  const out = new Uint32Array(indices.length);
  const regionsOfVertex = new Array<Set<number>>(vertexCount);
  for (let i = 0; i < indices.length; i++) {
    const vertex = indices[i] ?? 0;
    const region = triRegions[Math.floor(i / 3)] ?? 0;
    const key = vertex * 256 + region;
    let index = seen.get(key);
    if (index === undefined) {
      index = source.length;
      seen.set(key, index);
      source.push(vertex);
      regions.push(region);
    }
    out[i] = index;
    (regionsOfVertex[vertex] ??= new Set<number>()).add(region);
  }
  const seam = new Uint8Array(source.length);
  source.forEach((vertex, i) => {
    seam[i] = (regionsOfVertex[vertex]?.size ?? 0) > 1 ? 1 : 0;
  });
  return { source: Uint32Array.from(source), regions: Uint8Array.from(regions), seam, indices: out };
}

export function pick(piece: Piece, source: Uint32Array, regions: Uint8Array, indices: Uint32Array): Piece {
  const n = source.length;
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const joints = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  source.forEach((from, i) => {
    positions.set(piece.positions.subarray(from * 3, from * 3 + 3), i * 3);
    normals.set(piece.normals.subarray(from * 3, from * 3 + 3), i * 3);
    joints.set(piece.joints.subarray(from * 4, from * 4 + 4), i * 4);
    weights.set(piece.weights.subarray(from * 4, from * 4 + 4), i * 4);
  });
  return { positions, normals, joints, weights, regions, indices };
}

export function weld(piece: Piece): Piece {
  const grid = CUT.weldGrid;
  const keyOf = (i: number): string => {
    const parts: number[] = [];
    for (let k = 0; k < 3; k++) parts.push(Math.round((piece.positions[i * 3 + k] ?? 0) * grid), Math.round((piece.normals[i * 3 + k] ?? 0) * 1000));
    return `${parts.join(',')}|${piece.regions[i] ?? 0}`;
  };
  const first = new Map<string, number>();
  const source: number[] = [];
  const remap = new Uint32Array(piece.regions.length);
  for (let i = 0; i < piece.regions.length; i++) {
    const key = keyOf(i);
    let index = first.get(key);
    if (index === undefined) {
      index = source.length;
      first.set(key, index);
      source.push(i);
    }
    remap[i] = index;
  }
  const indices = piece.indices.map((i) => remap[i] ?? 0);
  const kept = Uint32Array.from(source);
  return pick(piece, kept, Uint8Array.from(kept, (i) => piece.regions[i] ?? 0), indices);
}

export function regionSplit(piece: Piece, triRegions: Uint8Array = triangleRegions(piece.indices, piece.regions)): { readonly piece: Piece; readonly seam: Uint8Array } {
  const split = splitByRegion(piece.indices, triRegions, piece.regions.length);
  return { piece: pick(piece, split.source, split.regions, split.indices), seam: split.seam };
}

export function centroidRegions(piece: Piece, regionOf: (p: Vec3) => number): Uint8Array {
  const out = new Uint8Array(piece.indices.length / 3);
  for (let t = 0; t < out.length; t++) {
    const a = vec(piece.positions, piece.indices[t * 3] ?? 0);
    const b = vec(piece.positions, piece.indices[t * 3 + 1] ?? 0);
    const c = vec(piece.positions, piece.indices[t * 3 + 2] ?? 0);
    out[t] = regionOf([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
  }
  return out;
}

interface Grower {
  readonly positions: number[];
  readonly normals: number[];
  readonly joints: number[];
  readonly weights: number[];
  readonly regions: number[];
}

function blendInfluences(piece: Grower, a: number, b: number, t: number): void {
  const mix = new Map<number, number>();
  for (const [vertex, share] of [[a, 1 - t], [b, t]] as const) {
    for (let k = 0; k < CUT.influences; k++) {
      const joint = piece.joints[vertex * 4 + k] ?? 0;
      const weight = (piece.weights[vertex * 4 + k] ?? 0) * share;
      if (weight > 0) mix.set(joint, (mix.get(joint) ?? 0) + weight);
    }
  }
  const top = [...mix.entries()].sort((x, y) => y[1] - x[1]).slice(0, CUT.influences);
  const sum = top.reduce((total, [, weight]) => total + weight, 0) || 1;
  for (let k = 0; k < CUT.influences; k++) {
    const entry = top[k];
    piece.joints.push(entry ? entry[0] : 0);
    piece.weights.push(entry ? entry[1] / sum : 0);
  }
}

export function cutPiece(piece: Piece, field: Field): Piece {
  const grower: Grower = {
    positions: Array.from(piece.positions),
    normals: Array.from(piece.normals),
    joints: Array.from(piece.joints),
    weights: Array.from(piece.weights),
    regions: Array.from(piece.regions),
  };
  const values = Array.from({ length: piece.regions.length }, (_, i) => field(vec(piece.positions, i)));
  const made = new Map<string, number>();
  const between = (a: number, b: number): number => {
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const known = made.get(key);
    if (known !== undefined) return known;
    const fa = values[a] ?? 0;
    const fb = values[b] ?? 0;
    const t = Math.min(1 - CUT.cutClamp, Math.max(CUT.cutClamp, fa / (fa - fb)));
    const index = grower.regions.length;
    const normal: number[] = [];
    for (let k = 0; k < 3; k++) {
      grower.positions.push((grower.positions[a * 3 + k] ?? 0) * (1 - t) + (grower.positions[b * 3 + k] ?? 0) * t);
      normal.push((grower.normals[a * 3 + k] ?? 0) * (1 - t) + (grower.normals[b * 3 + k] ?? 0) * t);
    }
    const length = Math.hypot(normal[0] ?? 0, normal[1] ?? 0, normal[2] ?? 0) || 1;
    grower.normals.push(...normal.map((v) => v / length));
    blendInfluences(grower, a, b, t);
    grower.regions.push(grower.regions[a] ?? 0);
    values.push(0);
    made.set(key, index);
    return index;
  };
  const indices: number[] = [];
  for (let t = 0; t < piece.indices.length / 3; t++) {
    const tri = [piece.indices[t * 3] ?? 0, piece.indices[t * 3 + 1] ?? 0, piece.indices[t * 3 + 2] ?? 0];
    const side = tri.map((v) => (values[v] ?? 0) >= 0);
    const odd = side.findIndex((s, i) => s !== side[(i + 1) % 3] && s !== side[(i + 2) % 3]);
    if (odd < 0) {
      indices.push(...tri);
      continue;
    }
    const a = tri[odd] ?? 0;
    const b = tri[(odd + 1) % 3] ?? 0;
    const c = tri[(odd + 2) % 3] ?? 0;
    const ab = between(a, b);
    const ac = between(a, c);
    indices.push(a, ab, ac, ab, b, c, ab, c, ac);
  }
  return {
    positions: Float32Array.from(grower.positions),
    normals: Float32Array.from(grower.normals),
    joints: Uint16Array.from(grower.joints),
    weights: Float32Array.from(grower.weights),
    regions: Uint8Array.from(grower.regions),
    indices: Uint32Array.from(indices),
  };
}

export function neighbours(piece: Piece): Set<number>[] {
  const out = Array.from({ length: piece.regions.length }, () => new Set<number>());
  for (let t = 0; t < piece.indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = piece.indices[t + k] ?? 0;
      const b = piece.indices[t + ((k + 1) % 3)] ?? 0;
      out[a]?.add(b);
      out[b]?.add(a);
    }
  }
  return out;
}

function faceNormalSums(positions: Float32Array, indices: Uint32Array): Float32Array {
  const sums = new Float32Array(positions.length);
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] ?? 0;
    const b = indices[t + 1] ?? 0;
    const c = indices[t + 2] ?? 0;
    const pa = vec(positions, a);
    const pb = vec(positions, b);
    const pc = vec(positions, c);
    const u = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]] as const;
    const v = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]] as const;
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) sums[i * 3 + k] = (sums[i * 3 + k] ?? 0) + (n[k] ?? 0);
  }
  return sums;
}

export function smoothCloth(piece: Piece, seam: Uint8Array): Piece {
  const near = neighbours(piece);
  const free = piece.regions.map((region, i) => (SMOOTH.regions.includes(region) && !seam[i] ? 1 : 0));
  let positions = piece.positions.slice();
  const step = (factor: number): void => {
    const next = positions.slice();
    near.forEach((around, i) => {
      if (!free[i] || around.size === 0) return;
      for (let k = 0; k < 3; k++) {
        let mean = 0;
        for (const j of around) mean += positions[j * 3 + k] ?? 0;
        mean /= around.size;
        const here = positions[i * 3 + k] ?? 0;
        next[i * 3 + k] = here + factor * (mean - here);
      }
    });
    positions = next;
  };
  for (let i = 0; i < SMOOTH.iterations; i++) {
    step(SMOOTH.shrink);
    step(SMOOTH.inflate);
  }
  const normals = piece.normals.slice();
  const sums = faceNormalSums(positions, piece.indices);
  piece.regions.forEach((region, i) => {
    if (!SMOOTH.regions.includes(region)) return;
    const length = Math.hypot(sums[i * 3] ?? 0, sums[i * 3 + 1] ?? 0, sums[i * 3 + 2] ?? 0);
    if (length === 0) return;
    for (let k = 0; k < 3; k++) normals[i * 3 + k] = (sums[i * 3 + k] ?? 0) / length;
  });
  return { ...piece, positions, normals };
}

export function pushCloth(piece: Piece, seam: Uint8Array): Piece {
  const positions = piece.positions.slice();
  piece.regions.forEach((region, i) => {
    const push = seam[i] ? 0 : (PUSH[region] ?? 0);
    for (let k = 0; k < 3; k++) positions[i * 3 + k] = (positions[i * 3 + k] ?? 0) + (piece.normals[i * 3 + k] ?? 0) * push;
  });
  return { ...piece, positions };
}

const smooth = (edge0: number, edge1: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

export function emphasised(positions: Float32Array, m: Landmarks): Float32Array {
  const out = positions.slice();
  const c = m.headCentre;
  for (let i = 0; i < positions.length / 3; i++) {
    const p = vec(positions, i);
    const head = smooth(m.neckY - EMPHASIS.blend, m.neckY + EMPHASIS.blend, p[1]);
    const hand = smooth(m.wristX - EMPHASIS.blend, m.wristX + EMPHASIS.blend, Math.abs(p[0])) * (isArm(p, m) ? 1 : 0);
    const headScale = 1 + (EMPHASIS.head - 1) * head;
    const handScale = 1 + (EMPHASIS.hands - 1) * hand;
    const wrist: Vec3 = [Math.sign(p[0]) * Math.abs(m.wrist[0]), m.wrist[1], m.wrist[2]];
    for (let k = 0; k < 3; k++) {
      const headed = (c[k] ?? 0) + ((p[k] ?? 0) - (c[k] ?? 0)) * headScale;
      out[i * 3 + k] = (wrist[k] ?? 0) + (headed - (wrist[k] ?? 0)) * handScale;
    }
  }
  return out;
}

export function compact(piece: Piece, indices: Uint32Array): Piece {
  const remap = new Map<number, number>();
  const source: number[] = [];
  const out = new Uint32Array(indices.length);
  indices.forEach((vertex, i) => {
    let index = remap.get(vertex);
    if (index === undefined) {
      index = source.length;
      remap.set(vertex, index);
      source.push(vertex);
    }
    out[i] = index;
  });
  const kept = Uint32Array.from(source);
  return pick(piece, kept, Uint8Array.from(kept, (i) => piece.regions[i] ?? 0), out);
}

export function doubleSided(piece: Piece): Piece {
  const n = piece.regions.length;
  const positions = new Float32Array(n * 6);
  const normals = new Float32Array(n * 6);
  const joints = new Uint16Array(n * 8);
  const weights = new Float32Array(n * 8);
  const regions = new Uint8Array(n * 2);
  positions.set(piece.positions);
  positions.set(piece.positions, n * 3);
  normals.set(piece.normals);
  normals.set(piece.normals.map((v) => -v), n * 3);
  joints.set(piece.joints);
  joints.set(piece.joints, n * 4);
  weights.set(piece.weights);
  weights.set(piece.weights, n * 4);
  regions.set(piece.regions);
  regions.set(piece.regions, n);
  const indices = new Uint32Array(piece.indices.length * 2);
  indices.set(piece.indices);
  for (let t = 0; t < piece.indices.length / 3; t++) {
    const base = piece.indices.length + t * 3;
    indices[base] = (piece.indices[t * 3] ?? 0) + n;
    indices[base + 1] = (piece.indices[t * 3 + 2] ?? 0) + n;
    indices[base + 2] = (piece.indices[t * 3 + 1] ?? 0) + n;
  }
  return { positions, normals, joints, weights, regions, indices };
}

export function merge(pieces: readonly Piece[]): Piece {
  const vertices = pieces.reduce((sum, piece) => sum + piece.regions.length, 0);
  const triangles = pieces.reduce((sum, piece) => sum + piece.indices.length, 0);
  const out: Piece = {
    positions: new Float32Array(vertices * 3),
    normals: new Float32Array(vertices * 3),
    joints: new Uint16Array(vertices * 4),
    weights: new Float32Array(vertices * 4),
    regions: new Uint8Array(vertices),
    indices: new Uint32Array(triangles),
  };
  let v = 0;
  let t = 0;
  for (const piece of pieces) {
    out.positions.set(piece.positions, v * 3);
    out.normals.set(piece.normals, v * 3);
    out.joints.set(piece.joints, v * 4);
    out.weights.set(piece.weights, v * 4);
    out.regions.set(piece.regions, v);
    out.indices.set(piece.indices.map((i) => i + v), t);
    v += piece.regions.length;
    t += piece.indices.length;
  }
  return out;
}

export const SKIRT = {
  segments: 22,
  rings: 7,
  gap: 0.022,
  flare: 0.07,
  hemAboveKnee: 0.1,
  waistDrop: 0,
  thighShare: 0.85,
  thighCurve: 1.3,
  band: 0.03,
} as const;

export interface Girth {
  readonly halfWidth: number;
  readonly front: number;
  readonly back: number;
}

export interface SkirtJoints {
  readonly pelvis: number;
  readonly left: number;
  readonly right: number;
}

export function skirtPiece(m: Landmarks, girth: (y: number) => Girth, joints: SkirtJoints): Piece {
  const top = m.waistY - SKIRT.waistDrop;
  const hem = m.kneeY + SKIRT.hemAboveKnee;
  const rows = SKIRT.rings;
  const cols = SKIRT.segments;
  const n = rows * cols;
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const jointArray = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  const waist = girth(top);
  let widest: Girth = waist;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const y = top + (hem - top) * t;
    const measured = girth(y);
    widest = {
      halfWidth: Math.max(widest.halfWidth, measured.halfWidth),
      front: Math.max(widest.front, measured.front),
      back: Math.min(widest.back, measured.back),
    };
    const flare = SKIRT.flare * t * t;
    const rx = widest.halfWidth + SKIRT.gap + flare;
    const front = widest.front + SKIRT.gap + flare * 0.7;
    const back = widest.back - SKIRT.gap - flare * 0.7;
    const cz = (front + back) / 2;
    const rz = (front - back) / 2;
    const thigh = SKIRT.thighShare * Math.pow(Math.min(1, Math.max(0, (y - top) / (hem - top))), SKIRT.thighCurve);
    for (let c = 0; c < cols; c++) {
      const angle = (c / cols) * Math.PI * 2;
      const x = Math.sin(angle) * rx;
      const z = cz + Math.cos(angle) * rz;
      const i = r * cols + c;
      positions.set([x, y, z], i * 3);
      const nx = Math.sin(angle) / rx;
      const nz = Math.cos(angle) / rz;
      const length = Math.hypot(nx, nz);
      normals.set([nx / length, 0, nz / length], i * 3);
      const side = 0.5 + 0.5 * Math.sin(angle);
      jointArray.set([joints.pelvis, joints.left, joints.right, 0], i * 4);
      weights.set([1 - thigh, thigh * side, thigh * (1 - side), 0], i * 4);
    }
  }
  const indices: number[] = [];
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * cols + c;
      const b = r * cols + ((c + 1) % cols);
      const d = (r + 1) * cols + c;
      const e = (r + 1) * cols + ((c + 1) % cols);
      indices.push(a, d, b, b, d, e);
    }
  }
  return { positions, normals, joints: jointArray, weights, regions: new Uint8Array(n).fill(REGION.bottoms), indices: Uint32Array.from(indices) };
}

export function girthOf(positions: Float32Array, m: Landmarks, band: number): (y: number) => Girth {
  return (y) => {
    let halfWidth = 0;
    let front = -Infinity;
    let back = Infinity;
    for (let i = 0; i < positions.length / 3; i++) {
      const p = vec(positions, i);
      if (Math.abs(p[1] - y) > band || isArm(p, m)) continue;
      halfWidth = Math.max(halfWidth, Math.abs(p[0]));
      front = Math.max(front, p[2]);
      back = Math.min(back, p[2]);
    }
    return Number.isFinite(front) ? { halfWidth, front, back } : { halfWidth: 0.15, front: 0.1, back: -0.1 };
  };
}
