import * as THREE from 'three';
import { ROSTER, RIVAL_KINDS, WEAPON_LEVELS, type CarFrame, type CarKind, type Loadout } from '../../sim/roster.ts';
import { CAR_LOOK, PLAYER_BODY } from './player-look.ts';
import { CABIN, bodyForm, carBodyParts, surfaceStrip, wheelParts, type BodyColours, type BodyForm, type BodyStyle } from './car-shape.ts';
import { roundProfile, roundedBox, sideAt, sweep, topAt } from './loft.ts';
import { box, cylinder, mergeParts, part, type Part } from './parts.ts';

export const FLEET = {
  wheelY: -0.12,
  suspensionRest: 0.34,
  archGap: 0.1,
  wheelBaseRadius: 0.42,
  tyreWidth: 0.34,
} as const;

export const FLEET_LOOK = {
  trim: CAR_LOOK.trim,
  glass: CAR_LOOK.glass,
  steel: CAR_LOOK.steel,
  spike: CAR_LOOK.spike,
  chrome: 0xd9dde0,
  lamp: CAR_LOOK.lamp,
  tail: CAR_LOOK.tail,
  stripe: CAR_LOOK.stripe,
  tyre: CAR_LOOK.tyre,
  rim: CAR_LOOK.rim,
  hub: CAR_LOOK.hub,
  bedLiner: 0x34302c,
  vinyl: 0xf1e7d0,
  blade: 0xcfd3d6,
} as const;

export const KIT = {
  radius: 0.03,
  tubeSides: 10,
  tubePower: 2,
  slatRound: 0.33,
  stripLift: 0.008,
  stripSink: 0.02,
  stripStep: 0.2,
  stripAcross: 2,
  slopeReach: 0.2,
  exhaustSides: 14,
  boreScale: 0.62,
  boreProud: 0.012,
  exhaustFlare: 1.1,
  noseStripe: 0.5,
  slatSpan: 0.9,
} as const;

export const RAM = {
  mountLift: 0.16,
  barHeight: 0.2,
  barDepth: 0.16,
  barProud: 0.16,
  barOverhang: 0.06,
  barRadius: 0.05,
  postGap: 0.62,
  postSize: 0.12,
  postHeight: 0.44,
  ploughHeight: [0, 0, 0.42, 0.6] as readonly number[],
  ploughSweep: [0, 0, 0.26, 0.36] as readonly number[],
  ploughSpan: 1.12,
  ploughDepth: 0.1,
  ploughProud: 0.36,
  spikeCount: [0, 0, 3, 5] as readonly number[],
  spikeLength: [0, 0, 0.36, 0.52] as readonly number[],
  spikeRadius: 0.09,
  spikeSpread: 0.78,
  railRadius: 0.05,
} as const;

export const BLADES = {
  count: [0, 2, 3, 4] as readonly number[],
  length: [0, 0.32, 0.46, 0.62] as readonly number[],
  width: 0.34,
  thickness: 0.07,
  lift: 0.2,
  archClear: 0.1,
  railSize: 0.1,
  railSink: 0.015,
  collarSize: 0.14,
} as const;

export const TAIL = {
  mountLift: 0.16,
  spikeCount: [0, 2, 3, 5] as readonly number[],
  spikeLength: [0, 0.3, 0.42, 0.56] as readonly number[],
  spikeRadius: 0.08,
  spikeSpread: 0.7,
  ramHeight: [0, 0, 0.24, 0.36] as readonly number[],
  ramDepth: 0.14,
  ramProud: 0.18,
  ramSpan: 0.92,
} as const;

export const SPIKE = {
  sides: 10,
  collarSides: 12,
  collarScale: 1.25,
  collarDepth: 0.05,
} as const;

type BodyShape = Omit<BodyStyle, 'length' | 'width' | 'frontWheelZ' | 'rearWheelZ' | 'wheelCentreY' | 'archRadius'>;

