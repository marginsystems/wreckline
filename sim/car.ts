import RAPIER from '@dimforge/rapier3d-compat';
import { clamp, damp, lerp, smoothstep } from './math.ts';
import { ROSTER, type CarFrame, type CarSpec, type Loadout } from './roster.ts';

export interface CarInput {
  readonly throttle: number;
  readonly brake: number;
  readonly steer: number;
  readonly handbrake: boolean;
  readonly boost: boolean;
}

export const IDLE_INPUT: CarInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };

export const CAR = {
  halfWidth: 0.95,
  halfHeight: 0.34,
  halfLength: 2.1,
  mass: 1300,
  centreOfMassY: -0.42,
  wheelRadius: 0.42,
  wheelX: 0.9,
  wheelFrontZ: 1.32,
  wheelRearZ: -1.3,
  wheelY: -0.12,
  suspensionRest: 0.34,
  suspensionTravel: 0.3,
  stiffness: 32,
  compression: 3.2,
  relaxation: 3.8,
  maxSuspensionForce: 80000,
  angularDamping: 1.1,
  airAngularDamping: 2.4,
  uprightSeconds: 1.6,
  uprightMaxSpeed: 3,
  uprightLift: 1.4,
  impactThreshold: 12,
  landingQuietSeconds: 0.25,
  minGroundedWheels: 2,
  engineAccel: 12,
  boostAccel: 9,
  topSpeed: 34,
  boostTopSpeed: 45,
  reverseAccel: 8,
  reverseTopSpeed: 12,
  brakeDecel: 26,
  handbrakeDecel: 5,
  engineBrake: 1.6,
  drag: 0.035,
  gripFull: 12.5,
  gripCoastSlide: 1.8,
  gripPowerSlide: 1.35,
  gripHandbrake: 0.55,
  gripLossRate: 10.5,
  gripRecoveryRate: 2.2,
  driftExitSlip: 0.05,
  driftMinSpeed: 4,
  driftExitSpeed: 1.2,
  powerOverMaxSpeed: 9,
  powerOverThrottle: 0.8,
  powerOverSteer: 0.85,
  powerOverMinSpeed: 1.5,
  handbrakeMinSpeed: 3,
  powerSlideThrottle: 0.15,
  slipMinSpeed: 2,
  wheelbase: 2.5,
  maxSteerAngle: 0.62,
  highSpeedWheelAngle: 0.3,
  wheelSpeedLow: 14,
  wheelSpeedHigh: 56,
  maxYawRate: 2.85,
  lateralAccelLimit: 40,
  gripBlendPower: 4,
  minKinematicYaw: 1e-4,
  slideRollSpeed: 4,
  driftYawRate: 2.15,
  driftLateralLimit: 44,
  selfAlign: 1.4,
  yawResponse: 14,
  driftYawResponse: 4.7,
  reverseSpeed: -0.5,
  steerInRate: 12,
  steerHighSpeedRate: 9.5,
  steerSpeedLow: 14,
  steerSpeedHigh: 52,
  steerOutRate: 15,
  steerLinearShare: 0.92,
  slideSpeedKeep: 0.93,
  sidewaysSpeedKeep: 0.65,
  gripSpeedKeep: 0.97,
  driftThrust: 0.5,
  donutThrust: 0.22,
  donutYawRate: 3.1,
  boostDrain: 0.3,
  boostDriftGain: 0.26,
  boostPassiveGain: 0.025,
  boostStart: 0.5,
  boostMinToFire: 0.02,
  boostMinThrottle: 0.1,
  driftGainSlip: 0.6,
  accelSmoothing: 8,
  gearTopSpeeds: [8.5, 14.5, 20, 26, 32, 47] as readonly number[],
  downshiftMargin: 2,
  rpmIdle: 0.2,
  rpmFloor: 0.28,
  rpmLowGearShare: 0.55,
  rpmSpinFloor: 0.72,
  rpmSpinThrottle: 0.2,
  rpmLaunch: 0.5,
  rpmResponse: 9,
  wheelSpinResponse: 6,
  spinThrottle: 0.2,
  damagedPullLoss: 0.25,
  restClearance: 0.05,
  spawnLift: 0.1,
  placeLift: 0.4,
  lateralEpsilon: 1e-4,
  gripYawMinSpeed: 1,
  launchSpeed: 1,
  groundedUpY: 0.5,
  stuckUpY: 0.35,
  bodyFriction: 0.4,
  bodyRestitution: 0.1,
} as const;

