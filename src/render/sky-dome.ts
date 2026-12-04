import * as THREE from 'three';
import { createRandom } from '../../sim/town.ts';
import { INK_STYLE, softBlotch } from './painted-textures.ts';

export const SKY = {
  width: 2048,
  height: 1024,
  zenith: '#2a68c2',
  middle: '#7fb6e8',
  horizon: '#d9e9f0',
  cloudLight: '#fff8ec',
  cloudShade: '#c9d4e2',
  mesaFar: '#a9bccb',
  mesaNear: '#8fa6b8',
  clouds: 16,
  seed: 4242,
  segments: 32,
} as const;

type Puff = readonly [number, number, number];

function cloud(random: () => number, x: number, y: number, scale: number): Puff[] {
  const puffs: Puff[] = [];
  const count = 5 + Math.floor(random() * 5);
  for (let i = 0; i < count; i++) {
    const along = (i / (count - 1) - 0.5) * 2;
    const r = scale * (0.55 + random() * 0.45) * (1 - Math.abs(along) * 0.35);
    puffs.push([x + along * scale * 1.7, y - r * 0.35 - random() * scale * 0.25, r]);
  }
  return puffs;
}

function drawPuffs(context: CanvasRenderingContext2D, puffs: readonly Puff[], grow: number, dy: number, colour: string): void {
  context.fillStyle = colour;
  context.beginPath();
  for (const [x, y, r] of puffs) {
    context.moveTo(x + r + grow, y + dy);
    context.arc(x, y + dy, r + grow, 0, Math.PI * 2);
  }
  context.fill();
}

function mesas(context: CanvasRenderingContext2D, random: () => number, baseline: number, height: number, colour: string): void {
  const start = baseline - height * (0.3 + random() * 0.5);
  const ridge = new Path2D();
  ridge.moveTo(0, start);
  let x = 0;
  let y = start;
  for (;;) {
    const flat = 30 + random() * 120;
    const drop = 8 + random() * 26;
    const next = baseline - height * (0.15 + random() * 0.85);
    if (x + flat + drop >= SKY.width) break;
    x += flat;
    ridge.lineTo(x, y);
    x += drop;
    y = next;
    ridge.lineTo(x, y);
  }
  ridge.lineTo(SKY.width, start);
  const body = new Path2D(ridge);
  body.lineTo(SKY.width, baseline);
  body.lineTo(0, baseline);
  body.closePath();
  context.fillStyle = colour;
  context.fill(body);
  context.lineWidth = 3;
  context.strokeStyle = INK_STYLE.ink;
  context.globalAlpha = 0.55;
  context.stroke(ridge);
  context.globalAlpha = 1;
}

function paintSky(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SKY.width;
  canvas.height = SKY.height;
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  const random = createRandom(SKY.seed);
  const horizon = SKY.height / 2;
  const gradient = context.createLinearGradient(0, 0, 0, horizon);
  gradient.addColorStop(0, SKY.zenith);
  gradient.addColorStop(0.55, SKY.middle);
  gradient.addColorStop(1, SKY.horizon);
  context.fillStyle = gradient;
  context.fillRect(0, 0, SKY.width, horizon);
  context.fillStyle = SKY.horizon;
  context.fillRect(0, horizon, SKY.width, horizon);
  for (let i = 0; i < 40; i++) {
    const x = random() * SKY.width, y = random() * horizon * 0.8, r = 60 + random() * 120;
    for (const shift of [-SKY.width, 0, SKY.width]) softBlotch(context, x + shift, y, r, '#ffffff', 0.05);
  }

  mesas(context, random, horizon + 2, 46, SKY.mesaFar);
  mesas(context, random, horizon + 2, 26, SKY.mesaNear);

  for (let i = 0; i < SKY.clouds; i++) {
    const x = random() * SKY.width;
    const y = horizon * (0.42 + random() * 0.46);
    const scale = 20 + random() * 34 * (y / horizon);
    const puffs = cloud(random, x, y, scale);
    for (const shift of [-SKY.width, 0, SKY.width]) {
      const moved = puffs.map(([px, py, r]): Puff => [px + shift, py, r]);
      drawPuffs(context, moved, 3, 0, INK_STYLE.ink);
      drawPuffs(context, moved, 0, 0, SKY.cloudShade);
      drawPuffs(context, moved.map(([px, py, r]): Puff => [px - r * 0.12, py - r * 0.22, r * 0.86]), 0, 0, SKY.cloudLight);
    }
  }
  return canvas;
}

export function createSkyDome(radius: number): THREE.Mesh {
  const texture = new THREE.CanvasTexture(paintSky());
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(radius, SKY.segments * 2, SKY.segments),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  return dome;
}
