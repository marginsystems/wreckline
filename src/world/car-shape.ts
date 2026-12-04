import * as THREE from 'three';
import { lathe, lens, loft, roundProfile, roundedBox, sectionPoint, sectionRing, sideAt, smoothCurve, sweep, topAt, type Point2, type RingSteps, type Section } from './loft.ts';
import { box, cylinder, part, type Part } from './parts.ts';

export type LampShape = 'round' | 'wide';

export interface BodyStyle {
  readonly length: number;
  readonly width: number;
  readonly bottom: number;
  readonly belt: number;
  readonly hoodDrop: number;
  readonly nose: number;
  readonly tail: number;
  readonly frontWheelZ: number;
  readonly rearWheelZ: number;
  readonly wheelCentreY: number;
  readonly archRadius: number;
  readonly cabinRear: number;
  readonly cabinFront: number;
  readonly roofRear: number;
  readonly roofFront: number;
  readonly roofHeight: number;
  readonly cabinInset: number;
  readonly round: number;
  readonly tumblehome: number;
  readonly cabinLean: number;
  readonly corner: number;
  readonly flare: number;
  readonly lamp: LampShape;
}

export interface BodyColours {
  readonly paint: THREE.ColorRepresentation;
  readonly trim: THREE.ColorRepresentation;
  readonly glass: THREE.ColorRepresentation;
  readonly lamp: THREE.ColorRepresentation;
  readonly tail: THREE.ColorRepresentation;
  readonly chrome: THREE.ColorRepresentation;
  readonly bumper: THREE.ColorRepresentation;
  readonly lip: THREE.ColorRepresentation;
  readonly roof: THREE.ColorRepresentation;
}

export interface BodyDetail {
  readonly station: number;
  readonly ring: RingSteps;
  readonly cabinRing: RingSteps;
  readonly skinSteps: number;
  readonly archSteps: number;
  readonly cornerSteps: number;
  readonly cabinSteps: number;
  readonly sweepSides: number;
  readonly fittings: boolean;
}

export const HERO_DETAIL: BodyDetail = {
  station: 0.2,
  ring: { lower: 3, upper: 7 },
  cabinRing: { lower: 1, upper: 6 },
  skinSteps: 4,
  archSteps: 9,
  cornerSteps: 4,
  cabinSteps: 12,
  sweepSides: 8,
  fittings: true,
};

export const PROP_DETAIL: BodyDetail = {
  station: 0.34,
  ring: { lower: 2, upper: 4 },
  cabinRing: { lower: 1, upper: 3 },
  skinSteps: 2,
  archSteps: 6,
  cornerSteps: 2,
  cabinSteps: 6,
  sweepSides: 6,
  fittings: false,
};

export const BODY_SHAPE = {
  shoulder: 0.45,
  shoulderClear: 0.04,
  lowerPower: 5,
  tuck: 0.05,
  crown: 0.035,
  rollTop: 0.4,
  rollBottom: 0.35,
  faceKeep: 0.5,
  flareReach: 1.3,
  bootLength: 0.45,
  bonnetLength: 0.55,
  minGap: 0.03,
  sameStation: 1e-4,
  archClamp: 0.99,
  cornerClear: 0.05,
  cornerMin: 0.08,
  sideMargin: 0.12,
} as const;

export const CABIN = {
  glassSink: 0.04,
  roofArch: 0.03,
  crown: 0.02,
  lowerPower: 6,
  powerGain: 1,
  skinFrom: 0.42,
  skinOut: 0.03,
  skinIn: 0.012,
  skinReach: 0.07,
  pillarAngle: 0.5,
  pillarWidth: 0.075,
  pillarDepth: 0.045,
  pillarSteps: 5,
  pillarProud: 0.009,
  normalStep: 1e-3,
  skinStationsMin: 3,
  pillarRoofTuck: 0.04,
  sailWidth: 0.2,
  bPillarRoof: 0.85,
  bPillarTop: 0.45,
  bPillarWidth: 0.1,
  profilePower: 3,
} as const;

export const BUMPER = {
  lift: 0.13,
  depth: 0.15,
  height: 0.15,
  proud: 0.05,
  wrap: 0.22,
  archClear: 0.06,
  power: 3.5,
} as const;