export const BOOST_FULL = 1;

export const WHEEL_GROUP = (0x0004 << 16) | 0x0001;
export const PROP_GROUP = (0x0002 << 16) | 0xffff;
export const CAR_GROUP = (0x0008 << 16) | 0xfffb;

export interface WheelPose {
  steer: number;
  spin: number;
  suspension: number;
  contact: boolean;
}

export interface CarState {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  vx: number;
  vz: number;
  speed: number;
  forwardSpeed: number;
  steer: number;
  upY: number;
  grounded: number;
  airborne: number;
  upsideDown: number;
  impact: number;
  sinceLanding: number;
  yawRate: number;
  grip: number;
  drifting: boolean;
  slip: number;
  boost: number;
  boosting: boolean;
  gear: number;
  rpm: number;
  wheelSpin: number;
  readonly wheels: readonly WheelPose[];
}

export interface Racer {
  health: number;
  armour: number;
  readonly loadout: Loadout;
  wrecked: boolean;
}

export interface Car {
  readonly spec: CarSpec;
  readonly racer: Racer;
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly vehicle: RAPIER.DynamicRayCastVehicleController;
  readonly state: CarState;
  readonly spawn: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number };
  readonly asked: { x: number; y: number; z: number };
}

export const WHEEL_COUNT = 4;

function wheelsOf(frame: CarFrame): readonly (readonly [number, number, boolean])[] {
  return [
    [frame.wheelX, frame.wheelFrontZ, true],
    [-frame.wheelX, frame.wheelFrontZ, true],
    [frame.wheelX, frame.wheelRearZ, false],
    [-frame.wheelX, frame.wheelRearZ, false],
  ];
}

const isFront = (index: number): boolean => index < 2;

export const restHeight = (frame: CarFrame = ROSTER.brawler.frame): number => -CAR.wheelY + CAR.suspensionRest + frame.wheelRadius - CAR.restClearance;

export const yawQuaternion = (yaw: number): RAPIER.Rotation => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

export function createCar(world: RAPIER.World, x: number, z: number, yaw: number, spec: CarSpec = ROSTER.brawler): Car {
  const frame = spec.frame;
  const y = restHeight(frame) + CAR.spawnLift;
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation(yawQuaternion(yaw))
      .setAngularDamping(CAR.angularDamping)
      .setCanSleep(false)
      .setCcdEnabled(true),
  );
  const w = frame.halfWidth * 2, h = frame.halfHeight * 2, l = frame.halfLength * 2;
  const mass = spec.mass;
  const inertia = { x: (mass / 12) * (h * h + l * l), y: (mass / 12) * (w * w + l * l), z: (mass / 12) * (w * w + h * h) };
  const collider = world.createCollider(
    RAPIER.ColliderDesc.cuboid(frame.halfWidth, frame.halfHeight, frame.halfLength)
      .setMassProperties(mass, { x: 0, y: CAR.centreOfMassY, z: 0 }, inertia, { x: 0, y: 0, z: 0, w: 1 })
      .setFriction(CAR.bodyFriction)
      .setRestitution(CAR.bodyRestitution)
      .setCollisionGroups(CAR_GROUP)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS),
    body,
  );
  const vehicle = world.createVehicleController(body);
  vehicle.indexUpAxis = 1;
  vehicle.setIndexForwardAxis = 2;
  wheelsOf(frame).forEach(([wx, wz], i) => {
    vehicle.addWheel({ x: wx, y: CAR.wheelY, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, CAR.suspensionRest, frame.wheelRadius);
    vehicle.setWheelMaxSuspensionForce(i, CAR.maxSuspensionForce * (mass / CAR.mass));
    vehicle.setWheelSuspensionStiffness(i, CAR.stiffness);
    vehicle.setWheelSuspensionCompression(i, CAR.compression);
    vehicle.setWheelSuspensionRelaxation(i, CAR.relaxation);
    vehicle.setWheelMaxSuspensionTravel(i, CAR.suspensionTravel);
    vehicle.setWheelFrictionSlip(i, 0);
    vehicle.setWheelSideFrictionStiffness(i, 0);
  });
  const state: CarState = {
    x, y, z, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vz: 0,
    speed: 0, forwardSpeed: 0, steer: 0, upY: 1, grounded: 0, airborne: 0, upsideDown: 0, impact: 0, sinceLanding: CAR.landingQuietSeconds,
    yawRate: 0, grip: CAR.gripFull, drifting: false, slip: 0, boost: CAR.boostStart, boosting: false, gear: 0, rpm: CAR.rpmIdle, wheelSpin: 0,
    wheels: Array.from({ length: WHEEL_COUNT }, () => ({ steer: 0, spin: 0, suspension: CAR.suspensionRest, contact: false })),
  };
  const racer: Racer = { health: spec.health, armour: spec.armour, loadout: { ...spec.loadout }, wrecked: false };
  return { spec, racer, body, collider, vehicle, state, spawn: { x, y, z, yaw }, asked: { x: 0, y: 0, z: 0 } };
}

