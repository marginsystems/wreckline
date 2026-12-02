import * as THREE from 'three';
import { TOWN, type Town } from '../../sim/town.ts';
import { asphaltTexture, concreteTexture, facadeTexture, grassTexture, paversTexture, rampTexture, roofTexture, sidewalkTexture } from '../render/pixel-textures.ts';
import { MeshBuilder, type Vec3 } from './mesh-builder.ts';

export const TOWN_VIEW = {
  groundMargin: 260,
  asphaltMetres: 6,
  slabMetres: 4,
  rampMetres: 2.5,
  wallMetres: 4,
  lineWidth: 0.25,
  lineLength: 3,
  lineGap: 3,
  lineLift: 0.02,
  lineColour: 0xe8d9a0,
  paversMetres: 3,
  paversLift: 0.01,
  trunkColour: 0x5a4330,
  leafColours: [0x4f6b2e, 0x5d7a35, 0x46612a] as readonly number[],
  fountainStone: 0x9e968a,
  water: 0x5d87a6,
  buildingTints: [0xf2e3cc, 0xd9c2a6, 0xc7cfd6, 0xe8c9b8, 0xd2d6c0, 0xbfb2a3] as readonly number[],
} as const;

function texturedMesh(builder: MeshBuilder, map: THREE.Texture, receive = true, cast = false): THREE.Mesh {
  const mesh = new THREE.Mesh(builder.build(), new THREE.MeshLambertMaterial({ map, vertexColors: true }));
  mesh.receiveShadow = receive;
  mesh.castShadow = cast;
  return mesh;
}

function ground(town: Town): THREE.Mesh {
  const size = town.size + TOWN_VIEW.groundMargin * 2;
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.rotateX(-Math.PI / 2);
  const map = asphaltTexture();
  map.repeat.set(size / TOWN_VIEW.asphaltMetres, size / TOWN_VIEW.asphaltMetres);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map }));
  mesh.receiveShadow = true;
  return mesh;
}

