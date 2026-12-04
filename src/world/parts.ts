import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type Vec3 = readonly [number, number, number];

export type Profile = readonly (readonly [number, number])[];

export interface Part {
  readonly geometry: THREE.BufferGeometry;
  readonly colour: THREE.ColorRepresentation;
  readonly at?: Vec3;
  readonly turn?: Vec3;
}

export const SHAPES = {
  capRings: 3,
  eggRings: 8,
} as const;

export function part(geometry: THREE.BufferGeometry, colour: THREE.ColorRepresentation, at?: Vec3, turn?: Vec3): Part {
  return { geometry, colour, ...(at ? { at } : {}), ...(turn ? { turn } : {}) };
}

export const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);

export const cylinder = (top: number, bottom: number, height: number, segments = 8): THREE.BufferGeometry => new THREE.CylinderGeometry(top, bottom, height, segments);

export const ellipsoid = (rx: number, ry: number, rz: number, segments: number, rings: number): THREE.BufferGeometry => new THREE.SphereGeometry(1, segments, rings).scale(rx, ry, rz);

export function lathe(profile: Profile, segments: number, phiStart = 0, phiLength = Math.PI * 2): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
    phiStart,
    phiLength,
  );
}

export function capsuleProfile(top: number, bottom: number, length: number, capRings: number = SHAPES.capRings): Profile {
  const tangent = Math.asin(clampUnit((bottom - top) / length));
  const points: [number, number][] = [];
  for (let i = 0; i <= capRings; i++) {
    const angle = -Math.PI / 2 + ((tangent + Math.PI / 2) * i) / capRings;
    points.push([bottom * Math.cos(angle), -length + bottom * Math.sin(angle)]);
  }
  for (let i = 0; i <= capRings; i++) {
    const angle = tangent + ((Math.PI / 2 - tangent) * i) / capRings;
    points.push([top * Math.cos(angle), top * Math.sin(angle)]);
  }
  return points;
}

export const capsule = (top: number, bottom: number, length: number, segments: number, capRings: number = SHAPES.capRings): THREE.BufferGeometry => lathe(capsuleProfile(top, bottom, length, capRings), segments);

export function eggProfile(width: number, height: number, swell: number, rings: number = SHAPES.eggRings): Profile {
  const points: [number, number][] = [];
  for (let i = 0; i <= rings; i++) {
    const t = -Math.PI / 2 + (Math.PI * i) / rings;
    points.push([width * Math.cos(t) * (1 + swell * Math.sin(t)), height * Math.sin(t)]);
  }
  return points;
}

export const egg = (width: number, height: number, depth: number, swell: number, segments: number, rings: number = SHAPES.eggRings): THREE.BufferGeometry =>
  lathe(eggProfile(width, height, swell, rings), segments).scale(1, 1, depth / width);

function clampUnit(value: number): number {
  return Math.min(1, Math.max(-1, value));
}

function turned(geometry: THREE.BufferGeometry, turn: Vec3 | undefined, at: Vec3 | undefined): THREE.BufferGeometry {
  if (turn) geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)));
  if (at) geometry.translate(...at);
  return geometry;
}

export function bake(piece: Part): THREE.BufferGeometry {
  const geometry = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone();
  return turned(geometry, piece.turn, piece.at);
}

export function placed(parts: readonly Part[], at: Vec3, turn?: Vec3): Part[] {
  return parts.map((piece) => part(turned(bake(piece), turn, at), piece.colour));
}

export function mergeParts(parts: readonly Part[]): THREE.BufferGeometry {
  const colour = new THREE.Color();
  const pieces = parts.map((piece) => {
    const geometry = bake(piece);
    colour.set(piece.colour);
    const count = geometry.getAttribute('position').count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colours.set([colour.r, colour.g, colour.b], i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    return geometry;
  });
  const merged = mergeGeometries(pieces);
  if (!merged) throw new Error('parts could not be merged');
  merged.computeBoundingSphere();
  return merged;
}

function vertexCount(parts: readonly Part[]): number {
  return parts.reduce((sum, piece) => sum + (piece.geometry.index ? piece.geometry.index.count : piece.geometry.getAttribute('position').count), 0);
}

export function variantGeometry(shared: readonly Part[], variants: readonly (readonly Part[])[], tuck: Vec3): THREE.BufferGeometry {
  const merged = mergeParts([...shared, ...variants.flat()]);
  const real = merged.getAttribute('position');
  const base = new Float32Array(real.array);
  let start = vertexCount(shared);
  const targets = variants.map((variant) => {
    const end = start + vertexCount(variant);
    const delta = new Float32Array(base.length);
    for (let i = start; i < end; i++) {
      for (let axis = 0; axis < 3; axis++) {
        const value = real.getComponent(i, axis);
        const tucked = tuck[axis] ?? 0;
        delta[i * 3 + axis] = value - tucked;
        base[i * 3 + axis] = tucked;
      }
    }
    start = end;
    return new THREE.BufferAttribute(delta, 3);
  });
  merged.setAttribute('position', new THREE.BufferAttribute(base, 3));
  merged.morphAttributes.position = targets;
  merged.morphTargetsRelative = true;
  merged.computeBoundingSphere();
  return merged;
}
