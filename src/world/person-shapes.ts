import * as THREE from 'three';
import { capsule, cylinder, egg, ellipsoid, lathe, part, placed, type Part, type Profile, type Vec3 } from './parts.ts';

export type HairStyle = 'crop' | 'bob' | 'bun' | 'ponytail';

export const HAIR_STYLES: readonly HairStyle[] = ['crop', 'bob', 'bun', 'ponytail'];

export const BODY = {
  shoulderX: 0.215,
  shoulderY: 1.4,
  hipX: 0.095,
  hipY: 0.92,
  segments: { body: 16, head: 18, limb: 14, small: 12 },
  head: {
    centre: 1.625,
    width: 0.124,
    height: 0.133,
    depth: 0.134,
    swell: 0.09,
    rings: 10,
    neck: { top: 0.05, bottom: 0.058, height: 0.13, y: 1.49 },
    nose: { radius: 0.024, scale: [0.72, 1.15, 1.25] as Vec3, at: [0, 1.607, 0.128] as Vec3, rings: 6, droop: 0.4 },
    ear: { radius: 0.034, scale: [0.45, 1, 0.72] as Vec3, at: [0.125, 1.615, -0.008] as Vec3, rings: 6 },
    eye: { radius: 0.018, at: [0.045, 1.645, 0.118] as Vec3, rings: 4 },
    brow: { radius: 0.008, length: 0.036, at: [0.046, 1.678, 0.117] as Vec3, tilt: 0.18, rings: 1 },
  },
  hair: {
    crop: { width: 0.131, height: 0.137, depth: 0.1415, swell: 0.09, at: [0, 0.016, -0.018] as Vec3, tilt: -0.12 },
    bob: {
      profile: [
        [0, -0.072],
        [0.09, -0.085],
        [0.134, -0.076],
        [0.147, -0.04],
        [0.15, 0],
        [0.146, 0.05],
        [0.13, 0.098],
        [0.097, 0.136],
        [0.05, 0.155],
        [0, 0.159],
      ] as Profile,
      depth: 0.8,
      at: [0, 0, -0.04] as Vec3,
      fringe: { radii: [0.1, 0.034, 0.05] as Vec3, at: [0, 0.085, 0.085] as Vec3, tilt: -0.5 },
    },
    bun: { radius: 0.062, at: [0, 0.08, -0.152] as Vec3, rings: 8 },
    ponytail: {
      tie: { radius: 0.03, at: [0, 0.03, -0.158] as Vec3, rings: 8 },
      tail: { top: 0.046, bottom: 0.022, length: 0.2, at: [0, 0.02, -0.168] as Vec3, swing: 0.35 },
    },
  },
  cap: {
    dome: { radii: [0.136, 0.13, 0.147] as Vec3, at: [0, 0.046, -0.008] as Vec3, rings: 7 },
    band: { radius: 0.137, height: 0.024, depth: 1.08, at: [0, 0.056, -0.008] as Vec3 },
    peak: { radius: 0.115, thickness: 0.016, depth: 0.95, at: [0, 0.046, 0.07] as Vec3, droop: 0.16 },
    button: { radius: 0.02, at: [0, 0.174, -0.008] as Vec3, rings: 4 },
  },
  torso: {
    profile: [
      [0, 0.94],
      [0.16, 0.94],
      [0.166, 0.975],
      [0.177, 0.982],
      [0.178, 0.996],
      [0.162, 1.006],
      [0.15, 1.05],
      [0.158, 1.12],
      [0.186, 1.2],
      [0.204, 1.27],
      [0.206, 1.32],
      [0.195, 1.375],
      [0.168, 1.42],
      [0.12, 1.455],
      [0.075, 1.47],
      [0, 1.475],
    ] as Profile,
    depth: 0.66,
    chestY: 1.3,
    waistY: 1.05,
    belt: { top: 0.172, bottom: 0.17, height: 0.05, y: 0.95, depth: 0.7 },
    buckle: { size: [0.045, 0.034, 0.014] as Vec3, at: [0, 0.952, 0.121] as Vec3 },
    collar: { radius: 0.074, tube: 0.017, tubeSides: 6, depth: 0.9, y: 1.47 },
    sleeve: {
      profile: [
        [0, 0.04],
        [0.05, 0.036],
        [0.079, 0.016],
        [0.09, -0.015],
        [0.088, -0.074],
        [0.095, -0.082],
        [0.095, -0.094],
        [0.072, -0.1],
        [0, -0.1],
      ] as Profile,
      spread: 0.07,
    },
  },
  skirt: {
    profile: [
      [0, 0.63],
      [0.25, 0.565],
      [0.275, 0.565],
      [0.276, 0.585],
      [0.236, 0.76],
      [0.208, 0.9],
      [0.182, 0.965],
      [0, 0.985],
    ] as Profile,
    depth: 0.85,
  },
  arm: {
    upper: { top: 0.058, bottom: 0.047, length: 0.28 },
    fore: { top: 0.047, bottom: 0.038, length: 0.25 },
    bend: 0.15,
    hand: { radii: [0.04, 0.062, 0.052] as Vec3, reach: 0.055, rings: 6 },
    thumb: { top: 0.017, bottom: 0.015, length: 0.035, at: [0, 0.012, 0.04] as Vec3, angle: -0.6, rings: 2 },
    cuff: { top: 0.05, bottom: 0.052, height: 0.035, back: 0.015 },
  },
  leg: {
    hip: { radii: [0.108, 0.1, 0.112] as Vec3, y: -0.01, rings: 8 },
    thigh: { top: 0.094, bottom: 0.068, length: 0.4, y: -0.03 },
    shin: { top: 0.068, bottom: 0.054, length: 0.36, y: -0.43 },
    cuff: { top: 0.062, bottom: 0.065, height: 0.035, y: -0.79 },
    shoe: { radii: [0.058, 0.05, 0.125] as Vec3, at: [0, -0.872, 0.045] as Vec3, rings: 8 },
    sole: { radii: [0.066, 0.142] as const, thickness: 0.024, at: [0, -0.908, 0.045] as Vec3 },
    boot: { top: 0.066, bottom: 0.07, height: 0.15, y: -0.8, lip: { top: 0.072, bottom: 0.072, height: 0.022, y: -0.725 } },
  },
} as const;

