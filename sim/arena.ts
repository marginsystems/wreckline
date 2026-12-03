import RAPIER from '@dimforge/rapier3d-compat';
import { createCar, driveCar, IDLE_INPUT, placeCar, readCar, PROP_GROUP, yawQuaternion, type Car, type CarInput } from './car.ts';
import { attackShare, damageOf, DAMAGE, zoneOf, type Zone } from './damage.ts';
import { PROPS, type PropKind } from './props.ts';
import { ROSTER, type CarSpec } from './roster.ts';
import { TOWN, type Ramp, type Rect, type Spawn, type Town } from './town.ts';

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
  gridColumnOffset: 3.2,
  gridRowGap: 7.5,
  gridMargin: 4,
  starterAhead: 5,
  starterSide: 5.8,
  starterClear: 2.5,
} as const;

export interface PropBody {
  readonly kind: PropKind;
  readonly body: RAPIER.RigidBody;
  smashed: boolean;
}

export interface Arena {
  readonly world: RAPIER.World;
  readonly car: Car;
  readonly cars: readonly Car[];
  readonly props: readonly PropBody[];
  readonly town: Town;
  readonly cooldowns: Map<number, number>;
}

export interface SmashHit {
  readonly kind: PropKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vz: number;
}

export interface CarHit {
  readonly attacker: number;
  readonly victim: number;
  readonly damage: number;
  readonly zone: Zone;
  readonly wrecked: boolean;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface StepEvents {
  readonly smashed: PropKind[];
  readonly hits: SmashHit[];
  readonly carHits: CarHit[];
  landedAir: number;
}

export interface GridSlot {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export function gridSlots(spawn: Spawn, count: number): GridSlot[] {
  const fx = Math.sin(spawn.yaw), fz = Math.cos(spawn.yaw);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / 2);
    const alone = i === count - 1 && i % 2 === 0;
    const side = alone ? 0 : i % 2 === 0 ? 1 : -1;
    return { x: spawn.x + fz * side * ARENA.gridColumnOffset - fx * row * ARENA.gridRowGap, z: spawn.z - fx * side * ARENA.gridColumnOffset - fz * row * ARENA.gridRowGap, yaw: spawn.yaw };
  });
}

export function gridArea(spawn: Spawn, count: number): Rect {
  const slots = gridSlots(spawn, count);
  const xs = slots.map((slot) => slot.x), zs = slots.map((slot) => slot.z);
  const x0 = Math.min(...xs) - ARENA.gridMargin, x1 = Math.max(...xs) + ARENA.gridMargin;
  const z0 = Math.min(...zs) - ARENA.gridMargin, z1 = Math.max(...zs) + ARENA.gridMargin;
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
}

export function starterSpot(spawn: Spawn): GridSlot {
  const fx = Math.sin(spawn.yaw), fz = Math.cos(spawn.yaw);
  return { x: spawn.x + fx * ARENA.starterAhead + fz * ARENA.starterSide, z: spawn.z + fz * ARENA.starterAhead - fx * ARENA.starterSide, yaw: spawn.yaw + Math.PI };
}