function roadLines(town: Town): THREE.Mesh {
  const builder = new MeshBuilder().paint(0xffffff);
  const half = town.size / 2;
  const w = TOWN_VIEW.lineWidth / 2;
  const y = TOWN_VIEW.lineLift;
  const step = TOWN_VIEW.lineLength + TOWN_VIEW.lineGap;
  const blocked = (a: number): boolean => town.roadCentres.some((centre) => Math.abs(a - centre) < TOWN.road / 2 + 1);
  for (const centre of town.roadCentres.slice(1, -1)) {
    for (let a = -half; a < half; a += step) {
      const b = a + TOWN_VIEW.lineLength;
      if (blocked(a) || blocked(b)) continue;
      builder.quad([centre - w, y, b], [centre + w, y, b], [centre + w, y, a], [centre - w, y, a], 1, 1);
      builder.quad([a, y, centre - w], [a, y, centre + w], [b, y, centre + w], [b, y, centre - w], 1, 1);
    }
  }
  const mesh = new THREE.Mesh(builder.build(), new THREE.MeshLambertMaterial({ color: TOWN_VIEW.lineColour, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh.receiveShadow = true;
  return mesh;
}

function slabs(town: Town): THREE.Object3D {
  const group = new THREE.Group();
  for (const kind of ['sidewalk', 'grass'] as const) {
    const builder = new MeshBuilder().paint(0xffffff);
    for (const slab of town.slabs.filter((candidate) => candidate.kind === kind)) builder.box(slab.x, 0, slab.z, slab.w, TOWN.curb, slab.d, TOWN_VIEW.slabMetres);
    if (!builder.empty) group.add(texturedMesh(builder, kind === 'sidewalk' ? sidewalkTexture() : grassTexture()));
  }
  return group;
}

function plazas(town: Town): THREE.Mesh {
  const builder = new MeshBuilder().paint(0xffffff);
  const y = TOWN_VIEW.paversLift;
  const s = 1 / TOWN_VIEW.paversMetres;
  for (const block of town.blocks.filter((candidate) => candidate.kind === 'plaza')) {
    const hw = block.w / 2, hd = block.d / 2;
    builder.quad([block.x - hw, y, block.z + hd], [block.x + hw, y, block.z + hd], [block.x + hw, y, block.z - hd], [block.x - hw, y, block.z - hd], block.w * s, block.d * s);
  }
  const mesh = new THREE.Mesh(builder.build(), new THREE.MeshLambertMaterial({ map: paversTexture(), vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  mesh.receiveShadow = true;
  return mesh;
}

function buildings(town: Town): THREE.Object3D {
  const walls = new MeshBuilder();
  const roofs = new MeshBuilder().paint(0xffffff);
  const tints = TOWN_VIEW.buildingTints;
  for (const building of town.buildings) {
    walls.paint(tints[Math.floor(building.tint * tints.length)] ?? 0xffffff);
    walls.box(building.x, 0, building.z, building.w, building.h, building.d, TOWN.storeyHeight, { top: false });
    roofs.box(building.x, building.h, building.z, building.w, 0.01, building.d, 4, { sides: false });
  }
  const group = new THREE.Group();
  group.add(texturedMesh(walls, facadeTexture(), true, true), texturedMesh(roofs, roofTexture()));
  return group;
}

function boundary(town: Town): THREE.Mesh {
  const builder = new MeshBuilder().paint(0xffffff);
  for (const wall of town.walls) builder.box(wall.x, 0, wall.z, wall.w, wall.h, wall.d, TOWN_VIEW.wallMetres);
  return texturedMesh(builder, concreteTexture(), true, true);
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
  return texturedMesh(builder, rampTexture(), true, true);
}

function pillars(town: Town): THREE.Object3D {
  const group = new THREE.Group();
  const trees = town.pillars.filter((pillar) => pillar.kind === 'tree');
  if (trees.length > 0) {
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.32, 1, 6), new THREE.MeshLambertMaterial({ color: TOWN_VIEW.trunkColour, flatShading: true }), trees.length);
    const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), trees.length);
    const matrix = new THREE.Matrix4();
    const colour = new THREE.Color();
    trees.forEach((tree, i) => {
      matrix.compose(new THREE.Vector3(tree.x, TOWN.curb + tree.height * 0.3, tree.z), new THREE.Quaternion(), new THREE.Vector3(1, tree.height * 0.6, 1));
      trunk.setMatrixAt(i, matrix);
      const r = tree.height * 0.32;
      matrix.compose(new THREE.Vector3(tree.x, TOWN.curb + tree.height * 0.68, tree.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 1.7, 0)), new THREE.Vector3(r, r * 1.15, r));
      crown.setMatrixAt(i, matrix);
      crown.setColorAt(i, colour.set(TOWN_VIEW.leafColours[i % TOWN_VIEW.leafColours.length] ?? 0x4f6b2e));
    });
    trunk.castShadow = crown.castShadow = true;
    group.add(trunk, crown);
  }
  for (const fountain of town.pillars.filter((pillar) => pillar.kind === 'fountain')) {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(fountain.radius, fountain.radius + 0.3, fountain.height, 16), new THREE.MeshLambertMaterial({ color: TOWN_VIEW.fountainStone, flatShading: true }));
    basin.position.set(fountain.x, fountain.height / 2, fountain.z);
    const water = new THREE.Mesh(new THREE.CircleGeometry(fountain.radius - 0.35, 16), new THREE.MeshLambertMaterial({ color: TOWN_VIEW.water }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(fountain.x, fountain.height - 0.08, fountain.z);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 2.6, 8), new THREE.MeshLambertMaterial({ color: TOWN_VIEW.fountainStone, flatShading: true }));
    spout.position.set(fountain.x, 1.3, fountain.z);
    basin.castShadow = spout.castShadow = true;
    basin.receiveShadow = true;
    group.add(basin, water, spout);
  }
  return group;
}

export function createTownView(town: Town): THREE.Object3D {
  const group = new THREE.Group();
  group.add(ground(town), roadLines(town), plazas(town), slabs(town), buildings(town), boundary(town), ramps(town), pillars(town));
  return group;
}