function forwardOf(rotation: RAPIER.Rotation): { x: number; z: number } {
  const { x, y, z, w } = rotation;
  const fx = 2 * (x * z + w * y), fz = 1 - 2 * (x * x + y * y);
  const length = Math.hypot(fx, fz) || 1;
  return { x: fx / length, z: fz / length };
}

function settleModel(state: CarState): void {
  state.yawRate = 0;
  state.steer = 0;
  state.grip = CAR.gripFull;
  state.drifting = false;
  state.slip = 0;
  state.upsideDown = 0;
  state.airborne = 0;
}

export function placeCar(car: Car, x: number, z: number, yaw: number): void {
  car.body.setTranslation({ x, y: restHeight(car.spec.frame) + CAR.placeLift, z }, true);
  car.body.setRotation(yawQuaternion(yaw), true);
  car.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  car.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  settleModel(car.state);
}

export function rightCar(car: Car): void {
  const rotation = car.body.rotation();
  const forward = forwardOf(rotation);
  const position = car.body.translation();
  car.body.setTranslation({ x: position.x, y: position.y + CAR.uprightLift, z: position.z }, true);
  car.body.setRotation(yawQuaternion(Math.atan2(forward.x, forward.z)), true);
  car.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  settleModel(car.state);
}

export function gearFor(forwardSpeed: number, current: number): number {
  const tops = CAR.gearTopSpeeds;
  const speed = Math.abs(forwardSpeed);
  let gear = clamp(current, 0, tops.length - 1);
  while (gear < tops.length - 1 && speed > (tops[gear] ?? 0)) gear++;
  while (gear > 0 && speed < (tops[gear - 1] ?? 0) - CAR.downshiftMargin) gear--;
  return gear;
}

function rpmFor(forwardSpeed: number, gear: number): number {
  const tops = CAR.gearTopSpeeds;
  const low = gear === 0 ? 0 : (tops[gear - 1] ?? 0) * CAR.rpmLowGearShare;
  const high = tops[gear] ?? CAR.boostTopSpeed;
  return clamp(CAR.rpmFloor + (1 - CAR.rpmFloor) * (Math.abs(forwardSpeed) - low) / (high - low), CAR.rpmIdle, 1);
}

export interface Tuning {
  readonly topSpeed: number;
  readonly pull: number;
  readonly grip: number;
}

export const STOCK: Tuning = { topSpeed: CAR.topSpeed, pull: 1, grip: 1 };

export function tuningOf(spec: CarSpec, pullScale = 1): Tuning {
  return { topSpeed: spec.topSpeed, pull: spec.pull * pullScale, grip: spec.grip };
}