export const LAMP = {
  roundWidth: 0.25,
  roundHeight: 0.2,
  roundDepth: 0.16,
  roundSink: 0.3,
  roundDrop: 0.15,
  wideWidth: 0.34,
  wideHeight: 0.12,
  wideDepth: 0.08,
  wideDrop: 0.09,
  radius: 0.03,
  margin: 0.03,
  tailWidth: 0.3,
  tailHeight: 0.13,
  tailDepth: 0.08,
  tailDrop: 0.09,
  grilleGap: 0.05,
  grilleMin: 0.12,
  bumperGap: 0.005,
  grilleHeight: 0.12,
  grilleRise: 0.45,
  grilleDepth: 0.07,
  grilleRadius: 0.025,
} as const;

export const FITTING = {
  lipWidth: 0.1,
  lipThickness: 0.07,
  lipOut: 0.025,
  lipRadial: 0.025,
  lipRise: 0.3,
  lipSides: 6,
  lipPower: 3,
  mirrorBack: 0.22,
  mirrorRise: 0.13,
  mirrorReach: 0.15,
  mirrorHead: [0.07, 0.1, 0.16] as readonly [number, number, number],
  mirrorStalk: [0.16, 0.035, 0.05] as readonly [number, number, number],
  mirrorRadius: 0.025,
  seamSize: 0.024,
  seamSides: 5,
  seamPower: 2,
  seamOut: 0.004,
  seamFrom: -0.55,
  seamTo: 0.42,
  seamSteps: 6,
  doorFront: 0.08,
  doorLength: 1.05,
  doorMin: 0.4,
  archClear: 0.06,
} as const;

export interface BodyForm {
  readonly style: BodyStyle;
  readonly detail: BodyDetail;
  readonly front: number;
  readonly rear: number;
  readonly corner: number;
  readonly cabinHalfWidth: number;
  section(z: number): Section;
  cabin(z: number): Section;
  glassBase(z: number): number;
  roofLine(z: number): number;
  bodyStations(): number[];
}

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

function wheelZs(style: BodyStyle): readonly number[] {
  return [style.rearWheelZ, style.frontWheelZ];
}

function archStart(style: BodyStyle): number {
  return Math.asin(clamp((style.bottom - style.wheelCentreY) / style.archRadius, -BODY_SHAPE.archClamp, BODY_SHAPE.archClamp));
}

export function archLift(style: BodyStyle, z: number): number {
  let lift = -Infinity;
  for (const wheelZ of wheelZs(style)) {
    const d = Math.abs(z - wheelZ);
    if (d < style.archRadius) lift = Math.max(lift, style.wheelCentreY + Math.sqrt(style.archRadius ** 2 - d * d));
  }
  return lift;
}

function flareAt(style: BodyStyle, z: number): number {
  let bump = 0;
  const reach = style.archRadius * BODY_SHAPE.flareReach;
  for (const wheelZ of wheelZs(style)) {
    const d = Math.abs(z - wheelZ);
    if (d < reach) bump = Math.max(bump, 0.5 + 0.5 * Math.cos((Math.PI * d) / reach));
  }
  return style.flare * bump;
}

function cornerRadius(style: BodyStyle): number {
  const front = style.length / 2, rear = -front;
  const frontGap = front - (style.frontWheelZ + style.archRadius);
  const rearGap = style.rearWheelZ - style.archRadius - rear;
  return Math.max(BODY_SHAPE.cornerMin, Math.min(style.corner, frontGap - BODY_SHAPE.cornerClear, rearGap - BODY_SHAPE.cornerClear, style.width / 2 - BODY_SHAPE.sideMargin));
}

