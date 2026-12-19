// Cluster placement: little groups of props scattered in a ring around an anchor, each spot checked
// against water, slopes, other props and the static colliders.
import { RAPIER, world, isScenery } from '../../core/physics';
import { heightAt, inCrypt, MARSH_WATER } from '../../world/layout';
import { props } from './props';
import { spawnProp } from './spawn';
import { placementRandom } from './random';
import type { PropKind } from './types';

// ---------- placement ----------
const probeShape = new RAPIER.Cylinder(0.4, 0.55);
const IDENTITY_ROTATION = { x: 0, y: 0, z: 0, w: 1 };
function isSpotFree(x: number, z: number) {
  if (inCrypt(x, z)) return false;
  const y = heightAt(x, z);
  if (y < MARSH_WATER + 0.15) return false; // not in the water
  // flat enough
  for (const [dx, dz] of [
    [0.6, 0],
    [-0.6, 0],
    [0, 0.6],
    [0, -0.6],
  ])
    if (Math.abs(heightAt(x + dx, z + dz) - y) > 0.3) return false;
  for (const prop of props) if ((prop.x - x) ** 2 + (prop.z - z) ** 2 < 0.85 ** 2) return false;
  let isBlocked = false;
  world.intersectionsWithShape(
    { x, y: y + 0.75, z },
    IDENTITY_ROTATION,
    probeShape,
    () => {
      isBlocked = true;
      return false;
    },
    undefined,
    undefined,
    undefined,
    undefined,
    (collider) => isScenery(collider),
  );
  return !isBlocked;
}

interface Cluster {
  x: number;
  z: number;
  innerRadius: number;
  outerRadius: number;
  groups: number;
  mix: PropKind[];
}
const pendingClusters: Cluster[] = [];
export const hasPendingClusters = () => pendingClusters.length > 0;

/** Queue a few little groups of props in a ring r0..r1 around (x, z). Placed on the first update (colliders exist then). */
export function propCluster(x: number, z: number, r0: number, r1: number, groups: number, mix: PropKind[]) {
  pendingClusters.push({ x, z, innerRadius: r0, outerRadius: r1, groups, mix });
}

export function resolveClusters() {
  for (const cluster of pendingClusters) {
    let made = 0;
    for (let tries = 0; tries < 80 && made < cluster.groups; tries++) {
      const angle = placementRandom() * 6.28,
        distance = cluster.innerRadius + placementRandom() * (cluster.outerRadius - cluster.innerRadius);
      const groupX = cluster.x + Math.cos(angle) * distance,
        groupZ = cluster.z + Math.sin(angle) * distance;
      if (!isSpotFree(groupX, groupZ)) continue;
      made++;
      // a little group: 2-4 props shoulder to shoulder, the odd one a step apart
      const groupSize = 2 + Math.floor(placementRandom() * 3);
      const firstKind = cluster.mix[Math.floor(placementRandom() * cluster.mix.length)];
      spawnProp(groupX, groupZ, firstKind, placementRandom() * 6.28, 0.9 + placementRandom() * 0.2);
      for (let i = 1, attempts = 0; i < groupSize && attempts < 12; attempts++) {
        const bearing = placementRandom() * 6.28,
          kind = placementRandom() < 0.6 ? firstKind : cluster.mix[Math.floor(placementRandom() * cluster.mix.length)];
        const spacing = kind === 'pot' ? 0.7 : 0.95;
        const propX = groupX + Math.cos(bearing) * spacing * (1 + (i - 1) * 0.6),
          propZ = groupZ + Math.sin(bearing) * spacing * (1 + (i - 1) * 0.6);
        if (!isSpotFree(propX, propZ)) continue;
        spawnProp(
          propX,
          propZ,
          kind,
          placementRandom() * 6.28,
          kind === 'pot' ? 0.75 + placementRandom() * 0.4 : 0.85 + placementRandom() * 0.25,
        );
        i++;
      }
    }
  }
  pendingClusters.length = 0;
}
