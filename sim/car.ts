import RAPIER from '@dimforge/rapier3d-compat';
import { clamp, lerp, smoothstep } from './math.ts';

export interface CarInput {
  readonly throttle: number;
  readonly brake: number;
  readonly steer: number;
  readonly handbrake: boolean;
}

export const IDLE_INPUT: CarInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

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
  frictionSlip: 2.6,
  sideStiffness: 1.4,
  handbrakeFrictionSlip: 0.9,
  handbrakeSideStiffness: 0.45,
  engineForce: 11200,
  reverseForce: 6400,
  topSpeed: 36,
  reverseTopSpeed: 12,
  brakeForce: 80,
  handbrakeForce: 30,
  rollingBrake: 3,
  maxSteer: 0.58,
  steerAtTopSpeed: 0.17,
  steerRate: 4.2,
  steerReturnRate: 7,
  downforcePerSpeedSq: 3.2,
  linearDamping: 0.08,
  angularDamping: 1.1,
  airAngularDamping: 2.4,
  uprightSeconds: 1.6,
  uprightMaxSpeed: 3,
  uprightLift: 1.4,
  impactThreshold: 9,
} as const;

export const WHEEL_GROUP = (0x0004 << 16) | 0x0001;
export const PROP_GROUP = (0x0002 << 16) | 0xffff;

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
  readonly wheels: readonly WheelPose[];
}

export interface Car {
  readonly body: RAPIER.RigidBody;
  readonly vehicle: RAPIER.DynamicRayCastVehicleController;
  readonly state: CarState;
  readonly spawn: { readonly x: number; readonly y: number; readonly z: number; readonly yaw: number };
}

const WHEELS: readonly (readonly [number, number, boolean])[] = [
  [CAR.wheelX, CAR.wheelFrontZ, true],
  [-CAR.wheelX, CAR.wheelFrontZ, true],
  [CAR.wheelX, CAR.wheelRearZ, false],
  [-CAR.wheelX, CAR.wheelRearZ, false],
];

export const restHeight = (): number => -CAR.wheelY + CAR.suspensionRest + CAR.wheelRadius - 0.05;

export const yawQuaternion = (yaw: number): RAPIER.Rotation => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

export function createCar(world: RAPIER.World, x: number, z: number, yaw: number): Car {
  const y = restHeight() + 0.1;
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation(yawQuaternion(yaw))
      .setLinearDamping(CAR.linearDamping)
      .setAngularDamping(CAR.angularDamping)
      .setCanSleep(false)
      .setCcdEnabled(true),
  );
  const w = CAR.halfWidth * 2, h = CAR.halfHeight * 2, l = CAR.halfLength * 2;
  const inertia = { x: (CAR.mass / 12) * (h * h + l * l), y: (CAR.mass / 12) * (w * w + l * l), z: (CAR.mass / 12) * (w * w + h * h) };
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(CAR.halfWidth, CAR.halfHeight, CAR.halfLength)
      .setMassProperties(CAR.mass, { x: 0, y: CAR.centreOfMassY, z: 0 }, inertia, { x: 0, y: 0, z: 0, w: 1 })
      .setFriction(0.4)
      .setRestitution(0.1),
    body,
  );
  const vehicle = world.createVehicleController(body);
  vehicle.indexUpAxis = 1;
  vehicle.setIndexForwardAxis = 2;
  WHEELS.forEach(([wx, wz], i) => {
    vehicle.addWheel({ x: wx, y: CAR.wheelY, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, CAR.suspensionRest, CAR.wheelRadius);
    vehicle.setWheelSuspensionStiffness(i, CAR.stiffness);
    vehicle.setWheelSuspensionCompression(i, CAR.compression);
    vehicle.setWheelSuspensionRelaxation(i, CAR.relaxation);
    vehicle.setWheelMaxSuspensionTravel(i, CAR.suspensionTravel);
    vehicle.setWheelMaxSuspensionForce(i, CAR.maxSuspensionForce);
    vehicle.setWheelFrictionSlip(i, CAR.frictionSlip);
    vehicle.setWheelSideFrictionStiffness(i, CAR.sideStiffness);
  });
  const state: CarState = {
    x, y, z, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vz: 0,
    speed: 0, forwardSpeed: 0, steer: 0, upY: 1, grounded: 0, airborne: 0, upsideDown: 0, impact: 0,
    wheels: WHEELS.map(() => ({ steer: 0, spin: 0, suspension: CAR.suspensionRest, contact: false })),
  };
  return { body, vehicle, state, spawn: { x, y, z, yaw } };
}

function forwardOf(rotation: RAPIER.Rotation): { x: number; z: number } {
  const { x, y, z, w } = rotation;
  return { x: 2 * (x * z + w * y), z: 1 - 2 * (x * x + y * y) };
}