export function bodyForm(style: BodyStyle, detail: BodyDetail = HERO_DETAIL): BodyForm {
  const front = style.length / 2, rear = -front;
  const corner = cornerRadius(style);
  const deckKnots: Point2[] = [
    [rear, style.tail],
    [rear + BODY_SHAPE.bootLength, style.belt],
    [style.cabinFront, style.belt],
    [front - BODY_SHAPE.bonnetLength, style.belt - style.hoodDrop],
    [front, style.nose],
  ];
  const deck = smoothCurve(deckKnots.filter((knot, i) => i === 0 || knot[0] > (deckKnots[i - 1]?.[0] ?? -Infinity)));
  const shoulderBase = style.bottom + (style.belt - style.bottom) * BODY_SHAPE.shoulder;
  const section = (z: number): Section => {
    const d = Math.max(0, Math.min(front - z, z - rear));
    const pinch = d < corner ? corner - Math.sqrt(Math.max(0, corner * corner - (corner - d) ** 2)) : 0;
    const raw = deck(z);
    const roll = Math.min(pinch, ((raw - style.bottom) * (1 - BODY_SHAPE.faceKeep)) / (BODY_SHAPE.rollTop + BODY_SHAPE.rollBottom));
    const top = raw - roll * BODY_SHAPE.rollTop;
    const clear = BODY_SHAPE.shoulderClear;
    const bottom = Math.min(top - clear * 2, Math.max(style.bottom + roll * BODY_SHAPE.rollBottom, archLift(style, z)));
    return {
      halfWidth: style.width / 2 - pinch + flareAt(style, z),
      bottom,
      shoulder: clamp(shoulderBase, bottom + clear, top - clear),
      top,
      tuck: BODY_SHAPE.tuck,
      tumble: style.tumblehome,
      crown: BODY_SHAPE.crown,
      lowerPower: BODY_SHAPE.lowerPower,
      upperPower: style.round,
    };
  };
  const cabinHalfWidth = style.width / 2 - style.cabinInset;
  const glassBase = (z: number): number => topAt(section(z), cabinHalfWidth) - CABIN.glassSink;
  const roofLine = smoothCurve([
    [style.cabinRear, glassBase(style.cabinRear)],
    [style.roofRear, style.roofHeight],
    [(style.roofRear + style.roofFront) / 2, style.roofHeight + CABIN.roofArch],
    [style.roofFront, style.roofHeight],
    [style.cabinFront, glassBase(style.cabinFront)],
  ]);
  const cabin = (z: number): Section => {
    const base = glassBase(z);
    return {
      halfWidth: cabinHalfWidth,
      bottom: base,
      shoulder: base,
      top: Math.max(base, roofLine(z)),
      tuck: 0,
      tumble: style.cabinLean,
      crown: CABIN.crown,
      lowerPower: CABIN.lowerPower,
      upperPower: style.round + CABIN.powerGain,
    };
  };
  const bodyStations = (): number[] => {
    const fixed: number[] = [];
    for (let i = 0; i <= detail.cornerSteps; i++) {
      const d = corner - corner * Math.sin((Math.PI / 2) * (i / detail.cornerSteps));
      fixed.push(front - d, rear + d);
    }
    const start = archStart(style);
    for (const wheelZ of wheelZs(style)) {
      for (let i = 0; i <= detail.archSteps; i++) fixed.push(wheelZ + style.archRadius * Math.cos(start + ((Math.PI - 2 * start) * i) / detail.archSteps));
    }
    const span = front - rear - corner * 2;
    const count = Math.max(1, Math.ceil(span / detail.station));
    const loose: number[] = [];
    for (let i = 0; i <= count; i++) {
      const z = rear + corner + (span * i) / count;
      if (fixed.every((f) => Math.abs(f - z) > BODY_SHAPE.minGap)) loose.push(z);
    }
    const sorted = [...fixed, ...loose].sort((a, b) => a - b);
    return sorted.filter((z, i) => i === 0 || z - (sorted[i - 1] ?? -Infinity) > BODY_SHAPE.sameStation);
  };
  return { style, detail, front, rear, corner, cabinHalfWidth, section, cabin, glassBase, roofLine, bodyStations };
}

export function bodyShellGeometry(form: BodyForm): THREE.BufferGeometry {
  return loft(form.bodyStations().map((z) => sectionRing(form.section(z), z, form.detail.ring)));
}

function cabinStations(from: number, to: number, steps: number): number[] {
  const zs: number[] = [];
  for (let i = 0; i <= steps; i++) zs.push((from + to) / 2 - ((to - from) / 2) * Math.cos((Math.PI * i) / steps));
  return zs;
}