export const BODY_SHAPES: Readonly<Record<CarKind, BodyShape>> = {
  brawler: PLAYER_BODY,
  hornet: { bottom: -0.22, belt: 0.2, hoodDrop: 0.1, nose: 0.0, tail: 0.3, cabinRear: -1.52, cabinFront: 0.42, roofRear: -1.32, roofFront: -0.08, roofHeight: 0.8, cabinInset: 0.14, round: 3, tumblehome: 0.1, cabinLean: 0.16, corner: 0.34, flare: 0.1, lamp: 'round' },
  brick: { bottom: -0.45, belt: 0.25, hoodDrop: 0.05, nose: 0.15, tail: 0.25, cabinRear: 0.7, cabinFront: 1.8, roofRear: 0.75, roofFront: 1.55, roofHeight: 1.05, cabinInset: 0.12, round: 6, tumblehome: 0.04, cabinLean: 0.06, corner: 0.2, flare: 0.03, lamp: 'wide' },
  bruiser: { bottom: -0.32, belt: 0.35, hoodDrop: 0.04, nose: 0.25, tail: 0.33, cabinRear: -0.2, cabinFront: 0.95, roofRear: -0.15, roofFront: 0.55, roofHeight: 1.0, cabinInset: 0.12, round: 5, tumblehome: 0.06, cabinLean: 0.1, corner: 0.22, flare: 0.1, lamp: 'wide' },
  stinger: { bottom: -0.28, belt: 0.16, hoodDrop: 0.06, nose: -0.04, tail: 0.2, cabinRear: -0.95, cabinFront: 0.3, roofRear: -0.72, roofFront: -0.15, roofHeight: 0.5, cabinInset: 0.3, round: 3.5, tumblehome: 0.14, cabinLean: 0.2, corner: 0.3, flare: 0.06, lamp: 'round' },
  sledge: { bottom: -0.27, belt: 0.2, hoodDrop: 0.02, nose: 0.13, tail: 0.18, cabinRear: -1.05, cabinFront: 0.5, roofRear: -0.85, roofFront: 0.2, roofHeight: 0.68, cabinInset: 0.16, round: 4.5, tumblehome: 0.08, cabinLean: 0.12, corner: 0.26, flare: 0.03, lamp: 'wide' },
};

type KindTone = 'paint' | 'trim' | 'chrome' | 'vinyl';

export const KIND_TONES: Readonly<Record<CarKind, { readonly bumper: KindTone; readonly lip: KindTone; readonly roof: KindTone }>> = {
  brawler: { bumper: 'trim', lip: 'trim', roof: 'paint' },
  hornet: { bumper: 'trim', lip: 'trim', roof: 'paint' },
  brick: { bumper: 'trim', lip: 'paint', roof: 'paint' },
  bruiser: { bumper: 'chrome', lip: 'trim', roof: 'paint' },
  stinger: { bumper: 'paint', lip: 'paint', roof: 'trim' },
  sledge: { bumper: 'chrome', lip: 'paint', roof: 'vinyl' },
};

export const BRAWLER_KIT = {
  scoop: [0.56, 0.12, 0.8] as readonly [number, number, number],
  scoopZ: 1.12,
  scoopSink: 0.02,
  scoopRadius: 0.05,
  mouth: [0.46, 0.05, 0.06] as readonly [number, number, number],
  mouthRise: 0.02,
  stripeInner: 0.12,
  stripeOuter: 0.4,
  stripeNose: 0.12,
  barZ: -0.55,
  barTop: 0.86,
  barCorner: 0.1,
  barSize: 0.1,
  barFootDrop: 0.08,
  pod: [1.2, 0.14, 0.12] as readonly [number, number, number],
  podRise: 0.04,
  podRadius: 0.04,
  exhaustX: 0.48,
  exhaustLift: 0.1,
  exhaustRadius: 0.08,
  exhaustLength: 0.42,
  exhaustBack: 0.16,
} as const;

export const HORNET_KIT = {
  spoilerBack: 0.1,
  spoilerRise: 0.035,
  spoilerOver: 0.1,
  spoilerTilt: -0.18,
  spoiler: [0.05, 0.3] as readonly [number, number],
  stripeHalf: 0.16,
  stripeBack: 0.2,
  vent: [0.5, 0.05, 0.38] as readonly [number, number, number],
  ventBack: 0.78,
  nudgeHalf: 0.5,
  nudgeLow: 0.1,
  nudgeHigh: 0.4,
  nudgeCorner: 0.1,
  nudgeProud: 0.16,
  nudgeSize: 0.07,
  spot: [0.17, 0.17, 0.1] as readonly [number, number, number],
  spotX: 0.25,
  spotProud: 0.05,
  exhaustX: 0.3,
  exhaustLift: 0.1,
  exhaustRadius: 0.06,
  exhaustLength: 0.34,
  exhaustBack: 0.16,
} as const;

export const VAN = {
  boxTop: 1.3,
  boxDrop: 0.05,
  boxCabGap: 0.05,
  boxInset: 0.02,
  boxRadius: 0.1,
  capHeight: 0.06,
  capOver: 0.04,
  bandHeight: 0.22,
  bandLift: 0.32,
  bandDepth: 0.04,
  bandTrim: 0.3,
  doorWidth: 0.035,
  doorTrim: 0.14,
  visor: [0.3, 0.1, 0.32] as readonly [number, number, number],
  visorTilt: 0.35,
  visorRise: 0.08,
  visorBack: 0.1,
  lamp: [0.06, 0.22, 0.06] as readonly [number, number, number],
  lampInset: 0.1,
  lampDrop: 0.2,
  slats: 3,
  slat: [0.4, 0.025, 0.03] as readonly [number, number, number],
  slatGap: 0.04,
  slatRise: 0.45,
} as const;

