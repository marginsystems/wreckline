import * as THREE from 'three';
import { toon } from '../render/toon.ts';
import { FX, debrisScale, puffScale, starScale, type FxState } from './fx.ts';

export const FX_LOOK = {
  dust: 0xe8dcc6,
  starOuter: 0xffcf3a,
  starInner: 0xfff8e6,
  starPoints: 9,
  starInnerRadius: 0.52,
  starCoreScale: 0.55,
  starCoreLift: 0.01,
  mark: 0x1d1916,
  markOpacity: 0.65,
  puffDetail: 1,
  puffSquash: 0.8,
} as const;

export interface FxView {
  readonly object: THREE.Object3D;
  readonly unInked: THREE.Object3D;
  update(fx: FxState, camera: THREE.Camera): void;
}

function starShape(points: number, inner: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const angle = (i / (points * 2)) * Math.PI * 2;
    const radius = i % 2 === 0 ? 1 : inner;
    const x = Math.sin(angle) * radius, y = Math.cos(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function paint(geometry: THREE.BufferGeometry, colour: number): THREE.BufferGeometry {
  const tint = new THREE.Color(colour);
  const count = geometry.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colours.set([tint.r, tint.g, tint.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return geometry;
}

function starGeometry(): THREE.BufferGeometry {
  const outer = paint(new THREE.ShapeGeometry(starShape(FX_LOOK.starPoints, FX_LOOK.starInnerRadius)), FX_LOOK.starOuter);
  const core = paint(new THREE.ShapeGeometry(starShape(FX_LOOK.starPoints, FX_LOOK.starInnerRadius)), FX_LOOK.starInner);
  core.scale(FX_LOOK.starCoreScale, FX_LOOK.starCoreScale, 1);
  core.translate(0, 0, FX_LOOK.starCoreLift);
  const positions = [...outer.getAttribute('position').array, ...core.getAttribute('position').array];
  const colours = [...outer.getAttribute('color').array, ...core.getAttribute('color').array];
  const outerCount = outer.getAttribute('position').count;
  const indices = [...(outer.getIndex()?.array ?? []), ...(core.getIndex()?.array ?? []).map((index) => index + outerCount)];
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  merged.setIndex(indices);
  merged.computeVertexNormals();
  return merged;
}

function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

export function createFxView(): FxView {
  const object = new THREE.Group();
  const debris = instanced(new THREE.BoxGeometry(1, 1, 1), toon({ color: 0xffffff }), FX.debrisMax);
  debris.castShadow = true;
  debris.setColorAt(0, new THREE.Color(0xffffff));
  const puffs = instanced(new THREE.IcosahedronGeometry(1, FX_LOOK.puffDetail), toon({ color: FX_LOOK.dust }), FX.dustMax);
  const stars = instanced(starGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), FX.starMax);
  const markPlane = new THREE.PlaneGeometry(1, 1);
  markPlane.rotateX(-Math.PI / 2);
  const marks = instanced(markPlane, new THREE.MeshBasicMaterial({ color: FX_LOOK.mark, transparent: true, opacity: FX_LOOK.markOpacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), FX.markMax);
  marks.renderOrder = 1;
  object.add(debris, puffs, stars, marks);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();
  const colour = new THREE.Color();
  const roll = new THREE.Quaternion();
  const forward = new THREE.Vector3(0, 0, 1);
  let marksSeen = -1;
  let cursorSeen = -1;

  return {
    object,
    unInked: marks,
    update(fx, camera) {
      fx.debris.forEach((piece, i) => {
        const size = debrisScale(piece);
        matrix.compose(position.set(piece.x, piece.y, piece.z), rotation.setFromEuler(euler.set(piece.rx, piece.ry, piece.rz)), scale.set(size, size, size));
        debris.setMatrixAt(i, matrix);
        debris.setColorAt(i, colour.set(piece.colour));
      });
      debris.count = fx.debris.length;
      debris.visible = debris.count > 0;
      debris.instanceMatrix.needsUpdate = true;
      if (debris.instanceColor) debris.instanceColor.needsUpdate = true;

      fx.puffs.forEach((puff, i) => {
        const size = puffScale(puff);
        matrix.compose(position.set(puff.x, puff.y, puff.z), rotation.identity(), scale.set(size, size * FX_LOOK.puffSquash, size));
        puffs.setMatrixAt(i, matrix);
      });
      puffs.count = fx.puffs.length;
      puffs.visible = puffs.count > 0;
      puffs.instanceMatrix.needsUpdate = true;

      fx.stars.forEach((star, i) => {
        const size = starScale(star);
        rotation.copy(camera.quaternion).multiply(roll.setFromAxisAngle(forward, star.turn));
        matrix.compose(position.set(star.x, star.y, star.z), rotation, scale.set(size, size, size));
        stars.setMatrixAt(i, matrix);
      });
      stars.count = fx.stars.length;
      stars.visible = stars.count > 0;
      stars.instanceMatrix.needsUpdate = true;

      if (fx.marks.length !== marksSeen || fx.markCursor !== cursorSeen) {
        fx.marks.forEach((mark, i) => {
          const dx = mark.x1 - mark.x0, dz = mark.z1 - mark.z0;
          const length = Math.hypot(dx, dz);
          rotation.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(dx, dz));
          matrix.compose(position.set((mark.x0 + mark.x1) / 2, mark.y, (mark.z0 + mark.z1) / 2), rotation, scale.set(FX.markWidth, 1, length));
          marks.setMatrixAt(i, matrix);
        });
        marks.count = fx.marks.length;
        marks.visible = marks.count > 0;
        marks.instanceMatrix.needsUpdate = true;
        marksSeen = fx.marks.length;
        cursorSeen = fx.markCursor;
      }
    },
  };
}
