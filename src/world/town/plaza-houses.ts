// The two rings of houses around the plaza (leaving the streets open), including the walk-in tavern and cottage.
import { range, rng } from '../../core/math';
import { CITY } from '../layout';
import { buildTavern, buildCottage } from '../interiors';
import { buildHouse } from './house';
import { smokeSpots } from './markers';
import { STREET_ANGLES } from './streets';

// --- Houses around the plaza, leaving the four streets open ---
export function buildPlazaHouses() {
  const { x: cx, z: cz } = CITY;
  const isClearOfStreets = (angle: number, width: number) =>
    !STREET_ANGLES.some((street) => Math.abs(Math.atan2(Math.sin(angle - street), Math.cos(angle - street))) < width);
  const innerCount = 15;
  for (let i = 0; i < innerCount; i++) {
    const angle = (i / innerCount) * Math.PI * 2 + 0.1;
    if (!isClearOfStreets(angle, 0.3)) continue;
    const radius = 25 + range(-0.6, 0.8);
    const x = cx + Math.cos(angle) * radius,
      z = cz + Math.sin(angle) * radius;
    // two of the houses can be entered: the tavern and a family cottage
    if (i === 5) {
      const walkInRadius = 26.5,
        tx = cx + Math.cos(angle) * walkInRadius,
        tz = cz + Math.sin(angle) * walkInRadius;
      buildTavern(tx, tz, Math.atan2(cx - tx, cz - tz), smokeSpots);
      continue;
    }
    if (i === 2) {
      const walkInRadius = 26,
        tx = cx + Math.cos(angle) * walkInRadius,
        tz = cz + Math.sin(angle) * walkInRadius;
      buildCottage(tx, tz, Math.atan2(cx - tx, cz - tz), smokeSpots);
      continue;
    }
    buildHouse(
      x,
      z,
      Math.atan2(cx - x, cz - z) + range(-0.06, 0.06),
      range(5.2, 6.4),
      range(4.6, 5.4),
      rng() < 0.75 ? 2 : 1,
      i % 3 === 0,
    );
  }
  const outerCount = 22;
  for (let i = 0; i < outerCount; i++) {
    const angle = (i / outerCount) * Math.PI * 2 + 0.07;
    if (!isClearOfStreets(angle, 0.22)) continue;
    const radius = 36 + range(-1, 1.5);
    const x = cx + Math.cos(angle) * radius,
      z = cz + Math.sin(angle) * radius;
    // outer houses face the street behind them, alternating
    const facing = i % 2 ? Math.atan2(cx - x, cz - z) : Math.atan2(x - cx, z - cz);
    buildHouse(x, z, facing + range(-0.08, 0.08), range(4.8, 6), range(4.4, 5.2), rng() < 0.5 ? 2 : 1);
  }
}
