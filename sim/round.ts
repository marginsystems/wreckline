import { PROPS, type PropKind } from './props.ts';

export const ROUND = {
  countdownSeconds: 3,
  startSeconds: 60,
  comboWindow: 3,
  maxMultiplier: 8,
  airMinSeconds: 0.6,
  airPointsPerSecond: 250,
  airTimePerSecond: 1.5,
  lowTimeSeconds: 10,
} as const;

export type RoundPhase = 'ready' | 'countdown' | 'running' | 'over';

export type AwardSource = { readonly type: 'smash'; readonly kind: PropKind } | { readonly type: 'air'; readonly seconds: number };

export interface Award {
  readonly source: AwardSource;
  readonly label: string;
  readonly points: number;
  readonly seconds: number;
  readonly multiplier: number;
}

export interface RoundState {
  phase: RoundPhase;
  countdown: number;
  timeLeft: number;
  elapsed: number;
  score: number;
  combo: number;
  comboTimer: number;
  smashed: number;
  bestCombo: number;
}

export function createRound(): RoundState {
  return { phase: 'ready', countdown: ROUND.countdownSeconds, timeLeft: ROUND.startSeconds, elapsed: 0, score: 0, combo: 0, comboTimer: 0, smashed: 0, bestCombo: 0 };
}

export function startCountdown(round: RoundState): void {
  Object.assign(round, createRound(), { phase: 'countdown' satisfies RoundPhase });
}

export function stepRound(round: RoundState, dt: number): void {
  if (round.phase === 'countdown') {
    round.countdown -= dt;
    if (round.countdown <= 0) {
      round.countdown = 0;
      round.phase = 'running';
    }
    return;
  }
  if (round.phase !== 'running') return;
  round.elapsed += dt;
  round.timeLeft = Math.max(0, round.timeLeft - dt);
  round.comboTimer = Math.max(0, round.comboTimer - dt);
  if (round.comboTimer === 0) round.combo = 0;
  if (round.timeLeft === 0) round.phase = 'over';
}

export const multiplierFor = (combo: number): number => Math.min(ROUND.maxMultiplier, Math.max(1, combo));

function grant(round: RoundState, source: AwardSource, label: string, basePoints: number, seconds: number): Award | null {
  if (round.phase !== 'running') return null;
  round.combo += 1;
  round.comboTimer = ROUND.comboWindow;
  round.bestCombo = Math.max(round.bestCombo, round.combo);
  const multiplier = multiplierFor(round.combo);
  const points = Math.round(basePoints * multiplier);
  round.score += points;
  round.timeLeft += seconds;
  return { source, label, points, seconds, multiplier };
}

export function awardSmash(round: RoundState, kind: PropKind): Award | null {
  const spec = PROPS[kind];
  const award = grant(round, { type: 'smash', kind }, spec.label, spec.points, spec.seconds);
  if (award) round.smashed += 1;
  return award;
}

export function awardAir(round: RoundState, seconds: number): Award | null {
  if (seconds < ROUND.airMinSeconds) return null;
  const tenths = Math.round(seconds * 10) / 10;
  return grant(round, { type: 'air', seconds: tenths }, 'Air', seconds * ROUND.airPointsPerSecond, Math.round(seconds * ROUND.airTimePerSecond * 10) / 10);
}

export const isLowTime = (round: RoundState): boolean => round.phase === 'running' && round.timeLeft <= ROUND.lowTimeSeconds;
