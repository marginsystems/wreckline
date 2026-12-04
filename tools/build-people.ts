import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NodeIO, type Accessor, type Animation, type Document, type Node, type Skin } from '@gltf-transform/core';
import { dedup, prune, resample } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import { Matrix3, Matrix4, Vector3 } from 'three';
import { CAST, REGION } from '../src/world/crowd-paint.ts';
import { MOVE_NAMES, type MoveName } from '../src/world/crowd-motion.ts';
import { writeAssetSection } from './assets-file.ts';
import {
  bodyRegion,
  centroidRegions,
  compact,
  cutFields,
  cutPiece,
  doubleSided,
  emphasised,
  eyeRegion,
  girthOf,
  landmarksOf,
  merge,
  pushCloth,
  regionSplit,
  SKIRT,
  skirtPiece,
  smoothCloth,
  vec,
  weld,
  type Landmarks,
  type Piece,
  type Vec3,
} from './people-shapes.ts';

const BUILD = {
  outDirectory: join('public', 'models', 'people'),
  assetsFile: 'ASSETS.md',
  bodyTriangles: 5200,
  browTriangles: 220,
  simplifyError: 0.08,
  basesFolder: join('Base Characters', 'Godot - UE'),
  hairFolder: join('Hairstyles', 'Rigged to Head Bone', 'glTF (Godot -Unreal)'),
  charactersPage: 'https://quaternius.com/packs/universalbasecharacters.html',
  animationsPage: 'https://quaternius.com/packs/universalanimationlibrary.html',
} as const;

interface HairSpec {
  readonly files: readonly string[];
  readonly triangles: readonly number[];
}

interface BodySpec {
  readonly file: string;
  readonly body: string;
  readonly hairs: Readonly<Record<string, HairSpec>>;
}

const BODIES: Readonly<Record<'man' | 'woman', BodySpec>> = {
  man: {
    file: 'Superhero_Male_FullBody.gltf',
    body: 'SuperHero_Male',
    hairs: {
      parted: { files: ['Hair_SimpleParted'], triangles: [700] },
      buzzed: { files: ['Hair_Buzzed', 'Hair_Beard'], triangles: [320, 300] },
    },
  },
  woman: {
    file: 'Superhero_Female_FullBody.gltf',
    body: 'Superhero_Female',
    hairs: {
      long: { files: ['Hair_Long'], triangles: [900] },
      buns: { files: ['Hair_Buns'], triangles: [800] },
    },
  },
};

const MOVE_SOURCES: Readonly<Record<MoveName, string>> = {
  walk: 'Walk_Loop',
  jog: 'Jog_Fwd_Loop',
  idle: 'Idle_Loop',
  talk: 'Idle_Talking_Loop',
  flinch: 'Hit_Chest',
  air: 'Jump_Loop',
};

const MOVED_ROOT = 'pelvis';
const STILL_JOINT = 'root';

const [charactersFolder, animationLibrary] = process.argv.slice(2);
if (!charactersFolder || !animationLibrary) {
  console.error('usage: node tools/build-people.ts <"Universal Base Characters[Standard]" folder> <UAL1_Standard.glb>');
  process.exit(2);
}

const io = new NodeIO();

function matrices(accessor: Accessor | null, count: number): Matrix4[] {
  return Array.from({ length: count }, (_, i) => (accessor ? new Matrix4().fromArray(accessor.getElement(i, [])) : new Matrix4()));
}

interface Rig {
  readonly skin: Skin;
  readonly index: ReadonlyMap<string, number>;
  readonly binds: readonly Matrix4[];
  readonly marks: Landmarks;
}

function rigOf(document: Document): Rig {
  const skin = document.getRoot().listSkins()[0];
  if (!skin) throw new Error('no skin');
  const joints = skin.listJoints();
  const binds = matrices(skin.getInverseBindMatrices(), joints.length).map((m) => m.clone().invert());
  const index = new Map(joints.map((joint, i) => [joint.getName(), i]));
  const joint = (name: string): Vec3 => {
    const bind = binds[index.get(name) ?? -1];
    if (!bind) throw new Error(`no joint ${name}`);
    const p = new Vector3().setFromMatrixPosition(bind);
    return [p.x, p.y, p.z];
  };
  return { skin, index, binds, marks: landmarksOf(joint) };
}

function meshNode(document: Document, name: string): Node {
  const node = document.getRoot().listNodes().find((n) => n.getMesh() && n.getName() === name);
  if (!node) throw new Error(`no mesh ${name}`);
  return node;
}

