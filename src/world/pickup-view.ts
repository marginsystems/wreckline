import * as THREE from 'three';
import { PICKUP, PICKUP_KINDS, type PickupKind, type Pickups } from '../../sim/pickups.ts';
import { toon } from '../render/toon.ts';
import { stepSpring, UI_SPRINGS, type SpringState } from '../ui-spring.ts';
import { box, cylinder, mergeParts, part, type Part } from './parts.ts';

export const PICKUP_LOOK = {
  colours: {
    repair: { main: 0x46c84a, accent: 0x1f6b2a },
    armour: { main: 0x3d7ff2, accent: 0xeaf2ff },
    ram: { main: 0xff7a1f, accent: 0x8a3a12 },
    blades: { main: 0x2fd6e0, accent: 0x13606a },
    spikes: { main: 0xe0324a, accent: 0xf2eef6 },
    nitro: { main: 0xffd21f, accent: 0xe2401c },
    time: { main: 0xb45cf0, accent: 0xfdf8ec },
  } satisfies Record<PickupKind, { readonly main: number; readonly accent: number }>,
  ink: 0x2a2622,
  bone: 0xfff1d6,
  tokenSize: 1.35,
  bevel: 0.035,
  bevelSegments: 2,
  curveSegments: 18,
  roundSegments: 18,
  spinRate: 1.5,
  bobRate: 2.3,
  bobHeight: 0.16,
  takenLift: 0.9,
  glowRadius: 1.9,
  glowLift: 0.04,
  glowPulse: 0.08,
  glowPulseRate: 3.1,
  glowRings: [
    [0, 0.62],
    [0.45, 0.4],
    [1, 0],
  ] as readonly (readonly [number, number])[],
  glowSegments: 28,
  phaseSpread: 2.39996,
} as const;

export interface PickupView {
  readonly object: THREE.Object3D;
  readonly unInked: THREE.Object3D;
  update(pickups: Pickups, dt: number): void;
}

type Vec3 = readonly [number, number, number];

function extrude(shape: THREE.Shape, depth: number): THREE.BufferGeometry {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: PICKUP_LOOK.bevel,
    bevelSize: PICKUP_LOOK.bevel,
    bevelSegments: PICKUP_LOOK.bevelSegments,
    curveSegments: PICKUP_LOOK.curveSegments,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

function group(parts: readonly Part[], turn: Vec3, at: Vec3 = [0, 0, 0]): Part[] {
  const whole = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
  return parts.map((piece) => {
    const geometry = piece.geometry.clone();
    if (piece.turn) geometry.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...piece.turn)));
    if (piece.at) geometry.translate(...piece.at);
    geometry.applyMatrix4(whole);
    return part(geometry, piece.colour);
  });
}

const round = (top: number, bottom: number, height: number): THREE.BufferGeometry => cylinder(top, bottom, height, PICKUP_LOOK.roundSegments);

function wrenchShape(): THREE.Shape {
  const shape = new THREE.Shape();
  const head = { y: 0.45, r: 0.36 };
  const jaw = 0.11;
  const jawTop = head.y + Math.sqrt(head.r * head.r - jaw * jaw);
  const neck = Math.atan2(0.13 - head.y, 0.12);
  const lip = Math.atan2(jawTop - head.y, jaw);
  shape.moveTo(0.12, -0.7);
  shape.lineTo(0.12, 0.13);
  shape.absarc(0, head.y, head.r, neck, lip, false);
  shape.lineTo(jaw, head.y);
  shape.lineTo(-jaw, head.y);
  shape.lineTo(-jaw, jawTop);
  shape.absarc(0, head.y, head.r, Math.PI - lip, Math.PI - neck, false);
  shape.lineTo(-0.12, -0.7);
  shape.absarc(0, -0.7, 0.12, Math.PI, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, -0.68, 0.055, 0, Math.PI * 2, false);
  shape.holes.push(hole);
  return shape;
}

