import { CAR } from '../../sim/car.ts';
import { ROSTER } from '../../sim/roster.ts';

const FRAME = ROSTER.brawler.frame;
import type { BodyStyle } from './car-shape.ts';

export const CAR_LOOK = {
  paint: 0xc23b22,
  trim: 0x2b2622,
  glass: 0x24384c,
  steel: 0xb9bdc2,
  spike: 0xe6e1d4,
  tyre: 0x232120,
  rim: 0xd8d2c4,
  hub: 0x5d6166,
  lamp: 0xfff2c8,
  tail: 0xe0402e,
  stripe: 0xf2e6cf,
  tyreWidth: 0.34,
} as const;

export const PLAYER_BODY: BodyStyle = {
  length: 4.2,
  width: 1.9,
  bottom: -0.3,
  belt: 0.22,
  hoodDrop: 0.06,
  nose: 0.08,
  tail: 0.18,
  frontWheelZ: FRAME.wheelFrontZ,
  rearWheelZ: FRAME.wheelRearZ,
  wheelCentreY: CAR.wheelY - CAR.suspensionRest,
  archRadius: FRAME.wheelRadius + 0.1,
  cabinRear: -1.15,
  cabinFront: 0.62,
  roofRear: -0.9,
  roofFront: 0.12,
  roofHeight: 0.66,
  cabinInset: 0.2,
  round: 4,
  tumblehome: 0.1,
  cabinLean: 0.14,
  corner: 0.3,
  flare: 0.07,
  lamp: 'round',
};
