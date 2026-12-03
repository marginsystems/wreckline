import * as THREE from 'three';
import { ROSTER, RIVAL_KINDS, WEAPON_LEVELS, type CarFrame, type CarKind, type Loadout } from '../../sim/roster.ts';
import { CAR_LOOK, PLAYER_BODY } from './player-look.ts';
import { carBodyParts, wheelParts, type BodyColours, type BodyStyle } from './car-shape.ts';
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

export const RAM = {
  mountLift: 0.16,
  barHeight: 0.2,
  barDepth: 0.16,
  barProud: 0.16,
  barOverhang: 0.06,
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
  hornet: { bottom: -0.22, belt: 0.2, hoodDrop: 0.1, nose: 0.0, tail: 0.3, cabinRear: -1.52, cabinFront: 0.42, roofRear: -1.32, roofFront: -0.08, roofHeight: 0.8, cabinInset: 0.14 },
  brick: { bottom: -0.45, belt: 0.25, hoodDrop: 0.05, nose: 0.15, tail: 0.25, cabinRear: 0.7, cabinFront: 1.8, roofRear: 0.75, roofFront: 1.55, roofHeight: 1.05, cabinInset: 0.12 },
  bruiser: { bottom: -0.32, belt: 0.35, hoodDrop: 0.04, nose: 0.25, tail: 0.33, cabinRear: -0.2, cabinFront: 0.95, roofRear: -0.15, roofFront: 0.55, roofHeight: 1.0, cabinInset: 0.12 },
  stinger: { bottom: -0.28, belt: 0.16, hoodDrop: 0.06, nose: -0.04, tail: 0.2, cabinRear: -0.95, cabinFront: 0.3, roofRear: -0.72, roofFront: -0.15, roofHeight: 0.5, cabinInset: 0.3 },
  sledge: { bottom: -0.27, belt: 0.2, hoodDrop: 0.02, nose: 0.13, tail: 0.18, cabinRear: -1.05, cabinFront: 0.5, roofRear: -0.85, roofFront: 0.2, roofHeight: 0.68, cabinInset: 0.16 },
};

export const VAN = {
  boxTop: 1.3,
  boxDrop: 0.05,
  boxCabGap: 0.05,
  boxInset: 0.02,
  capHeight: 0.06,
  bandHeight: 0.22,
  bandLift: 0.32,
} as const;

