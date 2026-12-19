/** The kinds of grave marker, and each kind's collider size and perch height. */

export type StoneKind =
  | 'round'
  | 'small'
  | 'gothic'
  | 'tablet'
  | 'scroll'
  | 'cross'
  | 'celtic'
  | 'obelisk'
  | 'broken'
  | 'column'
  | 'chest'
  | 'pedestal'
  | 'vault'
  | 'shard';

/** Collider half extents and the height of the top (for perching crows), per kind, unscaled. */
export const MARKER_SIZES: Record<
  StoneKind,
  { halfExtents: [number, number, number]; topHeight: number; isPerch: boolean }
> = {
  round: { halfExtents: [0.42, 0.55, 0.17], topHeight: 1.23, isPerch: true },
  small: { halfExtents: [0.25, 0.3, 0.08], topHeight: 0.61, isPerch: false },
  gothic: { halfExtents: [0.4, 0.75, 0.18], topHeight: 1.52, isPerch: true },
  tablet: { halfExtents: [0.44, 0.58, 0.17], topHeight: 1.26, isPerch: true },
  scroll: { halfExtents: [0.43, 0.56, 0.17], topHeight: 1.12, isPerch: true },
  cross: { halfExtents: [0.34, 0.78, 0.24], topHeight: 1.82, isPerch: true },
  celtic: { halfExtents: [0.34, 0.85, 0.23], topHeight: 1.84, isPerch: true },
  obelisk: { halfExtents: [0.46, 1.7, 0.46], topHeight: 3.44, isPerch: true },
  broken: { halfExtents: [0.44, 0.38, 0.17], topHeight: 0.72, isPerch: false },
  shard: { halfExtents: [0.35, 0.07, 0.3], topHeight: 0.14, isPerch: false },
  column: { halfExtents: [0.36, 1.05, 0.36], topHeight: 2.1, isPerch: true },
  chest: { halfExtents: [0.66, 0.47, 1.16], topHeight: 0.94, isPerch: true },
  pedestal: { halfExtents: [0.58, 1.05, 0.58], topHeight: 2.1, isPerch: true },
  vault: { halfExtents: [0.92, 1.3, 1.22], topHeight: 2.6, isPerch: true },
};