export function driveAcceleration(input: CarInput, forwardSpeed: number, boosting: boolean, thrust: number, dt: number, tuning: Tuning = STOCK): number {
  let next = forwardSpeed;
  if (input.throttle > 0) {
    if (next < CAR.reverseSpeed) next = Math.min(0, next + CAR.brakeDecel * input.throttle * dt);
    else {
      const top = tuning.topSpeed * (boosting ? CAR.boostTopSpeed / CAR.topSpeed : 1);
      const pull = (CAR.engineAccel + (boosting ? CAR.boostAccel : 0)) * tuning.pull;
      next += input.throttle * pull * thrust * Math.max(0, 1 - (Math.max(next, 0) / top) ** 2) * dt;
    }
  }
  if (input.brake > 0) {
    if (next > -CAR.reverseSpeed) next = Math.max(0, next - CAR.brakeDecel * input.brake * dt);
    else next -= input.brake * CAR.reverseAccel * Math.max(0, 1 - (Math.abs(Math.min(next, 0)) / CAR.reverseTopSpeed) ** 2) * dt;
  }
  if (input.throttle === 0 && input.brake === 0) next -= Math.sign(next) * Math.min(CAR.engineBrake * dt, Math.abs(next));
  if (input.handbrake) next -= Math.sign(next) * Math.min(CAR.handbrakeDecel * dt, Math.abs(next));
  return next;
}

export function steerCurveOf(steer: number): number {
  return Math.sign(steer) * (CAR.steerLinearShare * Math.abs(steer) + (1 - CAR.steerLinearShare) * steer * steer);
}

export function gripYawRate(speed: number, grip = 1): number {
  const kinematic = (speed * Math.tan(CAR.maxSteerAngle)) / CAR.wheelbase;
  if (kinematic <= CAR.minKinematicYaw) return 0;
  const lateral = (CAR.lateralAccelLimit * grip) / Math.max(speed, CAR.gripYawMinSpeed);
  const blended = 1 / Math.pow(Math.pow(1 / kinematic, CAR.gripBlendPower) + Math.pow(1 / lateral, CAR.gripBlendPower), 1 / CAR.gripBlendPower);
  return Math.min(CAR.maxYawRate * grip, blended);
}

export function wheelLockAngle(forwardSpeed: number): number {
  return lerp(CAR.maxSteerAngle, CAR.highSpeedWheelAngle, smoothstep(CAR.wheelSpeedLow, CAR.wheelSpeedHigh, Math.abs(forwardSpeed)));
}

export interface PlanarMotion {
  readonly vx: number;
  readonly vz: number;
  readonly yaw: number;
  readonly yawRate: number;
}