export const STEP = {
  height: 0.06,
  depth: 0.16,
  drop: 0.02,
  out: 0.04,
  clear: 0.1,
} as const;

export const PICKUP = {
  wallHeight: 0.28,
  wallThickness: 0.08,
  cabGap: 0.05,
  linerInset: 0.1,
  linerHeight: 0.04,
  grille: [0.4, 0.3, 0.06] as readonly [number, number, number],
  grilleDrop: 0.14,
  slats: 3,
  slatHeight: 0.035,
  slatGap: 0.075,
  lightBar: [1.1, 0.08, 0.12] as readonly [number, number, number],
  lightBarRise: 0.1,
  lightBarBack: 0.08,
  lamps: [-0.39, -0.13, 0.13, 0.39] as readonly number[],
  lampSize: [0.12, 0.12, 0.08] as readonly [number, number, number],
  lampProud: 0.06,
  sportsBack: 0.2,
  sportsRise: 0.38,
  sportsInset: 0.12,
  sportsCorner: 0.1,
  sportsSize: 0.1,
} as const;

export const STINGER_KIT = {
  wingRise: 0.32,
  wingBack: 0.3,
  wingTrim: 0.08,
  wing: [0.05, 0.4] as readonly [number, number],
  wingTilt: -0.12,
  postX: 0.6,
  post: [0.06, 0.3, 0.14] as readonly [number, number, number],
  postRise: 0.16,
  plate: [0.04, 0.2, 0.46] as readonly [number, number, number],
  plateInset: 0.04,
  vent: [0.36, 0.04, 0.5] as readonly [number, number, number],
  ventX: 0.32,
  ventBack: 0.85,
  scoop: [0.06, 0.14, 0.56] as readonly [number, number, number],
  scoopAhead: 0.38,
  scoopDrop: 0.14,
  splitter: [0.8, 0.04, 0.22] as readonly [number, number, number],
  splitterLift: 0.04,
  splitterProud: 0.04,
  exhaustX: 0.12,
  exhaustLift: 0.12,
  exhaustRadius: 0.07,
  exhaustLength: 0.36,
  exhaustBack: 0.16,
} as const;

export const SLEDGE_KIT = {
  grille: [0.36, 0.18, 0.05] as readonly [number, number, number],
  grilleDrop: 0.1,
  slats: 3,
  slatHeight: 0.025,
  slatGap: 0.05,
  ornament: [0.04, 0.16] as readonly [number, number],
  ornamentBack: 0.5,
  ornamentTilt: 0.5,
  ornamentRise: 0.05,
  strip: 0.045,
  stripSides: 6,
  stripOut: 0.006,
  stripRise: 0.3,
  stripEnds: 0.2,
  stripStep: 0.34,
  fin: [0.14, 0.07] as readonly [number, number],
  finInset: 0.07,
  finFrom: 1.05,
  finTo: 0.12,
  finSink: 0.04,
  finRise: 0.13,
  finSteps: 4,
  exhaustX: 0.55,
  exhaustLift: 0.08,
  exhaustRadius: 0.07,
  exhaustLength: 0.36,
  exhaustBack: 0.16,
} as const;

export const FLEET_KINDS: readonly CarKind[] = ['brawler', ...RIVAL_KINDS];

export function bodyStyle(kind: CarKind): BodyStyle {
  const frame = ROSTER[kind].frame;
  return {
    ...BODY_SHAPES[kind],
    length: frame.halfLength * 2,
    width: frame.halfWidth * 2,
    frontWheelZ: frame.wheelFrontZ,
    rearWheelZ: frame.wheelRearZ,
    wheelCentreY: FLEET.wheelY - FLEET.suspensionRest,
    archRadius: frame.wheelRadius + FLEET.archGap,
  };
}

type Vec3 = readonly [number, number, number];

const rounded = (size: Vec3, radius: number = KIT.radius): THREE.BufferGeometry => roundedBox(size[0], size[1], size[2], radius);

function spike(at: Vec3, turn: Vec3, length: number, radius: number): Part[] {
  return [
    part(new THREE.ConeGeometry(radius, length, SPIKE.sides), FLEET_LOOK.spike, at, turn),
    part(cylinder(radius * SPIKE.collarScale, radius * SPIKE.collarScale, SPIKE.collarDepth, SPIKE.collarSides), FLEET_LOOK.steel, at, turn),
  ];
}

const spread = (index: number, count: number): number => (count <= 1 ? 0 : -1 + (2 * index) / (count - 1));

const levelOf = (value: number): number => Math.max(0, Math.min(WEAPON_LEVELS, Math.round(value)));

const at = (table: readonly number[], level: number): number => table[level] ?? 0;

