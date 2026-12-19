// The kinds of animal and how each behaves (speeds, how skittish), plus solid bodies for the big ones.

export type Species =
  | 'chicken'
  | 'sheep'
  | 'cow'
  | 'dog'
  | 'deer'
  | 'cat'
  | 'pig'
  | 'goat'
  | 'horse'
  | 'rabbit'
  | 'duck'
  | 'pigeon'
  | 'squirrel'
  | 'fox';
export interface SpeciesTraits {
  walkSpeed: number;
  runSpeed: number;
  fleeDistance: number;
  legLength: number;
  canGraze: boolean;
}
export const SPECIES_TRAITS: Record<Species, SpeciesTraits> = {
  chicken: { walkSpeed: 0.9, runSpeed: 4.5, fleeDistance: 3, legLength: 0.18, canGraze: true },
  sheep: { walkSpeed: 0.8, runSpeed: 3.5, fleeDistance: 3.5, legLength: 0.3, canGraze: true },
  cow: { walkSpeed: 0.7, runSpeed: 2.5, fleeDistance: 0, legLength: 0.45, canGraze: true },
  dog: { walkSpeed: 2.2, runSpeed: 6.5, fleeDistance: 0, legLength: 0.25, canGraze: false },
  deer: { walkSpeed: 1.2, runSpeed: 9, fleeDistance: 13, legLength: 0.55, canGraze: true },
  cat: { walkSpeed: 0.8, runSpeed: 4.5, fleeDistance: 2.2, legLength: 0.15, canGraze: false },
  pig: { walkSpeed: 0.6, runSpeed: 2.6, fleeDistance: 0, legLength: 0.2, canGraze: true },
  goat: { walkSpeed: 0.8, runSpeed: 3.5, fleeDistance: 3, legLength: 0.35, canGraze: true },
  horse: { walkSpeed: 1.1, runSpeed: 5, fleeDistance: 0, legLength: 0.8, canGraze: true },
  rabbit: { walkSpeed: 1.2, runSpeed: 7, fleeDistance: 7, legLength: 0.1, canGraze: true },
  duck: { walkSpeed: 0.5, runSpeed: 1.8, fleeDistance: 4, legLength: 0.1, canGraze: false },
  pigeon: { walkSpeed: 0.5, runSpeed: 7, fleeDistance: 3.5, legLength: 0.08, canGraze: true },
  squirrel: { walkSpeed: 3.2, runSpeed: 7.5, fleeDistance: 5, legLength: 0.06, canGraze: true },
  fox: { walkSpeed: 1.6, runSpeed: 8.5, fleeDistance: 9, legLength: 0.22, canGraze: false },
};

/** Solid body (half extents x, y, z) for animals big enough to bump into. */
export const SOLID_BODY_HALF_EXTENTS: Partial<Record<Species, [number, number, number]>> = {
  sheep: [0.3, 0.42, 0.5],
  cow: [0.42, 0.72, 0.85],
  deer: [0.25, 0.65, 0.6],
  pig: [0.3, 0.32, 0.45],
  goat: [0.22, 0.45, 0.45],
  horse: [0.34, 0.95, 1.0],
};
