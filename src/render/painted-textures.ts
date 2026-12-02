import * as THREE from 'three';
import { createRandom } from '../../sim/town.ts';

export const INK_STYLE = {
  ink: '#1b1410',
  seed: 77,
  anisotropy: 8,
  seedStride: 3,
  coin: 0.5,
  signFont: "Impact, Haettenschweiler, 'Arial Narrow Bold', sans-serif",
} as const;

interface BlotchStyle {
  readonly colours: readonly string[];
  readonly count: number;
  readonly radius: number;
  readonly alpha: number;
}

interface GrainStyle {
  readonly count: number;
  readonly dark: string;
  readonly light: string;
  readonly size: number;
}

export const PAINT = {
  line: { wobble: 0.8, crackSteps: 5, crackBend: 1.2, crackWobble: 1, crackAlpha: 0.7, hatchWidth: 1.2, hatchWobble: 0.6, blotchSpread: 0.5 },
  asphalt: {
    size: 512,
    base: '#5a5552',
    blotches: { colours: ['#524d4a', '#635d5a', '#57514d', '#5f5852'], count: 50, radius: 50, alpha: 0.3 } satisfies BlotchStyle,
    grain: { count: 2600, dark: 'rgba(30,24,20,0.35)', light: 'rgba(150,140,130,0.25)', size: 1.5 } satisfies GrainStyle,
    patches: 1,
    patchReach: 0.7,
    patchWidth: [60, 130],
    patchHeight: [40, 80],
    patchFill: 'rgba(48,43,40,0.4)',
    patchLine: 1.6,
    patchWobble: 1.5,
    cracks: 10,
    crackLength: [40, 120],
    crackWidth: [1.4, 2.4],
    stains: 2,
    stainRadius: [14, 32],
    stainColour: '#2a221d',
    stainAlpha: 0.25,
  },
  sidewalk: {
    size: 256,
    base: '#c8bca9',
    blotches: { colours: ['#b8ab97', '#d6cbb9', '#bfb09a'], count: 30, radius: 30, alpha: 0.6 } satisfies BlotchStyle,
    grain: { count: 900, dark: 'rgba(80,66,50,0.25)', light: 'rgba(255,250,240,0.3)', size: 1.5 } satisfies GrainStyle,
    slab: 128,
    joint: 2.4,
    cracks: 3,
    crackLength: [30, 60],
    crackWidth: 1.2,
    shine: 'rgba(255,255,255,0.18)',
    shineInset: 2,
    shineHeight: 5,
  },
  grass: {
    size: 256,
    base: '#6f8f3d',
    blotches: { colours: ['#5f7f33', '#83a24a', '#577530', '#93ad55'], count: 40, radius: 34, alpha: 0.55 } satisfies BlotchStyle,
    blades: 1300,
    bladeHeight: [4, 11],
    bladeLean: 3,
    bladeWidth: 1.4,
    bladeColours: ['#4f6d2a', '#86a74c', '#a4bf63', '#5d7c31'],
    tufts: 26,
    tuft: [[-4, 0, -2, -7], [0, 0, 1, -9], [4, 0, 5, -6]] as readonly (readonly [number, number, number, number])[],
    tuftWidth: 1.3,
    tuftWobble: 0.3,
    tuftAlpha: 0.6,
  },
  pavers: {
    size: 256,
    base: '#d2b48f',
    row: 32,
    brick: 64,
    tones: ['#cfae86', '#d9bc97', '#c6a47c', '#dcc3a0'],
    shine: 'rgba(255,255,255,0.22)',
    shineInset: 3,
    shineHeight: 4,
    joint: 2,
    jointWobble: 0.6,
    endWobble: 0.4,
    blotches: { colours: ['#8f7458'], count: 8, radius: 26, alpha: 0.25 } satisfies BlotchStyle,
  },
  concrete: {
    size: 256,
    base: '#b3a998',
    blotches: { colours: ['#aca290', '#bcb2a1', '#a69b89'], count: 18, radius: 40, alpha: 0.3 } satisfies BlotchStyle,
    block: 128,
    joint: 2.4,
    jointWobble: 0.6,
    streaks: 4,
    streakFill: 'rgba(60,50,40,0.18)',
    streakWidth: [3, 8],
    streakLength: [40, 120],
  },
  roof: {
    size: 256,
    base: '#6b6560',
    blotches: { colours: ['#5c5651', '#7a736b', '#545049'], count: 30, radius: 40, alpha: 0.6 } satisfies BlotchStyle,
    seam: 64,
    seamWidth: 1.6,
    seamWobble: 1,
    seamAlpha: 0.6,
    hatches: 3,
    hatchReach: 200,
    hatchSize: [40, 28],
    hatchFill: '#5a554f',
    hatchLine: 1.6,
  },
  ramp: {
    size: 256,
    base: '#2b2622',
    stripe: '#f0bf2e',
    pitch: 64,
    stripeWidth: 32,
    edge: 2.2,
    blotches: { colours: ['#3a2f22'], count: 14, radius: 22, alpha: 0.3 } satisfies BlotchStyle,
    scuffs: 18,
    scuffLength: [10, 40],
    scuffDrift: 6,
    scuffWidth: 1.3,
    scuffWobble: 0.5,
    scuffAlpha: 0.5,
  },
  window: {
    shadow: 'rgba(70,52,36,0.35)',
    shadowOffset: 6,
    frame: '#e9e1d2',
    frameMargin: 8,
    frameLine: 3.2,
    dark: ['#2f4b68', '#7ea6c8'],
    lit: ['#ffe7a8', '#f2b85f'],
    blind: '#d8cdb8',
    slatStart: 6,
    slatPitch: 7,
    slatWidth: 1,
    slatWobble: 0.3,
    slatAlpha: 0.5,
    glint: 'rgba(255,255,255,0.5)',
    glintWidth: 5,
    glints: [[0.2, 0.85, 0.55, 0.2], [0.42, 0.9, 0.7, 0.42]] as readonly (readonly [number, number, number, number])[],
    transom: 0.38,
    bar: 6,
    barLine: 2.2,
    barWobble: 0.4,
    paneLine: 2.6,
    sill: '#d7cdbb',
    sillOverhang: 14,
    sillGap: 8,
    sillHeight: 10,
    sillLine: 2.4,
    drips: 3,
    dripFill: 'rgba(60,44,30,0.22)',
    dripReach: 6,
    dripWidth: 3,
    dripLength: [16, 42],
  },
  facade: {
    size: 512,
    seed: 91,
    base: '#efe6d6',
    blotches: { colours: ['#e8ddcb', '#f7f0e4', '#e2d6c2'], count: 40, radius: 44, alpha: 0.35 } satisfies BlotchStyle,
    course: 16,
    courseStart: 12,
    brick: 40,
    brickLength: 36,
    brickChance: 0.18,
    brickLine: 1,
    brickWobble: 0.4,
    brickAlpha: 0.25,
    bay: 256,
    windowAt: [72, 58],
    windowSize: [112, 132],
    litChance: 0.25,
    blindChance: 0.4,
    blindDrop: [0.2, 0.7],
    band: 'rgba(80,60,40,0.12)',
    bandAt: 240,
    bandHeight: 16,
    bandLine: 1.6,
    bandWobble: 0.6,
    bandAlpha: 0.6,
  },
  shopfront: {
    width: 1024,
    height: 256,
    seed: 133,
    base: '#d9cbb4',
    blotches: { colours: ['#d2c3ab', '#e5d8c3'], count: 24, radius: 34, alpha: 0.35 } satisfies BlotchStyle,
    names: ['DINER', 'HARDWARE', 'PAWN', 'LAUNDRY', 'PIZZA', 'BOOKS', 'BARBER', 'DONUTS', 'TOYS', 'LIQUOR', 'TIRES', 'VIDEO'],
    signs: ['#c8402a', '#2f6f9a', '#e0a92e', '#3f7a46'],
    bay: 256,
    sign: { x: 16, y: 18, w: 224, h: 42, line: 3.2 },
    letters: { size: 32, outline: 6, fill: '#f6efe2', maxWidth: 196 },
    glass: ['#355572', '#8db4d0'],
    glassSpan: [78, 232],
    window: { y: 78, w: 144, h: 120, leftX: 20, rightX: 92, line: 3, mullion: 2.4, mullionWobble: 0.4 },
    glint: { colour: '#ffffff', alpha: 0.45, width: 7, from: [20, 186], to: [70, 96] },
    door: { y: 84, w: 52, h: 172, leftX: 24, rightX: 180, colour: '#8b5a36', line: 3 },
    doorGlass: { x: 10, y: 96, w: 32, h: 70, line: 2 },
    knob: { x: 40, y: 176, size: 6 },
    step: { y: 222, h: 34, colour: '#a99a83', hatch: 9, hatchAlpha: 0.35, line: 2.4, wobble: 0.5 },
  },
} as const;

