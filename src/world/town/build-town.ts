// buildTown: places the whole town of Emberfall and its countryside, step by step, in a fixed order
// (the order matters: placement draws from the shared seeded random stream).
import { CITY } from '../layout';
import { reserve } from '../nature';
import { buildCobbles } from './cobbles';
import { buildFountain } from './fountain';
import { buildPlazaHouses } from './plaza-houses';
import { buildPlazaDressing } from './plaza-dressing';
import { buildForge } from './forge';
import { buildHealerPavilion } from './healer-pavilion';
import { roadArchway } from './street-props';
import { windmill } from './windmill';
import { buildFence, buildWheatField, buildCropRows } from './farm';

export function buildTown() {
  const { x: cx, z: cz } = CITY;
  buildCobbles();
  buildFountain();
  buildPlazaHouses();
  buildPlazaDressing();
  buildForge();
  buildHealerPavilion();

  // archways where roads enter town
  roadArchway(cx, cz - 44, 0, 0x8e1f2b);
  roadArchway(cx, cz + 44, 0, 0x2c4a8a);

  // --- Countryside: windmill, wheat, vegetable rows, pasture ---
  windmill(46, 96);
  buildWheatField(30, 92, 14, 9, 0.15);
  buildWheatField(58, 78, 10, 12, -0.3);
  buildCropRows(22, 104, 5, 10, 0x3f8f3a, 0.28);
  buildCropRows(40, 110, 4, 8, 0xe07a2a, 0.36);
  buildFence([
    [-56, 74],
    [-28, 74],
    [-28, 100],
    [-56, 100],
  ]);
  reserve(-42, 87, 16);
}
