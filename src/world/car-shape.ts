import * as THREE from 'three';
import { box, cylinder, part, type Part } from './parts.ts';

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
}

export interface BodyColours {
  readonly paint: THREE.ColorRepresentation;
  readonly trim: THREE.ColorRepresentation;
  readonly glass: THREE.ColorRepresentation;
  readonly lamp: THREE.ColorRepresentation;
  readonly tail: THREE.ColorRepresentation;
  readonly chrome: THREE.ColorRepresentation;
}

export const BODY_SHAPE = {
  bevelThickness: 0.07,
  bevelSize: 0.06,
  bevelSegments: 3,
  curveSegments: 14,
  archSteps: 10,
  cabinBevel: 0.04,
  proud: 0.09,
  bumperProud: 0.1,
} as const;

function arch(points: THREE.Vector2[], centreZ: number, style: BodyStyle): void {
  const lift = Math.min(0.99, Math.max(-0.99, (style.bottom - style.wheelCentreY) / style.archRadius));
  const start = Math.asin(lift);
  for (let i = 0; i <= BODY_SHAPE.archSteps; i++) {
    const angle = start + ((Math.PI - 2 * start) * i) / BODY_SHAPE.archSteps;
    points.push(new THREE.Vector2(centreZ + Math.cos(angle) * style.archRadius, style.wheelCentreY + Math.sin(angle) * style.archRadius));
  }
}

function sideProfile(style: BodyStyle): THREE.Shape {
  const front = style.length / 2, rear = -style.length / 2;
  const points: THREE.Vector2[] = [new THREE.Vector2(front - 0.12, style.bottom)];
  arch(points, style.frontWheelZ, style);
  arch(points, style.rearWheelZ, style);
  points.push(
    new THREE.Vector2(rear + 0.1, style.bottom),
    new THREE.Vector2(rear, style.bottom + 0.14),
    new THREE.Vector2(rear - 0.02, style.tail),
    new THREE.Vector2(rear + 0.45, style.belt),
    new THREE.Vector2(style.cabinFront, style.belt),
    new THREE.Vector2(front - 0.55, style.belt - style.hoodDrop),
    new THREE.Vector2(front, style.nose),
    new THREE.Vector2(front + 0.02, style.bottom + 0.14),
  );
  return new THREE.Shape(points);
}

function cabinProfile(style: BodyStyle): THREE.Shape {
  return new THREE.Shape([
    new THREE.Vector2(style.cabinRear, style.belt - 0.02),
    new THREE.Vector2(style.roofRear, style.roofHeight),
    new THREE.Vector2(style.roofFront, style.roofHeight),
    new THREE.Vector2(style.cabinFront, style.belt - 0.02),
  ]);
}

function extrudeAcross(shape: THREE.Shape, width: number, bevel: number, segments: number): THREE.BufferGeometry {
  const depth = Math.max(0.01, width - bevel * 2);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: segments,
    curveSegments: BODY_SHAPE.curveSegments,
  });
  geometry.rotateY(-Math.PI / 2);
  geometry.translate(depth / 2, 0, 0);
  geometry.computeVertexNormals();
  return geometry;
}

export function carBodyParts(style: BodyStyle, colours: BodyColours): Part[] {
  const front = style.length / 2, rear = -style.length / 2;
  const halfWidth = style.width / 2;
  const cabinWidth = style.width - style.cabinInset * 2;
  const roofLength = style.roofFront - style.roofRear;
  const pillarRise = style.roofHeight - style.belt;
  const parts: Part[] = [
    part(extrudeAcross(sideProfile(style), style.width, BODY_SHAPE.bevelThickness, BODY_SHAPE.bevelSegments), colours.paint),
    part(extrudeAcross(cabinProfile(style), cabinWidth, BODY_SHAPE.cabinBevel, 2), colours.glass),
    part(box(cabinWidth + 0.04, 0.07, roofLength + 0.06), colours.paint, [0, style.roofHeight + 0.02, (style.roofFront + style.roofRear) / 2]),
    part(box(0.07, pillarRise * 1.05, 0.12), colours.paint, [halfWidth - style.cabinInset + 0.005, style.belt + pillarRise / 2, (style.cabinRear + style.cabinFront) / 2 - 0.05]),
    part(box(0.07, pillarRise * 1.05, 0.12), colours.paint, [-halfWidth + style.cabinInset - 0.005, style.belt + pillarRise / 2, (style.cabinRear + style.cabinFront) / 2 - 0.05]),
    part(box(style.width + 0.06, 0.12, 0.16), colours.trim, [0, style.bottom + 0.14, front + BODY_SHAPE.bumperProud]),
    part(box(style.width + 0.06, 0.12, 0.16), colours.trim, [0, style.bottom + 0.14, rear - BODY_SHAPE.bumperProud]),
    part(box(0.05, 0.1, style.length * 0.5), colours.trim, [halfWidth + 0.01, style.bottom + 0.22, (style.frontWheelZ + style.rearWheelZ) / 2]),
    part(box(0.05, 0.1, style.length * 0.5), colours.trim, [-halfWidth - 0.01, style.bottom + 0.22, (style.frontWheelZ + style.rearWheelZ) / 2]),
  ];
  for (const side of [1, -1]) {
    parts.push(
      part(cylinder(0.11, 0.11, 0.06, 14), colours.lamp, [side * (halfWidth - 0.32), style.nose - 0.08, front + BODY_SHAPE.proud - 0.04], [Math.PI / 2, 0, 0]),
      part(box(0.38, 0.14, 0.05), colours.tail, [side * (halfWidth - 0.3), style.tail - 0.08, rear - BODY_SHAPE.proud]),
      part(box(0.12, 0.06, 0.18), colours.chrome, [side * (halfWidth + 0.02), style.belt + 0.06, style.cabinFront - 0.1]),
    );
  }
  return parts;
}

export interface WheelColours {
  readonly tyre: THREE.ColorRepresentation;
  readonly rim: THREE.ColorRepresentation;
  readonly hub: THREE.ColorRepresentation;
}

export function wheelParts(radius: number, width: number, colours: WheelColours, at: readonly [number, number, number] = [0, 0, 0]): Part[] {
  const [x, y, z] = at;
  const across: readonly [number, number, number] = [0, 0, Math.PI / 2];
  const parts: Part[] = [
    part(cylinder(radius, radius, width, 22), colours.tyre, [x, y, z], across),
    part(cylinder(radius * 0.94, radius * 0.94, width + 0.02, 22), colours.tyre, [x, y, z], across),
    part(cylinder(radius * 0.62, radius * 0.62, width + 0.04, 16), colours.rim, [x, y, z], across),
    part(cylinder(radius * 0.2, radius * 0.24, width + 0.1, 12), colours.hub, [x, y, z], across),
  ];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    parts.push(part(box(width + 0.06, radius * 0.5, radius * 0.1), colours.hub, [x, y + Math.sin(angle) * radius * 0.32, z + Math.cos(angle) * radius * 0.32], [Math.PI / 2 - angle, 0, 0]));
  }
  return parts;
}
