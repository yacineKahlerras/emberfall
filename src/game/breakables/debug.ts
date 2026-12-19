// Debug and test hooks for breakables (exposed as window.game.props).
import { props, setPropPlaced } from './props';
import type { Prop } from './types';

/** Testing: every prop, and smash the nearest one. */
export const propsDebug = {
  get list() {
    return props.map((prop) => [prop.kind, +prop.x.toFixed(1), +prop.z.toFixed(1), prop.broken]);
  },
  nearest(x: number, z: number) {
    let best: Prop | null = null,
      bestDistanceSq = Infinity;
    for (const prop of props) {
      const distanceSq = (prop.x - x) ** 2 + (prop.z - z) ** 2;
      if (!prop.broken && distanceSq < bestDistanceSq) {
        bestDistanceSq = distanceSq;
        best = prop;
      }
    }
    return best ? { kind: best.kind, x: best.x, z: best.z, d: Math.sqrt(bestDistanceSq) } : null;
  },
  respawnAll() {
    for (const prop of props)
      if (prop.broken) {
        prop.broken = false;
        setPropPlaced(prop, true);
      }
  },
};
