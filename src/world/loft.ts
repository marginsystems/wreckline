import * as THREE from 'three';
import { LoftGeometry } from 'three/addons/geometries/LoftGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export interface Section {
  readonly halfWidth: number;
  readonly bottom: number;
  readonly shoulder: number;
  readonly top: number;
  readonly tuck: number;
  readonly tumble: number;
  readonly crown: number;
  readonly lowerPower: number;
  readonly upperPower: number;
}

export interface RingSteps {
  readonly lower: number;
  readonly upper: number;
}

export type Point2 = readonly [number, number];

export type Profile = readonly Point2[];

export const LOFT = {
  search: 30,
  roundedBoxSegments: 1,
  lensWidthSegments: 12,
  lensHeightSegments: 7,
} as const;

const ease = (value: number, power: number): number => Math.max(0, value) ** (2 / power);

const signedEase = (value: number, power: number): number => Math.sign(value) * ease(Math.abs(value), power);

export function sectionPoint(section: Section, angle: number): Point2 {
  if (angle <= 0) {
    const s = ease(-Math.sin(angle), section.lowerPower);
    const c = ease(Math.cos(angle), section.lowerPower);
    return [c * (section.halfWidth - section.tuck * s), section.shoulder - (section.shoulder - section.bottom) * s];
  }
  const s = ease(Math.sin(angle), section.upperPower);
  const c = ease(Math.cos(angle), section.upperPower);
  const x = c * (section.halfWidth - section.tumble * s);
  const across = section.halfWidth > 0 ? x / section.halfWidth : 0;
  return [x, section.shoulder + (section.top - section.shoulder) * s - section.crown * across * across * s];
}

export function rightHalf(section: Section, steps: RingSteps): Point2[] {
  const points: Point2[] = [];
  for (let i = 0; i <= steps.lower; i++) points.push(sectionPoint(section, -Math.PI / 2 + (Math.PI / 2) * (i / steps.lower)));
  for (let i = 1; i <= steps.upper; i++) points.push(sectionPoint(section, (Math.PI / 2) * (i / steps.upper)));
  return points;
}

export function sectionRing(section: Section, z: number, steps: RingSteps): THREE.Vector3[] {
  const half = rightHalf(section, steps);
  const ring = half.map(([x, y]) => new THREE.Vector3(x, y, z));
  for (const [x, y] of half.slice(1, -1).reverse()) ring.push(new THREE.Vector3(-x, y, z));
  return ring;
}

function solve(low: number, high: number, value: (angle: number) => number, target: number): number {
  let from = low, to = high;
  for (let i = 0; i < LOFT.search; i++) {
    const mid = (from + to) / 2;
    if (value(mid) < target) from = mid;
    else to = mid;
  }
  return (from + to) / 2;
}

export function sideAt(section: Section, y: number): number {
  const angle = solve(-Math.PI / 2, Math.PI / 2, (a) => sectionPoint(section, a)[1], y);
  return sectionPoint(section, angle)[0];
}

export function topAt(section: Section, x: number): number {
  const angle = solve(0, Math.PI / 2, (a) => -sectionPoint(section, a)[0], -x);
  return sectionPoint(section, angle)[1];
}

export function loft(rings: readonly (readonly THREE.Vector3[])[], caps = true): THREE.BufferGeometry {
  return new LoftGeometry(rings.map((ring) => [...ring]), { closed: true, capStart: caps, capEnd: caps });
}

export function roundProfile(width: number, height: number, sides: number, power: number): Profile {
  const points: Point2[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (Math.PI * 2 * i) / sides;
    points.push([(signedEase(Math.cos(angle), power) * width) / 2, (signedEase(Math.sin(angle), power) * height) / 2]);
  }
  return points;
}

export function sweep(path: readonly THREE.Vector3[], profile: Profile, up: THREE.Vector3): THREE.BufferGeometry {
  const tangent = new THREE.Vector3(), lift = new THREE.Vector3(), right = new THREE.Vector3();
  const rings = path.map((point, i) => {
    const before = path[Math.max(0, i - 1)] ?? point;
    const after = path[Math.min(path.length - 1, i + 1)] ?? point;
    tangent.subVectors(after, before).normalize();
    lift.copy(up).addScaledVector(tangent, -up.dot(tangent)).normalize();
    right.crossVectors(lift, tangent);
    return profile.map(([a, b]) => point.clone().addScaledVector(right, a).addScaledVector(lift, b));
  });
  return loft(rings);
}

export function smoothCurve(points: readonly Point2[]): (x: number) => number {
  const knots = points.filter((point, i) => i === 0 || point[0] > (points[i - 1]?.[0] ?? -Infinity));
  const secants = knots.slice(1).map((point, i) => {
    const previous = knots[i] ?? point;
    return (point[1] - previous[1]) / (point[0] - previous[0]);
  });
  const tangents = knots.map((_, i) => {
    const before = secants[i - 1], after = secants[i];
    if (before === undefined) return after ?? 0;
    if (after === undefined) return before;
    return before * after <= 0 ? 0 : (before + after) / 2;
  });
  secants.forEach((secant, i) => {
    const a = tangents[i] ?? 0, b = tangents[i + 1] ?? 0;
    if (secant === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      return;
    }
    const alpha = a / secant, beta = b / secant;
    const size = alpha * alpha + beta * beta;
    if (size > 9) {
      const tau = 3 / Math.sqrt(size);
      tangents[i] = tau * alpha * secant;
      tangents[i + 1] = tau * beta * secant;
    }
  });
  return (x) => {
    const first = knots[0], last = knots[knots.length - 1];
    if (!first || !last) return 0;
    if (x <= first[0]) return first[1];
    if (x >= last[0]) return last[1];
    let i = 0;
    while (i < knots.length - 2 && x > (knots[i + 1]?.[0] ?? Infinity)) i++;
    const [x0, y0] = knots[i] ?? first, [x1, y1] = knots[i + 1] ?? last;
    const h = x1 - x0, u = (x - x0) / h;
    const m0 = (tangents[i] ?? 0) * h, m1 = (tangents[i + 1] ?? 0) * h;
    const u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * m1;
  };
}

export function roundedBox(width: number, height: number, depth: number, radius: number): THREE.BufferGeometry {
  return new RoundedBoxGeometry(width, height, depth, LOFT.roundedBoxSegments, radius);
}

export function lens(width: number, height: number, depth: number): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, LOFT.lensWidthSegments, LOFT.lensHeightSegments);
  geometry.scale(width / 2, height / 2, depth / 2);
  return geometry;
}

export function lathe(profile: Profile, segments: number): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
  geometry.rotateZ(Math.PI / 2);
  return geometry;
}
