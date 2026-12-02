import * as THREE from 'three';
import { createRandom, TOWN, type Building, type Town } from '../../sim/town.ts';
import { asphaltTexture, concreteTexture, facadeTexture, grassTexture, paversTexture, rampTexture, roofTexture, shopfrontTexture, sidewalkTexture } from '../render/painted-textures.ts';
import { toon } from '../render/toon.ts';
import { MeshBuilder, type Vec3 } from './mesh-builder.ts';
import { box, cylinder, mergeParts, part, type Part } from './parts.ts';

export const TOWN_VIEW = {
  groundMargin: 300,
  asphaltMetres: 8,
  slabMetres: 4,
  rampMetres: 2.5,
  wallMetres: 4,
  facadeMetres: 6.4,
  shopMetres: 12.8,
  paversMetres: 3,
  lineWidth: 0.3,
  lineLength: 3,
  lineGap: 3,
  lineLift: 0.02,
  lineColour: 0xf2e4b8,
  crossingStripe: 0.6,
  crossingLength: 3.2,
  stallLength: 4.6,
  stallSpacing: 3.4,
  trunkColour: 0x6b4a30,
  leafColours: [0x5f8a34, 0x6f9a3c, 0x4f7a2c] as readonly number[],
  fountainStone: 0xc9bca6,
  water: 0x4f9cc9,
  buildingTints: [0xfff1dc, 0xf3d9b6, 0xdfe6ea, 0xf6d2c0, 0xe7ecd2, 0xf0e0f0, 0xf9e7a8] as readonly number[],
  trimColours: [0x9c8b74, 0x8d7f70, 0xa38a6a] as readonly number[],
  awningColours: [0xc8402a, 0x2f6f9a, 0x3f7a46, 0xe0a92e, 0x7a4a9a] as readonly number[],
  bandHeight: 0.28,
  parapetHeight: 0.7,
  parapetThickness: 0.35,
  awningChance: 0.6,
  seed: 2026,
} as const;

function texturedMesh(builder: MeshBuilder, map: THREE.Texture, cast = false): THREE.Mesh {
  const mesh = new THREE.Mesh(builder.build(), toon({ map, vertexColors: true }));
  mesh.receiveShadow = true;
  mesh.castShadow = cast;
  return mesh;
}

function ground(town: Town): THREE.Mesh {
  const size = town.size + TOWN_VIEW.groundMargin * 2;
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.rotateX(-Math.PI / 2);
  const map = asphaltTexture();
  map.repeat.set(size / TOWN_VIEW.asphaltMetres, size / TOWN_VIEW.asphaltMetres);
  const mesh = new THREE.Mesh(geometry, toon({ map }));
  mesh.receiveShadow = true;
  return mesh;
}

function overlay(builder: MeshBuilder, colour: THREE.ColorRepresentation, offset: number): THREE.Mesh {
  const material = toon({ color: colour });
  material.polygonOffset = true;
  material.polygonOffsetFactor = offset;
  material.polygonOffsetUnits = offset;
  const mesh = new THREE.Mesh(builder.build(), material);
  mesh.receiveShadow = true;
  return mesh;
}

function flatRect(builder: MeshBuilder, x0: number, z0: number, x1: number, z1: number, y: number): void {
  builder.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], 1, 1);
}

