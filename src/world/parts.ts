import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface Part {
  readonly geometry: THREE.BufferGeometry;
  readonly colour: THREE.ColorRepresentation;
  readonly at?: readonly [number, number, number];
  readonly turn?: readonly [number, number, number];
}

export function part(geometry: THREE.BufferGeometry, colour: THREE.ColorRepresentation, at?: readonly [number, number, number], turn?: readonly [number, number, number]): Part {
  return { geometry, colour, ...(at ? { at } : {}), ...(turn ? { turn } : {}) };
}

export const box = (w: number, h: number, d: number): THREE.BufferGeometry => new THREE.BoxGeometry(w, h, d);

export const cylinder = (top: number, bottom: number, height: number, segments = 8): THREE.BufferGeometry => new THREE.CylinderGeometry(top, bottom, height, segments);

export function mergeParts(parts: readonly Part[]): THREE.BufferGeometry {
  const colour = new THREE.Color();
  const pieces = parts.map((piece) => {
    const geometry = piece.geometry.index ? piece.geometry.toNonIndexed() : piece.geometry.clone();
    if (piece.turn) geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...piece.turn)));
    if (piece.at) geometry.translate(...piece.at);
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