function frontRam(style: BodyStyle, level: number): Part[] {
  if (level <= 0) return [];
  const front = style.length / 2, halfWidth = style.width / 2;
  const y = style.bottom + RAM.mountLift;
  const parts: Part[] = [part(rounded([style.width + RAM.barOverhang * 2, RAM.barHeight, RAM.barDepth], RAM.barRadius), FLEET_LOOK.steel, [0, y, front + RAM.barProud])];
  for (const side of [1, -1]) parts.push(part(rounded([RAM.postSize, RAM.postHeight, RAM.postSize]), FLEET_LOOK.steel, [side * halfWidth * RAM.postGap, y + RAM.postHeight / 2 - RAM.barHeight / 2, front + RAM.barProud]));
  const height = at(RAM.ploughHeight, level);
  if (height <= 0) return parts;
  const sweepAngle = at(RAM.ploughSweep, level);
  const plate = halfWidth * RAM.ploughSpan;
  const apex = front + RAM.ploughProud;
  const plateY = y + height / 2 - RAM.barHeight / 2;
  for (const side of [1, -1]) {
    parts.push(part(rounded([plate, height, RAM.ploughDepth]), FLEET_LOOK.trim, [side * (plate / 2) * Math.cos(sweepAngle), plateY, apex - (plate / 2) * Math.sin(sweepAngle)], [0, side * sweepAngle, 0]));
  }
  const count = at(RAM.spikeCount, level), length = at(RAM.spikeLength, level);
  for (let i = 0; i < count; i++) {
    const x = spread(i, count) * plate * RAM.spikeSpread * Math.cos(sweepAngle);
    const face = apex - Math.abs(x) * Math.tan(sweepAngle) + RAM.ploughDepth / 2;
    parts.push(...spike([x, y, face + length / 2], [Math.PI / 2, 0, 0], length, RAM.spikeRadius));
  }
  if (level >= WEAPON_LEVELS) {
    parts.push(part(cylinder(RAM.railRadius, RAM.railRadius, plate * 2 * Math.cos(sweepAngle), SPIKE.collarSides), FLEET_LOOK.steel, [0, y + height - RAM.barHeight / 2, apex - plate * Math.sin(sweepAngle) / 2], [0, 0, Math.PI / 2]));
  }
  return parts;
}

function sideBlades(form: BodyForm, level: number): Part[] {
  if (level <= 0) return [];
  const { style } = form;
  const count = at(BLADES.count, level), length = at(BLADES.length, level);
  const from = style.rearWheelZ + style.archRadius + BLADES.archClear;
  const to = style.frontWheelZ - style.archRadius - BLADES.archClear;
  const y = style.bottom + BLADES.lift;
  const railX = sideAt(form.section((from + to) / 2), y) + BLADES.railSize / 2 - BLADES.railSink;
  const parts: Part[] = [];
  for (const side of [1, -1]) {
    parts.push(part(rounded([BLADES.railSize, BLADES.railSize, to - from + BLADES.collarSize]), FLEET_LOOK.steel, [side * railX, y, (from + to) / 2]));
    for (let i = 0; i < count; i++) {
      const z = (from + to) / 2 + (spread(i, count) * (to - from)) / 2;
      const blade = new THREE.ConeGeometry(BLADES.width / 2, length, 4);
      blade.scale(BLADES.thickness / BLADES.width, 1, 1);
      parts.push(
        part(blade, FLEET_LOOK.blade, [side * (railX + BLADES.railSize / 2 + length / 2), y, z], [0, 0, -side * (Math.PI / 2)]),
        part(box(BLADES.collarSize, BLADES.collarSize, BLADES.collarSize), FLEET_LOOK.trim, [side * (railX + BLADES.railSize / 2), y, z]),
      );
    }
  }
  return parts;
}

function tailSpikes(style: BodyStyle, level: number): Part[] {
  if (level <= 0) return [];
  const rear = -style.length / 2, halfWidth = style.width / 2;
  const y = style.bottom + TAIL.mountLift;
  const parts: Part[] = [];
  const height = at(TAIL.ramHeight, level);
  const back = height > 0 ? rear - TAIL.ramProud - TAIL.ramDepth / 2 : rear - TAIL.ramProud / 2;
  if (height > 0) {
    parts.push(part(rounded([style.width * TAIL.ramSpan, height, TAIL.ramDepth]), FLEET_LOOK.trim, [0, y + height / 2 - RAM.barHeight / 2, rear - TAIL.ramProud]));
    for (const side of [1, -1]) parts.push(part(rounded([RAM.postSize, RAM.postSize, TAIL.ramProud]), FLEET_LOOK.steel, [side * halfWidth * RAM.postGap, y, rear - TAIL.ramProud / 2]));
  }
  const count = at(TAIL.spikeCount, level), length = at(TAIL.spikeLength, level);
  for (let i = 0; i < count; i++) {
    parts.push(...spike([spread(i, count) * halfWidth * TAIL.spikeSpread, y, back - length / 2], [-Math.PI / 2, 0, 0], length, TAIL.spikeRadius));
  }
  return parts;
}

