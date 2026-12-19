/** The east end: a two-step dais, the altar with its glowing sigil and rotten cloth, candles, candelabra and statues. */

import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { beamGeometry, fenStone, randRange, randomPick } from '../common';
import { buildCandelabra, placeAltarCandles, placeDaisCandles } from './altar-candles';
import { ALTAR_X, CENTER_Z, DAIS_TOP, EAST_WALL_X, FLOOR_Y, WALL_THICKNESS } from './layout';
import { SIGIL_GLOW, STONE_COLORS, TRIM } from './palette';
import { buildStatues } from './statues';

const CLOTH = 0x2c1f30;

// two-step dais across the east end
function buildDais() {
  const wallFace = EAST_WALL_X - WALL_THICKNESS / 2;
  fenStone.box(
    wallFace - (EAST_WALL_X - 4.6),
    0.18,
    8.4,
    TRIM,
    (wallFace + EAST_WALL_X - 4.6) / 2,
    FLOOR_Y + 0.09,
    CENTER_Z,
  );
  fenStone.box(
    wallFace - (EAST_WALL_X - 3.8),
    0.36,
    8.0,
    randomPick(STONE_COLORS),
    (wallFace + EAST_WALL_X - 3.8) / 2,
    FLOOR_Y + 0.18,
    CENTER_Z,
  );
  staticBox(
    (wallFace + EAST_WALL_X - 4.6) / 2,
    FLOOR_Y + 0.09,
    CENTER_Z,
    (wallFace - (EAST_WALL_X - 4.6)) / 2,
    0.09,
    4.2,
  );
  staticBox(
    (wallFace + EAST_WALL_X - 3.8) / 2,
    FLOOR_Y + 0.18,
    CENTER_Z,
    (wallFace - (EAST_WALL_X - 3.8)) / 2,
    0.18,
    4.0,
  );
}

// the altar block, its top slab and a carved front
function buildAltarBlock() {
  const top = DAIS_TOP;
  fenStone.box(1.2, 1.05, 2.8, 0x8a867c, ALTAR_X, top + 0.525, CENTER_Z);
  fenStone.box(1.5, 0.14, 3.15, 0x9a968c, ALTAR_X, top + 1.12, CENTER_Z);
  fenStone.box(1.32, 0.16, 2.95, TRIM, ALTAR_X, top + 0.08, CENTER_Z);
  batch.box(0.04, 0.62, 2.1, 0x2a2824, ALTAR_X - 0.61, top + 0.55, CENTER_Z);
  staticBox(ALTAR_X, top + 0.6, CENTER_Z, 0.75, 0.6, 1.58);
}

// a sigil that glows faintly, the colour of the windows
function buildSigil() {
  const top = DAIS_TOP;
  const glow = hdrColor(SIGIL_GLOW, 1.5);
  batch.add(
    new THREE.TorusGeometry(0.24, 0.018, 4, 24),
    glow,
    { x: ALTAR_X - 0.64, y: top + 0.55, z: CENTER_Z },
    [0, Math.PI / 2, 0],
    undefined,
    true,
  );
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const nextAngle = angle + (Math.PI * 2) / 3;
    const from = new THREE.Vector3(
      ALTAR_X - 0.645,
      top + 0.55 + Math.sin(angle) * 0.2,
      CENTER_Z + Math.cos(angle) * 0.2,
    );
    const to = new THREE.Vector3(
      ALTAR_X - 0.645,
      top + 0.55 + Math.sin(nextAngle) * 0.2,
      CENTER_Z + Math.cos(nextAngle) * 0.2,
    );
    const stroke = beamGeometry(from, to, 0.02, 0.02);
    batch.add(stroke.geometry, glow, stroke.position, stroke.rotation, undefined, true);
  }
}

// a rotten altar cloth: runner over the top, ends hanging at the sides
function buildAltarCloth() {
  const top = DAIS_TOP;
  batch.box(0.85, 0.025, 3.35, CLOTH, ALTAR_X, top + 1.205, CENTER_Z);
  for (const side of [-1, 1])
    batch.add(
      new THREE.BoxGeometry(0.85, 0.7, 0.025),
      CLOTH,
      { x: ALTAR_X, y: top + 0.88, z: CENTER_Z + side * 1.69 },
      [0, 0, randRange(-0.04, 0.04)],
    );
}

export function altar() {
  buildDais();
  buildAltarBlock();
  buildSigil();
  buildAltarCloth();
  placeAltarCandles();
  placeDaisCandles();
  buildCandelabra();
  buildStatues();
}