export function glassGeometry(form: BodyForm): THREE.BufferGeometry {
  const { style, detail } = form;
  return loft(cabinStations(style.cabinRear, style.cabinFront, detail.cabinSteps).map((z) => sectionRing(form.cabin(z), z, detail.cabinRing)), false);
}

function outward(section: Section, angle: number): Point2 {
  const step = CABIN.normalStep;
  const [x0, y0] = sectionPoint(section, angle - step);
  const [x1, y1] = sectionPoint(section, angle + step);
  const length = Math.hypot(x1 - x0, y1 - y0) || 1;
  return [(y1 - y0) / length, -(x1 - x0) / length];
}

function onSurface(section: Section, angle: number, offset: number, side: number, z: number): THREE.Vector3 {
  const [x, y] = sectionPoint(section, angle);
  const [nx, ny] = outward(section, angle);
  return new THREE.Vector3(side * (x + nx * offset), y + ny * offset, z);
}

export function roofSkinGeometry(form: BodyForm): THREE.BufferGeometry {
  const { style, detail } = form;
  const from = (Math.PI / 2) * CABIN.skinFrom;
  const angles: number[] = [];
  for (let i = 0; i < detail.skinSteps; i++) angles.push(from + ((Math.PI / 2 - from) * i) / detail.skinSteps);
  const zs = cabinStations(style.roofRear - CABIN.skinReach, style.roofFront + CABIN.skinReach, Math.max(CABIN.skinStationsMin, Math.round(detail.cabinSteps / 2)));
  const rings = zs.map((z) => {
    const section = form.cabin(z);
    const arc = (offset: number): THREE.Vector3[] => [
      ...angles.map((a) => onSurface(section, a, offset, 1, z)),
      onSurface(section, Math.PI / 2, offset, 1, z),
      ...[...angles].reverse().map((a) => onSurface(section, a, offset, -1, z)),
    ];
    return [...arc(CABIN.skinOut), ...arc(-CABIN.skinIn).reverse()];
  });
  return loft(rings);
}

function pillar(form: BodyForm, from: number, to: number, side: number, width: number): THREE.BufferGeometry {
  const path: THREE.Vector3[] = [];
  const angle = (Math.PI / 2) * CABIN.pillarAngle;
  for (let i = 0; i <= CABIN.pillarSteps; i++) {
    const z = from + ((to - from) * i) / CABIN.pillarSteps;
    path.push(onSurface(form.cabin(z), angle, CABIN.pillarProud, side, z));
  }
  const [nx, ny] = outward(form.cabin(from), angle);
  return sweep(path, roundProfile(width, CABIN.pillarDepth, form.detail.sweepSides, CABIN.profilePower), new THREE.Vector3(side * nx, ny, 0));
}

function bPillar(form: BodyForm, z: number, side: number): THREE.BufferGeometry {
  const section = form.cabin(z);
  const path: THREE.Vector3[] = [];
  const top = (Math.PI / 2) * CABIN.bPillarTop;
  for (let i = 0; i <= CABIN.pillarSteps; i++) path.push(onSurface(section, (top * i) / CABIN.pillarSteps, CABIN.pillarProud, side, z));
  return sweep(path, roundProfile(CABIN.pillarDepth, CABIN.bPillarWidth, form.detail.sweepSides, CABIN.profilePower), new THREE.Vector3(0, 0, 1));
}

function cabinParts(form: BodyForm, colours: BodyColours): Part[] {
  const { style } = form;
  const parts: Part[] = [part(glassGeometry(form), colours.glass), part(roofSkinGeometry(form), colours.roof)];
  if (!form.detail.fittings) return parts;
  for (const side of [1, -1]) {
    parts.push(
      part(pillar(form, style.roofFront - CABIN.pillarRoofTuck, style.cabinFront, side, CABIN.pillarWidth), colours.paint),
      part(pillar(form, style.roofRear + CABIN.pillarRoofTuck, style.cabinRear, side, CABIN.sailWidth), colours.paint),
    );
    if (style.roofFront - style.roofRear >= CABIN.bPillarRoof) parts.push(part(bPillar(form, (style.roofRear + style.roofFront) / 2, side), colours.paint));
  }
  return parts;
}

