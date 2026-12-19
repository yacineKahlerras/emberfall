import { rng } from '../../core/math';
import { createNatureMaterials } from './materials';
import { plantTrees } from './trees';
import { scatterRocks } from './rocks';
import { growUndergrowth } from './undergrowth';
import { buildMushroomsAndFireflies } from './mushrooms-and-fireflies';
import { buildFlowers } from './flowers';

/** Grows all the wild nature, in a fixed order (the seeded rng must be drawn in exactly this sequence). */
export function buildNature() {
  const materials = createNatureMaterials();
  plantTrees(materials);
  // Rocks with moss, in three shapes
  scatterRocks(materials.solid);
  growUndergrowth(materials);

  buildMushroomsAndFireflies();
  buildFlowers();
  // the old CPU falling leaves drew 3000 numbers from the seeded rng here: keep the sequence, so every
  // later placement (grass, critters, enemy camps) stays exactly where it was
  for (let i = 0; i < 3000; i++) rng();
}

// Falling leaves: GPU-animated in life.ts (they fall wherever canopySpots says there are leafy crowns).