export interface HeadColours {
  readonly skin: THREE.ColorRepresentation;
  readonly ink: THREE.ColorRepresentation;
}

export interface TorsoColours {
  readonly shirt: THREE.ColorRepresentation;
  readonly collar: THREE.ColorRepresentation;
  readonly belt: THREE.ColorRepresentation;
  readonly buckle: THREE.ColorRepresentation;
}

export interface ArmColours {
  readonly sleeve: THREE.ColorRepresentation;
  readonly hand: THREE.ColorRepresentation;
  readonly cuff: THREE.ColorRepresentation | null;
}

export interface LegColours {
  readonly trousers: THREE.ColorRepresentation;
  readonly shoe: THREE.ColorRepresentation;
  readonly sole: THREE.ColorRepresentation;
  readonly boot: THREE.ColorRepresentation | null;
}

const S = BODY.segments;
const SIDES = [1, -1] as const;

const mirror = (at: Vec3, side: number): Vec3 => [at[0] * side, at[1], at[2]];

const ring = (top: number, bottom: number, height: number, segments: number): THREE.BufferGeometry => cylinder(top, bottom, height, segments);

export function headParts(c: HeadColours): Part[] {
  const h = BODY.head;
  const skull = egg(h.width, h.height, h.depth, h.swell, S.head, h.rings);
  const parts: Part[] = [
    part(skull, c.skin, [0, h.centre, 0]),
    part(ring(h.neck.top, h.neck.bottom, h.neck.height, S.limb), c.skin, [0, h.neck.y, 0]),
    part(ellipsoid(h.nose.radius * h.nose.scale[0], h.nose.radius * h.nose.scale[1], h.nose.radius * h.nose.scale[2], S.small, h.nose.rings), c.skin, h.nose.at, [h.nose.droop, 0, 0]),
  ];
  for (const side of SIDES) {
    parts.push(
      part(ellipsoid(h.ear.radius * h.ear.scale[0], h.ear.radius * h.ear.scale[1], h.ear.radius * h.ear.scale[2], S.small, h.ear.rings), c.skin, mirror(h.ear.at, side)),
      part(ellipsoid(h.eye.radius, h.eye.radius, h.eye.radius, S.small, h.eye.rings), c.ink, mirror(h.eye.at, side)),
      ...placed([part(capsule(h.brow.radius, h.brow.radius, h.brow.length, S.small, h.brow.rings), c.ink, [0, h.brow.length / 2, 0])], mirror(h.brow.at, side), [0, 0, (Math.PI / 2 - h.brow.tilt) * side]),
    );
  }
  return parts;
}