function shieldShape(scale: number): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-0.55 * scale, 0.55 * scale);
  shape.quadraticCurveTo(0, 0.7 * scale, 0.55 * scale, 0.55 * scale);
  shape.lineTo(0.55 * scale, 0.05 * scale);
  shape.quadraticCurveTo(0.5 * scale, -0.5 * scale, 0, -0.8 * scale);
  shape.quadraticCurveTo(-0.5 * scale, -0.5 * scale, -0.55 * scale, 0.05 * scale);
  shape.closePath();
  return shape;
}

function bladeShape(): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-0.075, -0.2);
  shape.lineTo(0.075, -0.2);
  shape.lineTo(0.095, 0.62);
  shape.lineTo(0, 0.86);
  shape.lineTo(-0.095, 0.62);
  shape.closePath();
  return shape;
}

function boltShape(): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(0.07, 0.3);
  shape.lineTo(-0.13, -0.02);
  shape.lineTo(-0.01, -0.02);
  shape.lineTo(-0.07, -0.3);
  shape.lineTo(0.14, 0.05);
  shape.lineTo(0.02, 0.05);
  shape.closePath();
  return shape;
}

function repairParts(): Part[] {
  const { main, accent } = PICKUP_LOOK.colours.repair;
  return group([part(extrude(wrenchShape(), 0.16), main, [0, 0.05, 0]), part(box(0.3, 0.4, 0.26), accent, [0, -0.25, 0])], [0, 0, 0.62]);
}

function armourParts(): Part[] {
  const { main, accent } = PICKUP_LOOK.colours.armour;
  const parts: Part[] = [part(extrude(shieldShape(1), 0.16), main)];
  for (const side of [1, -1]) {
    const inset = part(extrude(shieldShape(0.64), 0.03), accent, [0, 0.02, side * 0.12]);
    parts.push(inset, part(box(0.12, 0.62, 0.06), main, [0, 0, side * 0.16]), part(box(0.46, 0.12, 0.06), main, [0, 0.14, side * 0.16]));
  }
  return parts;
}

function ramParts(): Part[] {
  const { main, accent } = PICKUP_LOOK.colours.ram;
  const lying: Vec3 = [0, 0, Math.PI / 2];
  const parts: Part[] = [
    part(round(0.2, 0.2, 0.95), accent, [-0.2, 0, 0], lying),
    part(round(0.215, 0.215, 0.08), PICKUP_LOOK.ink, [-0.55, 0, 0], lying),
    part(round(0.215, 0.215, 0.08), PICKUP_LOOK.ink, [0.05, 0, 0], lying),
    part(round(0.3, 0.34, 0.34), main, [0.42, 0, 0], lying),
    part(round(0.22, 0.3, 0.12), main, [0.65, 0, 0], lying),
  ];
  for (const side of [1, -1]) parts.push(part(new THREE.TorusGeometry(0.17, 0.065, 10, 18, Math.PI * 1.4), PICKUP_LOOK.bone, [0.38, 0.14, side * 0.3]));
  return group(parts, [0, 0, 0.12]);
}

function bladesParts(): Part[] {
  const { main, accent } = PICKUP_LOOK.colours.blades;
  const sword = (): Part[] => [
    part(extrude(bladeShape(), 0.04), main),
    part(box(0.42, 0.08, 0.12), accent, [0, -0.24, 0]),
    part(round(0.05, 0.05, 0.26), PICKUP_LOOK.ink, [0, -0.41, 0]),
    part(new THREE.SphereGeometry(0.075, 14, 10), accent, [0, -0.58, 0]),
  ];
  return [...group(sword(), [0, 0, 0.68], [0, 0.04, 0.05]), ...group(sword(), [0, 0, -0.68], [0, 0.04, -0.05])];
}

