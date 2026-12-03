export const ROUND = {
  countdownSeconds: 3,
  startSeconds: 75,
  comboWindow: 3,
  maxMultiplier: 8,
  pointsPerDamage: 12,
  secondsPerDamage: 0.12,
  wreckPoints: 1500,
  wreckSeconds: 12,
  pedestrianPoints: 250,
  pedestrianSeconds: 2,
  lowTimeSeconds: 10,
} as const;

export type RoundPhase = 'ready' | 'countdown' | 'running' | 'over';

export type Outcome = 'won' | 'wrecked' | 'time';

export type AwardSource = { readonly type: 'damage'; readonly victim: string } | { readonly type: 'wreck'; readonly victim: string } | { readonly type: 'pedestrian' };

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
  bestCombo: number;
  damageDealt: number;
  wrecks: number;
  pedestrians: number;
  outcome: Outcome | null;
}

export function createRound(): RoundState {
  return { phase: 'ready', countdown: ROUND.countdownSeconds, timeLeft: ROUND.startSeconds, elapsed: 0, score: 0, combo: 0, comboTimer: 0, bestCombo: 0, damageDealt: 0, wrecks: 0, pedestrians: 0, outcome: null };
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
  if (round.timeLeft === 0) endRound(round, 'time');
}

export function endRound(round: RoundState, outcome: Outcome): void {
  if (round.phase !== 'running') return;
  round.phase = 'over';
  round.outcome = outcome;
}

export interface Standing {
  readonly playerWrecked: boolean;
  readonly rivalsLeft: number;
}

export function judgeRound(round: RoundState, standing: Standing): void {
  if (standing.playerWrecked) endRound(round, 'wrecked');
  else if (standing.rivalsLeft === 0) endRound(round, 'won');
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

export function awardDamage(round: RoundState, victim: string, damage: number): Award | null {
  if (damage <= 0) return null;
  const award = grant(round, { type: 'damage', victim }, victim, damage * ROUND.pointsPerDamage, Math.round(damage * ROUND.secondsPerDamage * 10) / 10);
  if (award) round.damageDealt += damage;
  return award;
}

export function awardWreck(round: RoundState, victim: string): Award | null {
  const award = grant(round, { type: 'wreck', victim }, `Wrecked ${victim}`, ROUND.wreckPoints, ROUND.wreckSeconds);
  if (award) round.wrecks += 1;
  return award;
}

export function awardPedestrian(round: RoundState): Award | null {
  const award = grant(round, { type: 'pedestrian' }, 'Bowled over', ROUND.pedestrianPoints, ROUND.pedestrianSeconds);
  if (award) round.pedestrians += 1;
  return award;
}

export function addTime(round: RoundState, seconds: number): boolean {
  if (round.phase !== 'running') return false;
  round.timeLeft += seconds;
  return true;
}

export const isLowTime = (round: RoundState): boolean => round.phase === 'running' && round.timeLeft <= ROUND.lowTimeSeconds;
