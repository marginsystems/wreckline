import * as THREE from 'three';
import { clamp } from '../../sim/math.ts';
import { stepSpring, type SpringSpec, type SpringState } from '../ui-spring.ts';
import { toon } from '../render/toon.ts';
import { box, cylinder, lathe, mergeParts, part, placed, type Part, type Profile, type Vec3 } from './parts.ts';
import { armParts, BODY, capParts, hairParts, headParts, legParts, torsoParts, type ArmColours } from './person-shapes.ts';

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
  shoulderX: BODY.shoulderX,
  shoulderY: BODY.shoulderY,
  hipX: BODY.hipX,
  hipY: BODY.hipY,
  segments: 16,
  hang: 0.14,
  overalls: {
    profile: [
      [0, 0.87],
      [0.168, 0.87],
      [0.182, 0.92],
      [0.176, 0.99],
      [0.17, 1.06],
      [0.152, 1.068],
      [0, 1.068],
    ] as Profile,
    depth: 0.7,
    bib: { size: [0.24, 0.25, 0.04] as Vec3, at: [0, 1.17, 0.112] as Vec3, lean: 0.1 },
    pocket: { size: [0.11, 0.075, 0.014] as Vec3, at: [0, 1.17, 0.14] as Vec3, lean: 0.1 },
    strapFront: { size: [0.05, 0.22, 0.03] as Vec3, x: 0.085, at: [1.36, 0.115] as const, lean: -0.22 },
    strapBack: { size: [0.05, 0.4, 0.03] as Vec3, x: 0.085, at: [1.22, -0.118] as const },
    button: { radius: 0.02, x: 0.085, at: [1.27, 0.137] as const },
  },
  poleFrom: -0.58,
  poleLength: 1.05,
  pole: { radius: 0.017, overhang: 0.1, knob: 0.03, knobRings: 6 },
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

const SLEEVE: ArmColours = { sleeve: C.shirt, hand: C.glove, cuff: C.glove };

function overallParts(): Part[] {
  const o = FLAGGER.overalls;
  const parts: Part[] = [
    part(lathe(o.profile, FLAGGER.segments).scale(1, 1, o.depth), C.denim),
    part(box(...o.bib.size), C.denim, o.bib.at, [o.bib.lean, 0, 0]),
    part(box(...o.pocket.size), C.pocket, o.pocket.at, [o.pocket.lean, 0, 0]),
  ];
  for (const side of [1, -1]) {
    parts.push(
      part(box(...o.strapFront.size), C.denim, [o.strapFront.x * side, ...o.strapFront.at], [o.strapFront.lean, 0, 0]),
      part(box(...o.strapBack.size), C.denim, [o.strapBack.x * side, ...o.strapBack.at]),
      part(new THREE.SphereGeometry(o.button.radius, BODY.segments.small, BODY.segments.small / 2), C.button, [o.button.x * side, ...o.button.at]),
    );
  }
  return parts;
}

function bodyParts(): readonly Part[] {
  return placed(
    [
      ...torsoParts({ shirt: C.shirt, collar: C.shirt, belt: C.denim, buckle: C.button }),
      ...overallParts(),
      ...placed(armParts(SLEEVE), [FLAGGER.shoulderX, FLAGGER.shoulderY, 0], [0, 0, FLAGGER.hang]),
      ...headParts({ skin: C.skin, ink: C.ink }),
      ...hairParts('ponytail', C.hair),
      ...capParts(C.cap, C.ink),
    ],
    [0, -FLAGGER.hipY, 0],
  );
}

function flaggerLegParts(): readonly Part[] {
  return legParts({ trousers: C.denim, shoe: C.boot, sole: C.sole, boot: C.boot });
}

function flagArmParts(): readonly Part[] {
  const tip = FLAGGER.poleFrom - FLAGGER.poleLength;
  const pole = FLAGGER.pole;
  return [
    ...armParts(SLEEVE, 0),
    part(cylinder(pole.radius, pole.radius, FLAGGER.poleLength + pole.overhang, BODY.segments.small), C.pole, [0, FLAGGER.poleFrom - (FLAGGER.poleLength - pole.overhang) / 2, 0]),
    part(new THREE.SphereGeometry(pole.knob, BODY.segments.small, pole.knobRings), C.pole, [0, tip, 0]),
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
  const legLeft = rigid(flaggerLegParts(), material, false);
  const legRight = rigid(flaggerLegParts(), material, false);
  legLeft.position.set(FLAGGER.hipX, FLAGGER.hipY, 0);
  legRight.position.set(-FLAGGER.hipX, FLAGGER.hipY, 0);
  const cloth = clothGeometry();
  const flag = new THREE.Mesh(cloth.geometry, toon({ vertexColors: true, side: THREE.DoubleSide }));
  flag.castShadow = true;
  flag.name = 'flag';
  arm.add(rigid(flagArmParts(), material, false), flag);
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