export function weaponParts(kind: CarKind, loadout: Readonly<Loadout>): Part[] {
  const style = bodyStyle(kind);
  return [...frontRam(style, levelOf(loadout.front)), ...sideBlades(bodyForm(style), levelOf(loadout.side)), ...tailSpikes(style, levelOf(loadout.rear))];
}

function deckY(form: BodyForm, x: number, z: number): number {
  return topAt(form.section(z), Math.abs(x));
}

function deckPitch(form: BodyForm, z: number): number {
  const ahead = deckY(form, 0, z + KIT.slopeReach), behind = deckY(form, 0, z - KIT.slopeReach);
  return -Math.atan((ahead - behind) / (KIT.slopeReach * 2));
}

function stations(from: number, to: number, step: number = KIT.stripStep): number[] {
  const count = Math.max(1, Math.ceil((to - from) / step));
  const zs: number[] = [];
  for (let i = 0; i <= count; i++) zs.push(from + ((to - from) * i) / count);
  return zs;
}

function deckStripe(form: BodyForm, from: number, to: number, zFrom: number, zTo: number): THREE.BufferGeometry {
  return surfaceStrip((z) => form.section(z), from, to, stations(zFrom, zTo), KIT.stripLift, KIT.stripSink, KIT.stripAcross);
}

function roofStripe(form: BodyForm, from: number, to: number, zFrom: number, zTo: number, lift: number): THREE.BufferGeometry {
  return surfaceStrip((z) => form.cabin(z), from, to, stations(zFrom, zTo), lift + KIT.stripLift, KIT.stripSink, KIT.stripAcross);
}

function hoop(half: number, bottom: number, top: number, corner: number, z: number, size: number): THREE.BufferGeometry {
  const path: THREE.Vector3[] = [new THREE.Vector3(-half, bottom, z), new THREE.Vector3(-half, top - corner, z)];
  const bend = Math.SQRT1_2;
  path.push(new THREE.Vector3(-half + corner * (1 - bend), top - corner * (1 - bend), z), new THREE.Vector3(-half + corner, top, z));
  path.push(new THREE.Vector3(half - corner, top, z), new THREE.Vector3(half - corner * (1 - bend), top - corner * (1 - bend), z));
  path.push(new THREE.Vector3(half, top - corner, z), new THREE.Vector3(half, bottom, z));
  return sweep(path, roundProfile(size, size, KIT.tubeSides, KIT.tubePower), new THREE.Vector3(0, 0, 1));
}

function exhaust(x: number, y: number, tip: number, radius: number, length: number): Part[] {
  const along: Vec3 = [Math.PI / 2, 0, 0];
  const z = tip + length / 2;
  return [
    part(cylinder(radius, radius * KIT.exhaustFlare, length, KIT.exhaustSides), FLEET_LOOK.chrome, [x, y, z], along),
    part(cylinder(radius * KIT.boreScale, radius * KIT.boreScale, length + KIT.boreProud * 2, KIT.exhaustSides), FLEET_LOOK.trim, [x, y, z], along),
  ];
}

function slats(width: number, height: number, depth: number, count: number, gap: number, centre: Vec3, colour: number): Part[] {
  const parts: Part[] = [];
  for (let i = 0; i < count; i++) parts.push(part(rounded([width, height, depth], height * KIT.slatRound), colour, [centre[0], centre[1] + (i - (count - 1) / 2) * gap, centre[2]]));
  return parts;
}

function sideSteps(form: BodyForm): Part[] {
  const { style } = form;
  const from = style.rearWheelZ + style.archRadius + STEP.clear, to = style.frontWheelZ - style.archRadius - STEP.clear;
  const x = sideAt(form.section((from + to) / 2), style.bottom + STEP.height) + STEP.out;
  return [1, -1].map((side) => part(rounded([STEP.depth, STEP.height, to - from]), FLEET_LOOK.trim, [side * x, style.bottom - STEP.drop, (from + to) / 2]));
}

