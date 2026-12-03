import './styles/hud.css';
import { ARENA, createArena, disposeArena, initPhysics, stepArena, type Arena } from '../sim/arena.ts';
import { IDLE_INPUT, rightCar } from '../sim/car.ts';
import { boomHit } from '../sim/camera-boom.ts';
import { hitStopFor } from '../sim/feel.ts';
import { Vector3 } from 'three';
import { awardAir, awardSmash, createRound, multiplierFor, startCountdown, stepRound, type Award } from '../sim/round.ts';
import { createAudio } from './audio/audio.ts';
import { MIX, SMASH_SOUNDS, comboRate, impactVoice, landVoice, roundCues, smashVoice } from './audio/mix.ts';
import { buildTown, slabHeightAt } from '../sim/town.ts';
import { ChaseCamera, CHASE } from './camera/chase-camera.ts';
import { createHud } from './hud/hud.ts';
import { createControls } from './input.ts';
import { loadBest, saveBest } from './best-score.ts';
import { createStage } from './render/stage.ts';
import { clearFx, createFx, emitSmash, rearWheels, skidStrength, stepFx, trackSkids } from './effects/fx.ts';
import { createFxView } from './effects/fx-view.ts';
import { createCarView } from './world/car-view.ts';
import { createPropView } from './world/prop-view.ts';
import { createTownView } from './world/town-view.ts';

const LOOP = {
  maxFrameSeconds: 0.1,
} as const;

const PLAIN = { gain: 1, rate: 1 } as const;

const POPUP = {
  liftMetres: 1.2,
} as const;

const PROJECTED = new Vector3();

async function boot(): Promise<void> {
  const canvas = document.getElementById('game');
  const root = document.getElementById('hud');
  if (!(canvas instanceof HTMLCanvasElement) || !root) return;
  await initPhysics();

  const town = buildTown();
  let arena: Arena = createArena(town);
  const stage = createStage(canvas);
  stage.scene.add(createTownView(town));
  const props = createPropView(arena.props);
  stage.scene.add(props.object);
  const carView = createCarView();
  stage.scene.add(carView.object);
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
      arena = createArena(town);
      props.bind(arena.props);
      clearFx(fx);
    }
    startCountdown(round);
    hud.hidePanels();
    chase.setMode('chase', arena.car.state);
  }

  const hud = createHud(root, start);
  hud.showStart();
  hud.setMuted(audio.muted);

  const popups: { award: Award; x: number; y: number; z: number }[] = [];

  function popupAt(award: Award, x: number, y: number, z: number): void {
    PROJECTED.set(x, y, z).project(stage.camera);
    if (!(Math.abs(PROJECTED.x) <= 1 && Math.abs(PROJECTED.y) <= 1 && Math.abs(PROJECTED.z) <= 1)) return;
    hud.popup((PROJECTED.x + 1) / 2, (1 - PROJECTED.y) / 2, award);
  }

  function grant(award: Award | null, previousMultiplier: number, at: { x: number; y: number; z: number }): void {
    if (!award) return;
    hud.award(award);
    popups.push({ award, x: at.x, y: at.y + POPUP.liftMetres, z: at.z });
    if (award.source.type === 'smash') hitStop = Math.max(hitStop, hitStopFor(award.points));
    if (award.source.type === 'air') audio.play('bonus', PLAIN, 'hud');
    else if (award.multiplier > previousMultiplier) audio.play('combo', { gain: 1, rate: comboRate(award.multiplier) }, 'hud');
  }

  function finish(): void {
    const newBest = round.score > best;
    if (newBest) {
      best = round.score;
      saveBest(best);
    }
    hud.showResult({ score: round.score, best, newBest, smashed: round.smashed, bestCombo: round.bestCombo });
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
    if (controls.consume('KeyR') && round.phase === 'running') rightCar(arena.car);
    if (controls.consume('KeyM')) hud.setMuted(audio.toggleMute());
    while (pending >= ARENA.timestep && hitStop <= 0) {
      pending -= ARENA.timestep;
      const input = round.phase === 'running' ? sampled : IDLE_INPUT;
      const before = round.phase;
      const snapshot = { phase: round.phase, countdown: round.countdown, timeLeft: round.timeLeft };
      const speedBefore = arena.car.state.speed;
      const events = stepArena(arena, input);
      stepRound(round, ARENA.timestep);
      for (const cue of roundCues(snapshot, round)) audio.play(cue, PLAIN, 'hud');
      const carAt = { x: arena.car.state.x, y: arena.car.state.y, z: arena.car.state.z };
      for (const [index, kind] of events.smashed.entries()) {
        audio.play(SMASH_SOUNDS[kind], smashVoice(speedBefore, Math.random()), 'effects');
        const previous = multiplierFor(round.combo);
        grant(awardSmash(round, kind), previous, events.hits[index] ?? carAt);
      }
      for (const hit of events.hits) emitSmash(fx, hit.kind, hit, arena.car.state, Math.random);
      trackSkids(fx, rearWheels(arena.car.state), skidStrength(arena.car.state, input), floorAt);
      stepFx(fx, ARENA.timestep, floorAt);
      const landing = landVoice(events.landedAir);
      if (landing) audio.play('land', landing, 'effects');
      if (events.landedAir > 0) {
        const previous = multiplierFor(round.combo);
        grant(awardAir(round, events.landedAir), previous, carAt);
      }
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
    carView.update(arena.car.state);
    fxView.update(fx, stage.camera);
    chase.update(stage.camera, arena.car.state, dt, (from, to) => boomHit(arena, from, to, CHASE.blockerMass));
    stage.camera.updateMatrixWorld();
    for (const popup of popups.splice(0)) popupAt(popup.award, popup.x, popup.y, popup.z);
    stage.follow(arena.car.state.x, arena.car.state.z);
    stage.render();
    hud.update(round, arena.car.state, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (import.meta.env.DEV) Object.assign(window, { wreckline: { round, stage, audio, fx, get arena() { return arena; } } });
}

void boot();