function bumperGeometry(form: BodyForm, end: number): THREE.BufferGeometry {
  const { style, detail, corner } = form;
  const tip = end > 0 ? form.front : form.rear;
  const y = style.bottom + BUMPER.lift;
  const cornerZ = tip - end * corner;
  const sideX = sideAt(form.section(cornerZ), y);
  const archEdge = end > 0 ? style.frontWheelZ + style.archRadius : style.rearWheelZ - style.archRadius;
  const wrap = Math.max(0, Math.min(BUMPER.wrap, end * (cornerZ - archEdge) - BUMPER.archClear));
  const reach = corner + BUMPER.proud;
  const centreX = sideX - corner;
  const path: THREE.Vector3[] = wrap > BODY_SHAPE.minGap ? [new THREE.Vector3(sideX + BUMPER.proud, y, cornerZ - end * wrap)] : [];
  for (let i = 0; i <= detail.cornerSteps; i++) {
    const a = (Math.PI / 2) * (i / detail.cornerSteps);
    path.push(new THREE.Vector3(centreX + reach * Math.cos(a), y, cornerZ + end * reach * Math.sin(a)));
  }
  for (let i = detail.cornerSteps; i >= 0; i--) {
    const a = (Math.PI / 2) * (i / detail.cornerSteps);
    path.push(new THREE.Vector3(-centreX - reach * Math.cos(a), y, cornerZ + end * reach * Math.sin(a)));
  }
  if (wrap > BODY_SHAPE.minGap) path.push(new THREE.Vector3(-sideX - BUMPER.proud, y, cornerZ - end * wrap));
  return sweep(path, roundProfile(BUMPER.depth, BUMPER.height, detail.sweepSides, BUMPER.power), new THREE.Vector3(0, 1, 0));
}

function archLip(form: BodyForm, wheelZ: number, side: number): THREE.BufferGeometry {
  const { style } = form;
  const start = archStart(style);
  const path: THREE.Vector3[] = [];
  const radius = style.archRadius + FITTING.lipRadial;
  for (let i = 0; i <= form.detail.archSteps; i++) {
    const a = start + ((Math.PI - 2 * start) * i) / form.detail.archSteps;
    const z = wheelZ + radius * Math.cos(a);
    const section = form.section(z);
    const x = sideAt(section, section.bottom + (section.shoulder - section.bottom) * FITTING.lipRise);
    path.push(new THREE.Vector3(side * (x + FITTING.lipOut), style.wheelCentreY + radius * Math.sin(a), z));
  }
  return sweep(path, roundProfile(FITTING.lipWidth, FITTING.lipThickness, FITTING.lipSides, FITTING.lipPower), new THREE.Vector3(side, 0, 0));
}

function doorSeams(form: BodyForm): number[] {
  const { style } = form;
  const frontArch = style.frontWheelZ - style.archRadius - FITTING.archClear;
  const rearArch = style.rearWheelZ + style.archRadius + FITTING.archClear;
  const seamFront = Math.min(style.cabinFront - FITTING.doorFront, frontArch);
  const seamRear = Math.max(seamFront - FITTING.doorLength, rearArch);
  return seamFront - seamRear >= FITTING.doorMin ? [seamFront, seamRear] : [];
}

function seam(form: BodyForm, z: number, side: number): THREE.BufferGeometry {
  const section = form.section(z);
  const path: THREE.Vector3[] = [];
  for (let i = 0; i <= FITTING.seamSteps; i++) {
    const a = (Math.PI / 2) * (FITTING.seamFrom + ((FITTING.seamTo - FITTING.seamFrom) * i) / FITTING.seamSteps);
    path.push(onSurface(section, a, FITTING.seamOut, side, z));
  }
  return sweep(path, roundProfile(FITTING.seamSize, FITTING.seamSize, FITTING.seamSides, FITTING.seamPower), new THREE.Vector3(0, 0, 1));
}

