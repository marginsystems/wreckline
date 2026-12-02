import * as THREE from 'three';
import { createRandom } from '../../sim/town.ts';

export const TEXTURES = {
  size: 64,
  facadeSize: 32,
  seed: 77,
} as const;

type Paint = (context: CanvasRenderingContext2D, size: number, random: () => number) => void;

function make(size: number, paint: Paint, repeat = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) paint(context, size, createRandom(TEXTURES.seed + size));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapNearestFilter;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

function speckle(context: CanvasRenderingContext2D, size: number, random: () => number, base: string, tones: readonly string[], count: number): void {
  context.fillStyle = base;
  context.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i++) {
    context.fillStyle = tones[Math.floor(random() * tones.length)] ?? base;
    context.fillRect(Math.floor(random() * size), Math.floor(random() * size), 1 + Math.floor(random() * 2), 1);
  }
}

export const asphaltTexture = (): THREE.CanvasTexture =>
  make(TEXTURES.size, (context, size, random) => speckle(context, size, random, '#47423e', ['#3d3936', '#524c47', '#59534d', '#38332f'], 700));

export const sidewalkTexture = (): THREE.CanvasTexture =>
  make(TEXTURES.size, (context, size, random) => {
    speckle(context, size, random, '#a39a8e', ['#988f84', '#aea59a', '#8f877c'], 500);
    context.fillStyle = '#857d72';
    for (let i = 0; i < size; i += 16) {
      context.fillRect(i, 0, 1, size);
      context.fillRect(0, i, size, 1);
    }
  });

export const grassTexture = (): THREE.CanvasTexture =>
  make(TEXTURES.size, (context, size, random) => speckle(context, size, random, '#5f7a3a', ['#55702f', '#6c8743', '#4c662b', '#7a9450'], 900));

export const concreteTexture = (): THREE.CanvasTexture =>
  make(TEXTURES.size, (context, size, random) => speckle(context, size, random, '#8d867c', ['#827b72', '#979087', '#7a736a'], 600));

export const facadeTexture = (): THREE.CanvasTexture =>
  make(TEXTURES.facadeSize, (context, size, random) => {
    speckle(context, size, random, '#e6ddd0', ['#ddd3c5', '#efe7db'], 120);
    context.fillStyle = '#2b3440';
    context.fillRect(7, 8, 18, 15);
    context.fillStyle = '#4b6078';
    context.fillRect(8, 9, 16, 13);
    context.fillStyle = '#c9bfb1';
    context.fillRect(15, 9, 2, 13);
    context.fillRect(6, 23, 20, 2);
  });

export const paversTexture = (): THREE.CanvasTexture =>
  make(TEXTURES.size, (context, size, random) => {
    speckle(context, size, random, '#b79d80', ['#ad937a', '#c2a88b', '#a48a70'], 500);
    context.fillStyle = '#8f7861';
    for (let row = 0; row < size; row += 8) {
      context.fillRect(0, row, size, 1);
      const shift = (row / 8) % 2 === 0 ? 0 : 8;
      for (let column = shift; column < size; column += 16) context.fillRect(column, row, 1, 8);
    }
  });

export const roofTexture = (): THREE.CanvasTexture =>
  make(TEXTURES.size, (context, size, random) => speckle(context, size, random, '#55504b', ['#4a4642', '#615b55', '#3f3b38'], 600));

export const rampTexture = (): THREE.CanvasTexture =>
  make(TEXTURES.size, (context, size) => {
    for (let i = -size; i < size * 2; i += 16) {
      context.fillStyle = '#e2b52f';
      context.beginPath();
      context.moveTo(i, 0);
      context.lineTo(i + 8, 0);
      context.lineTo(i + 8 - size, size);
      context.lineTo(i - size, size);
      context.fill();
      context.fillStyle = '#2a2622';
      context.beginPath();
      context.moveTo(i + 8, 0);
      context.lineTo(i + 16, 0);
      context.lineTo(i + 16 - size, size);
      context.lineTo(i + 8 - size, size);
      context.fill();
    }
  });