function roadMarkings(town: Town): THREE.Mesh {
  const builder = new MeshBuilder().paint(0xffffff);
  const half = town.size / 2;
  const w = TOWN_VIEW.lineWidth / 2;
  const y = TOWN_VIEW.lineLift;
  const step = TOWN_VIEW.lineLength + TOWN_VIEW.lineGap;
  const nearCrossing = (a: number): boolean => town.roadCentres.some((centre) => Math.abs(a - centre) < TOWN.road / 2 + TOWN_VIEW.crossingLength + 1);
  for (const centre of town.roadCentres.slice(1, -1)) {
    for (let a = -half; a < half; a += step) {
      const b = a + TOWN_VIEW.lineLength;
      if (nearCrossing(a) || nearCrossing(b)) continue;
      flatRect(builder, centre - w, a, centre + w, b, y);
      flatRect(builder, a, centre - w, b, centre + w, y);
    }
  }
  const stripe = TOWN_VIEW.crossingStripe;
  const edge = TOWN.road / 2 + 0.6;
  for (const cx of town.roadCentres) {
    for (const cz of town.roadCentres) {
      for (const side of [-1, 1]) {
        for (let s = -TOWN.road / 2 + 1; s < TOWN.road / 2 - 0.5; s += stripe * 2) {
          const z0 = cz + side * edge, z1 = cz + side * (edge + TOWN_VIEW.crossingLength);
          if (Math.abs(z1) < half) flatRect(builder, cx + s, Math.min(z0, z1), cx + s + stripe, Math.max(z0, z1), y);
          const x0 = cx + side * edge, x1 = cx + side * (edge + TOWN_VIEW.crossingLength);
          if (Math.abs(x1) < half) flatRect(builder, Math.min(x0, x1), cz + s, Math.max(x0, x1), cz + s + stripe, y);
        }
      }
    }
  }
  for (const block of town.blocks.filter((candidate) => candidate.kind === 'lot')) {
    for (const row of [-14, -4, 6, 16]) {
      for (let x = -23.7; x <= 23.7; x += TOWN_VIEW.stallSpacing) flatRect(builder, block.x + x - w, block.z + row - TOWN_VIEW.stallLength / 2, block.x + x + w, block.z + row + TOWN_VIEW.stallLength / 2, y);
    }
  }
  return overlay(builder, TOWN_VIEW.lineColour, -2);
}

function plazas(town: Town): THREE.Mesh {
  const builder = new MeshBuilder().paint(0xffffff);
  const s = 1 / TOWN_VIEW.paversMetres;
  const y = TOWN_VIEW.lineLift / 2;
  for (const block of town.blocks.filter((candidate) => candidate.kind === 'plaza')) {
    const hw = block.w / 2, hd = block.d / 2;
    builder.quad([block.x - hw, y, block.z + hd], [block.x + hw, y, block.z + hd], [block.x + hw, y, block.z - hd], [block.x - hw, y, block.z - hd], block.w * s, block.d * s);
  }
  const material = toon({ map: paversTexture(), vertexColors: true });
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -1;
  const mesh = new THREE.Mesh(builder.build(), material);
  mesh.receiveShadow = true;
  return mesh;
}

function slabs(town: Town): THREE.Object3D {
  const group = new THREE.Group();
  for (const kind of ['sidewalk', 'grass'] as const) {
    const builder = new MeshBuilder().paint(0xffffff);
    for (const slab of town.slabs.filter((candidate) => candidate.kind === kind)) builder.box(slab.x, 0, slab.z, slab.w, TOWN.curb, slab.d, TOWN_VIEW.slabMetres, { sides: false });
    if (!builder.empty) group.add(texturedMesh(builder, kind === 'sidewalk' ? sidewalkTexture() : grassTexture()));
  }
  const kerbs = new MeshBuilder().paint(0xffffff);
  for (const slab of town.slabs) kerbs.box(slab.x, 0, slab.z, slab.w, TOWN.curb, slab.d, 1, { top: false });
  group.add(texturedMesh(kerbs, concreteTexture()));
  return group;
}

const pick = <T>(random: () => number, items: readonly T[], fallback: T): T => items[Math.floor(random() * items.length)] ?? fallback;