export function stepHandling(state: CarState, motion: PlanarMotion, input: CarInput, dt: number, tuning: Tuning = STOCK): PlanarMotion {
  const fx = Math.sin(motion.yaw), fz = Math.cos(motion.yaw);
  const lx = fz, lz = -fx;
  let forward = motion.vx * fx + motion.vz * fz;
  let lateral = motion.vx * lx + motion.vz * lz;
  const speed = Math.hypot(forward, lateral);

  const steerIn = lerp(CAR.steerInRate, CAR.steerHighSpeedRate, smoothstep(CAR.steerSpeedLow, CAR.steerSpeedHigh, speed));
  state.steer = damp(state.steer, input.steer, Math.abs(input.steer) > Math.abs(state.steer) ? steerIn : CAR.steerOutRate, dt);
  const steerCurve = steerCurveOf(state.steer);

  const slip = speed > CAR.slipMinSpeed ? Math.atan2(lateral, Math.abs(forward)) : 0;
  const powerOver = input.handbrake && input.throttle > CAR.powerOverThrottle && Math.abs(state.steer) > CAR.powerOverSteer && speed > CAR.powerOverMinSpeed && speed < CAR.powerOverMaxSpeed;
  const provoked = powerOver || (input.handbrake && speed > CAR.driftMinSpeed);
  if (!state.drifting) state.drifting = provoked;
  else if (speed < CAR.driftExitSpeed || (!provoked && Math.abs(slip) < CAR.driftExitSlip)) state.drifting = false;

  let gripTarget: number = CAR.gripFull;
  if (input.handbrake && speed > CAR.handbrakeMinSpeed) gripTarget = CAR.gripHandbrake;
  else if (state.drifting) gripTarget = input.throttle > CAR.powerSlideThrottle ? CAR.gripPowerSlide : CAR.gripCoastSlide;
  state.grip = damp(state.grip, gripTarget, gripTarget < state.grip ? CAR.gripLossRate : CAR.gripRecoveryRate, dt);
  const traction = clamp((state.grip - CAR.gripHandbrake) / (CAR.gripFull - CAR.gripHandbrake), 0, 1);

  const boosting = input.boost && input.throttle > CAR.boostMinThrottle && state.boost > (state.boosting ? 0 : CAR.boostMinToFire);
  const thrust = powerOver ? CAR.donutThrust : state.drifting ? CAR.driftThrust : 1;
  forward = driveAcceleration(input, forward, boosting, thrust, dt, tuning);

  const beforeGrip = Math.hypot(forward, lateral);
  lateral *= Math.exp(-state.grip * tuning.grip * dt);
  const afterGrip = Math.hypot(forward, lateral);
  if (afterGrip > CAR.lateralEpsilon) {
    const keep = lerp(CAR.slideSpeedKeep, CAR.gripSpeedKeep, traction) * (CAR.sidewaysSpeedKeep + (1 - CAR.sidewaysSpeedKeep) * Math.abs(Math.cos(slip)));
    const scale = (afterGrip + (beforeGrip - afterGrip) * keep) / afterGrip;
    forward *= scale;
    lateral *= scale;
  }
  const dragScale = Math.exp(-CAR.drag * dt);
  forward *= dragScale;
  lateral *= dragScale;

  const direction = forward < CAR.reverseSpeed ? -1 : 1;
  const gripYaw = gripYawRate(speed, tuning.grip);
  const driftYaw = Math.min(CAR.driftYawRate, CAR.driftLateralLimit / Math.max(speed, CAR.gripYawMinSpeed));
  const slideRolling = clamp(speed / CAR.slideRollSpeed, 0, 1);
  const slideYaw = (powerOver ? CAR.donutYawRate : driftYaw) * slideRolling;
  let yawTarget = steerCurve * lerp(slideYaw, gripYaw, traction) * direction;
  if (forward > 0 && !powerOver) yawTarget += slip * CAR.selfAlign * (1 - traction);
  const yawRate = damp(motion.yawRate, yawTarget, lerp(CAR.driftYawResponse, CAR.yawResponse, traction), dt);

  state.boosting = boosting;
  if (boosting) state.boost = Math.max(0, state.boost - CAR.boostDrain * dt);
  else {
    const earning = state.drifting && speed > CAR.driftMinSpeed ? CAR.boostDriftGain * clamp(Math.abs(slip) / CAR.driftGainSlip, 0, 1) : 0;
    state.boost = Math.min(BOOST_FULL, state.boost + (CAR.boostPassiveGain + earning) * dt);
  }

  state.gear = gearFor(forward, state.gear);
  const spinning = state.drifting && input.throttle > CAR.spinThrottle;
  let rpmTarget = rpmFor(forward, state.gear);
  if (spinning) rpmTarget = Math.max(rpmTarget, CAR.rpmSpinFloor + CAR.rpmSpinThrottle * input.throttle);
  if (speed < CAR.launchSpeed && input.throttle > 0) rpmTarget = Math.max(rpmTarget, CAR.rpmLaunch);
  state.rpm = damp(state.rpm, rpmTarget, CAR.rpmResponse, dt);
  state.wheelSpin = damp(state.wheelSpin, spinning ? 1 : 0, CAR.wheelSpinResponse, dt);

  return { vx: fx * forward + lx * lateral, vz: fz * forward + lz * lateral, yaw: motion.yaw, yawRate };
}

export function damagePullScale(racer: Racer, spec: CarSpec): number {
  return 1 - CAR.damagedPullLoss * (1 - clamp(racer.health / spec.health, 0, 1));
}