function brawlerParts(form: BodyForm, paint: number): Part[] {
  const { style } = form;
  const front = form.front, rear = form.rear;
  const k = BRAWLER_KIT;
  const scoopY = deckY(form, 0, k.scoopZ) + k.scoop[1] / 2 - k.scoopSink;
  const barFootY = form.roofLine(k.barZ) - k.barFootDrop;
  const barHalf = sideAt(form.cabin(k.barZ), barFootY);
  const parts: Part[] = [
    part(rounded(k.scoop, k.scoopRadius), FLEET_LOOK.trim, [0, scoopY, k.scoopZ], [deckPitch(form, k.scoopZ), 0, 0]),
    part(rounded(k.mouth), FLEET_LOOK.chrome, [0, scoopY + k.mouthRise, k.scoopZ + k.scoop[2] / 2]),
    part(hoop(barHalf, barFootY, k.barTop, k.barCorner, k.barZ, k.barSize), FLEET_LOOK.steel),
    part(rounded(k.pod, k.podRadius), paint, [0, k.barTop + k.podRise, k.barZ]),
    ...exhaust(k.exhaustX, style.bottom + k.exhaustLift, rear - k.exhaustBack, k.exhaustRadius, k.exhaustLength),
    ...exhaust(-k.exhaustX, style.bottom + k.exhaustLift, rear - k.exhaustBack, k.exhaustRadius, k.exhaustLength),
  ];
  for (const [from, to] of [[k.stripeInner, k.stripeOuter], [-k.stripeOuter, -k.stripeInner]] as const) {
    parts.push(
      part(deckStripe(form, from, to, style.cabinFront - k.stripeNose, front - form.corner * KIT.noseStripe), FLEET_LOOK.stripe),
      part(deckStripe(form, from, to, rear + form.corner * KIT.noseStripe, style.cabinRear + k.stripeNose), FLEET_LOOK.stripe),
      part(roofStripe(form, from, to, style.roofRear, style.roofFront, CABIN.skinOut), FLEET_LOOK.stripe),
    );
  }
  return parts;
}

function hornetParts(form: BodyForm, paint: number): Part[] {
  const { style } = form;
  const k = HORNET_KIT;
  const spoilerZ = style.roofRear - k.spoilerBack;
  const roofHalf = sideAt(form.cabin(style.roofRear), style.roofHeight - k.spoiler[0]);
  const ventZ = form.front - k.ventBack;
  const nudgeZ = form.front + k.nudgeProud;
  const parts: Part[] = [
    part(rounded([roofHalf * 2 + k.spoilerOver, k.spoiler[0], k.spoiler[1]]), paint, [0, form.roofLine(spoilerZ) + k.spoilerRise, spoilerZ], [k.spoilerTilt, 0, 0]),
    part(roofStripe(form, -k.stripeHalf, k.stripeHalf, style.roofRear, style.roofFront, CABIN.skinOut), FLEET_LOOK.stripe),
    part(deckStripe(form, -k.stripeHalf, k.stripeHalf, style.cabinFront - k.stripeBack, form.front - form.corner * KIT.noseStripe), FLEET_LOOK.stripe),
    part(rounded(k.vent), FLEET_LOOK.trim, [0, deckY(form, 0, ventZ), ventZ], [deckPitch(form, ventZ), 0, 0]),
    part(hoop(k.nudgeHalf, style.bottom + k.nudgeLow, style.bottom + k.nudgeHigh, k.nudgeCorner, nudgeZ, k.nudgeSize), FLEET_LOOK.trim),
    ...exhaust(k.exhaustX, style.bottom + k.exhaustLift, form.rear - k.exhaustBack, k.exhaustRadius, k.exhaustLength),
  ];
  for (const side of [1, -1]) parts.push(part(rounded(k.spot, k.spot[0] / 2), FLEET_LOOK.lamp, [side * k.spotX, style.bottom + k.nudgeHigh, nudgeZ + k.spotProud]));
  return parts;
}

function brickParts(form: BodyForm, paint: number): Part[] {
  const { style } = form;
  const halfWidth = style.width / 2;
  const boxBottom = style.belt - VAN.boxDrop;
  const boxFront = style.cabinRear + VAN.boxCabGap;
  const boxBack = form.rear + VAN.boxInset;
  const height = VAN.boxTop - boxBottom, depth = boxFront - boxBack;
  const centreZ = (boxFront + boxBack) / 2, centreY = (VAN.boxTop + boxBottom) / 2;
  const nose = form.section(form.front);
  const parts: Part[] = [
    part(rounded([style.width - VAN.boxInset * 2, height, depth], VAN.boxRadius), paint, [0, centreY, centreZ]),
    part(rounded([style.width, VAN.capHeight, depth + VAN.capOver]), FLEET_LOOK.steel, [0, VAN.boxTop, centreZ]),
    part(rounded([style.width - VAN.visor[0], VAN.visor[1], VAN.visor[2]]), paint, [0, style.roofHeight + VAN.visorRise, style.roofFront - VAN.visorBack], [VAN.visorTilt, 0, 0]),
    part(rounded([VAN.doorWidth, height - VAN.doorTrim, VAN.doorWidth]), FLEET_LOOK.trim, [0, centreY, boxBack]),
    ...slats(VAN.slat[0] * style.width, VAN.slat[1], VAN.slat[2], VAN.slats, VAN.slatGap, [0, nose.bottom + (nose.top - nose.bottom) * VAN.slatRise, form.front + VAN.slat[2]], FLEET_LOOK.chrome),
    ...sideSteps(form),
  ];
  for (const side of [1, -1]) {
    parts.push(
      part(rounded([VAN.bandDepth, VAN.bandHeight, depth - VAN.bandTrim]), FLEET_LOOK.stripe, [side * (halfWidth - VAN.boxInset), boxBottom + VAN.bandLift + VAN.bandHeight / 2, centreZ]),
      part(rounded(VAN.lamp), FLEET_LOOK.tail, [side * (halfWidth - VAN.lampInset), VAN.boxTop - VAN.lampDrop, boxBack]),
    );
  }
  return parts;
}

