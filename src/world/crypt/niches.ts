/** The corridor of burial niches: walls honeycombed with loculi holding shrouded bodies, bones, urns and candles. */
import * as THREE from 'three';
import { staticBox } from '../../core/physics';
import { rand, rr, TRIM, skull, bone, bonePile, candle, candles, urn, shroud, sconce, roots } from './kit';
import { COR } from './plan';
import { S, B, webs, stone } from './shared';
import { vaultedCorridor } from './masonry';
import { fire } from './light-pool';

// the walls are honeycombed with loculi: three rows of long slots, a body or bones in most
const rows = [0.5, 1.45, 2.4],
  NH = 0.66,
  NL = 1.85,
  PITCH = 2.3,
  DEPTH = 0.62;

export function buildNiches() {
  const R = COR;
  vaultedCorridor(R, DEPTH, false);
  for (const s of [-1, 1]) buildNicheWall(s);
  dressNicheCorridor();
}

/** One side wall of niches (s = -1 west, +1 east): the slots, their piers and torches, then what lies in them. */
function buildNicheWall(s: number) {
  const R = COR;
  const face = s < 0 ? R.x0 : R.x1; // the inner face of this wall
  const into = s; // +x goes into the east wall, -x into the west wall
  // back of the niches, darker
  S.box(
    0.1,
    rows[2] + NH + 0.1,
    R.z1 - R.z0,
    0x4a453d,
    face + into * (DEPTH + 0.02),
    (rows[2] + NH + 0.1) / 2,
    (R.z0 + R.z1) / 2,
  );
  // shelves between rows
  let yPrev = 0;
  for (const y of [...rows, R.spring + 0.4]) {
    if (y - yPrev > 0.01)
      S.box(DEPTH, y - yPrev, R.z1 - R.z0, stone(), face + (into * DEPTH) / 2, (y + yPrev) / 2, (R.z0 + R.z1) / 2);
    yPrev = y + NH;
    if (y > R.spring) break;
  }
  // you can't climb into the slots
  staticBox(
    face + (into * DEPTH) / 2,
    (R.spring + 0.4) / 2,
    (R.z0 + R.z1) / 2,
    DEPTH / 2,
    (R.spring + 0.4) / 2,
    (R.z1 - R.z0) / 2,
  );
  // piers between the slots, wider ones carrying torches
  const z0 = R.z1 - 0.6;
  for (const y of rows)
    S.box(
      DEPTH,
      NH,
      R.z1 - z0 + (PITCH - NL) / 2,
      stone(),
      face + (into * DEPTH) / 2,
      y + NH / 2,
      (R.z1 + z0 - (PITCH - NL) / 2) / 2,
    );
  const cells: number[] = [];
  let z = z0;
  let k = 0;
  while (z - PITCH > R.z0 + 0.3) {
    const torch = (k === 1 && s < 0) || (k === 5 && s > 0);
    if (torch) {
      for (const y of rows) S.box(DEPTH, NH, PITCH, stone(), face + (into * DEPTH) / 2, y + NH / 2, z - PITCH / 2);
      S.box(0.2, rows[2] + NH - rows[0], 1.2, TRIM, face - into * 0.05, (rows[0] + rows[2] + NH) / 2, z - PITCH / 2);
      fire(sconce(B, face - into * 0.12, 2.0, z - PITCH / 2, -into, 0), 0.5, 7.5, 10);
    } else cells.push(z - PITCH / 2);
    for (const y of rows) S.box(DEPTH, NH, PITCH - NL, stone(), face + (into * DEPTH) / 2, y + NH / 2, z);
    z -= PITCH;
    k++;
  }
  for (const y of rows)
    S.box(
      DEPTH,
      NH,
      z + (PITCH - NL) / 2 - R.z0,
      stone(),
      face + (into * DEPTH) / 2,
      y + NH / 2,
      (z + (PITCH - NL) / 2 + R.z0) / 2,
    );
  fillNiches(face, into, cells);
}

/** What lies in each slot: shrouded bodies, bones and skulls, urns, candles; cobwebs across some. */
function fillNiches(face: number, into: number, cells: number[]) {
  for (const cz of cells)
    for (const y of rows) {
      const mx = face + into * (DEPTH * 0.5);
      const r = rand();
      if (r < 0.38) {
        shroud(B, mx, y, cz + rr(-0.08, 0.08), rand() < 0.5 ? 0 : Math.PI, rr(1.45, 1.7));
        if (rand() < 0.3) candle(B, face + into * 0.08, y, cz + rr(-0.7, 0.7), rr(0.08, 0.16));
      } else if (r < 0.62) {
        skull(B, mx - into * 0.05, y, cz + rr(-0.5, 0.5), (-into * Math.PI) / 2 + rr(-0.4, 0.4));
        for (let i = 0; i < 4; i++)
          bone(B, mx + rr(-0.1, 0.1), y + i * 0.03, cz + rr(-0.6, 0.6), rr(-0.4, 0.4), rr(0.3, 0.45));
        if (rand() < 0.5)
          skull(B, mx + into * 0.05, y, cz + rr(-0.6, 0.6), (-into * Math.PI) / 2 + rr(-0.6, 0.6), 0.95);
      } else if (r < 0.78) {
        urn(B, mx, y, cz - 0.4, rr(0.9, 1.15));
        if (rand() < 0.6) urn(B, mx, y, cz + 0.35, rr(0.8, 1.0));
        if (rand() < 0.5) candles(B, face + into * 0.1, y, cz, 2, 0.1);
      } else if (r < 0.88) {
        candles(B, face + into * 0.15, y, cz + rr(-0.3, 0.3), 3 + Math.floor(rand() * 2), 0.25);
        skull(B, mx + into * 0.1, y, cz - 0.55, (-into * Math.PI) / 2, 1);
      }
      // cobwebs across some of the slots
      if (rand() < 0.3) {
        const c = new THREE.Vector3(face + into * 0.02, y + NH, cz + (rand() < 0.5 ? -NL / 2 : NL / 2));
        const sgn = c.z > cz ? -1 : 1;
        webs.corner(c, new THREE.Vector3(0, 0, sgn), new THREE.Vector3(0, -1, 0), rr(0.45, 0.8), rr(0.35, 0.6));
      }
    }
}

function dressNicheCorridor() {
  const R = COR;
  // candles burning along the foot of the walls, a toppled urn, roots through a crack in the vault
  for (let z = R.z1 - 1; z > R.z0 + 1; z -= rr(2.2, 3.6))
    candles(B, rand() < 0.5 ? R.x0 + 0.25 : R.x1 - 0.25, 0, z, 2 + Math.floor(rand() * 3), 0.2);
  B.add(
    new THREE.LatheGeometry(
      [
        [0, 0],
        [0.09, 0],
        [0.13, 0.12],
        [0.15, 0.22],
        [0.1, 0.34],
        [0.07, 0.4],
      ].map(([a, b]) => new THREE.Vector2(a, b)),
      9,
    ),
    0x7a5a3e,
    { x: 1.4, y: 0.15, z: -414.5 },
    [Math.PI / 2, 0.6, 0],
  );
  bonePile(B, 1.55, 0, -415.3, 0.4, 4);
  roots(B, -0.6, R.spring + 2.4, -418.5, 7, 2.2);
  bonePile(B, -1.6, 0, -422.6, 0.45, 5);
}