function spikesParts(): Part[] {
  const { main, accent } = PICKUP_LOOK.colours.spikes;
  const parts: Part[] = [part(new THREE.SphereGeometry(0.4, 22, 16), main)];
  const golden = (1 + Math.sqrt(5)) / 2;
  const directions: THREE.Vector3[] = [];
  for (const a of [1, -1]) {
    for (const b of [golden, -golden]) {
      directions.push(new THREE.Vector3(0, a, b), new THREE.Vector3(a, b, 0), new THREE.Vector3(b, 0, a));
    }
  }
  const up = new THREE.Vector3(0, 1, 0);
  for (const direction of directions) {
    direction.normalize();
    const turn = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, direction));
    const at = direction.clone().multiplyScalar(0.5);
    parts.push(part(new THREE.ConeGeometry(0.11, 0.3, 12), accent, [at.x, at.y, at.z], [turn.x, turn.y, turn.z]));
  }
  return parts;
}

function nitroParts(): Part[] {
  const { main, accent } = PICKUP_LOOK.colours.nitro;
  const parts: Part[] = [
    part(round(0.27, 0.27, 0.78), main),
    part(new THREE.SphereGeometry(0.27, PICKUP_LOOK.roundSegments, 8, 0, Math.PI * 2, 0, Math.PI / 2), main, [0, 0.39, 0]),
    part(round(0.285, 0.285, 0.07), PICKUP_LOOK.ink, [0, 0.24, 0]),
    part(round(0.285, 0.285, 0.07), PICKUP_LOOK.ink, [0, -0.3, 0]),
    part(round(0.07, 0.07, 0.18), PICKUP_LOOK.ink, [0, 0.72, 0]),
    part(new THREE.TorusGeometry(0.12, 0.03, 8, 16), accent, [0, 0.8, 0], [Math.PI / 2, 0, 0]),
    part(new THREE.ConeGeometry(0.16, 0.2, 14), PICKUP_LOOK.ink, [0, -0.49, 0], [Math.PI, 0, 0]),
  ];
  for (const side of [1, -1]) parts.push(part(extrude(boltShape(), 0.03), accent, [0, -0.02, side * 0.27], [0, side > 0 ? 0 : Math.PI, 0]));
  return group(parts, [0, 0, 0.32]);
}

function timeParts(): Part[] {
  const { main, accent } = PICKUP_LOOK.colours.time;
  const facing: Vec3 = [Math.PI / 2, 0, 0];
  const parts: Part[] = [
    part(cylinder(0.5, 0.5, 0.24, 22), main, [0, 0, 0], facing),
    part(round(0.05, 0.07, 0.16), main, [0, 0.56, 0]),
  ];
  for (const side of [1, -1]) {
    parts.push(
      part(cylinder(0.4, 0.4, 0.04, 22), accent, [0, 0, side * 0.12], facing),
      part(box(0.06, 0.28, 0.03), PICKUP_LOOK.ink, [0, 0.11, side * 0.15]),
      part(box(0.22, 0.06, 0.03), PICKUP_LOOK.ink, [0.09, 0, side * 0.15]),
      part(new THREE.SphereGeometry(0.19, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), main, [side * 0.32, 0.4, 0], [0, 0, -side * 0.6]),
      part(round(0.035, 0.05, 0.22), main, [side * 0.3, -0.5, 0], [0, 0, side * 0.5]),
    );
  }
  return parts;
}

const SHAPES: Readonly<Record<PickupKind, () => readonly Part[]>> = {
  repair: repairParts,
  armour: armourParts,
  ram: ramParts,
  blades: bladesParts,
  spikes: spikesParts,
  nitro: nitroParts,
  time: timeParts,
};