function bruiserParts(form: BodyForm, paint: number): Part[] {
  const { style } = form;
  const rear = form.rear, halfWidth = style.width / 2;
  const bedFront = style.cabinRear - PICKUP.cabGap;
  const bedLength = bedFront - rear;
  const bedZ = (bedFront + rear) / 2;
  const wallY = style.belt + PICKUP.wallHeight / 2;
  const [gw, gh, gd] = PICKUP.grille;
  const grilleY = style.nose - PICKUP.grilleDrop;
  const sportsZ = bedFront - PICKUP.sportsBack;
  const lightZ = style.roofFront - PICKUP.lightBarBack;
  const lightY = style.roofHeight + PICKUP.lightBarRise;
  const parts: Part[] = [
    part(rounded([style.width - PICKUP.linerInset * 2, PICKUP.linerHeight, bedLength - PICKUP.linerInset]), FLEET_LOOK.bedLiner, [0, style.belt + PICKUP.linerHeight / 2, bedZ]),
    part(rounded([style.width, PICKUP.wallHeight, PICKUP.wallThickness]), paint, [0, wallY, rear + PICKUP.wallThickness / 2]),
    part(rounded([style.width, PICKUP.wallHeight, PICKUP.wallThickness]), paint, [0, wallY, bedFront - PICKUP.wallThickness / 2]),
    part(rounded([style.width * gw, gh, gd]), FLEET_LOOK.chrome, [0, grilleY, form.front]),
    ...slats(style.width * gw * KIT.slatSpan, PICKUP.slatHeight, gd, PICKUP.slats, PICKUP.slatGap, [0, grilleY, form.front + gd / 3], FLEET_LOOK.trim),
    part(rounded(PICKUP.lightBar), FLEET_LOOK.trim, [0, lightY, lightZ]),
    part(hoop(halfWidth - PICKUP.sportsInset, style.belt, style.belt + PICKUP.wallHeight + PICKUP.sportsRise, PICKUP.sportsCorner, sportsZ, PICKUP.sportsSize), FLEET_LOOK.steel),
    ...sideSteps(form),
  ];
  for (const x of PICKUP.lamps) parts.push(part(rounded(PICKUP.lampSize, PICKUP.lampSize[1] / 2), FLEET_LOOK.lamp, [x, lightY, lightZ + PICKUP.lampProud]));
  for (const side of [1, -1]) parts.push(part(rounded([PICKUP.wallThickness, PICKUP.wallHeight, bedLength]), paint, [side * (halfWidth - PICKUP.wallThickness / 2), wallY, bedZ]));
  return parts;
}

function stingerParts(form: BodyForm, paint: number): Part[] {
  const { style } = form;
  const k = STINGER_KIT;
  const halfWidth = style.width / 2;
  const wingY = style.belt + k.wingRise, wingZ = form.rear + k.wingBack;
  const ventZ = form.front - k.ventBack;
  const scoopZ = style.rearWheelZ + style.archRadius + k.scoopAhead;
  const scoopY = style.belt - k.scoopDrop;
  const scoopX = sideAt(form.section(scoopZ), scoopY);
  const [sw, sh, sd] = k.splitter;
  const parts: Part[] = [
    part(rounded([style.width - k.wingTrim, k.wing[0], k.wing[1]]), paint, [0, wingY, wingZ], [k.wingTilt, 0, 0]),
    part(rounded([style.width * sw, sh, sd]), FLEET_LOOK.trim, [0, style.bottom + k.splitterLift, form.front + k.splitterProud - sd / 2]),
    ...exhaust(k.exhaustX, style.bottom + k.exhaustLift, form.rear - k.exhaustBack, k.exhaustRadius, k.exhaustLength),
    ...exhaust(-k.exhaustX, style.bottom + k.exhaustLift, form.rear - k.exhaustBack, k.exhaustRadius, k.exhaustLength),
  ];
  for (const side of [1, -1]) {
    parts.push(
      part(rounded(k.vent), FLEET_LOOK.trim, [side * k.ventX, deckY(form, k.ventX, ventZ), ventZ], [deckPitch(form, ventZ), 0, 0]),
      part(rounded(k.post), FLEET_LOOK.trim, [side * k.postX, style.belt + k.postRise, wingZ]),
      part(rounded(k.plate), FLEET_LOOK.trim, [side * (halfWidth - k.plateInset), wingY, wingZ]),
      part(rounded(k.scoop), FLEET_LOOK.trim, [side * scoopX, scoopY, scoopZ]),
    );
  }
  return parts;
}

