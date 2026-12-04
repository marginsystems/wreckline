import './styles/hud.css';
import { ARENA, createArena, disposeArena, initPhysics, startAreas, starterSpot, stepArena, type Arena, type CarHit } from '../sim/arena.ts';
import { createCrowd, stepCrowd, strikersOf, type PedestrianHit } from '../sim/pedestrians.ts';
import { applyPickup, createPickups, describePickup, grabbersOf, resetPickups, stepPickups, type PickupGrab } from '../sim/pickups.ts';
import { IDLE_INPUT, rightCar, type CarInput } from '../sim/car.ts';
import { ROSTER, RIVAL_KINDS } from '../sim/roster.ts';
import { createBrain, thinkRival } from '../sim/rivals.ts';
import { smoothstep } from '../sim/math.ts';
import { boomHit, carInBoom } from '../sim/camera-boom.ts';
import { hitStopFor } from '../sim/feel.ts';
import { Vector3 } from 'three';
import { addTime, awardDamage, awardPedestrian, awardWreck, createRound, judgeRound, multiplierFor, startCountdown, stepRound, type Award } from '../sim/round.ts';
import { createAudio } from './audio/audio.ts';
import { MIX, SMASH_SOUNDS, comboRate, impactVoice, landVoice, roundCues, smashVoice } from './audio/mix.ts';
import { buildTown, slabHeightAt } from '../sim/town.ts';
import { ChaseCamera, CHASE } from './camera/chase-camera.ts';
import { createHud } from './hud/hud.ts';
import { createControls } from './input.ts';
import { loadBest, saveBest } from './best-score.ts';
import { createStage } from './render/stage.ts';
import { clearFx, createFx, emitBump, emitDust, emitSmash, rearWheels, skidStrength, stepFx, trackSkids } from './effects/fx.ts';
import { createFxView } from './effects/fx-view.ts';
import { createFlaggerView } from './world/flagger-view.ts';
import { createFleetView } from './world/fleet-view.ts';
import { createPedestrianView } from './world/pedestrian-view.ts';
import { createPickupView, PICKUP_LOOK } from './world/pickup-view.ts';
import { createPropView } from './world/prop-view.ts';
import { createTownView } from './world/town-view.ts';

const LOOP = {
  maxFrameSeconds: 0.1,
} as const;

const PLAIN = { gain: 1, rate: 1 } as const;

const POPUP = {
  liftMetres: 1.2,
} as const;

const CLASH = {
  quietDamage: 4,
  loudDamage: 45,
  quietGain: 0.35,
  rateSpread: 0.1,
  shakePerDamage: 0.012,
} as const;

const BUMP = {
  quietSpeed: 4,
  loudSpeed: 20,
  quietGain: 0.3,
  loudGain: 0.8,
  rate: 1.25,
  shake: 0.12,
} as const;

const PICKUP_CUE = {
  gain: 0.7,
  rate: 1.2,
} as const;

const hexOf = (colour: number): string => `#${colour.toString(16).padStart(6, '0')}`;

type Popup = { readonly type: 'award'; readonly award: Award } | { readonly type: 'text'; readonly text: string; readonly colour: string };

const LINEUP = [ROSTER.brawler, ...RIVAL_KINDS.map((kind) => ROSTER[kind])];

const PROJECTED = new Vector3();