export function driveCar(car: Car, input: CarInput, dt: number): void {
  const { body, vehicle, state } = car;
  const velocity = body.linvel();
  const spin = body.angvel();
  const forward = forwardOf(body.rotation());
  const yaw = Math.atan2(forward.x, forward.z);
  const grounded = state.grounded >= CAR.minGroundedWheels && state.upY > CAR.groundedUpY;

  if (grounded) {
    const next = stepHandling(state, { vx: velocity.x, vz: velocity.z, yaw, yawRate: spin.y }, input, dt, tuningOf(car.spec, damagePullScale(car.racer, car.spec)));
    body.setLinvel({ x: next.vx, y: velocity.y, z: next.vz }, true);
    const rollDecay = 1 / (1 + CAR.angularDamping * dt);
    body.setAngvel({ x: spin.x * rollDecay, y: next.yawRate, z: spin.z * rollDecay }, true);
    car.asked.x = next.vx;
    car.asked.z = next.vz;
  } else {
    state.boosting = false;
    state.drifting = false;
    state.grip = CAR.gripFull;
    state.steer = damp(state.steer, input.steer, CAR.steerInRate, dt);
    car.asked.x = velocity.x;
    car.asked.z = velocity.z;
  }
  car.asked.y = velocity.y;

  for (let i = 0; i < WHEEL_COUNT; i++) {
    vehicle.setWheelSteering(i, isFront(i) ? steerCurveOf(state.steer) * wheelLockAngle(state.forwardSpeed) : 0);
    vehicle.setWheelEngineForce(i, 0);
    vehicle.setWheelBrake(i, 0);
  }
  body.setAngularDamping(grounded ? 0 : state.grounded === 0 ? CAR.airAngularDamping : CAR.angularDamping);
  vehicle.updateVehicle(dt, undefined, WHEEL_GROUP);
}

export function readCar(car: Car, dt: number): void {
  const { body, vehicle, state } = car;
  const position = body.translation();
  const rotation = body.rotation();
  const velocity = body.linvel();
  const forward = forwardOf(rotation);
  state.x = position.x;
  state.y = position.y;
  state.z = position.z;
  state.qx = rotation.x;
  state.qy = rotation.y;
  state.qz = rotation.z;
  state.qw = rotation.w;
  state.vx = velocity.x;
  state.vz = velocity.z;
  state.speed = Math.hypot(velocity.x, velocity.z);
  state.forwardSpeed = velocity.x * forward.x + velocity.z * forward.z;
  state.slip = state.speed > CAR.slipMinSpeed ? Math.atan2(velocity.x * forward.z - velocity.z * forward.x, Math.abs(state.forwardSpeed)) : 0;
  state.yawRate = body.angvel().y;
  state.upY = 1 - 2 * (rotation.x * rotation.x + rotation.z * rotation.z);
  const lost = Math.hypot(car.asked.x - velocity.x, car.asked.z - velocity.z);
  const wasAirborne = state.airborne > 0;
  let grounded = 0;
  state.wheels.forEach((wheel, i) => {
    wheel.steer = vehicle.wheelSteering(i) ?? 0;
    wheel.spin = vehicle.wheelRotation(i) ?? 0;
    wheel.suspension = vehicle.wheelSuspensionLength(i) ?? CAR.suspensionRest;
    wheel.contact = vehicle.wheelIsInContact(i);
    if (wheel.contact) grounded += 1;
  });
  state.grounded = grounded;
  state.sinceLanding = wasAirborne && grounded > 0 ? 0 : state.sinceLanding + dt;
  state.impact = state.sinceLanding < CAR.landingQuietSeconds ? 0 : Math.max(0, lost / dt - CAR.impactThreshold);
  state.airborne = grounded === 0 ? state.airborne + dt : 0;
  const stuck = state.upY < CAR.stuckUpY && state.speed < CAR.uprightMaxSpeed;
  state.upsideDown = stuck ? state.upsideDown + dt : 0;
  if (state.upsideDown > CAR.uprightSeconds) rightCar(car);
}