function sledgeParts(form: BodyForm, paint: number): Part[] {
  const { style } = form;
  const k = SLEDGE_KIT;
  const halfWidth = style.width / 2;
  const [gw, gh, gd] = k.grille;
  const grilleY = style.nose - k.grilleDrop;
  const ornamentZ = form.front - k.ornamentBack;
  const stripPath: THREE.Vector3[] = [];
  const parts: Part[] = [
    part(rounded([style.width * gw, gh, gd]), FLEET_LOOK.chrome, [0, grilleY, form.front]),
    ...slats(style.width * gw * KIT.slatSpan, k.slatHeight, gd, k.slats, k.slatGap, [0, grilleY, form.front + gd / 3], FLEET_LOOK.trim),
    part(new THREE.ConeGeometry(k.ornament[0], k.ornament[1], KIT.exhaustSides), FLEET_LOOK.chrome, [0, deckY(form, 0, ornamentZ) + k.ornamentRise, ornamentZ], [k.ornamentTilt, 0, 0]),
    ...exhaust(k.exhaustX, style.bottom + k.exhaustLift, form.rear - k.exhaustBack, k.exhaustRadius, k.exhaustLength),
    ...exhaust(-k.exhaustX, style.bottom + k.exhaustLift, form.rear - k.exhaustBack, k.exhaustRadius, k.exhaustLength),
  ];
  for (const z of stations(form.rear + form.corner + k.stripEnds, form.front - form.corner - k.stripEnds, k.stripStep)) {
    const section = form.section(z);
    const y = section.shoulder + (section.top - section.shoulder) * k.stripRise;
    stripPath.push(new THREE.Vector3(sideAt(section, y) + k.stripOut, y, z));
  }
  for (const side of [1, -1]) {
    const path = stripPath.map((point) => new THREE.Vector3(side * point.x, point.y, point.z));
    const finX = halfWidth - style.tumblehome - k.finInset;
    const fin: THREE.Vector3[] = [];
    for (let i = 0; i <= k.finSteps; i++) {
      const t = i / k.finSteps;
      const z = form.rear + k.finFrom + (k.finTo - k.finFrom) * t;
      fin.push(new THREE.Vector3(side * finX, deckY(form, finX, z) - k.finSink + (k.finRise + k.finSink) * t * t, z));
    }
    parts.push(
      part(sweep(path, roundProfile(k.strip, k.strip, k.stripSides, KIT.tubePower), new THREE.Vector3(side, 0, 0)), FLEET_LOOK.chrome),
      part(sweep(fin, roundProfile(k.fin[0], k.fin[1], k.stripSides, KIT.tubePower), new THREE.Vector3(side, 0, 0)), paint),
    );
  }
  return parts;
}

const KIND_PARTS: Readonly<Record<CarKind, (form: BodyForm, paint: number) => Part[]>> = {
  brawler: brawlerParts,
  hornet: hornetParts,
  brick: brickParts,
  bruiser: bruiserParts,
  stinger: stingerParts,
  sledge: sledgeParts,
};

export function bodyColours(kind: CarKind, paint: number): BodyColours {
  const tones = KIND_TONES[kind];
  const tone = (name: KindTone): number => (name === 'paint' ? paint : FLEET_LOOK[name]);
  return { paint, trim: FLEET_LOOK.trim, glass: FLEET_LOOK.glass, lamp: FLEET_LOOK.lamp, tail: FLEET_LOOK.tail, chrome: FLEET_LOOK.chrome, bumper: tone(tones.bumper), lip: tone(tones.lip), roof: tone(tones.roof) };
}

export function shellParts(kind: CarKind, paint: number): Part[] {
  const style = bodyStyle(kind);
  return [...carBodyParts(style, bodyColours(kind, paint)), ...KIND_PARTS[kind](bodyForm(style), paint)];
}

export function fleetBodyGeometry(kind: CarKind, paint: number, loadout: Readonly<Loadout>): THREE.BufferGeometry {
  return mergeParts([...shellParts(kind, paint), ...weaponParts(kind, loadout)]);
}

export function fleetWheelGeometry(): THREE.BufferGeometry {
  return mergeParts(wheelParts(FLEET.wheelBaseRadius, FLEET.tyreWidth, { tyre: FLEET_LOOK.tyre, rim: FLEET_LOOK.rim, hub: FLEET_LOOK.hub }));
}

export function wheelSpot(frame: CarFrame, index: number): { readonly x: number; readonly z: number; readonly steers: boolean } {
  const front = index < 2;
  const right = index % 2 === 0;
  return { x: right ? frame.wheelX : -frame.wheelX, z: front ? frame.wheelFrontZ : frame.wheelRearZ, steers: front };
}
