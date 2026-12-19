// The big windmill's shared measurements, handed to each of its build steps.

/** Position, local frame and tower dimensions of the big windmill. */
export interface MillFrame {
  x: number;
  z: number;
  rot: number;
  y0: number;
  P: (lx: number, lz: number) => [number, number];
  PLASTER: number;
  ROOF: number;
  H: number;
  rB: number;
  rT: number;
  base: number;
  rAt: (h: number) => number;
  top: number;
}
