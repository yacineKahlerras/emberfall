// Shared riding state: whether the player is in the saddle, and the mount/dismount move in progress.
import * as THREE from 'three';

/** Player-facing riding state (read by the player, camera and humanoid). */
export const ride = {
  isRiding: false, // the player controls the horse
  seatedBlend: 0, // 0..1 seated blend (eases in while mounting, out while dismounting)
  gallopBlend: 0, // 0..1 gallop weight while ridden (camera fov)
  wantsToDismount: false, // dismount requested at speed: rein in first
  torsoBounce: 0, // rider torso response to the saddle's motion
};

export const isMounted = () => ride.isRiding;

/** A mount or dismount in progress: the rider moves between the ground and the saddle. */
interface MountTransition {
  kind: 'on' | 'off';
  elapsed: number;
  duration: number;
  from: THREE.Vector3;
  startYaw: number;
}
/** internal: the mount/dismount move in progress (null when none). */
export const mountState: { transition: MountTransition | null } = { transition: null };