function glowDisc(): THREE.BufferGeometry {
  const rings = PICKUP_LOOK.glowRings;
  const segments = PICKUP_LOOK.glowSegments;
  const positions: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  rings.forEach(([radius, alpha]) => {
    for (let s = 0; s < segments; s++) {
      const angle = (s / segments) * Math.PI * 2;
      positions.push(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      colours.push(1, 1, 1, alpha);
    }
  });
  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < segments; s++) {
      const a = r * segments + s, b = r * segments + ((s + 1) % segments);
      const c = a + segments, d = b + segments;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  geometry.setIndex(indices);
  return geometry;
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.frustumCulled = false;
  mesh.visible = count > 0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

interface TokenState {
  readonly instance: number;
  readonly phase: number;
  readonly scale: SpringState;
}

const TOKEN_ATTRIBUTES: readonly string[] = ['position', 'normal', 'color'];

function tokenGeometry(kind: PickupKind): THREE.BufferGeometry {
  const geometry = mergeParts(SHAPES[kind]());
  for (const name of Object.keys(geometry.attributes)) if (!TOKEN_ATTRIBUTES.includes(name)) geometry.deleteAttribute(name);
  return geometry;
}

function tokenBatch(pickups: Pickups, material: THREE.Material): { readonly mesh: THREE.BatchedMesh; readonly instances: number[] } {
  const kinds = PICKUP_KINDS.filter((kind) => pickups.spots.some((spot) => spot.kind === kind));
  const geometries = new Map(kinds.map((kind) => [kind, tokenGeometry(kind)] as const));
  const vertices = [...geometries.values()].reduce((sum, geometry) => sum + geometry.getAttribute('position').count, 0);
  const mesh = new THREE.BatchedMesh(Math.max(1, pickups.spots.length), Math.max(1, vertices), 0, material);
  mesh.name = 'pickup-tokens';
  mesh.visible = pickups.spots.length > 0;
  const ids = new Map<PickupKind, number>();
  for (const [kind, geometry] of geometries) ids.set(kind, mesh.addGeometry(geometry));
  const instances = pickups.spots.map((spot) => {
    const id = ids.get(spot.kind);
    return id === undefined ? -1 : mesh.addInstance(id);
  });
  return { mesh, instances };
}

export function createPickupView(pickups: Pickups): PickupView {
  const object = new THREE.Group();
  const material = toon({ vertexColors: true });
  const batch = tokenBatch(pickups, material);
  object.add(batch.mesh);
  const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  const glow = instanced(glowDisc(), glowMaterial, pickups.spots.length);
  glow.name = 'pickup-glow';
  glow.renderOrder = 1;
  object.add(glow);

  const colour = new THREE.Color();
  const tokens: TokenState[] = [];
  pickups.spots.forEach((spot, i) => {
    const shown = spot.available ? 1 : 0;
    tokens.push({ instance: batch.instances[i] ?? -1, phase: i * PICKUP_LOOK.phaseSpread, scale: { x: shown, v: 0 } });
    glow.setColorAt(i, colour.set(PICKUP_LOOK.colours[spot.kind].main));
  });
  if (glow.instanceColor) glow.instanceColor.needsUpdate = true;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const flat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  let time = 0;

  const view: PickupView = {
    object,
    unInked: glow,
    update(next, dt) {
      time += dt;
      next.spots.forEach((spot, i) => {
        const token = tokens[i];
        if (!token) return;
        stepSpring(token.scale, spot.available ? 1 : 0, spot.available ? UI_SPRINGS.bouncy : UI_SPRINGS.snappy, dt);
        const size = Math.max(0, token.scale.x);
        const lift = (1 - Math.min(1, size)) * PICKUP_LOOK.takenLift;
        const bob = Math.sin(time * PICKUP_LOOK.bobRate + token.phase) * PICKUP_LOOK.bobHeight;
        rotation.setFromAxisAngle(up, time * PICKUP_LOOK.spinRate + token.phase);
        matrix.compose(position.set(spot.x, spot.y + bob + lift, spot.z), rotation, scale.setScalar(size * PICKUP_LOOK.tokenSize));
        if (token.instance >= 0) batch.mesh.setMatrixAt(token.instance, matrix);
        const pulse = 1 + Math.sin(time * PICKUP_LOOK.glowPulseRate + token.phase) * PICKUP_LOOK.glowPulse;
        const radius = size * PICKUP_LOOK.glowRadius * pulse;
        matrix.compose(position.set(spot.x, spot.y - PICKUP.hover + PICKUP_LOOK.glowLift, spot.z), flat, scale.set(radius, 1, radius));
        glow.setMatrixAt(i, matrix);
      });
      glow.instanceMatrix.needsUpdate = true;
    },
  };
  view.update(pickups, 0);
  return view;
}