function lampParts(form: BodyForm, colours: BodyColours): Part[] {
  const { style } = form;
  const nose = form.section(form.front), tail = form.section(form.rear);
  const bumperTop = style.bottom + BUMPER.lift + BUMPER.height / 2;
  const above = (height: number): number => bumperTop + height / 2 + LAMP.bumperGap;
  const parts: Part[] = [];
  for (const side of [1, -1]) {
    if (style.lamp === 'round') {
      const x = nose.halfWidth - LAMP.roundWidth / 2 - LAMP.margin;
      const y = Math.max(nose.top - LAMP.roundHeight * LAMP.roundDrop, above(LAMP.roundHeight));
      parts.push(part(lens(LAMP.roundWidth, LAMP.roundHeight, LAMP.roundDepth), colours.lamp, [side * x, y, form.front - LAMP.roundDepth * LAMP.roundSink]));
    } else {
      const x = nose.halfWidth - LAMP.wideWidth / 2 - LAMP.margin;
      const y = Math.max(nose.top - LAMP.wideDrop, above(LAMP.wideHeight));
      parts.push(part(roundedBox(LAMP.wideWidth, LAMP.wideHeight, LAMP.wideDepth, LAMP.radius), colours.lamp, [side * x, y, form.front]));
    }
    const tx = tail.halfWidth - LAMP.tailWidth / 2 - LAMP.margin;
    const ty = Math.max(tail.top - LAMP.tailDrop, above(LAMP.tailHeight));
    parts.push(part(roundedBox(LAMP.tailWidth, LAMP.tailHeight, LAMP.tailDepth, LAMP.radius), colours.tail, [side * tx, ty, form.rear]));
  }
  const lampWidth = style.lamp === 'round' ? LAMP.roundWidth : LAMP.wideWidth;
  const grilleHalf = Math.max(LAMP.grilleMin, nose.halfWidth - lampWidth - LAMP.margin - LAMP.grilleGap);
  const grilleY = Math.max(nose.bottom + (nose.top - nose.bottom) * LAMP.grilleRise, above(LAMP.grilleHeight));
  parts.push(part(roundedBox(grilleHalf * 2, LAMP.grilleHeight, LAMP.grilleDepth, LAMP.grilleRadius), colours.trim, [0, grilleY, form.front]));
  return parts;
}

function fittingParts(form: BodyForm, colours: BodyColours): Part[] {
  const { style } = form;
  const parts: Part[] = [];
  const mirrorZ = style.cabinFront - FITTING.mirrorBack;
  const mirrorY = form.glassBase(mirrorZ) + FITTING.mirrorRise;
  const glassX = sideAt(form.cabin(mirrorZ), mirrorY);
  const [hw, hh, hd] = FITTING.mirrorHead, [sw, sh, sd] = FITTING.mirrorStalk;
  for (const side of [1, -1]) {
    for (const wheelZ of wheelZs(style)) parts.push(part(archLip(form, wheelZ, side), colours.lip));
    for (const z of doorSeams(form)) parts.push(part(seam(form, z, side), colours.trim));
    parts.push(
      part(roundedBox(sw, sh, sd, FITTING.mirrorRadius / 2), colours.trim, [side * (glassX + sw / 2), mirrorY, mirrorZ]),
      part(roundedBox(hw, hh, hd, FITTING.mirrorRadius), colours.paint, [side * (glassX + FITTING.mirrorReach), mirrorY, mirrorZ]),
    );
  }
  return parts;
}

export function surfaceStrip(sectionAt: (z: number) => Section, from: number, to: number, zs: readonly number[], lift: number, sink: number, across: number): THREE.BufferGeometry {
  const rings = zs.map((z) => {
    const section = sectionAt(z);
    const xs: number[] = [];
    for (let i = 0; i <= across; i++) xs.push(from + ((to - from) * i) / across);
    const at = (x: number, offset: number): THREE.Vector3 => new THREE.Vector3(x, topAt(section, Math.abs(x)) + offset, z);
    return [...xs.map((x) => at(x, -sink)), ...[...xs].reverse().map((x) => at(x, lift))];
  });
  return loft(rings);
}

export function carBodyParts(style: BodyStyle, colours: BodyColours, detail: BodyDetail = HERO_DETAIL): Part[] {
  const form = bodyForm(style, detail);
  return [
    part(bodyShellGeometry(form), colours.paint),
    ...cabinParts(form, colours),
    part(bumperGeometry(form, 1), colours.bumper),
    part(bumperGeometry(form, -1), colours.bumper),
    ...lampParts(form, colours),
    ...(detail.fittings ? fittingParts(form, colours) : []),
  ];
}

