import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import { stepSpring, type SpringSpec, type SpringState } from '../ui-spring.ts';
import { toon } from '../render/toon.ts';
import { box, cylinder, mergeParts, part, type Part } from './parts.ts';

export type FlaggerPhase = 'ready' | 'countdown' | 'running' | 'over';

export const FLAGGER = {
  colours: {
    skin: 0xd9a57c,
    shirt: 0xe8c547,
    denim: 0x3d5f8c,
    pocket: 0x2f4c72,
    button: 0xe9b33a,
    cap: 0xd8442e,
    hair: 0x5a3420,
    boot: 0x3b2a20,
    sole: 0x231a14,
    glove: 0x8a6a48,
    ink: 0x2a2522,
    pole: 0xc5c9cd,
    chequerDark: 0x1d1a18,
    chequerLight: 0xf3efe6,
  },
  shoulderX: 0.215,
  shoulderY: 1.4,
  hipX: 0.095,
  hipY: 0.92,
  segments: 16,
  poleFrom: -0.58,
  poleLength: 1.05,
  flagWidth: 0.72,
  flagHeight: 0.5,
  flagCols: 6,
  flagRows: 4,
  armRest: -0.6,
  armReady: -2.55,
  armHigh: -2.95,
  armSweep: -0.8,
  armMid: -1.7,
  armWave: -2.85,
  rollReady: 0.12,
  leanSweep: 0.3,
  leanBack: -0.05,
  sweepHold: 0.45,
  waveFrom: 0.85,
  waveRate: 7,
  waveRoll: 0.5,
  shakeKick: 9,
  rollKick: 4,
  stepAside: -3.6,
  stepRate: 7,
  stepFull: 1.5,
  stepSwing: 0.32,
  hop: 0.06,
  breathRate: 1.6,
  breath: 0.008,
  clothRate: 9,
  clothRipple: 7,
  clothSkew: 0.6,
  clothCalm: 0.05,
  clothPerSpeed: 0.02,
  clothMax: 0.16,
  springs: {
    arm: { response: 0.3, dampingFraction: 0.6 },
    roll: { response: 0.36, dampingFraction: 0.5 },
    aside: { response: 1.1, dampingFraction: 0.95 },
    lean: { response: 0.42, dampingFraction: 0.7 },
  } satisfies Record<string, SpringSpec>,
} as const;

const C = FLAGGER.colours;

function bodyParts(): readonly Part[] {
  const s = FLAGGER.segments;
  const hang = 0.14;
  const down = (length: number): [number, number, number] => [FLAGGER.shoulderX + Math.sin(hang) * length, FLAGGER.shoulderY - Math.cos(hang) * length, 0];
  return [
    part(cylinder(0.172, 0.176, 0.22, s).scale(1, 1, 0.74), C.denim, [0, 0.93, 0]),
    part(cylinder(0.19, 0.17, 0.5, s).scale(1, 1, 0.7), C.shirt, [0, 1.19, 0]),
    part(box(0.25, 0.27, 0.05), C.denim, [0, 1.13, 0.118]),
    part(box(0.11, 0.075, 0.014), C.pocket, [0, 1.16, 0.148]),
    part(box(0.05, 0.26, 0.03), C.denim, [0.085, 1.35, 0.11], [-0.18, 0, 0]),
    part(box(0.05, 0.26, 0.03), C.denim, [-0.085, 1.35, 0.11], [-0.18, 0, 0]),
    part(box(0.05, 0.4, 0.03), C.denim, [0.085, 1.22, -0.12]),
    part(box(0.05, 0.4, 0.03), C.denim, [-0.085, 1.22, -0.12]),
    part(new THREE.SphereGeometry(0.02, 8, 6), C.button, [0.085, 1.245, 0.146]),
    part(new THREE.SphereGeometry(0.02, 8, 6), C.button, [-0.085, 1.245, 0.146]),
    part(new THREE.SphereGeometry(0.094, 12, 8), C.shirt, [FLAGGER.shoulderX - 0.01, FLAGGER.shoulderY, 0]),
    part(new THREE.SphereGeometry(0.094, 12, 8), C.shirt, [-FLAGGER.shoulderX + 0.01, FLAGGER.shoulderY, 0]),
    part(cylinder(0.05, 0.056, 0.14, 12), C.skin, [0, 1.5, 0]),
    part(new THREE.SphereGeometry(0.128, s, 12), C.skin, [0, 1.62, 0]),
    part(new THREE.SphereGeometry(0.026, 10, 6), C.skin, [0, 1.605, 0.126]),
    part(new THREE.SphereGeometry(0.018, 8, 6), C.ink, [0.045, 1.642, 0.113]),
    part(new THREE.SphereGeometry(0.018, 8, 6), C.ink, [-0.045, 1.642, 0.113]),
    part(new THREE.SphereGeometry(0.137, s, 6, Math.PI, Math.PI, Math.PI * 0.4, Math.PI * 0.3), C.hair, [0, 1.62, 0]),
    part(new THREE.SphereGeometry(0.145, s, 8, 0, Math.PI * 2, 0, Math.PI / 2), C.cap, [0, 1.645, 0]),
    part(cylinder(0.11, 0.115, 0.022, s), C.cap, [0, 1.652, 0.12]),
    part(new THREE.SphereGeometry(0.062, 12, 8), C.hair, [0, 1.63, -0.15]),
    part(cylinder(0.05, 0.02, 0.26, 12), C.hair, [0, 1.5, -0.18], [0.25, 0, 0]),
    part(cylinder(0.05, 0.044, 0.56, 12), C.shirt, down(0.29), [0, 0, hang]),
    part(new THREE.SphereGeometry(0.058, 12, 8), C.glove, down(0.6)),
  ].map((piece) => ({ ...piece, at: piece.at ? ([piece.at[0], piece.at[1] - FLAGGER.hipY, piece.at[2]] as const) : ([0, -FLAGGER.hipY, 0] as const) }));
}