function cropParts(colour: THREE.ColorRepresentation): Part[] {
  const c = BODY.hair.crop;
  return [part(egg(c.width, c.height, c.depth, c.swell, S.head, BODY.head.rings), colour, c.at, [c.tilt, 0, 0])];
}

function styleParts(style: HairStyle, colour: THREE.ColorRepresentation): Part[] {
  const hair = BODY.hair;
  switch (style) {
    case 'crop':
      return [];
    case 'bob':
      return [
        part(lathe(hair.bob.profile, S.head).scale(1, 1, hair.bob.depth), colour, hair.bob.at),
        part(ellipsoid(...hair.bob.fringe.radii, S.body, BODY.head.rings), colour, hair.bob.fringe.at, [hair.bob.fringe.tilt, 0, 0]),
      ];
    case 'bun':
      return [part(ellipsoid(hair.bun.radius, hair.bun.radius, hair.bun.radius, S.body, hair.bun.rings), colour, hair.bun.at)];
    case 'ponytail': {
      const { tie, tail } = hair.ponytail;
      return [
        part(ellipsoid(tie.radius, tie.radius, tie.radius, S.small, tie.rings), colour, tie.at),
        part(capsule(tail.top, tail.bottom, tail.length, S.limb), colour, tail.at, [tail.swing, 0, 0]),
      ];
    }
  }
}

const onHead = (parts: readonly Part[]): Part[] => placed(parts, [0, BODY.head.centre, 0]);

export const hairTuck: Vec3 = [0, BODY.head.centre, 0];

export function sharedHairParts(colour: THREE.ColorRepresentation): Part[] {
  return onHead(cropParts(colour));
}

export function hairStyleParts(style: HairStyle, colour: THREE.ColorRepresentation): Part[] {
  return onHead(styleParts(style, colour));
}

export function hairParts(style: HairStyle, colour: THREE.ColorRepresentation): Part[] {
  return [...sharedHairParts(colour), ...hairStyleParts(style, colour)];
}

export function capParts(colour: THREE.ColorRepresentation, ink: THREE.ColorRepresentation): Part[] {
  const c = BODY.cap;
  const dome = new THREE.SphereGeometry(1, S.head, c.dome.rings, 0, Math.PI * 2, 0, Math.PI / 2).scale(...c.dome.radii);
  const peak = new THREE.CylinderGeometry(c.peak.radius, c.peak.radius, c.peak.thickness, S.body, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, c.peak.depth);
  return onHead([
    part(dome, colour, c.dome.at),
    part(ring(c.band.radius, c.band.radius, c.band.height, S.head).scale(1, 1, c.band.depth), colour, c.band.at),
    part(peak, colour, c.peak.at, [c.peak.droop, 0, 0]),
    part(ellipsoid(c.button.radius, c.button.radius, c.button.radius, S.small, c.button.rings), ink, c.button.at),
  ]);
}

export function torsoShirtParts(shirt: THREE.ColorRepresentation): Part[] {
  const t = BODY.torso;
  const parts: Part[] = [part(lathe(t.profile, S.body).scale(1, 1, t.depth), shirt)];
  for (const side of SIDES) parts.push(part(lathe(t.sleeve.profile, S.body), shirt, [BODY.shoulderX * side, BODY.shoulderY, 0], [0, 0, t.sleeve.spread * side]));
  return parts;
}

