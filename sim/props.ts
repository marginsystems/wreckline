export type PropKind = 'cone' | 'crate' | 'barrel' | 'bin' | 'hydrant' | 'mailbox' | 'bench' | 'lamp' | 'parked';

export type PropShape =
  | { readonly type: 'box'; readonly halfX: number; readonly halfY: number; readonly halfZ: number }
  | { readonly type: 'cylinder'; readonly radius: number; readonly halfY: number };

export interface PropSpec {
  readonly label: string;
  readonly shape: PropShape;
  readonly mass: number;
  readonly points: number;
  readonly seconds: number;
  readonly knockSpeed: number;
}

export const PROPS: Readonly<Record<PropKind, PropSpec>> = {
  cone: { label: 'Cone', shape: { type: 'cylinder', radius: 0.22, halfY: 0.36 }, mass: 4, points: 25, seconds: 0.5, knockSpeed: 1.2 },
  crate: { label: 'Crate', shape: { type: 'box', halfX: 0.5, halfY: 0.5, halfZ: 0.5 }, mass: 30, points: 60, seconds: 1, knockSpeed: 1.5 },
  barrel: { label: 'Barrel', shape: { type: 'cylinder', radius: 0.32, halfY: 0.46 }, mass: 40, points: 70, seconds: 1, knockSpeed: 1.5 },
  bin: { label: 'Trash bin', shape: { type: 'box', halfX: 0.36, halfY: 0.55, halfZ: 0.36 }, mass: 25, points: 60, seconds: 1, knockSpeed: 1.5 },
  hydrant: { label: 'Hydrant', shape: { type: 'cylinder', radius: 0.2, halfY: 0.42 }, mass: 90, points: 120, seconds: 1.5, knockSpeed: 1.2 },
  mailbox: { label: 'Mailbox', shape: { type: 'box', halfX: 0.3, halfY: 0.62, halfZ: 0.25 }, mass: 60, points: 100, seconds: 1.5, knockSpeed: 1.2 },
  bench: { label: 'Bench', shape: { type: 'box', halfX: 0.95, halfY: 0.42, halfZ: 0.32 }, mass: 70, points: 100, seconds: 1.5, knockSpeed: 1.2 },
  lamp: { label: 'Lamp post', shape: { type: 'cylinder', radius: 0.14, halfY: 2.6 }, mass: 160, points: 180, seconds: 2, knockSpeed: 1 },
  parked: { label: 'Parked car', shape: { type: 'box', halfX: 0.9, halfY: 0.65, halfZ: 2.05 }, mass: 1100, points: 400, seconds: 4, knockSpeed: 1.8 },
};

export const PROP_KINDS = Object.keys(PROPS) as readonly PropKind[];

export function propHalfHeight(spec: PropSpec): number {
  return spec.shape.halfY;
}

export function propFootprint(spec: PropSpec): number {
  return spec.shape.type === 'box' ? Math.hypot(spec.shape.halfX, spec.shape.halfZ) : spec.shape.radius;
}
