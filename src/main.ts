import './styles/hud.css';
import { ARENA, createArena, disposeArena, initPhysics, stepArena, type Arena } from '../sim/arena.ts';
import { IDLE_INPUT, rightCar } from '../sim/car.ts';
import { awardAir, awardSmash, createRound, startCountdown, stepRound, type Award } from '../sim/round.ts';
import { buildTown } from '../sim/town.ts';
import { ChaseCamera, CHASE } from './camera/chase-camera.ts';
import { createHud } from './hud/hud.ts';
import { createControls } from './input.ts';
import { loadBest, saveBest } from './best-score.ts';
import { createStage } from './render/stage.ts';
import { createCarView } from './world/car-view.ts';
import { createPropView } from './world/prop-view.ts';
import { createTownView } from './world/town-view.ts';

const LOOP = {
  maxFrameSeconds: 0.1,
} as const;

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
  const chase = new ChaseCamera();
  const controls = createControls(window);
  const round = createRound();
  let best = loadBest();

  function start(): void {
    if (round.phase === 'countdown' || round.phase === 'running') return;
    if (round.phase === 'over') {
      disposeArena(arena);
      arena = createArena(town);
      props.bind(arena.props);
    }
    startCountdown(round);
    hud.hidePanels();
    chase.setMode('chase', arena.car.state);
  }

  const hud = createHud(root, start);
  hud.showStart();

  function grant(award: Award | null): void {
    if (award) hud.award(award);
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
    pending += dt;
    const sampled = controls.read();
    if (controls.consume('Enter')) start();
    if (controls.consume('KeyR') && round.phase === 'running') rightCar(arena.car);
    while (pending >= ARENA.timestep) {
      pending -= ARENA.timestep;
      const input = round.phase === 'running' ? sampled : IDLE_INPUT;
      const before = round.phase;
      const events = stepArena(arena, input);
      stepRound(round, ARENA.timestep);
      for (const kind of events.smashed) grant(awardSmash(round, kind));
      if (events.landedAir > 0) grant(awardAir(round, events.landedAir));
      if (arena.car.state.impact > 0) chase.shake(arena.car.state.impact * CHASE.shakePerImpact);
      if (before === 'running' && round.phase === 'over') finish();
    }
    props.update();
    carView.update(arena.car.state);
    chase.update(stage.camera, arena.car.state, dt);
    stage.follow(arena.car.state.x, arena.car.state.z);
    stage.render();
    hud.update(round, arena.car.state, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (import.meta.env.DEV) Object.assign(window, { wreckline: { round, stage, get arena() { return arena; } } });
}

void boot();
