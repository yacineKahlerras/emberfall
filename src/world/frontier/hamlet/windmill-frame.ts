// The big windmill's shared measurements, handed to each of its build steps.

/** Position, local frame and tower dimensions of the big windmill. */
export interface MillFrame {
  x: number;
  z: number;
  rot: number;
  plinthY: number;
  toWorld: (lx: number, lz: number) => [number, number];
  PLASTER: number;
  ROOF: number;
  towerHeight: number;
  baseRadius: number;
  topRadius: number;
  towerBaseY: number;
  radiusAt: (heightUpTower: number) => number;
  towerTopY: number;
}