export interface WheelColours {
  readonly tyre: THREE.ColorRepresentation;
  readonly rim: THREE.ColorRepresentation;
  readonly hub: THREE.ColorRepresentation;
}

export interface WheelDetail {
  readonly segments: number;
  readonly tyreSteps: number;
  readonly spokes: number;
}

export const HERO_WHEEL: WheelDetail = { segments: 16, tyreSteps: 10, spokes: 5 };

export const PROP_WHEEL: WheelDetail = { segments: 12, tyreSteps: 6, spokes: 0 };

export const WHEEL_SHAPE = {
  tyreInner: 0.6,
  tyrePower: 3.2,
  rim: 0.66,
  rimLip: 0.8,
  dish: 0.32,
  dishEdge: 0.86,
  hub: 0.2,
  hubFace: 0.55,
  hubFlare: 1.35,
  capScale: 0.72,
  capProud: 0.03,
  capSides: 12,
  spokeFrom: 1.05,
  spokeTo: 0.92,
  spokeWidth: 0.12,
  spokeProud: 0.03,
} as const;

function tyreProfile(radius: number, width: number, steps: number): Point2[] {
  const inner = radius * WHEEL_SHAPE.tyreInner;
  const centre = (radius + inner) / 2, depth = (radius - inner) / 2;
  const points: Point2[] = [];
  const shape = (value: number): number => Math.sign(value) * Math.abs(value) ** (2 / WHEEL_SHAPE.tyrePower);
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (Math.PI * 2 * i) / steps;
    points.push([centre + shape(Math.cos(a)) * depth, (shape(Math.sin(a)) * width) / 2]);
  }
  return points;
}

function rimProfile(radius: number, width: number): Point2[] {
  const rim = radius * WHEEL_SHAPE.rim, hub = radius * WHEEL_SHAPE.hub;
  const lip = (width / 2) * WHEEL_SHAPE.rimLip, dish = (width / 2) * WHEEL_SHAPE.dish, face = (width / 2) * WHEEL_SHAPE.hubFace;
  const half: Point2[] = [
    [0, face],
    [hub, face],
    [hub * WHEEL_SHAPE.hubFlare, dish],
    [rim * WHEEL_SHAPE.dishEdge, dish],
    [rim, lip],
  ];
  return [...half.map(([r, y]): Point2 => [r, -y]), ...[...half].reverse()];
}

export function wheelParts(radius: number, width: number, colours: WheelColours, at: readonly [number, number, number] = [0, 0, 0], detail: WheelDetail = HERO_WHEEL): Part[] {
  const [x, y, z] = at;
  const across: readonly [number, number, number] = [0, 0, Math.PI / 2];
  const hub = radius * WHEEL_SHAPE.hub;
  const parts: Part[] = [
    part(lathe(tyreProfile(radius, width, detail.tyreSteps), detail.segments), colours.tyre, [x, y, z]),
    part(lathe(rimProfile(radius, width), detail.segments), colours.rim, [x, y, z]),
    part(cylinder(hub * WHEEL_SHAPE.capScale, hub * WHEEL_SHAPE.capScale, width * WHEEL_SHAPE.hubFace + WHEEL_SHAPE.capProud * 2, Math.min(WHEEL_SHAPE.capSides, detail.segments)), colours.hub, [x, y, z], across),
  ];
  const from = hub * WHEEL_SHAPE.spokeFrom, to = radius * WHEEL_SHAPE.rim * WHEEL_SHAPE.spokeTo;
  const middle = (from + to) / 2;
  const thickness = width * WHEEL_SHAPE.dish + WHEEL_SHAPE.spokeProud * 2;
  for (let i = 0; i < detail.spokes; i++) {
    const angle = (i / detail.spokes) * Math.PI * 2;
    parts.push(part(box(thickness, to - from, radius * WHEEL_SHAPE.spokeWidth), colours.hub, [x, y + Math.sin(angle) * middle, z + Math.cos(angle) * middle], [Math.PI / 2 - angle, 0, 0]));
  }
  return parts;
}
