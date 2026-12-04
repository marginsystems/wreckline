import * as THREE from 'three';
import { CAR, type CarState } from '../../sim/car.ts';
import { RESTING_LOOK, stepLook, type Look } from '../../sim/camera-look.ts';
import { boomPoint, placeBoom, RESTING_LIFT, stepBoom, stepLift, type Boom, type Lift, type Point } from '../../sim/camera-boom.ts';
import { clamp, damp, dampAngle, smoothstep, wrapAngle } from '../../sim/math.ts';

export const CHASE = {
  distance: 7.4,
  distanceAtSpeed: 2.6,
  height: 2.9,
  heightAtSpeed: 0.6,
  lookAhead: 4,
  lookHeight: 0.9,
  yawRate: 4.2,
  velocityBlend: 0.55,
  velocityMinSpeed: 3,
  positionRate: 9,
  fov: 62,
  fovAtSpeed: 14,
  shakeDecay: 2.2,
  shakeMetres: 0.35,
  shakePerImpact: 0.012,
  orbitRadius: 9,
  orbitHeight: 3.2,
  orbitTurnsPerSecond: 0.04,
  pivotHeight: 1.2,
  margin: 0.45,
  minReach: 1.2,
  pullInRate: 26,
  easeOutRate: 2.6,
  trackWindow: 0.6,
  blockerMass: 150,
  overCarLift: 3,
  liftRate: 6,
  dropRate: 2.5,
  liftHold: 0.6,
  sightHeight: 0.3,
} as const;

export type BoomProbe = (from: Point, to: Point) => number | null;

export type CarProbe = (from: Point, to: Point) => boolean;

const NO_CARS: CarProbe = () => false;

export type CameraMode = 'orbit' | 'chase';

export const headingOf = (car: CarState): number => Math.atan2(2 * (car.qx * car.qz + car.qw * car.qy), 1 - 2 * (car.qx * car.qx + car.qy * car.qy));

export class ChaseCamera {
  private yaw = 0;
  private trauma = 0;
  private seconds = 0;
  private readonly position = new THREE.Vector3();
  private readonly target = new THREE.Vector3();
  private placed = false;
  private boom: Boom = { reach: Number.POSITIVE_INFINITY, inFront: true };
  private lift: Lift = RESTING_LIFT;
  private look: Look = RESTING_LOOK;
  private lookPixels = 0;
  mode: CameraMode = 'orbit';

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  turn(pixels: number): void {
    this.lookPixels += pixels;
  }

  snap(): void {
    this.placed = false;
  }

  setMode(mode: CameraMode, car: CarState): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.yaw = headingOf(car);
  }

  update(camera: THREE.PerspectiveCamera, car: CarState, dt: number, probe: BoomProbe, cars: CarProbe = NO_CARS): void {
    this.seconds += dt;
    const placed = this.placed;
    const heading = headingOf(car);
    const pace = smoothstep(0, CAR.topSpeed, Math.abs(car.forwardSpeed));
    let fov: number = CHASE.fov;
    if (this.mode === 'chase') {
      const velocityHeading = car.speed > CHASE.velocityMinSpeed && car.forwardSpeed > 0 ? Math.atan2(car.vx, car.vz) : heading;
      const wanted = heading + clamp(wrapAngle(velocityHeading - heading), -0.6, 0.6) * CHASE.velocityBlend * smoothstep(3, 12, car.speed);
      this.yaw = this.placed ? dampAngle(this.yaw, wanted, CHASE.yawRate, dt) : heading;
      this.look = stepLook(this.look, this.lookPixels, dt);
      const view = this.yaw + this.look.offset;
      const distance = CHASE.distance + CHASE.distanceAtSpeed * pace;
      const goal = new THREE.Vector3(car.x - Math.sin(view) * distance, car.y + CHASE.height + CHASE.heightAtSpeed * pace, car.z - Math.cos(view) * distance);
      if (this.placed) {
        this.position.set(damp(this.position.x, goal.x, CHASE.positionRate, dt), damp(this.position.y, goal.y, CHASE.positionRate, dt), damp(this.position.z, goal.z, CHASE.positionRate, dt));
      } else this.position.copy(goal);
      this.target.set(car.x + Math.sin(view) * CHASE.lookAhead, car.y + CHASE.lookHeight, car.z + Math.cos(view) * CHASE.lookAhead);
      fov += CHASE.fovAtSpeed * pace;
    } else {
      this.look = RESTING_LOOK;
      const angle = heading + Math.PI * 0.75 + this.seconds * CHASE.orbitTurnsPerSecond * Math.PI * 2;
      this.position.set(car.x + Math.sin(angle) * CHASE.orbitRadius, car.y + CHASE.orbitHeight, car.z + Math.cos(angle) * CHASE.orbitRadius);
      this.target.set(car.x, car.y + 0.4, car.z);
    }
    this.placed = true;
    this.lookPixels = 0;
    this.trauma = Math.max(0, this.trauma - CHASE.shakeDecay * dt);
    const shake = this.trauma * this.trauma * CHASE.shakeMetres;
    const t = this.seconds;
    const shaken: { x: number; y: number; z: number } = { x: this.position.x + Math.sin(t * 61) * shake, y: this.position.y + Math.sin(t * 47 + 1.3) * shake, z: this.position.z + Math.sin(t * 53 + 2.1) * shake };
    const pivot = { x: car.x, y: car.y + CHASE.pivotHeight, z: car.z };
    const blocked = this.mode === 'chase' && cars({ x: car.x, y: car.y + CHASE.sightHeight, z: car.z }, shaken);
    this.lift = placed && this.mode === 'chase' ? stepLift(this.lift, blocked, CHASE, dt) : RESTING_LIFT;
    shaken.y += this.lift.height;
    const length = Math.hypot(shaken.x - pivot.x, shaken.y - pivot.y, shaken.z - pivot.z);
    const hit = probe(pivot, shaken);
    this.boom = placed ? stepBoom(this.boom, length, hit, CHASE, dt) : placeBoom(length, hit, CHASE);
    const held = boomPoint(pivot, shaken, this.boom.reach);
    camera.position.set(held.x, held.y, held.z);
    camera.lookAt(this.target);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = damp(camera.fov, fov, 4, dt);
      camera.updateProjectionMatrix();
    }
  }
}
