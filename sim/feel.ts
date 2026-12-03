import { ROUND, type RoundState } from './round.ts';

export const FEEL = {
  hitStopMinPoints: 150,
  hitStopBaseSeconds: 0.035,
  hitStopPerPoint: 0.00012,
  hitStopMaxSeconds: 0.09,
  popupMinScale: 1,
  popupMaxScale: 1.9,
  popupFullPoints: 800,
  urgentFraction: 0.35,
} as const;

export function hitStopFor(points: number): number {
  if (points < FEEL.hitStopMinPoints) return 0;
  return Math.min(FEEL.hitStopMaxSeconds, FEEL.hitStopBaseSeconds + (points - FEEL.hitStopMinPoints) * FEEL.hitStopPerPoint);
}

export function popupScale(points: number): number {
  const t = Math.min(1, Math.max(0, points / FEEL.popupFullPoints));
  return FEEL.popupMinScale + (FEEL.popupMaxScale - FEEL.popupMinScale) * Math.sqrt(t);
}

export interface ComboMeter {
  readonly fraction: number;
  readonly urgent: boolean;
}

export function comboMeter(round: RoundState): ComboMeter {
  if (round.combo < 1) return { fraction: 0, urgent: false };
  const fraction = Math.min(1, Math.max(0, round.comboTimer / ROUND.comboWindow));
  return { fraction, urgent: round.combo >= 2 && fraction < FEEL.urgentFraction };
}
