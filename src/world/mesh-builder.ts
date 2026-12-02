import * as THREE from 'three';

export type Vec3 = readonly [number, number, number];

export interface BoxFaces {
  readonly top?: boolean;
  readonly bottom?: boolean;
  readonly sides?: boolean;
}

export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly colors: number[] = [];
  private readonly color = new THREE.Color();

  private vertex(p: Vec3, n: Vec3, u: number, v: number): void {
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.uvs.push(u, v);
    this.colors.push(this.color.r, this.color.g, this.color.b);
  }

  paint(color: THREE.ColorRepresentation): this {
    this.color.set(color);
    return this;
  }

  triangle(a: Vec3, b: Vec3, c: Vec3, uvA: readonly [number, number], uvB: readonly [number, number], uvC: readonly [number, number]): this {
    const ab = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const ac = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const n = ab.cross(ac).normalize();
    const normal: Vec3 = [n.x, n.y, n.z];
    this.vertex(a, normal, uvA[0], uvA[1]);
    this.vertex(b, normal, uvB[0], uvB[1]);
    this.vertex(c, normal, uvC[0], uvC[1]);
    return this;
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, uWidth: number, vHeight: number): this {
    this.triangle(a, b, c, [0, 0], [uWidth, 0], [uWidth, vHeight]);
    this.triangle(a, c, d, [0, 0], [uWidth, vHeight], [0, vHeight]);
    return this;
  }

  box(cx: number, y0: number, cz: number, w: number, h: number, d: number, uvMetre: number, faces: BoxFaces = {}, yaw = 0, uvMetreV: number = uvMetre): this {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const at = (x: number, y: number, z: number): Vec3 => [cx + x * cos + z * sin, y0 + y, cz - x * sin + z * cos];
    const hw = w / 2, hd = d / 2;
    const s = 1 / uvMetre;
    const t = 1 / uvMetreV;
    if (faces.sides ?? true) {
      this.quad(at(-hw, 0, hd), at(hw, 0, hd), at(hw, h, hd), at(-hw, h, hd), w * s, h * t);
      this.quad(at(hw, 0, -hd), at(-hw, 0, -hd), at(-hw, h, -hd), at(hw, h, -hd), w * s, h * t);
      this.quad(at(hw, 0, hd), at(hw, 0, -hd), at(hw, h, -hd), at(hw, h, hd), d * s, h * t);
      this.quad(at(-hw, 0, -hd), at(-hw, 0, hd), at(-hw, h, hd), at(-hw, h, -hd), d * s, h * t);
    }
    if (faces.top ?? true) this.quad(at(-hw, h, hd), at(hw, h, hd), at(hw, h, -hd), at(-hw, h, -hd), w * s, d * s);
    if (faces.bottom ?? false) this.quad(at(-hw, 0, -hd), at(hw, 0, -hd), at(hw, 0, hd), at(-hw, 0, hd), w * s, d * s);
    return this;
  }

  get empty(): boolean {
    return this.positions.length === 0;
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
