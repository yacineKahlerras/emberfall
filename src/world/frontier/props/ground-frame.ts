// Placement helpers: ground height under a prop, local-to-world frames and facing yaws.
import * as THREE from 'three';
import { heightAt } from '../../layout';

export const UP = new THREE.Vector3(0, 1, 0);
export const yawQuaternion = (yaw: number) => new THREE.Quaternion().setFromAxisAngle(UP, yaw);
export const groundHeight = (x: number, z: number) => heightAt(x, z);
/** Lowest terrain under a footprint (so a base never floats on a slope). */
export function lowestGroundUnder(x: number, z: number, radius: number) {
  let lowest = heightAt(x, z);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    lowest = Math.min(lowest, heightAt(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius));
  }
  return lowest;
}

/** Local frame: local +Z is the facing direction (yaw = atan2(dx, dz), like three's rotation.y). */
export function localToWorld(x: number, z: number, rot: number) {
  const cosYaw = Math.cos(rot),
    sinYaw = Math.sin(rot);
  return (lx: number, lz: number): [number, number] => [x + lx * cosYaw + lz * sinYaw, z - lx * sinYaw + lz * cosYaw];
}
/** Yaw that makes local +Z face from (x,z) toward (tx,tz). */
export const yawToward = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);
/** Yaw that lays a box's local X along the segment a -> b. */
export const yawAlong = (ax: number, az: number, bx: number, bz: number) => Math.atan2(-(bz - az), bx - ax);