function legParts(): readonly Part[] {
  return [
    part(cylinder(0.098, 0.094, 0.16, 12), C.denim, [0, -0.02, 0]),
    part(cylinder(0.088, 0.08, 0.78, 12), C.denim, [0, -0.44, 0]),
    part(box(0.13, 0.12, 0.22), C.boot, [0, -0.86, 0.03]),
    part(new THREE.SphereGeometry(0.066, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 1.05), C.boot, [0, -0.9, 0.13]),
    part(box(0.14, 0.025, 0.3), C.sole, [0, -0.908, 0.05]),
  ];
}

function armParts(): readonly Part[] {
  const tip = FLAGGER.poleFrom - FLAGGER.poleLength;
  return [
    part(cylinder(0.05, 0.044, 0.56, 12), C.shirt, [0, -0.29, 0]),
    part(new THREE.SphereGeometry(0.058, 12, 8), C.glove, [0, -0.6, 0]),
    part(cylinder(0.017, 0.017, FLAGGER.poleLength + 0.1, 10), C.pole, [0, FLAGGER.poleFrom - FLAGGER.poleLength / 2 + 0.05, 0]),
    part(new THREE.SphereGeometry(0.03, 10, 6), C.pole, [0, tip, 0]),
  ];
}

interface Cloth {
  readonly geometry: THREE.BufferGeometry;
  readonly rest: Float32Array;
}

