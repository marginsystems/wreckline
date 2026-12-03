import { clamp } from './math.ts';
import type { CarFrame, Loadout } from './roster.ts';

export const DAMAGE = {
  freeSpeed: 2,
  perSpeed: 2.8,
  zoneFactor: { front: 1, side: 0.7, rear: 0.55 },
  levelBoost: [1, 1.5, 2.1, 2.8] as readonly number[],
  shareFloor: 1.5,
  shareMin: 0.2,
  pairCooldown: 0.3,
  maxPerHit: 80,
} as const;

export type Zone = 'front' | 'side' | 'rear';

export function zoneOf(frame: CarFrame, localX: number, localZ: number): Zone {
  const along = localZ / frame.halfLength;
  const across = localX / frame.halfWidth;
  if (Math.abs(along) >= Math.abs(across)) return along >= 0 ? 'front' : 'rear';
  return 'side';
}

export function weaponLevel(loadout: Readonly<Loadout>, zone: Zone): number {
  return zone === 'front' ? loadout.front : zone === 'side' ? loadout.side : loadout.rear;
}

export function weaponFactor(loadout: Readonly<Loadout>, zone: Zone): number {
  const levels = DAMAGE.levelBoost;
  const level = clamp(Math.round(weaponLevel(loadout, zone)), 0, levels.length - 1);
  return DAMAGE.zoneFactor[zone] * (levels[level] ?? 1);
}

export function attackShare(attackerApproach: number, victimApproach: number): number {
  const a = Math.max(0, attackerApproach) + DAMAGE.shareFloor;
  const b = Math.max(0, victimApproach) + DAMAGE.shareFloor;
  return clamp(a / (a + b), DAMAGE.shareMin, 1);
}

export interface Blow {
  readonly speedChange: number;
  readonly attackerLoadout: Readonly<Loadout>;
  readonly attackerZone: Zone;
  readonly share: number;
  readonly victimArmour: number;
}

export function damageOf(blow: Blow): number {
  const hard = blow.speedChange - DAMAGE.freeSpeed;
  if (hard <= 0) return 0;
  const raw = hard * DAMAGE.perSpeed * weaponFactor(blow.attackerLoadout, blow.attackerZone) * blow.share;
  return Math.min(DAMAGE.maxPerHit, raw / Math.max(blow.victimArmour, 0.1));
}