function readPiece(node: Node, rig: Rig, regionOf: (p: Vec3, i: number, positions: Float32Array) => number): Piece {
  const primitive = node.getMesh()?.listPrimitives()[0];
  const skin = node.getSkin();
  const position = primitive?.getAttribute('POSITION');
  const normal = primitive?.getAttribute('NORMAL');
  const joint = primitive?.getAttribute('JOINTS_0');
  const weight = primitive?.getAttribute('WEIGHTS_0');
  const index = primitive?.getIndices();
  if (!primitive || !skin || !position || !normal || !joint || !weight || !index) throw new Error(`${node.getName()} is not a skinned mesh`);
  const sourceJoints = skin.listJoints();
  const unbinds = matrices(skin.getInverseBindMatrices(), sourceJoints.length);
  const mapped = sourceJoints.map((j) => {
    const to = rig.index.get(j.getName());
    if (to === undefined) throw new Error(`joint ${j.getName()} is missing`);
    return to;
  });
  const n = position.getCount();
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const joints = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  const refit = new Matrix4();
  const part = new Matrix4();
  const linear = new Matrix3();
  const p = new Vector3();
  const q = new Vector3();
  for (let i = 0; i < n; i++) {
    const js = joint.getElement(i, []);
    const ws = weight.getElement(i, []);
    const sum = ws.reduce((total, w) => total + w, 0) || 1;
    refit.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const from = js[k] ?? 0;
      const to = mapped[from] ?? 0;
      const w = (ws[k] ?? 0) / sum;
      joints[i * 4 + k] = to;
      weights[i * 4 + k] = w;
      const bind = rig.binds[to];
      const unbind = unbinds[from];
      if (!bind || !unbind || w === 0) continue;
      part.multiplyMatrices(bind, unbind);
      const e = refit.elements;
      part.elements.forEach((value, m) => {
        e[m] = (e[m] ?? 0) + value * w;
      });
    }
    p.fromArray(position.getElement(i, [])).applyMatrix4(refit);
    q.fromArray(normal.getElement(i, [])).applyMatrix3(linear.setFromMatrix4(refit)).normalize();
    p.toArray(positions, i * 3);
    q.toArray(normals, i * 3);
  }
  const regions = new Uint8Array(n);
  for (let i = 0; i < n; i++) regions[i] = regionOf(vec(positions, i), i, positions);
  return { positions, normals, joints, weights, regions, indices: Uint32Array.from(index.getArray() ?? []) };
}

function simplify(piece: Piece, triangles: number, shape: Float32Array = piece.positions): Piece {
  if (piece.indices.length / 3 <= triangles) return piece;
  const [indices] = MeshoptSimplifier.simplify(piece.indices, shape, 3, triangles * 3, BUILD.simplifyError, []);
  return compact(piece, indices);
}

function eyeCentres(positions: Float32Array): (p: Vec3) => Vec3 {
  const sides = [1, -1].map((side) => {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < positions.length / 3; i++) {
      const p = vec(positions, i);
      if (Math.sign(p[0]) !== side) continue;
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k] ?? 0, p[k] ?? 0);
        max[k] = Math.max(max[k] ?? 0, p[k] ?? 0);
      }
    }
    const radius = ((max[0] ?? 0) - (min[0] ?? 0)) / 2;
    const centre: Vec3 = [((max[0] ?? 0) + (min[0] ?? 0)) / 2, ((max[1] ?? 0) + (min[1] ?? 0)) / 2, (max[2] ?? 0) - radius];
    return centre;
  });
  return (p) => (p[0] >= 0 ? sides[0] : sides[1]) ?? [0, 0, 0];
}

function bodyPieces(document: Document, spec: BodySpec, rig: Rig): Piece {
  const marks = rig.marks;
  const raw = weld(readPiece(meshNode(document, spec.body), rig, (p) => bodyRegion(p, marks)));
  const cut = cutFields(marks).reduce(cutPiece, raw);
  const { piece: split, seam } = regionSplit(cut, centroidRegions(cut, (p) => bodyRegion(p, marks)));
  const dressed = pushCloth(smoothCloth(split, seam), seam);
  const body = simplify(dressed, BUILD.bodyTriangles, emphasised(dressed.positions, marks));
  const eyeNode = meshNode(document, 'Eyes');
  const eyesRaw = readPiece(eyeNode, rig, () => REGION.sclera);
  const centreOf = eyeCentres(eyesRaw.positions);
  const eyes = { ...eyesRaw, regions: eyesRaw.regions.map((_, i) => eyeRegion(vec(eyesRaw.positions, i), centreOf(vec(eyesRaw.positions, i)))) };
  const brows = simplify(weld(readPiece(meshNode(document, 'Eyebrows'), rig, () => REGION.hair)), BUILD.browTriangles);
  return merge([body, weld(eyes), brows]);
}

