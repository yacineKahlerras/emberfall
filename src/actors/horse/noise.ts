// Smooth 3D value noise, used to dapple and grain the baked paint.
import { lerp } from '../../core/math';

const hash3d = (x: number, y: number, z: number) => {
  const wave = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return wave - Math.floor(wave);
};
export function valueNoise3d(x: number, y: number, z: number) {
  const cellX = Math.floor(x),
    cellY = Math.floor(y),
    cellZ = Math.floor(z);
  const fracX = x - cellX,
    fracY = y - cellY,
    fracZ = z - cellZ;
  const fadeX = fracX * fracX * (3 - 2 * fracX),
    fadeY = fracY * fracY * (3 - 2 * fracY),
    fadeZ = fracZ * fracZ * (3 - 2 * fracZ);
  const corner = (dx: number, dy: number, dz: number) => hash3d(cellX + dx, cellY + dy, cellZ + dz);
  return lerp(
    lerp(lerp(corner(0, 0, 0), corner(1, 0, 0), fadeX), lerp(corner(0, 1, 0), corner(1, 1, 0), fadeX), fadeY),
    lerp(lerp(corner(0, 0, 1), corner(1, 0, 1), fadeX), lerp(corner(0, 1, 1), corner(1, 1, 1), fadeX), fadeY),
    fadeZ,
  );
}
