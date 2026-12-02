import RAPIER from '@dimforge/rapier3d-compat';
import { createCar, driveCar, placeCar, readCar, PROP_GROUP, yawQuaternion, type Car, type CarInput } from './car.ts';
import { PROPS, type PropKind } from './props.ts';
import { TOWN, type Ramp, type Town } from './town.ts';

export const ARENA = {
  timestep: 1 / 60,
  gravity: -18,
  groundHalf: 400,
  groundFriction: 1,
  propFriction: 0.7,
  propRestitution: 0.15,
  smashedTilt: 0.82,
  smashedSpin: 2.5,
  settleSteps: 45,
  slabDepth: 1,
} as const;

export interface PropBody {
  readonly kind: PropKind;
  readonly body: RAPIER.RigidBody;
  smashed: boolean;
}

export interface Arena {
  readonly world: RAPIER.World;
  readonly car: Car;
  readonly props: readonly PropBody[];
  readonly town: Town;
}

export interface SmashHit {
  readonly kind: PropKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface StepEvents {
  readonly smashed: PropKind[];
  readonly hits: SmashHit[];
  landedAir: number;
}

let ready: Promise<void> | null = null;

export function initPhysics(): Promise<void> {
  ready ??= RAPIER.init();
  return ready;
}

function fixed(world: RAPIER.World, desc: RAPIER.ColliderDesc, x: number, y: number, z: number, yaw = 0): void {
  world.createCollider(desc.setTranslation(x, y, z).setRotation(yawQuaternion(yaw)).setFriction(ARENA.groundFriction));
}

export function rampPoints(ramp: Ramp): Float32Array {
  const l = ramp.length / 2, w = ramp.width / 2, h = ramp.height;
  return new Float32Array([-w, 0, -l, w, 0, -l, -w, 0, l, w, 0, l, -w, h, l, w, h, l]);
}

function propDesc(kind: PropKind): RAPIER.ColliderDesc {
  const shape = PROPS[kind].shape;
  const desc = shape.type === 'box' ? RAPIER.ColliderDesc.cuboid(shape.halfX, shape.halfY, shape.halfZ) : RAPIER.ColliderDesc.cylinder(shape.halfY, shape.radius);
  return desc.setMass(PROPS[kind].mass).setFriction(ARENA.propFriction).setRestitution(ARENA.propRestitution).setCollisionGroups(PROP_GROUP);
}

export function createArena(town: Town): Arena {
  const world = new RAPIER.World({ x: 0, y: ARENA.gravity, z: 0 });
  world.timestep = ARENA.timestep;
  fixed(world, RAPIER.ColliderDesc.cuboid(ARENA.groundHalf, 1, ARENA.groundHalf), 0, -1, 0);
  const slabHalf = (TOWN.curb + ARENA.slabDepth) / 2;
  for (const slab of town.slabs) fixed(world, RAPIER.ColliderDesc.cuboid(slab.w / 2, slabHalf, slab.d / 2), slab.x, TOWN.curb - slabHalf, slab.z);
  for (const building of town.buildings) fixed(world, RAPIER.ColliderDesc.cuboid(building.w / 2, building.h / 2, building.d / 2), building.x, building.h / 2, building.z);
  for (const wall of town.walls) fixed(world, RAPIER.ColliderDesc.cuboid(wall.w / 2, wall.h / 2, wall.d / 2), wall.x, wall.h / 2, wall.z);
  for (const pillar of town.pillars) fixed(world, RAPIER.ColliderDesc.cylinder(pillar.height / 2, pillar.radius), pillar.x, pillar.height / 2, pillar.z);
  for (const ramp of town.ramps) {
    const hull = RAPIER.ColliderDesc.convexHull(rampPoints(ramp));
    if (hull) fixed(world, hull, ramp.x, 0, ramp.z, ramp.yaw);
  }
  const props = town.props.map((placement): PropBody => {
    const spec = PROPS[placement.kind];
    const ground = town.slabs.some((slab) => Math.abs(placement.x - slab.x) <= slab.w / 2 && Math.abs(placement.z - slab.z) <= slab.d / 2) ? TOWN.curb : 0;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(placement.x, ground + spec.shape.halfY + 0.005, placement.z)
        .setRotation(yawQuaternion(placement.yaw))
        .setCanSleep(true)
        .setSleeping(true),
    );
    world.createCollider(propDesc(placement.kind), body);
    return { kind: placement.kind, body, smashed: false };
  });
  for (let i = 0; i < ARENA.settleSteps; i++) world.step();
  const car = createCar(world, town.spawn.x, town.spawn.z, town.spawn.yaw);
  return { world, car, props, town };
}

function knocked(prop: PropBody): boolean {
  const velocity = prop.body.linvel();
  const spin = prop.body.angvel();
  const rotation = prop.body.rotation();
  const upY = 1 - 2 * (rotation.x * rotation.x + rotation.z * rotation.z);
  return Math.hypot(velocity.x, velocity.z) > PROPS[prop.kind].knockSpeed || Math.hypot(spin.x, spin.y, spin.z) > ARENA.smashedSpin || upY < ARENA.smashedTilt;
}

export function stepArena(arena: Arena, input: CarInput): StepEvents {
  const events: StepEvents = { smashed: [], hits: [], landedAir: 0 };
  const airBefore = arena.car.state.airborne;
  driveCar(arena.car, input, ARENA.timestep);
  arena.world.step();
  readCar(arena.car, ARENA.timestep);
  if (airBefore > 0 && arena.car.state.airborne === 0) events.landedAir = airBefore;
  for (const prop of arena.props) {
    if (prop.smashed || prop.body.isSleeping()) continue;
    if (knocked(prop)) {
      prop.smashed = true;
      events.smashed.push(prop.kind);
      const at = prop.body.translation();
      events.hits.push({ kind: prop.kind, x: at.x, y: at.y, z: at.z });
    }
  }
  return events;
}

export function respawnCar(arena: Arena): void {
  const { x, z, yaw } = arena.car.spawn;
  placeCar(arena.car, x, z, yaw);
}

export function disposeArena(arena: Arena): void {
  arena.world.free();
}