async function hairPiece(spec: HairSpec, rig: Rig): Promise<Piece> {
  const pieces: Piece[] = [];
  for (const [i, file] of spec.files.entries()) {
    const document = await io.read(join(charactersFolder ?? '', BUILD.hairFolder, `${file}.gltf`));
    const raw = readPiece(meshNode(document, file), rig, () => REGION.hair);
    pieces.push(doubleSided(simplify(weld(raw), spec.triangles[i] ?? raw.indices.length / 3)));
  }
  return merge(pieces);
}

function accessor(document: Document, array: Float32Array | Uint8Array | Uint16Array | Uint32Array, type: 'SCALAR' | 'VEC3' | 'VEC4'): Accessor {
  const buffer = document.getRoot().listBuffers()[0] ?? document.createBuffer();
  return document.createAccessor().setArray(array).setType(type).setBuffer(buffer);
}

function addPiece(document: Document, name: string, piece: Piece, skin: Skin, holder: Node): void {
  const vertices = piece.regions.length;
  const material = document.getRoot().listMaterials()[0] ?? document.createMaterial('crowd');
  const primitive = document
    .createPrimitive()
    .setMaterial(material)
    .setAttribute('POSITION', accessor(document, piece.positions, 'VEC3'))
    .setAttribute('NORMAL', accessor(document, piece.normals, 'VEC3'))
    .setAttribute('JOINTS_0', accessor(document, Uint8Array.from(piece.joints), 'VEC4'))
    .setAttribute('WEIGHTS_0', accessor(document, piece.weights, 'VEC4'))
    .setAttribute('_REGION', accessor(document, piece.regions, 'SCALAR'))
    .setIndices(accessor(document, vertices < 65536 ? Uint16Array.from(piece.indices) : piece.indices, 'SCALAR'));
  const mesh = document.createMesh(name).addPrimitive(primitive);
  holder.addChild(document.createNode(name).setMesh(mesh).setSkin(skin));
}

function clearMeshes(document: Document): Node {
  const root = document.getRoot();
  const nodes = root.listNodes().filter((node) => node.getMesh());
  const holder = nodes[0]?.getParentNode();
  if (!holder) throw new Error('no armature');
  for (const node of nodes) node.dispose();
  for (const mesh of root.listMeshes()) mesh.dispose();
  for (const material of root.listMaterials()) material.dispose();
  for (const texture of root.listTextures()) texture.dispose();
  document.createMaterial('crowd').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(1).setMetallicFactor(0);
  return holder;
}

const triangles = (piece: Piece): number => piece.indices.length / 3;

async function buildBody(name: 'man' | 'woman'): Promise<string[]> {
  const spec = BODIES[name];
  const document = await io.read(join(charactersFolder ?? '', BUILD.basesFolder, spec.file));
  const rig = rigOf(document);
  const body = bodyPieces(document, spec, rig);
  const report = [`${name} body ${triangles(body)} tris`];
  const parts: [string, Piece][] = [['body', body]];
  for (const [hair, hairSpec] of Object.entries(spec.hairs)) {
    const piece = await hairPiece(hairSpec, rig);
    parts.push([`hair-${hair}`, piece]);
    report.push(`  hair ${hair} ${triangles(piece)} tris`);
  }
  if (CAST.some((member) => member.body === name && member.skirt)) {
    const raw = readPiece(meshNode(document, spec.body), rig, () => REGION.skin);
    const index = (joint: string): number => rig.index.get(joint) ?? 0;
    const skirt = doubleSided(skirtPiece(rig.marks, girthOf(raw.positions, rig.marks, SKIRT.band), { pelvis: index('pelvis'), left: index('thigh_l'), right: index('thigh_r') }));
    parts.push(['skirt', skirt]);
    report.push(`  skirt ${triangles(skirt)} tris`);
  }
  const holder = clearMeshes(document);
  for (const [part, piece] of parts) addPiece(document, part, piece, rig.skin, holder);
  await document.transform(prune(), dedup());
  const path = join(BUILD.outDirectory, `${name}.glb`);
  writeFileSync(path, await io.writeBinary(document));
  report.push(`  wrote ${path} ${(statSync(path).size / 1024).toFixed(0)} KB`);
  return report;
}

function keepChannel(joint: string, path: string): boolean {
  if (joint === STILL_JOINT) return false;
  return path === 'rotation' || (path === 'translation' && joint === MOVED_ROOT);
}

