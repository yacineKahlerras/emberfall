import * as THREE from 'three';
import { scene } from './engine';

/**
 * Distance culling for static props (flames, herbs, shrines, signposts...).
 * three.js walks and culls every node attached to the scene each frame, visible or not, so props far
 * from the player are detached entirely and re-attached when the player comes near.
 */
interface CullableProp {
  object: THREE.Object3D;
  x: number;
  z: number;
  range: number;
  isAttached: boolean;
}
const props: CullableProp[] = [];
let recheckTimer = 0;

export function cullable(obj: THREE.Object3D, range = 85) {
  obj.updateMatrixWorld(true);
  const worldPosition = obj.getWorldPosition(new THREE.Vector3());
  props.push({ object: obj, x: worldPosition.x, z: worldPosition.z, range, isAttached: true });
}

export function updateCulling(dt: number, playerPosition: THREE.Vector3) {
  recheckTimer -= dt;
  if (recheckTimer > 0) return;
  recheckTimer = 0.25;
  for (const prop of props) {
    const isNear = Math.abs(prop.x - playerPosition.x) < prop.range && Math.abs(prop.z - playerPosition.z) < prop.range;
    if (isNear === prop.isAttached) continue;
    prop.isAttached = isNear;
    if (isNear) scene.add(prop.object);
    else prop.object.removeFromParent();
  }
}