export const PICKUP = {
  wallHeight: 0.28,
  wallThickness: 0.08,
  cabGap: 0.05,
  linerInset: 0.1,
  linerHeight: 0.04,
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

function spike(at: readonly [number, number, number], turn: readonly [number, number, number], length: number, radius: number): Part[] {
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
  const parts: Part[] = [part(box(style.width + RAM.barOverhang * 2, RAM.barHeight, RAM.barDepth), FLEET_LOOK.steel, [0, y, front + RAM.barProud])];
  for (const side of [1, -1]) parts.push(part(box(RAM.postSize, RAM.postHeight, RAM.postSize), FLEET_LOOK.steel, [side * halfWidth * RAM.postGap, y + RAM.postHeight / 2 - RAM.barHeight / 2, front + RAM.barProud]));
  const height = at(RAM.ploughHeight, level);
  if (height <= 0) return parts;
  const sweep = at(RAM.ploughSweep, level);
  const plate = halfWidth * RAM.ploughSpan;
  const apex = front + RAM.ploughProud;
  const plateY = y + height / 2 - RAM.barHeight / 2;
  for (const side of [1, -1]) {
    parts.push(part(box(plate, height, RAM.ploughDepth), FLEET_LOOK.trim, [side * (plate / 2) * Math.cos(sweep), plateY, apex - (plate / 2) * Math.sin(sweep)], [0, side * sweep, 0]));
  }
  const count = at(RAM.spikeCount, level), length = at(RAM.spikeLength, level);
  for (let i = 0; i < count; i++) {
    const x = spread(i, count) * plate * RAM.spikeSpread * Math.cos(sweep);
    const face = apex - Math.abs(x) * Math.tan(sweep) + RAM.ploughDepth / 2;
    parts.push(...spike([x, y, face + length / 2], [Math.PI / 2, 0, 0], length, RAM.spikeRadius));
  }
  if (level >= WEAPON_LEVELS) {
    parts.push(part(cylinder(RAM.railRadius, RAM.railRadius, plate * 2 * Math.cos(sweep), SPIKE.collarSides), FLEET_LOOK.steel, [0, y + height - RAM.barHeight / 2, apex - plate * Math.sin(sweep) / 2], [0, 0, Math.PI / 2]));
  }
  return parts;
}

function sideBlades(style: BodyStyle, level: number): Part[] {
  if (level <= 0) return [];
  const halfWidth = style.width / 2;
  const count = at(BLADES.count, level), length = at(BLADES.length, level);
  const from = style.rearWheelZ + style.archRadius + BLADES.archClear;
  const to = style.frontWheelZ - style.archRadius - BLADES.archClear;
  const y = style.bottom + BLADES.lift;
  const parts: Part[] = [];
  for (const side of [1, -1]) {
    parts.push(part(box(BLADES.railSize, BLADES.railSize, to - from + BLADES.collarSize), FLEET_LOOK.steel, [side * (halfWidth + BLADES.railSize / 2), y, (from + to) / 2]));
    for (let i = 0; i < count; i++) {
      const z = (from + to) / 2 + (spread(i, count) * (to - from)) / 2;
      const blade = new THREE.ConeGeometry(BLADES.width / 2, length, 4);
      blade.scale(BLADES.thickness / BLADES.width, 1, 1);
      parts.push(
        part(blade, FLEET_LOOK.blade, [side * (halfWidth + BLADES.railSize + length / 2), y, z], [0, 0, -side * (Math.PI / 2)]),
        part(box(BLADES.collarSize, BLADES.collarSize, BLADES.collarSize), FLEET_LOOK.trim, [side * (halfWidth + BLADES.railSize), y, z]),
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
    parts.push(part(box(style.width * TAIL.ramSpan, height, TAIL.ramDepth), FLEET_LOOK.trim, [0, y + height / 2 - RAM.barHeight / 2, rear - TAIL.ramProud]));
    for (const side of [1, -1]) parts.push(part(box(RAM.postSize, RAM.postSize, TAIL.ramProud), FLEET_LOOK.steel, [side * halfWidth * RAM.postGap, y, rear - TAIL.ramProud / 2]));
  }
  const count = at(TAIL.spikeCount, level), length = at(TAIL.spikeLength, level);
  for (let i = 0; i < count; i++) {
    parts.push(...spike([spread(i, count) * halfWidth * TAIL.spikeSpread, y, back - length / 2], [-Math.PI / 2, 0, 0], length, TAIL.spikeRadius));
  }
  return parts;
}

export function weaponParts(kind: CarKind, loadout: Readonly<Loadout>): Part[] {
  const style = bodyStyle(kind);
  return [...frontRam(style, levelOf(loadout.front)), ...sideBlades(style, levelOf(loadout.side)), ...tailSpikes(style, levelOf(loadout.rear))];
}

function brawlerParts(style: BodyStyle, paint: number): Part[] {
  const front = style.length / 2, halfWidth = style.width / 2;
  const parts: Part[] = [
    part(box(0.6, 0.12, 0.9), FLEET_LOOK.trim, [0, style.belt + 0.02, 1.15]),
    part(box(0.5, 0.06, 0.08), FLEET_LOOK.steel, [0, style.belt + 0.1, 1.58]),
    part(box(0.36, 0.06, 2.1), FLEET_LOOK.stripe, [0.32, style.belt + 0.005, 0.95]),
    part(box(0.36, 0.06, 2.1), FLEET_LOOK.stripe, [-0.32, style.belt + 0.005, 0.95]),
    part(cylinder(0.05, 0.05, 1.58, 12), FLEET_LOOK.steel, [0, style.roofHeight + 0.2, -0.55], [0, 0, Math.PI / 2]),
    part(cylinder(0.05, 0.05, 0.26, 12), FLEET_LOOK.steel, [0.7, style.roofHeight + 0.08, -0.55]),
    part(cylinder(0.05, 0.05, 0.26, 12), FLEET_LOOK.steel, [-0.7, style.roofHeight + 0.08, -0.55]),
    part(box(1.2, 0.14, 0.12), paint, [0, style.roofHeight + 0.24, -0.55]),
    part(cylinder(0.08, 0.09, 0.5, 12), FLEET_LOOK.steel, [0.48, -0.24, -front - 0.04], [Math.PI / 2, 0, 0]),
    part(cylinder(0.08, 0.09, 0.5, 12), FLEET_LOOK.steel, [-0.48, -0.24, -front - 0.04], [Math.PI / 2, 0, 0]),
  ];
  for (const side of [1, -1]) {
    for (const z of [style.frontWheelZ, style.rearWheelZ]) {
      parts.push(part(box(0.16, 0.08, 1.12), FLEET_LOOK.trim, [side * (halfWidth + 0.02), style.wheelCentreY + style.archRadius - 0.02, z]));
    }
  }
  return parts;
}

export const FLARE = {
  gap: 0.02,
  tube: 0.06,
  radialSides: 8,
  arcSteps: 16,
} as const;

function archFlare(style: BodyStyle, x: number, z: number): Part {
  const start = Math.asin(Math.min(0.99, Math.max(-0.99, (style.bottom - style.wheelCentreY) / style.archRadius)));
  const flare = new THREE.TorusGeometry(style.archRadius + FLARE.gap, FLARE.tube, FLARE.radialSides, FLARE.arcSteps, Math.PI - 2 * start);
  flare.rotateZ(start);
  flare.rotateY(Math.PI / 2);
  return part(flare, FLEET_LOOK.trim, [x, style.wheelCentreY, z]);
}

function hornetParts(style: BodyStyle, paint: number): Part[] {
  const front = style.length / 2, rear = -front, halfWidth = style.width / 2;
  const cabinWidth = style.width - style.cabinInset * 2;
  const parts: Part[] = [
    part(box(cabinWidth + 0.08, 0.05, 0.3), paint, [0, style.roofHeight + 0.06, style.roofRear - 0.1], [-0.18, 0, 0]),
    part(box(0.34, 0.075, style.roofFront - style.roofRear + 0.02), FLEET_LOOK.stripe, [0, style.roofHeight + 0.03, (style.roofFront + style.roofRear) / 2]),
    part(cylinder(0.08, 0.08, style.width + 0.04, 16), FLEET_LOOK.trim, [0, style.bottom + 0.16, front + 0.12], [0, 0, Math.PI / 2]),
    part(cylinder(0.08, 0.08, style.width + 0.04, 16), FLEET_LOOK.trim, [0, style.bottom + 0.16, rear - 0.12], [0, 0, Math.PI / 2]),
    part(box(0.5, 0.05, 0.4), FLEET_LOOK.trim, [0, style.belt - style.hoodDrop * 0.4 + 0.02, front - 0.75]),
  ];
  for (const side of [1, -1]) {
    parts.push(part(cylinder(0.07, 0.07, 0.06, 14), FLEET_LOOK.lamp, [side * (halfWidth - 0.24), style.bottom + 0.34, front + 0.04], [Math.PI / 2, 0, 0]));
    for (const z of [style.frontWheelZ, style.rearWheelZ]) {
      parts.push(archFlare(style, side * (halfWidth - 0.01), z));
    }
  }
  return parts;
}

function brickParts(style: BodyStyle, paint: number): Part[] {
  const rear = -style.length / 2, halfWidth = style.width / 2;
  const boxBottom = style.belt - VAN.boxDrop;
  const boxFront = style.cabinRear + VAN.boxCabGap;
  const boxBack = rear + VAN.boxInset;
  const height = VAN.boxTop - boxBottom, depth = boxFront - boxBack;
  const centreZ = (boxFront + boxBack) / 2, centreY = (VAN.boxTop + boxBottom) / 2;
  const parts: Part[] = [
    part(box(style.width - VAN.boxInset * 2, height, depth), paint, [0, centreY, centreZ]),
    part(box(style.width, VAN.capHeight, depth + 0.04), FLEET_LOOK.trim, [0, VAN.boxTop, centreZ]),
    part(box(style.width - 0.3, 0.16, 0.36), paint, [0, style.roofHeight + 0.1, style.roofRear + 0.12], [0.35, 0, 0]),
    part(box(0.04, height - 0.12, 0.03), FLEET_LOOK.trim, [0, centreY, boxBack - 0.01]),
    part(box(style.width - 0.2, 0.08, 0.3), FLEET_LOOK.trim, [0, style.bottom + 0.1, rear - 0.12]),
    part(box(style.width * 0.6, 0.22, 0.05), FLEET_LOOK.chrome, [0, style.nose - 0.12, style.length / 2 + 0.01]),
  ];
  for (const side of [1, -1]) {
    parts.push(
      part(box(0.04, VAN.bandHeight, depth - 0.3), FLEET_LOOK.stripe, [side * (halfWidth - 0.01), boxBottom + VAN.bandLift + VAN.bandHeight / 2, centreZ]),
      part(box(0.05, 0.22, 0.05), FLEET_LOOK.tail, [side * (halfWidth - 0.08), VAN.boxTop - 0.2, boxBack - 0.02]),
      part(box(0.14, 0.2, 0.06), FLEET_LOOK.trim, [side * (halfWidth + 0.06), style.belt + 0.28, style.cabinFront - 0.2]),
    );
  }
  return parts;
}

function bruiserParts(style: BodyStyle, paint: number): Part[] {
  const front = style.length / 2, rear = -front, halfWidth = style.width / 2;
  const bedFront = style.cabinRear - PICKUP.cabGap;
  const bedLength = bedFront - rear;
  const bedZ = (bedFront + rear) / 2;
  const wallY = style.belt + PICKUP.wallHeight / 2;
  const parts: Part[] = [
    part(box(style.width - PICKUP.linerInset * 2, PICKUP.linerHeight, bedLength - PICKUP.linerInset), FLEET_LOOK.bedLiner, [0, style.belt + 0.01, bedZ]),
    part(box(style.width, PICKUP.wallHeight, PICKUP.wallThickness), paint, [0, wallY, rear + PICKUP.wallThickness / 2]),
    part(box(style.width, PICKUP.wallHeight, PICKUP.wallThickness), paint, [0, wallY, bedFront - PICKUP.wallThickness / 2]),
    part(box(style.width * 0.72, 0.3, 0.06), FLEET_LOOK.chrome, [0, style.nose - 0.14, front + 0.02]),
    part(box(1.1, 0.08, 0.12), FLEET_LOOK.trim, [0, style.roofHeight + 0.1, style.roofFront - 0.08]),
    part(cylinder(0.05, 0.05, style.width - 0.16, 12), FLEET_LOOK.steel, [0, style.belt + PICKUP.wallHeight + 0.38, bedFront - 0.2], [0, 0, Math.PI / 2]),
  ];
  for (const x of [-0.39, -0.13, 0.13, 0.39]) parts.push(part(cylinder(0.06, 0.06, 0.06, 14), FLEET_LOOK.lamp, [x, style.roofHeight + 0.1, style.roofFront - 0.01], [Math.PI / 2, 0, 0]));
  for (const side of [1, -1]) {
    parts.push(
      part(box(PICKUP.wallThickness, PICKUP.wallHeight, bedLength), paint, [side * (halfWidth - PICKUP.wallThickness / 2), wallY, bedZ]),
      part(cylinder(0.05, 0.05, PICKUP.wallHeight + 0.38, 12), FLEET_LOOK.steel, [side * (halfWidth - 0.12), style.belt + (PICKUP.wallHeight + 0.38) / 2, bedFront - 0.2]),
    );
    for (const z of [style.frontWheelZ, style.rearWheelZ]) {
      parts.push(part(box(0.2, 0.1, style.archRadius * 2.1), FLEET_LOOK.trim, [side * (halfWidth + 0.03), style.wheelCentreY + style.archRadius - 0.03, z]));
    }
  }
  return parts;
}

function stingerParts(style: BodyStyle, paint: number): Part[] {
  const front = style.length / 2, rear = -front, halfWidth = style.width / 2;
  const wingY = style.belt + 0.32, wingZ = rear + 0.3;
  const parts: Part[] = [
    part(box(style.width - 0.08, 0.05, 0.4), paint, [0, wingY, wingZ], [-0.12, 0, 0]),
    part(box(0.36, 0.04, 0.5), FLEET_LOOK.trim, [0.32, style.belt - style.hoodDrop * 0.5 + 0.01, front - 0.85], [0.04, 0, 0]),
    part(box(0.36, 0.04, 0.5), FLEET_LOOK.trim, [-0.32, style.belt - style.hoodDrop * 0.5 + 0.01, front - 0.85], [0.04, 0, 0]),
    part(box(style.width * 0.8, 0.06, 0.2), FLEET_LOOK.trim, [0, style.bottom + 0.06, front + 0.02]),
  ];
  for (const side of [1, -1]) {
    parts.push(
      part(box(0.06, 0.3, 0.14), FLEET_LOOK.trim, [side * 0.6, style.belt + 0.16, wingZ]),
      part(box(0.04, 0.2, 0.46), FLEET_LOOK.trim, [side * (halfWidth - 0.04), wingY, wingZ]),
      part(box(0.05, 0.14, 0.56), FLEET_LOOK.trim, [side * (halfWidth + 0.005), style.belt - 0.14, style.rearWheelZ + style.archRadius + 0.38]),
    );
  }
  return parts;
}

function sledgeParts(style: BodyStyle, paint: number): Part[] {
  const front = style.length / 2, rear = -front, halfWidth = style.width / 2;
  const cabinWidth = style.width - style.cabinInset * 2;
  const roofLength = style.roofFront - style.roofRear;
  const parts: Part[] = [
    part(box(cabinWidth - 0.04, 0.04, roofLength - 0.06), FLEET_LOOK.vinyl, [0, style.roofHeight + 0.07, (style.roofFront + style.roofRear) / 2 - 0.02]),
    part(box(style.width + 0.12, 0.17, 0.14), FLEET_LOOK.chrome, [0, style.bottom + 0.15, front + 0.14]),
    part(box(style.width + 0.12, 0.17, 0.14), FLEET_LOOK.chrome, [0, style.bottom + 0.15, rear - 0.14]),
    part(box(style.width * 0.66, 0.18, 0.05), FLEET_LOOK.chrome, [0, style.nose - 0.1, front + 0.02]),
    part(new THREE.ConeGeometry(0.04, 0.14, 12), FLEET_LOOK.chrome, [0, style.belt - style.hoodDrop + 0.06, front - 0.5], [0.5, 0, 0]),
  ];
  for (const side of [1, -1]) {
    parts.push(
      part(box(0.04, 0.05, style.length * 0.8), FLEET_LOOK.chrome, [side * (halfWidth + 0.015), style.belt - 0.08, 0]),
      part(box(0.08, 0.14, 0.8), paint, [side * (halfWidth - 0.06), style.belt + 0.05, rear + 0.45], [0.12, 0, 0]),
      part(box(0.36, 0.12, 0.05), FLEET_LOOK.lamp, [side * (halfWidth - 0.32), style.nose - 0.08, front + 0.03]),
    );
  }
  return parts;
}

const KIND_PARTS: Readonly<Record<CarKind, (style: BodyStyle, paint: number) => Part[]>> = {
  brawler: brawlerParts,
  hornet: hornetParts,
  brick: brickParts,
  bruiser: bruiserParts,
  stinger: stingerParts,
  sledge: sledgeParts,
};

export function bodyColours(paint: number): BodyColours {
  return { paint, trim: FLEET_LOOK.trim, glass: FLEET_LOOK.glass, lamp: FLEET_LOOK.lamp, tail: FLEET_LOOK.tail, chrome: FLEET_LOOK.chrome };
}

export function shellParts(kind: CarKind, paint: number): Part[] {
  const style = bodyStyle(kind);
  return [...carBodyParts(style, bodyColours(paint)), ...KIND_PARTS[kind](style, paint)];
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
