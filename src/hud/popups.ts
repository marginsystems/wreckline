import type { Award } from '../../sim/round.ts';
import { popupScale } from '../../sim/feel.ts';
import { springSeconds, UI_SPRINGS } from '../ui-spring.ts';

export const POPUPS = {
  max: 8,
  lingerSeconds: 0.55,
  pickupLingerSeconds: 0.9,
  jitterPixels: 26,
} as const;

export interface Popups {
  readonly element: HTMLElement;
  spawn(nx: number, ny: number, award: Award): void;
  spawnText(nx: number, ny: number, text: string, colour: string): void;
}

function span(className: string, text: string): HTMLSpanElement {
  const node = document.createElement('span');
  node.className = className;
  node.textContent = text;
  return node;
}

export function createPopups(): Popups {
  const element = document.createElement('div');
  element.className = 'popups';
  let live: HTMLElement[] = [];

  function retire(node: HTMLElement): void {
    if (!node.isConnected || node.classList.contains('after')) return;
    node.classList.add('after');
    live = live.filter((other) => other !== node);
    window.setTimeout(() => node.remove(), springSeconds(UI_SPRINGS.smooth) * 1000);
  }

  function place(nx: number, ny: number, className: string): HTMLElement {
    const node = document.createElement('div');
    node.className = `${className} before`;
    const jitter = (Math.random() - 0.5) * 2 * POPUPS.jitterPixels;
    node.style.left = `calc(${(nx * 100).toFixed(2)}% + ${jitter.toFixed(1)}px)`;
    node.style.top = `${(ny * 100).toFixed(2)}%`;
    return node;
  }

  function show(node: HTMLElement, linger: number): void {
    element.append(node);
    void node.offsetWidth;
    node.classList.remove('before');
    live.push(node);
    window.setTimeout(() => retire(node), linger * 1000);
    for (const extra of live.slice(0, Math.max(0, live.length - POPUPS.max))) retire(extra);
  }

  return {
    element,
    spawn(nx, ny, award) {
      const node = place(nx, ny, 'popup');
      node.style.setProperty('--pop-scale', popupScale(award.points).toFixed(2));
      node.append(span('popup-points', `+${award.points.toLocaleString('en-US')}`));
      if (award.multiplier > 1) node.append(span('popup-multiplier', `×${award.multiplier}`));
      show(node, POPUPS.lingerSeconds);
    },
    spawnText(nx, ny, text, colour) {
      const node = place(nx, ny, 'popup popup-pickup');
      node.style.setProperty('--pickup', colour);
      node.append(span('popup-label', text));
      show(node, POPUPS.pickupLingerSeconds);
    },
  };
}