function buildingTrim(building: Building, random: () => number): Part[] {
  const trim = pick(random, TOWN_VIEW.trimColours, 0x9c8b74);
  const { x, z, w, d, h } = building;
  const t = TOWN_VIEW.parapetThickness, p = TOWN_VIEW.parapetHeight;
  const parts: Part[] = [
    part(box(w + 0.3, TOWN_VIEW.bandHeight, d + 0.3), trim, [x, TOWN.storeyHeight, z]),
    part(box(w + 0.3, p, t), trim, [x, h + p / 2, z + d / 2 - t / 2 + 0.15]),
    part(box(w + 0.3, p, t), trim, [x, h + p / 2, z - d / 2 + t / 2 - 0.15]),
    part(box(t, p, d + 0.3), trim, [x + w / 2 - t / 2 + 0.15, h + p / 2, z]),
    part(box(t, p, d + 0.3), trim, [x - w / 2 + t / 2 - 0.15, h + p / 2, z]),
    part(box(w + 0.5, 0.12, d + 0.5), trim, [x, h + p, z]),
  ];
  for (let i = 0; i < 1 + Math.floor(random() * 3); i++) {
    const ax = x + (random() - 0.5) * (w - 4), az = z + (random() - 0.5) * (d - 4);
    parts.push(part(box(1.6, 0.9, 1.2), 0xb7b9b6, [ax, h + 0.45, az]), part(box(1.0, 0.08, 0.7), 0x5f6266, [ax, h + 0.94, az]));
  }
  if (h > TOWN.storeyHeight * 5 && random() < 0.6) {
    const tx = x + (random() - 0.5) * (w - 5), tz = z + (random() - 0.5) * (d - 5);
    parts.push(part(cylinder(1.3, 1.3, 2.2, 18), 0x8a5a3a, [tx, h + 2.6, tz]), part(new THREE.ConeGeometry(1.45, 0.9, 18), 0x5f3d27, [tx, h + 4.15, tz]));
    for (const [lx, lz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) parts.push(part(box(0.14, 1.5, 0.14), 0x4a4a4a, [tx + lx * 0.9, h + 0.75, tz + lz * 0.9]));
  }
  const sides: readonly (readonly [number, number, number, number])[] = [[0, d / 2, w, 0], [0, -d / 2, w, Math.PI], [w / 2, 0, d, Math.PI / 2], [-w / 2, 0, d, -Math.PI / 2]];
  for (const [ox, oz, span, yaw] of sides) {
    if (random() > TOWN_VIEW.awningChance) continue;
    const colour = pick(random, TOWN_VIEW.awningColours, 0xc8402a);
    const reach = 1.3;
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    const height = TOWN.storeyHeight * 0.82;
    parts.push(part(box(span * 0.7, 0.08, reach), colour, [x + ox + nx * reach / 2, height, z + oz + nz * reach / 2], [0, yaw, 0]));
    parts.push(part(box(span * 0.7, 0.3, 0.06), colour, [x + ox + nx * reach, height - 0.15, z + oz + nz * reach], [0, yaw, 0]));
  }
  return parts;
}

function buildings(town: Town): THREE.Object3D {
  const shops = new MeshBuilder();
  const walls = new MeshBuilder();
  const roofs = new MeshBuilder().paint(0xffffff);
  const trims: Part[] = [];
  const random = createRandom(TOWN_VIEW.seed);
  const tints = TOWN_VIEW.buildingTints;
  for (const building of town.buildings) {
    const tint = tints[Math.floor(building.tint * tints.length)] ?? 0xffffff;
    shops.paint(tint).box(building.x, 0, building.z, building.w, TOWN.storeyHeight, building.d, TOWN_VIEW.shopMetres, { top: false }, 0, TOWN.storeyHeight);
    walls.paint(tint).box(building.x, TOWN.storeyHeight, building.z, building.w, building.h - TOWN.storeyHeight, building.d, TOWN_VIEW.facadeMetres, { top: false });
    roofs.box(building.x, building.h, building.z, building.w, 0.01, building.d, 4, { sides: false });
    trims.push(...buildingTrim(building, random));
  }
  const trim = new THREE.Mesh(mergeParts(trims), toon({ vertexColors: true }));
  trim.castShadow = true;
  trim.receiveShadow = true;
  const group = new THREE.Group();
  group.add(texturedMesh(shops, shopfrontTexture(), true), texturedMesh(walls, facadeTexture(), true), texturedMesh(roofs, roofTexture()), trim);
  return group;
}

function boundary(town: Town): THREE.Mesh {
  const builder = new MeshBuilder().paint(0xffffff);
  for (const wall of town.walls) builder.box(wall.x, 0, wall.z, wall.w, wall.h, wall.d, TOWN_VIEW.wallMetres);
  return texturedMesh(builder, concreteTexture(), true);
}

function ramps(town: Town): THREE.Mesh {
  const builder = new MeshBuilder().paint(0xffffff);
  const s = 1 / TOWN_VIEW.rampMetres;
  for (const ramp of town.ramps) {
    const cos = Math.cos(ramp.yaw), sin = Math.sin(ramp.yaw);
    const at = (x: number, y: number, z: number): Vec3 => [ramp.x + x * cos + z * sin, y, ramp.z - x * sin + z * cos];
    const l = ramp.length / 2, w = ramp.width / 2, h = ramp.height;
    const slope = Math.hypot(ramp.length, h);
    builder.quad(at(w, 0, -l), at(-w, 0, -l), at(-w, h, l), at(w, h, l), ramp.width * s, slope * s);
    builder.quad(at(-w, 0, l), at(w, 0, l), at(w, h, l), at(-w, h, l), ramp.width * s, h * s);
    builder.triangle(at(w, 0, -l), at(w, h, l), at(w, 0, l), [0, 0], [ramp.length * s, h * s], [ramp.length * s, 0]);
    builder.triangle(at(-w, 0, -l), at(-w, 0, l), at(-w, h, l), [0, 0], [ramp.length * s, 0], [ramp.length * s, h * s]);
  }
  return texturedMesh(builder, rampTexture(), true);
}

function crownGeometry(): THREE.BufferGeometry {
  return mergeParts([
    part(new THREE.IcosahedronGeometry(1, 1), 0xffffff, [0, 0, 0]),
    part(new THREE.IcosahedronGeometry(0.72, 1), 0xf2f2f2, [0.62, -0.25, 0.2]),
    part(new THREE.IcosahedronGeometry(0.68, 1), 0xe6e6e6, [-0.5, -0.3, -0.35]),
    part(new THREE.IcosahedronGeometry(0.6, 1), 0xffffff, [0.05, 0.55, -0.1]),
  ]);
}

function pillars(town: Town): THREE.Object3D {
  const group = new THREE.Group();
  const trees = town.pillars.filter((pillar) => pillar.kind === 'tree');
  if (trees.length > 0) {
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.34, 1, 12), toon({ color: TOWN_VIEW.trunkColour }), trees.length);
    const crown = new THREE.InstancedMesh(crownGeometry(), toon({ vertexColors: true }), trees.length);
    const matrix = new THREE.Matrix4();
    const colour = new THREE.Color();
    trees.forEach((tree, i) => {
      matrix.compose(new THREE.Vector3(tree.x, TOWN.curb + tree.height * 0.3, tree.z), new THREE.Quaternion(), new THREE.Vector3(1, tree.height * 0.6, 1));
      trunk.setMatrixAt(i, matrix);
      const r = tree.height * 0.26;
      matrix.compose(new THREE.Vector3(tree.x, TOWN.curb + tree.height * 0.7, tree.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 1.7, 0)), new THREE.Vector3(r, r, r));
      crown.setMatrixAt(i, matrix);
      crown.setColorAt(i, colour.set(TOWN_VIEW.leafColours[i % TOWN_VIEW.leafColours.length] ?? 0x5f8a34));
    });
    trunk.castShadow = crown.castShadow = true;
    trunk.receiveShadow = crown.receiveShadow = true;
    group.add(trunk, crown);
  }
  for (const fountain of town.pillars.filter((pillar) => pillar.kind === 'fountain')) {
    const stone = TOWN_VIEW.fountainStone;
    const geometry = mergeParts([
      part(cylinder(fountain.radius, fountain.radius + 0.3, fountain.height, 32), stone, [fountain.x, fountain.height / 2, fountain.z]),
      part(new THREE.TorusGeometry(fountain.radius - 0.05, 0.18, 8, 32), stone, [fountain.x, fountain.height, fountain.z], [Math.PI / 2, 0, 0]),
      part(cylinder(0.5, 0.8, 2.4, 16), stone, [fountain.x, 1.2, fountain.z]),
      part(cylinder(1.4, 1.1, 0.3, 24), stone, [fountain.x, 2.4, fountain.z]),
      part(cylinder(0.25, 0.35, 1.0, 12), stone, [fountain.x, 2.9, fountain.z]),
    ]);
    const basin = new THREE.Mesh(geometry, toon({ vertexColors: true }));
    basin.castShadow = basin.receiveShadow = true;
    const water = new THREE.Mesh(new THREE.CircleGeometry(fountain.radius - 0.2, 32), toon({ color: TOWN_VIEW.water }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(fountain.x, fountain.height - 0.12, fountain.z);
    group.add(basin, water);
  }
  return group;
}

export function createTownView(town: Town): THREE.Object3D {
  const group = new THREE.Group();
  group.add(ground(town), roadMarkings(town), plazas(town), slabs(town), buildings(town), boundary(town), ramps(town), pillars(town));
  return group;
}
