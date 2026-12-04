import type { CarState } from '../../sim/car.ts';
import { ROUND, isLowTime, type Award, type Outcome, type RoundPhase, type RoundState } from '../../sim/round.ts';
import { damp } from '../../sim/math.ts';
import { installSpringVariables, springSeconds, stepSpring, UI_SPRINGS, type SpringState } from '../ui-spring.ts';
import { comboMeter } from '../../sim/feel.ts';
import { createPopups } from './popups.ts';
import { createRacerBoard, type RacerEntry, type RacerReading } from './racers.ts';
import { createSwapText } from './swap-text.ts';

export const HUD = {
  textHz: 30,
  feedSeconds: 1.9,
  feedMax: 6,
  flyoutSeconds: 0.9,
  bumpPerSecond: 0.06,
  bumpMax: 0.9,
  scoreBump: 0.5,
  heartbeat: 0.55,
  countdownLingerSeconds: 0.8,
  kmhPerMetre: 3.6,
  rollRate: 9,
  resultRollRate: 3.2,
  comboBump: 5,
  bestBump: 8,
  comboBumpCap: 4,
  comboBumpShare: 0.25,
  resultSettlePoints: 0.5,
  nitroLowShare: 0.15,
} as const;

export interface HudResult {
  readonly score: number;
  readonly best: number;
  readonly newBest: boolean;
  readonly outcome: Outcome;
  readonly wrecks: number;
  readonly pedestrians: number;
  readonly damage: number;
  readonly bestCombo: number;
}

export const OUTCOME_TITLES: Readonly<Record<Outcome, string>> = {
  won: 'Last car running',
  wrecked: 'Wrecked',
  time: "Time's up",
};