export function startAreas(spawn: Spawn, count: number): Rect[] {
  const starter = starterSpot(spawn);
  const side = ARENA.starterClear * 2;
  return [gridArea(spawn, count), { x: starter.x, z: starter.z, w: side, d: side }];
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

export function createArena(town: Town, lineup: readonly CarSpec[] = [ROSTER.brawler]): Arena {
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
  const slots = gridSlots(town.spawn, lineup.length);
  const cars = lineup.map((spec, i) => {
    const slot = slots[i] ?? town.spawn;
    return createCar(world, slot.x, slot.z, slot.yaw, spec);
  });
  const car = cars[0] ?? createCar(world, town.spawn.x, town.spawn.z, town.spawn.yaw);
  return { world, car, cars: cars.length > 0 ? cars : [car], props, town, cooldowns: new Map() };
}

function knocked(prop: PropBody): boolean {
  const velocity = prop.body.linvel();
  const spin = prop.body.angvel();
  const rotation = prop.body.rotation();
  const upY = 1 - 2 * (rotation.x * rotation.x + rotation.z * rotation.z);
  return Math.hypot(velocity.x, velocity.z) > PROPS[prop.kind].knockSpeed || Math.hypot(spin.x, spin.y, spin.z) > ARENA.smashedSpin || upY < ARENA.smashedTilt;
}

function nearestCar(arena: Arena, x: number, z: number): Car {
  let best = arena.car, bestGap = Infinity;
  for (const car of arena.cars) {
    const gap = Math.hypot(car.state.x - x, car.state.z - z);
    if (gap < bestGap) {
      best = car;
      bestGap = gap;
    }
  }
  return best;
}

interface Contact {
  impulse: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  nx: number;
  nz: number;
  wx: number;
  wy: number;
  wz: number;
  points: number;
}

function touch(arena: Arena, a: Car, b: Car): Contact | null {
  const contact: Contact = { impulse: 0, ax: 0, az: 0, bx: 0, bz: 0, nx: 0, nz: 0, wx: 0, wy: 0, wz: 0, points: 0 };
  arena.world.contactPair(a.collider, b.collider, (manifold, flipped) => {
    const normal = manifold.normal();
    const sign = flipped ? -1 : 1;
    contact.nx += normal.x * sign;
    contact.nz += normal.z * sign;
    for (let i = 0; i < manifold.numContacts(); i++) {
      const impulse = manifold.contactImpulse(i);
      const onA = flipped ? manifold.localContactPoint2(i) : manifold.localContactPoint1(i);
      const onB = flipped ? manifold.localContactPoint1(i) : manifold.localContactPoint2(i);
      if (!onA || !onB) continue;
      contact.impulse += impulse;
      contact.ax += onA.x;
      contact.az += onA.z;
      contact.bx += onB.x;
      contact.bz += onB.z;
      contact.points += 1;
    }
    for (let i = 0; i < manifold.numSolverContacts(); i++) {
      const point = manifold.solverContactPoint(i);
      if (!point) continue;
      contact.wx = point.x;
      contact.wy = point.y;
      contact.wz = point.z;
    }
  });
  if (contact.points === 0 || contact.impulse <= 0) return null;
  const n = Math.hypot(contact.nx, contact.nz) || 1;
  return { ...contact, ax: contact.ax / contact.points, az: contact.az / contact.points, bx: contact.bx / contact.points, bz: contact.bz / contact.points, nx: contact.nx / n, nz: contact.nz / n };
}

function wound(arena: Arena, attackerIndex: number, victimIndex: number, contact: Contact, approach: readonly [number, number], flipped: boolean, hits: CarHit[]): void {
  const attacker = arena.cars[attackerIndex];
  const victim = arena.cars[victimIndex];
  if (!attacker || !victim || victim.racer.wrecked) return;
  const zone = zoneOf(attacker.spec.frame, flipped ? contact.bx : contact.ax, flipped ? contact.bz : contact.az);
  const damage = damageOf({
    speedChange: contact.impulse / victim.spec.mass,
    attackerLoadout: attacker.racer.loadout,
    attackerZone: zone,
    share: attackShare(approach[0], approach[1]),
    victimArmour: victim.racer.armour,
  });
  if (damage <= 0) return;
  const applied = Math.min(damage, victim.racer.health);
  victim.racer.health -= applied;
  const wrecked = victim.racer.health === 0;
  if (wrecked) victim.racer.wrecked = true;
  hits.push({ attacker: attackerIndex, victim: victimIndex, damage: applied, zone, wrecked, x: contact.wx, y: contact.wy, z: contact.wz });
}

function collideCars(arena: Arena, before: readonly { vx: number; vz: number }[], hits: CarHit[]): void {
  const count = arena.cars.length;
  for (const [key, left] of arena.cooldowns) {
    if (left - ARENA.timestep <= 0) arena.cooldowns.delete(key);
    else arena.cooldowns.set(key, left - ARENA.timestep);
  }
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      const key = i * count + j;
      if (arena.cooldowns.has(key)) continue;
      const a = arena.cars[i], b = arena.cars[j];
      if (!a || !b) continue;
      const contact = touch(arena, a, b);
      if (!contact) continue;
      const va = before[i] ?? { vx: 0, vz: 0 }, vb = before[j] ?? { vx: 0, vz: 0 };
      const approachA = va.vx * contact.nx + va.vz * contact.nz;
      const approachB = -(vb.vx * contact.nx + vb.vz * contact.nz);
      const count0 = hits.length;
      wound(arena, i, j, contact, [approachA, approachB], false, hits);
      wound(arena, j, i, contact, [approachB, approachA], true, hits);
      if (hits.length > count0) arena.cooldowns.set(key, DAMAGE.pairCooldown);
    }
  }
}

export function stepArena(arena: Arena, inputs: CarInput | readonly CarInput[]): StepEvents {
  const events: StepEvents = { smashed: [], hits: [], carHits: [], landedAir: 0 };
  const airBefore = arena.car.state.airborne;
  const list: readonly CarInput[] = Array.isArray(inputs) ? inputs : [inputs];
  const before = arena.cars.map((car) => ({ vx: car.state.vx, vz: car.state.vz }));
  arena.cars.forEach((car, i) => driveCar(car, car.racer.wrecked ? IDLE_INPUT : (list[i] ?? IDLE_INPUT), ARENA.timestep));
  arena.world.step();
  for (const car of arena.cars) readCar(car, ARENA.timestep);
  if (airBefore > 0 && arena.car.state.airborne === 0) events.landedAir = airBefore;
  collideCars(arena, before, events.carHits);
  for (const prop of arena.props) {
    if (prop.smashed || prop.body.isSleeping()) continue;
    if (knocked(prop)) {
      prop.smashed = true;
      events.smashed.push(prop.kind);
      const at = prop.body.translation();
      const by = nearestCar(arena, at.x, at.z);
      events.hits.push({ kind: prop.kind, x: at.x, y: at.y, z: at.z, vx: by.state.vx, vz: by.state.vz });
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