function copyClip(target: Document, from: Animation, name: MoveName): void {
  const animation = target.createAnimation(name);
  const nodes = new Map(target.getRoot().listNodes().map((node) => [node.getName(), node]));
  for (const channel of from.listChannels()) {
    const joint = channel.getTargetNode()?.getName() ?? '';
    const path = channel.getTargetPath() ?? '';
    const node = nodes.get(joint);
    const sampler = channel.getSampler();
    const input = sampler?.getInput()?.getArray();
    const output = sampler?.getOutput();
    const values = output?.getArray();
    if (!node || !sampler || !input || !output || !values || !keepChannel(joint, path) || (path !== 'rotation' && path !== 'translation')) continue;
    const copy = target
      .createAnimationSampler()
      .setInput(accessor(target, Float32Array.from(input), 'SCALAR'))
      .setOutput(accessor(target, Float32Array.from(values), path === 'rotation' ? 'VEC4' : 'VEC3'))
      .setInterpolation(sampler.getInterpolation());
    animation.addSampler(copy).addChannel(target.createAnimationChannel().setTargetNode(node).setTargetPath(path).setSampler(copy));
  }
}

async function buildMoves(): Promise<string[]> {
  const document = await io.read(animationLibrary ?? '');
  const originals = document.getRoot().listAnimations();
  for (const name of MOVE_NAMES) {
    const clip = MOVE_SOURCES[name];
    const from = originals.find((animation) => animation.getName() === clip);
    if (!from) throw new Error(`no clip ${clip}`);
    copyClip(document, from, name);
  }
  for (const animation of originals) {
    for (const channel of animation.listChannels()) channel.dispose();
    for (const sampler of animation.listSamplers()) {
      sampler.getInput()?.dispose();
      sampler.getOutput()?.dispose();
      sampler.dispose();
    }
    animation.dispose();
  }
  clearMeshes(document);
  for (const skin of document.getRoot().listSkins()) skin.dispose();
  await document.transform(resample(), prune(), dedup());
  const path = join(BUILD.outDirectory, 'moves.glb');
  writeFileSync(path, await io.writeBinary(document));
  return [`moves ${MOVE_NAMES.map((name) => `${name}=${MOVE_SOURCES[name]}`).join(' ')}`, `  wrote ${path} ${(statSync(path).size / 1024).toFixed(0)} KB`];
}

function assetRows(): string[] {
  const hairs = (spec: BodySpec): string => Object.values(spec.hairs).flatMap((hair) => hair.files).join(', ');
  const bodyRow = (name: 'man' | 'woman'): string => {
    const spec = BODIES[name];
    const skirt = CAST.some((member) => member.body === name && member.skirt) ? ' A skirt is generated in code and skinned to the hips and thighs.' : '';
    return `| \`public/models/people/${name}.glb\` | [Universal Base Characters](${BUILD.charactersPage}) by Quaternius: ${spec.file} with its eyes and eyebrows, and the hairstyles ${hairs(spec)} | Built by \`tools/build-people.ts\`: textures dropped; the body cut along a neckline, sleeve, waist, hem and shoe line and every vertex tagged with a clothing region (skin, top, sleeve, bottoms, shins, shoes, hair, eyes) so the game paints everyday clothes over the underwear body; clothed parts smoothed over the muscles and pushed out slightly; body decimated to about ${BUILD.bodyTriangles} triangles; hair made double sided.${skirt} | CC0 1.0 |`;
  };
  return [
    '| File | Source | Changes | Licence |',
    '| --- | --- | --- | --- |',
    bodyRow('man'),
    bodyRow('woman'),
    `| \`public/models/people/moves.glb\` | [Universal Animation Library](${BUILD.animationsPage}) by Quaternius: ${MOVE_NAMES.map((name) => MOVE_SOURCES[name]).join(', ')} | Built by \`tools/build-people.ts\`: only these clips, renamed ${MOVE_NAMES.join(', ')}; mesh dropped; only joint rotations and the pelvis translation kept so the clips fit both bodies; keyframes resampled | CC0 1.0 |`,
  ];
}

await MeshoptSimplifier.ready;
mkdirSync(BUILD.outDirectory, { recursive: true });
const report = [...(await buildBody('man')), ...(await buildBody('woman')), ...(await buildMoves())];
writeAssetSection(BUILD.assetsFile, 'People', ['The pedestrians are CC0 models and animations by Quaternius ([licenses/CC0-1.0.txt](licenses/CC0-1.0.txt)), rebuilt with `npm run people`.', '', ...assetRows()]);
console.log(report.join('\n'));
