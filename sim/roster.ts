export type CarKind = 'brawler' | 'hornet' | 'brick' | 'bruiser' | 'stinger' | 'sledge';

export interface Loadout {
  front: number;
  side: number;
  rear: number;
}

export const WEAPON_LEVELS = 3;

export interface CarFrame {
  readonly halfWidth: number;
  readonly halfHeight: number;
  readonly halfLength: number;
  readonly wheelX: number;
  readonly wheelFrontZ: number;
  readonly wheelRearZ: number;
  readonly wheelRadius: number;
  readonly roof: number;
}

export interface CarSpec {
  readonly kind: CarKind;
  readonly label: string;
  readonly driver: string;
  readonly frame: CarFrame;
  readonly mass: number;
  readonly topSpeed: number;
  readonly pull: number;
  readonly grip: number;
  readonly health: number;
  readonly armour: number;
  readonly loadout: Readonly<Loadout>;
  readonly paint: number;
}

export const ROSTER: Readonly<Record<CarKind, CarSpec>> = {
  brawler: {
    kind: 'brawler', label: 'Brawler', driver: 'You',
    frame: { halfWidth: 0.95, halfHeight: 0.34, halfLength: 2.1, wheelX: 0.9, wheelFrontZ: 1.32, wheelRearZ: -1.3, wheelRadius: 0.42, roof: 1.0 },
    mass: 1300, topSpeed: 34, pull: 1, grip: 1, health: 100, armour: 1, loadout: { front: 1, side: 1, rear: 0 }, paint: 0xc23b22,
  },
  hornet: {
    kind: 'hornet', label: 'Hornet', driver: 'Dot Spanner',
    frame: { halfWidth: 0.87, halfHeight: 0.3, halfLength: 1.85, wheelX: 0.82, wheelFrontZ: 1.15, wheelRearZ: -1.12, wheelRadius: 0.36, roof: 0.95 },
    mass: 950, topSpeed: 37, pull: 1.12, grip: 1.08, health: 70, armour: 0.85, loadout: { front: 0, side: 0, rear: 0 }, paint: 0xe8c23a,
  },
  brick: {
    kind: 'brick', label: 'Brick', driver: 'Mo Bulk',
    frame: { halfWidth: 1.05, halfHeight: 0.55, halfLength: 2.4, wheelX: 0.95, wheelFrontZ: 1.5, wheelRearZ: -1.5, wheelRadius: 0.44, roof: 1.36 },
    mass: 2200, topSpeed: 29, pull: 0.8, grip: 0.9, health: 150, armour: 1.4, loadout: { front: 1, side: 0, rear: 1 }, paint: 0x4f7a5a,
  },
  bruiser: {
    kind: 'bruiser', label: 'Bruiser', driver: 'Hank Rivet',
    frame: { halfWidth: 1.0, halfHeight: 0.42, halfLength: 2.5, wheelX: 0.95, wheelFrontZ: 1.6, wheelRearZ: -1.55, wheelRadius: 0.46, roof: 1.2 },
    mass: 1900, topSpeed: 31, pull: 0.9, grip: 0.95, health: 125, armour: 1.15, loadout: { front: 2, side: 0, rear: 0 }, paint: 0x2f5f9a,
  },
  stinger: {
    kind: 'stinger', label: 'Stinger', driver: 'Vee Razor',
    frame: { halfWidth: 1.0, halfHeight: 0.3, halfLength: 2.2, wheelX: 0.92, wheelFrontZ: 1.38, wheelRearZ: -1.36, wheelRadius: 0.4, roof: 0.62 },
    mass: 1200, topSpeed: 36, pull: 1.05, grip: 1.05, health: 85, armour: 0.95, loadout: { front: 0, side: 2, rear: 0 }, paint: 0x8a3fa0,
  },
  sledge: {
    kind: 'sledge', label: 'Sledge', driver: 'Lou Gristle',
    frame: { halfWidth: 1.0, halfHeight: 0.36, halfLength: 2.6, wheelX: 0.92, wheelFrontZ: 1.6, wheelRearZ: -1.6, wheelRadius: 0.42, roof: 0.8 },
    mass: 1750, topSpeed: 33, pull: 0.92, grip: 0.92, health: 115, armour: 1.1, loadout: { front: 1, side: 1, rear: 0 }, paint: 0xd77a2e,
  },
};

export const RIVAL_KINDS: readonly CarKind[] = ['hornet', 'brick', 'bruiser', 'stinger', 'sledge'];
