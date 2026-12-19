// The Old Watch's measurements: tower centre and radii, floor height, door direction, and the stair and ledge layout.
import { RUINS } from '../../layout';
import { groundHeight, minY, yawAlong } from '../props';

/** Everything the build steps need to know about the tower's shape and placement. */
export interface RuinsSite {
  TX: number;
  TZ: number;
  Ro: number;
  T: number;
  Ri: number;
  Rm: number;
  y0: number;
  floorY: number;
  D: number;
  angD: (a: number, b: number) => number;
  ring: (a: number, r: number) => [number, number];
  tang: (a: number) => number;
  STEPS: number;
  RISE: number;
  DA: number;
  A0: number;
  ledgeY: number;
  L0: number;
  L1: number;
  breach: number;
}

export function measureRuinsSite(): RuinsSite {
  const { x: RX, z: RZ } = RUINS;
  const TX = RX - 3,
    TZ = RZ - 2; // the tower
  const Ro = 5.4,
    T = 1.1,
    Ri = Ro - T,
    Rm = Ro - T / 2;
  const y0 = minY(TX, TZ, Ro) - 0.35;
  let floorY = -Infinity;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    floorY = Math.max(floorY, groundHeight(TX + Math.cos(a) * Ri * 0.8, TZ + Math.sin(a) * Ri * 0.8));
  }
  floorY = Math.max(floorY, groundHeight(TX, TZ)) + 0.12;
  const D = Math.atan2(-42 - TZ, -214 - TX); // doorway faces the road in from the east
  const angD = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const ring = (a: number, r: number): [number, number] => [TX + Math.cos(a) * r, TZ + Math.sin(a) * r];
  const tang = (a: number) => yawAlong(0, 0, -Math.sin(a), Math.cos(a));

  // stair + ledge layout (inside, along the wall, turning away from the door)
  const STEPS = 14,
    RISE = 0.34,
    DA = 0.2,
    A0 = D + 0.72;
  const ledgeY = floorY + STEPS * RISE;
  const L0 = A0 + STEPS * DA,
    L1 = L0 + 1.25;
  const breach = (L0 + L1) / 2; // the wall broke away above the ledge: a lookout
  return { TX, TZ, Ro, T, Ri, Rm, y0, floorY, D, angD, ring, tang, STEPS, RISE, DA, A0, ledgeY, L0, L1, breach };
}
