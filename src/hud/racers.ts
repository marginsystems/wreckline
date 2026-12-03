import { stepSpring, UI_SPRINGS, type SpringState } from '../ui-spring.ts';

export const RACERS = {
  lowShare: 0.3,
  hitBump: 2.2,
  hitThreshold: 0.004,
  hitScale: 4,
  shakePixels: 6,
} as const;

export interface RacerEntry {
  readonly name: string;
  readonly car: string;
  readonly paint: number;
}

export interface RacerReading {
  readonly health: number;
  readonly maxHealth: number;
  readonly wrecked: boolean;
}

export interface RacerBoard {
  readonly element: HTMLElement;
  readonly playerElement: HTMLElement;
  setup(player: RacerEntry, rivals: readonly RacerEntry[]): void;
  update(player: RacerReading, rivals: readonly RacerReading[], dt: number): void;
}

interface Row {
  readonly node: HTMLElement;
  readonly fill: HTMLElement;
  readonly fillSpring: SpringState;
  readonly shake: SpringState;
  last: number;
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  if (text) made.textContent = text;
  return made;
}

const hex = (paint: number): string => `#${paint.toString(16).padStart(6, '0')}`;

const share = (reading: RacerReading): number => Math.max(0, Math.min(1, reading.health / Math.max(1, reading.maxHealth)));

function makeRow(entry: RacerEntry, className: string): Row {
  const row = node('div', className);
  const swatch = node('span', 'racer-swatch');
  swatch.style.background = hex(entry.paint);
  const names = node('div', 'racer-names');
  names.append(node('span', 'racer-name', entry.name), node('span', 'racer-car', entry.car));
  const bar = node('div', 'racer-bar');
  const fill = node('div', 'racer-fill');
  bar.append(fill);
  row.append(swatch, names, bar);
  return { node: row, fill, fillSpring: { x: 1, v: 0 }, shake: { x: 0, v: 0 }, last: 1 };
}

function refresh(row: Row, reading: RacerReading, dt: number): void {
  const target = share(reading);
  if (row.last - target > RACERS.hitThreshold) row.shake.v += RACERS.hitBump * Math.min(1, (row.last - target) * RACERS.hitScale);
  row.last = target;
  stepSpring(row.fillSpring, target, UI_SPRINGS.snappy, dt);
  stepSpring(row.shake, 0, UI_SPRINGS.bouncy, dt);
  row.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, row.fillSpring.x))})`;
  row.node.style.transform = `translateX(${(row.shake.x * RACERS.shakePixels).toFixed(2)}px)`;
  row.node.classList.toggle('low', target < RACERS.lowShare && !reading.wrecked);
  row.node.classList.toggle('wrecked', reading.wrecked);
}

export function createRacerBoard(): RacerBoard {
  const element = node('div', 'racers');
  const playerElement = node('div', 'player-health');
  let player: Row | null = null;
  let rivals: Row[] = [];
  return {
    element,
    playerElement,
    setup(you, others) {
      element.replaceChildren();
      playerElement.replaceChildren();
      player = makeRow(you, 'racer you');
      playerElement.append(player.node);
      rivals = others.map((entry) => makeRow(entry, 'racer'));
      for (const row of rivals) element.append(row.node);
    },
    update(you, others, dt) {
      if (player) refresh(player, you, dt);
      rivals.forEach((row, i) => {
        const reading = others[i];
        if (reading) refresh(row, reading, dt);
      });
    },
  };
}