type Random = () => number;
type Painter = (context: CanvasRenderingContext2D, width: number, height: number, random: Random) => void;

function paint(width: number, height: number, painter: Painter, seed: number = INK_STYLE.seed): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) {
    context.lineCap = 'round';
    context.lineJoin = 'round';
    painter(context, width, height, createRandom(seed + width * INK_STYLE.seedStride + height));
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = INK_STYLE.anisotropy;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function transparent(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},0)`;
}

function between(random: Random, range: readonly [number, number]): number {
  return range[0] + random() * (range[1] - range[0]);
}

function pick<T>(random: Random, items: readonly T[], fallback: T): T {
  return items[Math.floor(random() * items.length)] ?? fallback;
}

function fill(context: CanvasRenderingContext2D, colour: string, width: number, height: number): void {
  context.fillStyle = colour;
  context.fillRect(0, 0, width, height);
}

export function softBlotch(context: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string, alpha: number): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, colour);
  gradient.addColorStop(1, transparent(colour));
  context.globalAlpha = alpha;
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  context.globalAlpha = 1;
}

function blotches(context: CanvasRenderingContext2D, width: number, height: number, random: Random, style: BlotchStyle): void {
  for (let i = 0; i < style.count; i++) {
    const colour = pick(random, style.colours, INK_STYLE.ink);
    const x = random() * width, y = random() * height, r = style.radius * (PAINT.line.blotchSpread + random());
    for (const ox of [-width, 0, width]) for (const oy of [-height, 0, height]) softBlotch(context, x + ox, y + oy, r, colour, style.alpha);
  }
}

function grain(context: CanvasRenderingContext2D, width: number, height: number, random: Random, style: GrainStyle): void {
  for (let i = 0; i < style.count; i++) {
    context.fillStyle = random() < INK_STYLE.coin ? style.dark : style.light;
    context.fillRect(random() * width, random() * height, style.size, style.size);
  }
}

function inkPath(random: Random, points: readonly (readonly [number, number])[], wobble: number): Path2D {
  const path = new Path2D();
  const first = points[0];
  if (!first) return path;
  path.moveTo(first[0], first[1]);
  for (let i = 1; i < points.length; i++) {
    const point = points[i];
    const previous = points[i - 1];
    if (!point || !previous) continue;
    const mx = (point[0] + previous[0]) / 2 + (random() - INK_STYLE.coin) * wobble * 2;
    const my = (point[1] + previous[1]) / 2 + (random() - INK_STYLE.coin) * wobble * 2;
    path.quadraticCurveTo(mx, my, point[0], point[1]);
  }
  return path;
}

function strokeInk(context: CanvasRenderingContext2D, path: Path2D, width: number, alpha: number, offsets: readonly (readonly [number, number])[] = [[0, 0]]): void {
  context.globalAlpha = alpha;
  context.strokeStyle = INK_STYLE.ink;
  context.lineWidth = width;
  for (const [dx, dy] of offsets) {
    context.save();
    context.translate(dx, dy);
    context.stroke(path);
    context.restore();
  }
  context.globalAlpha = 1;
}

export function inkLine(context: CanvasRenderingContext2D, random: Random, points: readonly (readonly [number, number])[], width: number, wobble: number = PAINT.line.wobble, alpha = 1): void {
  strokeInk(context, inkPath(random, points, wobble), width, alpha);
}

function inkRect(context: CanvasRenderingContext2D, random: Random, x: number, y: number, w: number, h: number, width: number, wobble: number = PAINT.line.wobble): void {
  inkLine(context, random, [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], width, wobble);
}

function crack(context: CanvasRenderingContext2D, random: Random, x: number, y: number, length: number, width: number): void {
  const { crackSteps, crackBend, crackWobble, crackAlpha } = PAINT.line;
  const points: [number, number][] = [[x, y]];
  let angle = random() * Math.PI * 2;
  let px = x, py = y;
  for (let i = 0; i < crackSteps; i++) {
    angle += (random() - INK_STYLE.coin) * crackBend;
    px += Math.cos(angle) * length / crackSteps;
    py += Math.sin(angle) * length / crackSteps;
    points.push([px, py]);
  }
  const w = context.canvas.width, h = context.canvas.height;
  const wrapped: (readonly [number, number])[] = [];
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) wrapped.push([dx, dy]);
  strokeInk(context, inkPath(random, points, crackWobble), width, crackAlpha, wrapped);
}

function hatch(context: CanvasRenderingContext2D, random: Random, x: number, y: number, w: number, h: number, spacing: number, alpha: number): void {
  context.save();
  context.beginPath();
  context.rect(x, y, w, h);
  context.clip();
  for (let i = -h; i < w; i += spacing) inkLine(context, random, [[x + i, y + h], [x + i + h, y]], PAINT.line.hatchWidth, PAINT.line.hatchWobble, alpha);
  context.restore();
}

export const asphaltTexture = (): THREE.CanvasTexture => {
  const style = PAINT.asphalt;
  return paint(style.size, style.size, (context, width, height, random) => {
    fill(context, style.base, width, height);
    blotches(context, width, height, random, style.blotches);
    grain(context, width, height, random, style.grain);
    for (let i = 0; i < style.patches; i++) {
      const x = random() * width * style.patchReach, y = random() * height * style.patchReach;
      const w = between(random, style.patchWidth), h = between(random, style.patchHeight);
      context.fillStyle = style.patchFill;
      context.fillRect(x, y, w, h);
      inkRect(context, random, x, y, w, h, style.patchLine, style.patchWobble);
    }
    for (let i = 0; i < style.cracks; i++) crack(context, random, random() * width, random() * height, between(random, style.crackLength), between(random, style.crackWidth));
    for (let i = 0; i < style.stains; i++) {
      const x = random() * width, y = random() * height, r = between(random, style.stainRadius);
      for (const ox of [-width, 0, width]) for (const oy of [-height, 0, height]) softBlotch(context, x + ox, y + oy, r, style.stainColour, style.stainAlpha);
    }
  });
};

export const sidewalkTexture = (): THREE.CanvasTexture => {
  const style = PAINT.sidewalk;
  return paint(style.size, style.size, (context, width, height, random) => {
    fill(context, style.base, width, height);
    blotches(context, width, height, random, style.blotches);
    grain(context, width, height, random, style.grain);
    const half = style.slab / 2;
    for (let at = 0; at < width; at += style.slab) {
      const ticks = [0, half, style.slab, style.slab + half, width];
      inkLine(context, random, ticks.map((t) => [at, t] as const), style.joint);
      inkLine(context, random, ticks.map((t) => [t, at] as const), style.joint);
    }
    for (let i = 0; i < style.cracks; i++) crack(context, random, random() * width, random() * height, between(random, style.crackLength), style.crackWidth);
    for (let at = 0; at < width; at += style.slab) {
      context.fillStyle = style.shine;
      context.fillRect(at + style.shineInset, style.shineInset, style.slab - style.shineInset * 2, style.shineHeight);
    }
  });
};

export const grassTexture = (): THREE.CanvasTexture => {
  const style = PAINT.grass;
  return paint(style.size, style.size, (context, width, height, random) => {
    fill(context, style.base, width, height);
    blotches(context, width, height, random, style.blotches);
    for (let i = 0; i < style.blades; i++) {
      const x = random() * width, y = random() * height, h = between(random, style.bladeHeight);
      context.strokeStyle = pick(random, style.bladeColours, style.base);
      context.lineWidth = style.bladeWidth;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + (random() - INK_STYLE.coin) * style.bladeLean, y - h);
      context.stroke();
    }
    for (let i = 0; i < style.tufts; i++) {
      const x = random() * width, y = random() * height;
      for (const [x0, y0, x1, y1] of style.tuft) inkLine(context, random, [[x + x0, y + y0], [x + x1, y + y1]], style.tuftWidth, style.tuftWobble, style.tuftAlpha);
    }
  });
};

export const paversTexture = (): THREE.CanvasTexture => {
  const style = PAINT.pavers;
  return paint(style.size, style.size, (context, width, height, random) => {
    fill(context, style.base, width, height);
    const row = style.row, brick = style.brick, offset = brick / 2;
    for (let y = 0; y < height; y += row) {
      const shift = (y / row) % 2 === 0 ? 0 : offset;
      for (let x = shift; x < width; x += brick) {
        const tone = pick(random, style.tones, style.base);
        const starts = x + brick > width ? [x, x - width] : [x];
        for (const at of starts) {
          context.fillStyle = tone;
          context.fillRect(at, y, brick, row);
          context.fillStyle = style.shine;
          context.fillRect(at + style.shineInset, y + style.shineInset, brick - style.shineInset * 2, style.shineHeight);
        }
      }
    }
    for (let y = 0; y <= height; y += row) inkLine(context, random, [[0, y], [width / 2, y], [width, y]], style.joint, style.jointWobble);
    for (let y = 0; y < height; y += row) {
      const shift = (y / row) % 2 === 0 ? 0 : offset;
      for (let x = shift; x <= width; x += brick) inkLine(context, random, [[x, y], [x, y + row]], style.joint, style.endWobble);
    }
    blotches(context, width, height, random, style.blotches);
  });
};

export const concreteTexture = (): THREE.CanvasTexture => {
  const style = PAINT.concrete;
  return paint(style.size, style.size, (context, width, height, random) => {
    fill(context, style.base, width, height);
    blotches(context, width, height, random, style.blotches);
    const block = style.block, half = block / 2;
    for (let y = 0; y < height; y += block) inkLine(context, random, [[0, y], [width, y]], style.joint);
    for (const [x, y] of [[0, 0], [block, block]] as const) inkLine(context, random, [[x + half, y], [x + half, y + block]], style.joint, style.jointWobble);
    for (const [x, y] of [[half, block], [block + half, 0]] as const) inkLine(context, random, [[x, y], [x, y + block]], style.joint, style.jointWobble);
    for (let i = 0; i < style.streaks; i++) {
      const x = random() * width;
      context.fillStyle = style.streakFill;
      context.fillRect(x, 0, between(random, style.streakWidth), between(random, style.streakLength));
    }
  });
};

export const roofTexture = (): THREE.CanvasTexture => {
  const style = PAINT.roof;
  return paint(style.size, style.size, (context, width, height, random) => {
    fill(context, style.base, width, height);
    blotches(context, width, height, random, style.blotches);
    for (let y = 0; y < height; y += style.seam) inkLine(context, random, [[0, y], [width, y]], style.seamWidth, style.seamWobble, style.seamAlpha);
    const [w, h] = style.hatchSize;
    for (let i = 0; i < style.hatches; i++) {
      const x = random() * style.hatchReach, y = random() * style.hatchReach;
      context.fillStyle = style.hatchFill;
      context.fillRect(x, y, w, h);
      inkRect(context, random, x, y, w, h, style.hatchLine);
    }
  });
};

export const rampTexture = (): THREE.CanvasTexture => {
  const style = PAINT.ramp;
  return paint(style.size, style.size, (context, width, height, random) => {
    fill(context, style.base, width, height);
    const band = style.stripeWidth;
    for (let i = -height; i < width * 2; i += style.pitch) {
      context.fillStyle = style.stripe;
      context.beginPath();
      context.moveTo(i, 0);
      context.lineTo(i + band, 0);
      context.lineTo(i + band - height, height);
      context.lineTo(i - height, height);
      context.fill();
      inkLine(context, random, [[i, 0], [i - height, height]], style.edge);
      inkLine(context, random, [[i + band, 0], [i + band - height, height]], style.edge);
    }
    blotches(context, width, height, random, style.blotches);
    for (let i = 0; i < style.scuffs; i++) {
      const x = random() * width, y = random() * height;
      inkLine(context, random, [[x, y], [x + between(random, style.scuffLength), y + (random() - INK_STYLE.coin) * style.scuffDrift]], style.scuffWidth, style.scuffWobble, style.scuffAlpha);
    }
  });
};

function paintWindow(context: CanvasRenderingContext2D, random: Random, x: number, y: number, w: number, h: number, lit: boolean, blinds: number): void {
  const style = PAINT.window;
  const margin = style.frameMargin;
  context.fillStyle = style.shadow;
  context.fillRect(x + style.shadowOffset, y + style.shadowOffset, w, h);
  context.fillStyle = style.frame;
  context.fillRect(x - margin, y - margin, w + margin * 2, h + margin * 2);
  inkRect(context, random, x - margin, y - margin, w + margin * 2, h + margin * 2, style.frameLine);
  const [top, bottom] = lit ? style.lit : style.dark;
  const glass = context.createLinearGradient(x, y, x, y + h);
  glass.addColorStop(0, top);
  glass.addColorStop(1, bottom);
  context.fillStyle = glass;
  context.fillRect(x, y, w, h);
  if (blinds > 0) {
    context.fillStyle = style.blind;
    context.fillRect(x, y, w, h * blinds);
    for (let by = y + style.slatStart; by < y + h * blinds; by += style.slatPitch) inkLine(context, random, [[x, by], [x + w, by]], style.slatWidth, style.slatWobble, style.slatAlpha);
  }
  context.strokeStyle = style.glint;
  context.lineWidth = style.glintWidth;
  context.beginPath();
  for (const [x0, y0, x1, y1] of style.glints) {
    context.moveTo(x + w * x0, y + h * y0);
    context.lineTo(x + w * x1, y + h * y1);
  }
  context.stroke();
  const bar = style.bar, transom = y + h * style.transom;
  context.fillStyle = style.frame;
  context.fillRect(x + w / 2 - bar / 2, y, bar, h);
  context.fillRect(x, transom, w, bar);
  inkLine(context, random, [[x + w / 2, y], [x + w / 2, y + h]], style.barLine, style.barWobble);
  inkLine(context, random, [[x, transom], [x + w, transom]], style.barLine, style.barWobble);
  inkRect(context, random, x, y, w, h, style.paneLine);
  const sillX = x - style.sillOverhang, sillY = y + h + style.sillGap, sillW = w + style.sillOverhang * 2;
  context.fillStyle = style.sill;
  context.fillRect(sillX, sillY, sillW, style.sillHeight);
  inkRect(context, random, sillX, sillY, sillW, style.sillHeight, style.sillLine);
  for (let i = 0; i < style.drips; i++) {
    const sx = x - style.dripReach + random() * (w + style.dripReach * 2);
    context.fillStyle = style.dripFill;
    context.fillRect(sx, sillY + style.sillHeight, style.dripWidth, between(random, style.dripLength));
  }
}

export const facadeTexture = (): THREE.CanvasTexture => {
  const style = PAINT.facade;
  return paint(style.size, style.size, (context, width, height, random) => {
    fill(context, style.base, width, height);
    blotches(context, width, height, random, style.blotches);
    for (let y = style.courseStart; y < height; y += style.course) {
      for (let x = Math.floor(y / style.course) % 2 === 0 ? 0 : style.brick / 2; x < width; x += style.brick) {
        if (random() >= style.brickChance) continue;
        inkLine(context, random, [[x, y], [x + style.brickLength, y]], style.brickLine, style.brickWobble, style.brickAlpha);
      }
    }
    const [wx, wy] = style.windowAt, [ww, wh] = style.windowSize;
    for (let row = 0; row < height / style.bay; row++) {
      for (let column = 0; column < width / style.bay; column++) {
        const lit = random() < style.litChance;
        const blinds = random() < style.blindChance ? between(random, style.blindDrop) : 0;
        paintWindow(context, random, column * style.bay + wx, row * style.bay + wy, ww, wh, lit, blinds);
      }
    }
    for (let y = 0; y < height; y += style.bay) {
      context.fillStyle = style.band;
      context.fillRect(0, y + style.bandAt, width, style.bandHeight);
      const line = y + style.bandAt + style.bandHeight * 0.75;
      inkLine(context, random, [[0, line], [width / 2, line], [width, line]], style.bandLine, style.bandWobble, style.bandAlpha);
    }
  }, style.seed);
};

export const shopfrontTexture = (): THREE.CanvasTexture => {
  const style = PAINT.shopfront;
  return paint(style.width, style.height, (context, width, height, random) => {
    fill(context, style.base, width, height);
    blotches(context, width, height, random, style.blotches);
    const { sign, letters, window, glint, door, doorGlass, knob, step } = style;
    for (let x0 = 0; x0 < width; x0 += style.bay) {
      context.fillStyle = pick(random, style.signs, style.base);
      context.fillRect(x0 + sign.x, sign.y, sign.w, sign.h);
      inkRect(context, random, x0 + sign.x, sign.y, sign.w, sign.h, sign.line);
      const name = style.names[(x0 / style.bay + Math.floor(random() * style.names.length)) % style.names.length] ?? style.names[0];
      const centreX = x0 + style.bay / 2, centreY = sign.y + sign.h / 2;
      context.font = `${letters.size}px ${INK_STYLE.signFont}`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.lineWidth = letters.outline;
      context.strokeStyle = INK_STYLE.ink;
      context.strokeText(name, centreX, centreY, letters.maxWidth);
      context.fillStyle = letters.fill;
      context.fillText(name, centreX, centreY, letters.maxWidth);
      const glass = context.createLinearGradient(0, style.glassSpan[0], 0, style.glassSpan[1]);
      glass.addColorStop(0, style.glass[0]);
      glass.addColorStop(1, style.glass[1]);
      const doorAtLeft = random() < INK_STYLE.coin;
      const windowX = x0 + (doorAtLeft ? window.rightX : window.leftX);
      const doorX = x0 + (doorAtLeft ? door.leftX : door.rightX);
      context.fillStyle = glass;
      context.fillRect(windowX, window.y, window.w, window.h);
      context.globalAlpha = glint.alpha;
      context.strokeStyle = glint.colour;
      context.lineWidth = glint.width;
      context.beginPath();
      context.moveTo(windowX + glint.from[0], glint.from[1]);
      context.lineTo(windowX + glint.to[0], glint.to[1]);
      context.stroke();
      context.globalAlpha = 1;
      inkRect(context, random, windowX, window.y, window.w, window.h, window.line);
      inkLine(context, random, [[windowX + window.w / 2, window.y], [windowX + window.w / 2, window.y + window.h]], window.mullion, window.mullionWobble);
      context.fillStyle = door.colour;
      context.fillRect(doorX, door.y, door.w, door.h);
      context.fillStyle = glass;
      context.fillRect(doorX + doorGlass.x, doorGlass.y, doorGlass.w, doorGlass.h);
      inkRect(context, random, doorX, door.y, door.w, door.h, door.line);
      inkRect(context, random, doorX + doorGlass.x, doorGlass.y, doorGlass.w, doorGlass.h, doorGlass.line);
      context.fillStyle = INK_STYLE.ink;
      context.fillRect(doorX + knob.x, knob.y, knob.size, knob.size);
      context.fillStyle = step.colour;
      context.fillRect(x0, step.y, style.bay, step.h);
      hatch(context, random, x0, step.y, style.bay, step.h, step.hatch, step.hatchAlpha);
      inkLine(context, random, [[x0, step.y], [x0 + style.bay, step.y]], step.line, step.wobble);
    }
  }, style.seed);
};
