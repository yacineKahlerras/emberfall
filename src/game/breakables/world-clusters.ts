// Where the world's breakables stand: the clusters around Redcap Hollow, the Old Watch, the wayside camps,
// Ravenhold's courtyard and Millbrook.
import { BANDITS, RUINS, CASTLE, HAMLET } from '../../world/layout';
import { WAYSIDE } from '../../world/wayside';
import { propCluster } from './clusters';

/** The world's clusters of breakables. Call once after the world (and its colliders) is built. */
export function buildBreakables() {
  // Redcap Hollow: the bandits' stores between the tents, and by the gate
  propCluster(BANDITS.x, BANDITS.z, 5, 13, 4, ['crate', 'barrel', 'barrel', 'crate']);
  propCluster(BANDITS.x, BANDITS.z, 13, 22, 3, ['crate', 'barrel', 'pot']);
  // the Old Watch: the dead garrison's old stores, mostly pots and crates
  propCluster(RUINS.x, RUINS.z, 4, 17, 4, ['pot', 'pot', 'crate', 'barrel']);
  // the wayside camps
  propCluster(WAYSIDE.cart.x, WAYSIDE.cart.z, 4, 7, 1, ['pot', 'crate']);
  propCluster(WAYSIDE.woodcut.x, WAYSIDE.woodcut.z, 5, 9, 2, ['barrel', 'crate', 'pot']);
  propCluster(WAYSIDE.waystation.x, WAYSIDE.waystation.z, 5, 9, 1, ['pot', 'pot', 'barrel']);
  propCluster(WAYSIDE.hermit.x, WAYSIDE.hermit.z, 3, 6, 1, ['pot']);
  // Ravenhold's courtyard: a garrison's supplies, long abandoned
  propCluster(CASTLE.x, CASTLE.z, 8, 27, 5, ['barrel', 'crate', 'crate', 'pot']);
  // Millbrook: pots and barrels by the cottages
  propCluster(HAMLET.x, HAMLET.z, 8, 20, 3, ['pot', 'barrel', 'pot', 'crate']);
}