export function torsoTrimParts(c: Omit<TorsoColours, 'shirt'>): Part[] {
  const t = BODY.torso;
  const collar = new THREE.TorusGeometry(t.collar.radius, t.collar.tube, t.collar.tubeSides, S.body).scale(1, t.collar.depth, 1);
  return [
    part(ring(t.belt.top, t.belt.bottom, t.belt.height, S.body).scale(1, 1, t.belt.depth), c.belt, [0, t.belt.y, 0]),
    part(new THREE.BoxGeometry(...t.buckle.size), c.buckle, t.buckle.at),
    part(collar, c.collar, [0, t.collar.y, 0], [Math.PI / 2, 0, 0]),
  ];
}

export function torsoParts(c: TorsoColours): Part[] {
  return [...torsoShirtParts(c.shirt), ...torsoTrimParts(c)];
}

export function skirtParts(colour: THREE.ColorRepresentation): Part[] {
  return [part(lathe(BODY.skirt.profile, S.body).scale(1, 1, BODY.skirt.depth), colour)];
}

export const torsoTuck: Vec3 = [0, BODY.torso.chestY, 0];

export function armParts(c: ArmColours, bend: number = BODY.arm.bend): Part[] {
  const a = BODY.arm;
  const wrist: Vec3 = [0, -a.upper.length - Math.cos(bend) * a.fore.length, Math.sin(bend) * a.fore.length];
  const palm: Vec3 = [0, wrist[1] - Math.cos(bend) * a.hand.reach, wrist[2] + Math.sin(bend) * a.hand.reach];
  const parts: Part[] = [
    part(capsule(a.upper.top, a.upper.bottom, a.upper.length, S.limb), c.sleeve),
    part(capsule(a.fore.top, a.fore.bottom, a.fore.length, S.limb), c.sleeve, [0, -a.upper.length, 0], [-bend, 0, 0]),
    ...placed(
      [
        part(ellipsoid(...a.hand.radii, S.limb, a.hand.rings), c.hand),
        part(capsule(a.thumb.top, a.thumb.bottom, a.thumb.length, S.small, a.thumb.rings), c.hand, a.thumb.at, [a.thumb.angle, 0, 0]),
      ],
      palm,
      [-bend, 0, 0],
    ),
  ];
  if (c.cuff !== null) parts.push(...placed([part(ring(a.cuff.top, a.cuff.bottom, a.cuff.height, S.limb), c.cuff, [0, a.cuff.back, 0])], wrist, [-bend, 0, 0]));
  return parts;
}

export function legParts(c: LegColours): Part[] {
  const l = BODY.leg;
  const sole = new THREE.CylinderGeometry(1, 1, l.sole.thickness, S.body).scale(l.sole.radii[0], 1, l.sole.radii[1]);
  const parts: Part[] = [
    part(ellipsoid(...l.hip.radii, S.limb, l.hip.rings), c.trousers, [0, l.hip.y, 0]),
    part(capsule(l.thigh.top, l.thigh.bottom, l.thigh.length, S.limb), c.trousers, [0, l.thigh.y, 0]),
    part(capsule(l.shin.top, l.shin.bottom, l.shin.length, S.limb), c.trousers, [0, l.shin.y, 0]),
    part(ellipsoid(...l.shoe.radii, S.limb, l.shoe.rings), c.boot ?? c.shoe, l.shoe.at),
    part(sole, c.sole, l.sole.at),
  ];
  if (c.boot === null) {
    parts.push(part(ring(l.cuff.top, l.cuff.bottom, l.cuff.height, S.limb), c.trousers, [0, l.cuff.y, 0]));
  } else {
    parts.push(
      part(ring(l.boot.top, l.boot.bottom, l.boot.height, S.limb), c.boot, [0, l.boot.y, 0]),
      part(ring(l.boot.lip.top, l.boot.lip.bottom, l.boot.lip.height, S.limb), c.boot, [0, l.boot.lip.y, 0]),
    );
  }
  return parts;
}