export function placeCar(car: Car, x: number, z: number, yaw: number): void {
  car.body.setTranslation({ x, y: restHeight() + 0.4, z }, true);
  car.body.setRotation(yawQuaternion(yaw), true);
  car.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  car.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  car.state.upsideDown = 0;
  car.state.airborne = 0;
}

export function rightCar(car: Car): void {
  const rotation = car.body.rotation();
  const forward = forwardOf(rotation);
  const position = car.body.translation();
  car.body.setTranslation({ x: position.x, y: position.y + CAR.uprightLift, z: position.z }, true);
  car.body.setRotation(yawQuaternion(Math.atan2(forward.x, forward.z)), true);
  car.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  car.state.upsideDown = 0;
}

export function driveCar(car: Car, input: CarInput, dt: number): void {
  const { body, vehicle, state } = car;
  const velocity = body.linvel();
  const rotation = body.rotation();
  const forward = forwardOf(rotation);
  const forwardSpeed = velocity.x * forward.x + velocity.z * forward.z;
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);

  const steerLimit = lerp(CAR.maxSteer, CAR.steerAtTopSpeed, smoothstep(0, CAR.topSpeed, Math.abs(forwardSpeed)));
  const wanted = clamp(input.steer, -1, 1) * steerLimit;
  const rate = Math.abs(wanted) < Math.abs(state.steer) ? CAR.steerReturnRate : CAR.steerRate;
  state.steer += clamp(wanted - state.steer, -rate * dt, rate * dt);

  let engine = 0;
  let brake = CAR.rollingBrake * (input.throttle === 0 && input.brake === 0 ? 1 : 0);
  if (input.throttle > 0) {
    if (forwardSpeed < -1) brake = CAR.brakeForce * input.throttle;
    else engine = CAR.engineForce * input.throttle * (1 - smoothstep(CAR.topSpeed * 0.85, CAR.topSpeed, forwardSpeed));
  }
  if (input.brake > 0) {
    if (forwardSpeed > 1) brake = CAR.brakeForce * input.brake;
    else engine = -CAR.reverseForce * input.brake * (1 - smoothstep(CAR.reverseTopSpeed * 0.8, CAR.reverseTopSpeed, -forwardSpeed));
  }

  for (let i = 0; i < WHEELS.length; i++) {
    const front = WHEELS[i]?.[2] ?? false;
    vehicle.setWheelSteering(i, front ? state.steer : 0);
    vehicle.setWheelEngineForce(i, engine / WHEELS.length * (front ? 0.8 : 1.2));
    const rearHandbrake = input.handbrake && !front;
    vehicle.setWheelBrake(i, rearHandbrake ? CAR.handbrakeForce : brake);
    vehicle.setWheelFrictionSlip(i, rearHandbrake ? CAR.handbrakeFrictionSlip : CAR.frictionSlip);
    vehicle.setWheelSideFrictionStiffness(i, rearHandbrake ? CAR.handbrakeSideStiffness : CAR.sideStiffness);
  }

  const grounded = state.grounded;
  body.setAngularDamping(grounded === 0 ? CAR.airAngularDamping : CAR.angularDamping);
  body.resetForces(true);
  if (grounded > 0) body.addForce({ x: 0, y: -CAR.downforcePerSpeedSq * speed * speed * (grounded / WHEELS.length), z: 0 }, true);
  vehicle.updateVehicle(dt, undefined, WHEEL_GROUP);
}

export function readCar(car: Car, dt: number): void {
  const { body, vehicle, state } = car;
  const position = body.translation();
  const rotation = body.rotation();
  const velocity = body.linvel();
  const forward = forwardOf(rotation);
  const previousSpeed = state.speed;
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
  state.upY = 1 - 2 * (rotation.x * rotation.x + rotation.z * rotation.z);
  state.impact = Math.max(0, (previousSpeed - state.speed) / dt - CAR.impactThreshold);
  let grounded = 0;
  state.wheels.forEach((wheel, i) => {
    wheel.steer = vehicle.wheelSteering(i) ?? 0;
    wheel.spin = vehicle.wheelRotation(i) ?? 0;
    wheel.suspension = vehicle.wheelSuspensionLength(i) ?? CAR.suspensionRest;
    wheel.contact = vehicle.wheelIsInContact(i);
    if (wheel.contact) grounded += 1;
  });
  state.grounded = grounded;
  state.airborne = grounded === 0 ? state.airborne + dt : 0;
  const stuck = state.upY < 0.35 && state.speed < CAR.uprightMaxSpeed;
  state.upsideDown = stuck ? state.upsideDown + dt : 0;
  if (state.upsideDown > CAR.uprightSeconds) rightCar(car);
}