export interface Hud {
  update(round: RoundState, car: CarState, player: RacerReading, rivals: readonly RacerReading[], dt: number): void;
  setRacers(player: RacerEntry, rivals: readonly RacerEntry[]): void;
  award(award: Award): void;
  popup(nx: number, ny: number, award: Award): void;
  pickup(text: string, colour: string): void;
  popupText(nx: number, ny: number, text: string, colour: string): void;
  showStart(): void;
  showResult(result: HudResult): void;
  hidePanels(): void;
  setMuted(muted: boolean): void;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

function enter(node: HTMLElement): void {
  node.classList.add('before');
  void node.offsetWidth;
  node.classList.remove('before');
}

function leave(node: HTMLElement): void {
  node.classList.add('after');
  window.setTimeout(() => node.remove(), springSeconds(UI_SPRINGS.smooth) * 1000);
}

const formatTime = (seconds: number): string => seconds.toFixed(1);

const formatScore = (score: number): string => score.toLocaleString('en-US');

const CONTROLS: readonly (readonly [string, string])[] = [
  ['W / ↑', 'Drive'],
  ['S / ↓', 'Brake, reverse'],
  ['A D / ← →', 'Steer'],
  ['Space', 'Handbrake, drift'],
  ['Shift', 'Nitro'],
  ['Mouse', 'Look around'],
  ['R', 'Flip back over'],
  ['M', 'Sound on, off'],
  ['Enter', 'Start'],
];

export function createHud(root: HTMLElement, onStart: () => void): Hud {
  installSpringVariables(document.documentElement.style);

  const timeBox = element('div', 'time-box');
  const timeValue = element('div', 'time', formatTime(ROUND.startSeconds));
  const flyouts = element('div', 'flyouts');
  timeBox.append(element('div', 'label', 'Time'), timeValue, flyouts);

  const scoreBox = element('div', 'score-box');
  const score = element('div', 'score-value', '0');
  const combo = element('div', 'combo');
  const comboText = createSwapText('combo-value', '×2');
  const comboBar = element('div', 'combo-bar');
  const comboFill = element('div', 'combo-fill');
  comboBar.append(comboFill);
  combo.append(comboText.element, comboBar);
  scoreBox.append(element('div', 'label', 'Score'), score, combo);

  const feed = element('div', 'feed');
  const speed = element('div', 'speed');
  const speedValue = element('span', 'speed-value', '0');
  const speedLine = element('div', 'speed-line');
  speedLine.append(speedValue, element('span', 'speed-unit', 'km/h'));
  const nitro = element('div', 'nitro');
  const nitroFill = element('div', 'nitro-fill');
  nitro.append(nitroFill);
  speed.append(speedLine, element('div', 'nitro-label', 'Nitro · Shift'), nitro);

  const countdown = element('div', 'countdown');
  const countdownText = createSwapText('countdown-value', '');
  countdown.append(countdownText.element);

  const start = element('div', 'panel start');
  const keys = element('ul', 'keys');
  for (const [key, action] of CONTROLS) {
    const row = element('li', '');
    row.append(element('kbd', '', key), element('span', '', action));
    keys.append(row);
  }
  const startButton = element('button', 'go', 'Start');
  startButton.addEventListener('click', onStart);
  start.append(element('h1', 'title', 'Wreckline'), element('p', 'tagline', 'Five rivals, one town. Ram them, wreck them, be the last car running. Damage buys back time.'), keys, startButton);

  const over = element('div', 'panel over');
  const overScore = element('div', 'over-score');
  const overNote = createSwapText('over-note', '');
  const overStats = element('div', 'over-stats');
  const againButton = element('button', 'go', 'Again');
  againButton.addEventListener('click', onStart);
  const overTitle = createSwapText('over-title', OUTCOME_TITLES.time);
  over.append(overTitle.element, overScore, overNote.element, overStats, againButton);
  const board = createRacerBoard();

  const mute = element('div', 'mute', 'Sound off');
  const popups = createPopups();

  root.append(timeBox, scoreBox, board.element, board.playerElement, feed, popups.element, speed, countdown, start, over, mute);

  const timeSpring: SpringState = { x: 0, v: 0 };
  const scoreSpring: SpringState = { x: 0, v: 0 };
  const comboSpring: SpringState = { x: 0, v: 0 };
  const overSpring: SpringState = { x: 0, v: 0 };
  const nitroSpring: SpringState = { x: 0, v: 0 };
  let textClock = 0;
  let lastPhase: RoundPhase = 'ready';
  let lastSecond = -1;
  let countdownLinger = 0;
  let shownTime: number = ROUND.startSeconds;
  let shownScore = 0;
  let overTarget = 0;
  let overShown = 0;
  let overRolling = false;
  let overBest = false;

  function setShown(node: HTMLElement, shown: boolean): void {
    node.classList.toggle('shown', shown);
  }

  return {
    setRacers(player, rivals) {
      board.setup(player, rivals);
    },
    update(round, car, player, rivals, dt) {
      board.update(player, rivals, dt);
      stepSpring(timeSpring, 0, UI_SPRINGS.bouncy, dt);
      stepSpring(scoreSpring, 0, UI_SPRINGS.bouncy, dt);
      timeValue.style.transform = `scale(${1 + timeSpring.x})`;
      stepSpring(comboSpring, 0, UI_SPRINGS.bouncy, dt);
      stepSpring(overSpring, 0, UI_SPRINGS.bouncy, dt);
      score.style.transform = `scale(${1 + scoreSpring.x})`;
      comboText.element.style.transform = `scale(${1 + comboSpring.x})`;
      overScore.style.transform = `scale(${1 + overSpring.x})`;
      stepSpring(nitroSpring, car.boost, UI_SPRINGS.snappy, dt);
      nitroFill.style.transform = `scaleX(${Math.max(0, Math.min(1, nitroSpring.x))})`;
      nitro.classList.toggle('firing', car.boosting);
      nitro.classList.toggle('low', car.boost < HUD.nitroLowShare && !car.boosting);
      const meter = comboMeter(round);
      comboFill.style.transform = `scaleX(${meter.fraction})`;
      comboBar.classList.toggle('urgent', meter.urgent);

      const low = isLowTime(round);
      timeValue.classList.toggle('low', low);
      const second = Math.ceil(round.timeLeft);
      if (low && second !== lastSecond) timeSpring.v += HUD.heartbeat * 6;
      lastSecond = second;

      setShown(combo, round.combo >= 2);
      if (round.combo >= 2) comboText.set(`×${Math.min(round.combo, ROUND.maxMultiplier)}`);

      if (round.phase !== lastPhase) {
        if (round.phase === 'running') countdownLinger = HUD.countdownLingerSeconds;
        setShown(timeBox, round.phase !== 'ready');
        setShown(scoreBox, round.phase !== 'ready');
        setShown(speed, round.phase === 'running' || round.phase === 'countdown');
        setShown(board.element, round.phase !== 'ready');
        setShown(board.playerElement, round.phase !== 'ready');
        lastPhase = round.phase;
      }
      if (round.phase === 'countdown') {
        setShown(countdown, true);
        countdownText.set(String(Math.ceil(round.countdown)));
      } else if (countdownLinger > 0) {
        countdownText.set('Go');
        countdownLinger -= dt;
        if (countdownLinger <= 0) setShown(countdown, false);
      }

      if (overRolling) {
        overShown = damp(overShown, overTarget, HUD.resultRollRate, dt);
        const settled = overTarget - overShown < HUD.resultSettlePoints;
        overScore.textContent = formatScore(settled ? overTarget : Math.round(overShown));
        if (settled) {
          overRolling = false;
          if (overBest) {
            overSpring.v += HUD.bestBump;
            overNote.set('New best');
          }
        }
      }

      shownTime = round.timeLeft > shownTime ? damp(shownTime, round.timeLeft, HUD.rollRate, dt) : round.timeLeft;
      shownScore = damp(shownScore, round.score, HUD.rollRate, dt);
      textClock += dt;
      if (textClock < 1 / HUD.textHz) return;
      textClock = 0;
      timeValue.textContent = formatTime(shownTime);
      score.textContent = formatScore(Math.abs(shownScore - round.score) < 0.5 ? round.score : Math.round(shownScore));
      speedValue.textContent = String(Math.round(Math.abs(car.forwardSpeed) * HUD.kmhPerMetre));
    },
    award(award) {
      const line = element('div', 'feed-line');
      const name = award.label;
      line.append(element('span', 'feed-name', name), element('span', 'feed-points', `+${formatScore(award.points)}`));
      if (award.multiplier > 1) line.append(element('span', 'feed-multiplier', `×${award.multiplier}`));
      feed.prepend(line);
      enter(line);
      window.setTimeout(() => leave(line), HUD.feedSeconds * 1000);
      const lines = Array.from(feed.children).filter((child): child is HTMLElement => child instanceof HTMLElement && !child.classList.contains('after'));
      for (const extra of lines.slice(HUD.feedMax)) leave(extra);

      const flyout = element('div', 'flyout', `+${award.seconds.toFixed(1)}s`);
      flyouts.append(flyout);
      enter(flyout);
      window.setTimeout(() => leave(flyout), HUD.flyoutSeconds * 1000);

      comboSpring.v += HUD.comboBump * Math.min(award.multiplier, HUD.comboBumpCap) * HUD.comboBumpShare;
      timeSpring.v += Math.min(HUD.bumpMax, award.seconds * HUD.bumpPerSecond * 10);
      scoreSpring.v += HUD.scoreBump * Math.min(4, award.multiplier) * 0.6;
    },
    popup(nx, ny, award) {
      popups.spawn(nx, ny, award);
    },
    pickup(text, colour) {
      const line = element('div', 'feed-line feed-pickup');
      line.style.setProperty('--pickup', colour);
      line.append(element('span', 'feed-swatch'), element('span', 'feed-name', text));
      feed.prepend(line);
      enter(line);
      window.setTimeout(() => leave(line), HUD.feedSeconds * 1000);
      const lines = Array.from(feed.children).filter((child): child is HTMLElement => child instanceof HTMLElement && !child.classList.contains('after'));
      for (const extra of lines.slice(HUD.feedMax)) leave(extra);
    },
    popupText(nx, ny, text, colour) {
      popups.spawnText(nx, ny, text, colour);
    },
    showStart() {
      setShown(over, false);
      setShown(start, true);
    },
    showResult(result) {
      overTarget = result.score;
      overShown = 0;
      overBest = result.newBest;
      overRolling = result.score > 0;
      overScore.textContent = overRolling ? '0' : formatScore(result.score);
      overNote.set(result.newBest && overRolling ? '' : result.newBest ? 'New best' : `Best ${formatScore(result.best)}`);
      overNote.element.classList.toggle('best', result.newBest);
      overTitle.set(OUTCOME_TITLES[result.outcome]);
      overTitle.element.classList.toggle('won', result.outcome === 'won');
      overStats.textContent = `${result.wrecks} wrecked · ${Math.round(result.damage)} damage dealt · ${result.pedestrians} bowled over · best combo ×${Math.min(result.bestCombo, ROUND.maxMultiplier)}`;
      setShown(start, false);
      setShown(over, true);
    },
    hidePanels() {
      setShown(start, false);
      setShown(over, false);
    },
    setMuted(muted) {
      setShown(mute, muted);
    },
  };
}
