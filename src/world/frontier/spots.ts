import * as THREE from 'three';

/**
 * Gameplay anchors in the frontier locations, filled in by buildFrontier().
 * Every point is in world space with y on the ground (or on the platform / ledge it stands on).
 * Yaws follow three's rotation.y: atan2(dx, dz) of the facing direction.
 */
export const frontierSpots = {
  /** Millbrook: where the merchant stands, behind the market stall, facing the yard. */
  merchant: new THREE.Vector3(),
  merchantYaw: 0,
  /** Millbrook: wander points for villagers around the yard. */
  villagers: [] as THREE.Vector3[],
  /** Millbrook: centre of the yard, a clear ~5 m circle for a shrine. */
  hamletShrine: new THREE.Vector3(),
  /** Redcap Hollow: the central campfire. */
  banditFire: new THREE.Vector3(),
  /** Redcap Hollow: standing spots inside the stockade. */
  banditPosts: [] as THREE.Vector3[],
  /** Redcap Hollow: archer spots on the watch platforms (y = platform floor). */
  banditPlatforms: [] as THREE.Vector3[],
  /** Redcap Hollow: in front of the chief's tent. */
  chiefSpot: new THREE.Vector3(),
  /** Redcap Hollow: inside the chief's tent, at the back. */
  banditChest: new THREE.Vector3(),
  banditChestYaw: 0,
  /** Redcap Hollow: inside the cage (a prisoner can stand here). */
  prisoner: new THREE.Vector3(),
  /** The Old Watch: standing spots around the ruined tower. */
  ruinsPosts: [] as THREE.Vector3[],
  /** The Old Watch: the high ledge inside the tower, reachable by the stair (y = ledge floor). */
  ruinsLedge: null as THREE.Vector3 | null,
  /** The Ninefold Stones: on the ground beside the altar (the altar itself is at stonesAltar). */
  stonesCenter: new THREE.Vector3(),
  /** The Ninefold Stones: top surface of the altar slab. */
  stonesAltar: new THREE.Vector3(),
};
