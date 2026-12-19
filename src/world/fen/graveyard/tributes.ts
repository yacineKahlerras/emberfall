/** What the living leave at Hollow Rest: candles and a bunch of flowers at the foot of a grave. */

import { localToWorld } from '../../../core/math';
import { randRange } from '../common';
import { placeCandleCluster } from './candles';
import { placeWiltedBunch } from './flowers';

/** Candles and flowers at the foot of a marker at (x, z) facing rotY, `distance` metres in front of it. */
export function placeTribute(
  x: number,
  z: number,
  rotY: number,
  distance: number,
  candleCount = 3,
  hasFlowers = true,
  y?: number,
) {
  const [candlesX, candlesZ] = localToWorld(x, z, rotY)(randRange(-0.22, 0.22), distance);
  placeCandleCluster(candlesX, candlesZ, candleCount, y);
  if (hasFlowers) {
    const [flowersX, flowersZ] = localToWorld(
      x,
      z,
      rotY,
    )(randRange(-0.3, 0.3) * (candlesX > x ? -1 : 1), distance + randRange(0.05, 0.2));
    placeWiltedBunch(flowersX, flowersZ, rotY + randRange(-1.2, 1.2), y);
  }
}