function clothGeometry(): Cloth {
  const { flagCols: cols, flagRows: rows, flagWidth: width, flagHeight: height } = FLAGGER;
  const top = FLAGGER.poleFrom - FLAGGER.poleLength + 0.02;
  const positions: number[] = [];
  const colours: number[] = [];
  const colour = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      colour.set((r + c) % 2 === 0 ? C.chequerDark : C.chequerLight);
      const x0 = (-c * width) / cols, x1 = (-(c + 1) * width) / cols;
      const y0 = top + (r * height) / rows, y1 = top + ((r + 1) * height) / rows;
      const corners = [x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1];
      for (let v = 0; v < 6; v++) {
        positions.push(corners[v * 2] ?? 0, corners[v * 2 + 1] ?? 0, 0);
        colours.push(colour.r, colour.g, colour.b);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  const rest = new Float32Array(positions);
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return { geometry, rest };
}

function rigid(parts: readonly Part[], material: THREE.Material, casts: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(mergeParts(parts), material);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  return mesh;
}

export interface FlaggerView {
  readonly object: THREE.Object3D;
  place(x: number, z: number, yaw: number): void;
  update(phase: FlaggerPhase, countdown: number, sinceGo: number, dt: number): void;
}

export function createFlaggerView(): FlaggerView {
  const material = toon({ vertexColors: true });
  const object = new THREE.Group();
  object.name = 'flagger';
  const figure = new THREE.Group();
  figure.name = 'figure';
  const upper = new THREE.Group();
  upper.position.y = FLAGGER.hipY;
  const arm = new THREE.Group();
  arm.name = 'flag-arm';
  arm.rotation.order = 'ZXY';
  arm.position.set(-FLAGGER.shoulderX, FLAGGER.shoulderY - FLAGGER.hipY, 0);
  const legLeft = rigid(legParts(), material, false);
  const legRight = rigid(legParts(), material, false);
  legLeft.position.set(FLAGGER.hipX, FLAGGER.hipY, 0);
  legRight.position.set(-FLAGGER.hipX, FLAGGER.hipY, 0);
  const cloth = clothGeometry();
  const flag = new THREE.Mesh(cloth.geometry, toon({ vertexColors: true, side: THREE.DoubleSide }));
  flag.castShadow = true;
  flag.name = 'flag';
  arm.add(rigid(armParts(), material, false), flag);
  upper.add(rigid(bodyParts(), material, true), arm);
  figure.add(legLeft, legRight, upper);
  object.add(figure);

  const armSpring: SpringState = { x: FLAGGER.armRest, v: 0 };
  const roll: SpringState = { x: 0, v: 0 };
  const aside: SpringState = { x: 0, v: 0 };
  const lean: SpringState = { x: 0, v: 0 };
  let asideTarget = 0;
  let lastWhole = -1;
  let clock = 0;
  let stepPhase = 0;
  const position = cloth.geometry.getAttribute('position');

  const wave = (): void => {
    const amp = clamp(FLAGGER.clothCalm + Math.abs(armSpring.v) * FLAGGER.clothPerSpeed + Math.abs(roll.v) * FLAGGER.clothPerSpeed, 0, FLAGGER.clothMax);
    for (let i = 0; i < position.count; i++) {
      const x = cloth.rest[i * 3] ?? 0;
      const y = cloth.rest[i * 3 + 1] ?? 0;
      const u = -x / FLAGGER.flagWidth;
      const ripple = Math.sin(u * FLAGGER.clothRipple - clock * FLAGGER.clothRate + y * FLAGGER.clothSkew * FLAGGER.clothRipple);
      position.setZ(i, ripple * amp * u);
    }
    position.needsUpdate = true;
    cloth.geometry.computeVertexNormals();
  };

  return {
    object,
    place(x, z, yaw) {
      object.position.set(x, 0, z);
      object.rotation.set(0, yaw, 0);
    },
    update(phase, countdown, sinceGo, dt) {
      clock += dt;
      let armTarget: number = FLAGGER.armRest;
      let rollTarget = 0;
      let leanTarget = 0;
      if (phase !== 'countdown') lastWhole = -1;
      if (phase === 'ready') {
        armTarget = FLAGGER.armReady;
        rollTarget = FLAGGER.rollReady;
        asideTarget = 0;
      } else if (phase === 'countdown') {
        armTarget = FLAGGER.armHigh;
        leanTarget = FLAGGER.leanBack;
        asideTarget = 0;
        const whole = Math.ceil(countdown);
        if (whole !== lastWhole) {
          armSpring.v += FLAGGER.shakeKick;
          roll.v += whole % 2 === 0 ? FLAGGER.rollKick : -FLAGGER.rollKick;
          lastWhole = whole;
        }
      } else if (phase === 'running') {
        if (sinceGo < FLAGGER.sweepHold) {
          armTarget = FLAGGER.armSweep;
          leanTarget = FLAGGER.leanSweep;
        } else {
          asideTarget = FLAGGER.stepAside;
          armTarget = sinceGo < FLAGGER.waveFrom ? FLAGGER.armMid : FLAGGER.armWave;
          rollTarget = sinceGo < FLAGGER.waveFrom ? 0 : Math.sin((sinceGo - FLAGGER.waveFrom) * FLAGGER.waveRate) * FLAGGER.waveRoll;
        }
      }
      const s = FLAGGER.springs;
      stepSpring(armSpring, armTarget, s.arm, dt);
      stepSpring(roll, rollTarget, s.roll, dt);
      stepSpring(aside, asideTarget, s.aside, dt);
      stepSpring(lean, leanTarget, s.lean, dt);
      const stepping = clamp(Math.abs(aside.v) / FLAGGER.stepFull, 0, 1);
      stepPhase += Math.abs(aside.v) * dt * FLAGGER.stepRate;
      const swing = Math.sin(stepPhase) * FLAGGER.stepSwing * stepping;
      figure.position.set(aside.x, Math.abs(Math.sin(stepPhase)) * FLAGGER.hop * stepping + Math.sin(clock * FLAGGER.breathRate) * FLAGGER.breath, 0);
      legLeft.rotation.set(0, 0, Math.max(0, swing));
      legRight.rotation.set(0, 0, Math.min(0, swing));
      upper.rotation.set(lean.x, 0, -swing * FLAGGER.hop);
      arm.rotation.set(armSpring.x, 0, roll.x, 'ZXY');
      wave();
    },
  };
}