async function boot(): Promise<void> {
  const canvas = document.getElementById('game');
  const root = document.getElementById('hud');
  if (!(canvas instanceof HTMLCanvasElement) || !root) return;
  await initPhysics();

  const town = buildTown();
  let arena: Arena = createArena(town, LINEUP);
  let brains = arena.cars.map(() => createBrain());
  const stage = createStage(canvas);
  stage.scene.add(createTownView(town));
  const props = createPropView(arena.props);
  stage.scene.add(props.object);
  const fleet = createFleetView(LINEUP.map((spec) => ({ kind: spec.kind, paint: spec.paint, loadout: spec.loadout })));
  stage.scene.add(fleet.object);
  const crowd = createCrowd(town, Math.random, startAreas(town.spawn, LINEUP.length), town.spawn);
  const people = createPedestrianView(crowd, import('./world/crowd-bake.ts').then((bake) => bake.loadCrowdCast(document.baseURI)));
  stage.scene.add(people.object);
  const flagger = createFlaggerView();
  const starter = starterSpot(town.spawn);
  flagger.place(starter.x, starter.z, starter.yaw);
  stage.scene.add(flagger.object);
  const pickups = createPickups(town, Math.random, startAreas(town.spawn, LINEUP.length));
  const pickupView = createPickupView(pickups);
  stage.scene.add(pickupView.object);
  stage.hideFromInk(pickupView.unInked);
  const fx = createFx();
  const fxView = createFxView();
  stage.scene.add(fxView.object);
  stage.hideFromInk(fxView.unInked);
  const floorAt = (x: number, z: number): number => slabHeightAt(town, x, z);
  const chase = new ChaseCamera();
  const controls = createControls(window);
  const round = createRound();
  const audio = createAudio();
  let best = loadBest();
  let impactCooldown = 0;
  let hitStop = 0;

  function start(): void {
    audio.unlock();
    if (round.phase === 'countdown' || round.phase === 'running') return;
    audio.play('click', PLAIN, 'hud');
    if (round.phase === 'over') {
      disposeArena(arena);
      arena = createArena(town, LINEUP);
      brains = arena.cars.map(() => createBrain());
      props.bind(arena.props);
      resetPickups(pickups);
      clearFx(fx);
    }
    arena.cars.forEach((car, i) => fleet.setLoadout(i, car.racer.loadout));
    startCountdown(round);
    hud.hidePanels();
    chase.setMode('chase', arena.car.state);
    controls.lookPixels();
  }

  const hud = createHud(root, start);
  hud.setRacers(
    { name: 'You', car: ROSTER.brawler.label, paint: ROSTER.brawler.paint },
    LINEUP.slice(1).map((spec) => ({ name: spec.driver, car: spec.label, paint: spec.paint })),
  );
  const reading = (i: number): { health: number; maxHealth: number; wrecked: boolean } => {
    const car = arena.cars[i];
    return car ? { health: car.racer.health, maxHealth: car.spec.health, wrecked: car.racer.wrecked } : { health: 0, maxHealth: 1, wrecked: true };
  };
  hud.showStart();
  hud.setMuted(audio.muted);

  const popups: { popup: Popup; x: number; y: number; z: number }[] = [];

  function popupAt(popup: Popup, x: number, y: number, z: number): void {
    PROJECTED.set(x, y, z).project(stage.camera);
    if (!(Math.abs(PROJECTED.x) <= 1 && Math.abs(PROJECTED.y) <= 1 && Math.abs(PROJECTED.z) <= 1)) return;
    const nx = (PROJECTED.x + 1) / 2, ny = (1 - PROJECTED.y) / 2;
    if (popup.type === 'award') hud.popup(nx, ny, popup.award);
    else hud.popupText(nx, ny, popup.text, popup.colour);
  }

  function grant(award: Award | null, previousMultiplier: number, at: { x: number; y: number; z: number }): void {
    if (!award) return;
    hud.award(award);
    popups.push({ popup: { type: 'award', award }, x: at.x, y: at.y + POPUP.liftMetres, z: at.z });
    hitStop = Math.max(hitStop, hitStopFor(award.points));
    if (award.source.type === 'wreck') audio.play('bonus', PLAIN, 'hud');
    else if (award.multiplier > previousMultiplier) audio.play('combo', { gain: 1, rate: comboRate(award.multiplier) }, 'hud');
  }

  function clash(hit: CarHit): void {
    const loud = smoothstep(CLASH.quietDamage, CLASH.loudDamage, hit.damage);
    audio.play('smash-parked', { gain: CLASH.quietGain + (1 - CLASH.quietGain) * loud, rate: 1 + (Math.random() * 2 - 1) * CLASH.rateSpread }, 'effects');
    if (hit.attacker === 0 || hit.victim === 0) chase.shake(hit.damage * CLASH.shakePerDamage);
    if (hit.attacker !== 0 || hit.victim === 0) return;
    const victim = arena.cars[hit.victim];
    if (!victim) return;
    const name = victim.spec.driver;
    const before = multiplierFor(round.combo);
    grant(awardDamage(round, name, hit.damage), before, hit);
    if (hit.wrecked) grant(awardWreck(round, name), multiplierFor(round.combo), hit);
  }

  function bump(hit: PedestrianHit): void {
    const loud = smoothstep(BUMP.quietSpeed, BUMP.loudSpeed, hit.speed);
    emitBump(fx, hit, Math.random);
    if (hit.striker !== 0 || arena.car.racer.wrecked) return;
    audio.play('land', { gain: BUMP.quietGain + (BUMP.loudGain - BUMP.quietGain) * loud, rate: BUMP.rate }, 'effects');
    chase.shake(BUMP.shake * loud);
    const before = multiplierFor(round.combo);
    grant(awardPedestrian(round), before, hit);
  }

  function take(grab: PickupGrab): void {
    const car = arena.cars[grab.grabber];
    if (!car) return;
    const effect = applyPickup(car, grab.kind);
    if (effect.kind === 'weapon') fleet.setLoadout(grab.grabber, car.racer.loadout);
    if (grab.grabber !== 0) return;
    if (effect.kind === 'time') addTime(round, effect.seconds);
    const text = describePickup(effect);
    const colour = hexOf(PICKUP_LOOK.colours[grab.kind].main);
    hud.pickup(text, colour);
    popups.push({ popup: { type: 'text', text, colour }, x: grab.x, y: grab.y + POPUP.liftMetres, z: grab.z });
    audio.play('bonus', { gain: PICKUP_CUE.gain, rate: PICKUP_CUE.rate }, 'hud');
  }

  function finish(): void {
    const newBest = round.score > best;
    if (newBest) {
      best = round.score;
      saveBest(best);
    }
    hud.showResult({ score: round.score, best, newBest, outcome: round.outcome ?? 'time', wrecks: round.wrecks, pedestrians: round.pedestrians, damage: round.damageDealt, bestCombo: round.bestCombo });
    chase.setMode('orbit', arena.car.state);
  }

  let last = performance.now();
  let pending = 0;

  function frame(now: number): void {
    const dt = Math.min(LOOP.maxFrameSeconds, (now - last) / 1000);
    last = now;
    const paused = Math.min(hitStop, dt);
    hitStop -= paused;
    pending += dt - paused;
    const sampled = controls.read();
    if (controls.consume('Enter')) start();
    if (controls.consume('KeyR') && round.phase === 'running' && !arena.car.racer.wrecked) rightCar(arena.car);
    if (controls.consume('KeyM')) hud.setMuted(audio.toggleMute());
    while (pending >= ARENA.timestep && hitStop <= 0) {
      pending -= ARENA.timestep;
      const racing = round.phase === 'running';
      const input = racing ? sampled : IDLE_INPUT;
      const inputs: CarInput[] = arena.cars.map((_, i) => (i === 0 ? input : racing ? thinkRival(brains[i] ?? createBrain(), arena, i, ARENA.timestep, pickups) : IDLE_INPUT));
      const before = round.phase;
      const snapshot = { phase: round.phase, countdown: round.countdown, timeLeft: round.timeLeft };
      const speedBefore = arena.car.state.speed;
      const events = stepArena(arena, inputs);
      if (racing) for (const grab of stepPickups(pickups, grabbersOf(arena.cars), ARENA.timestep)) take(grab);
      stepRound(round, ARENA.timestep);
      for (const hit of events.carHits) clash(hit);
      for (const hit of stepCrowd(crowd, town, strikersOf(arena.cars), ARENA.timestep, Math.random)) bump(hit);
      judgeRound(round, { playerWrecked: arena.car.racer.wrecked, rivalsLeft: arena.cars.slice(1).filter((car) => !car.racer.wrecked).length });
      for (const cue of roundCues(snapshot, round)) audio.play(cue, PLAIN, 'hud');
      for (const kind of events.smashed) audio.play(SMASH_SOUNDS[kind], smashVoice(speedBefore, Math.random()), 'effects');
      for (const hit of events.hits) emitSmash(fx, hit.kind, hit, hit, Math.random);
      trackSkids(fx, rearWheels(arena.car.state, arena.car.spec.frame), skidStrength(arena.car.state, input), floorAt);
      stepFx(fx, ARENA.timestep, floorAt);
      const landing = landVoice(events.landedAir);
      if (landing) audio.play('land', landing, 'effects');
      impactCooldown = Math.max(0, impactCooldown - ARENA.timestep);
      const impact = events.smashed.length === 0 && impactCooldown === 0 ? impactVoice(arena.car.state.impact, Math.random()) : null;
      if (impact) {
        audio.play('impact-wall', impact, 'effects');
        impactCooldown = MIX.impactCooldown;
      }
      if (arena.car.state.impact > 0) chase.shake(arena.car.state.impact * CHASE.shakePerImpact);
      if (before === 'running' && round.phase === 'over') finish();
    }
    props.update();
    audio.drive(arena.car.state, round.phase === 'running' ? sampled : IDLE_INPUT);
    fleet.update(arena.cars.map((car) => car.state));
    arena.cars.forEach((car, i) => fleet.setCondition(i, car.racer.health / car.spec.health, car.racer.wrecked));
    people.update(crowd, dt);
    pickupView.update(pickups, dt);
    for (const puff of people.puffs()) emitDust(fx, puff, Math.random);
    flagger.update(round.phase, round.countdown, round.elapsed, dt);
    fxView.update(fx, stage.camera);
    chase.turn(controls.lookPixels());
    chase.update(stage.camera, arena.car.state, dt, (from, to) => boomHit(arena, from, to, CHASE.blockerMass), (from, to) => carInBoom(arena, from, to));
    stage.camera.updateMatrixWorld();
    for (const popup of popups.splice(0)) popupAt(popup.popup, popup.x, popup.y, popup.z);
    stage.follow(arena.car.state.x, arena.car.state.z);
    stage.render();
    hud.update(round, arena.car.state, reading(0), arena.cars.slice(1).map((_, i) => reading(i + 1)), dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (import.meta.env.DEV) Object.assign(window, { wreckline: { round, stage, audio, fx, crowd, pickups, get arena() { return arena; } } });
}

void boot();
