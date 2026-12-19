import * as THREE from 'three';
import { scene } from './engine';

/**
 * Distance culling for static props (flames, herbs, shrines, signposts...).
 * three.js walks and culls every node attached to the scene each frame, visible or not, so props far
 * from the player are detached entirely and re-attached when the player comes near.
 */
interface Item {
  obj: THREE.Object3D;
  x: number;
  z: number;
  r: number;
  on: boolean;
}
const items: Item[] = [];
let timer = 0;

export function cullable(obj: THREE.Object3D, range = 85) {
  obj.updateMatrixWorld(true);
  const p = obj.getWorldPosition(new THREE.Vector3());
  items.push({ obj, x: p.x, z: p.z, r: range, on: true });
}

export function updateCulling(dt: number, p: THREE.Vector3) {
  timer -= dt;
  if (timer > 0) return;
  timer = 0.25;
  for (const it of items) {
    const near = Math.abs(it.x - p.x) < it.r && Math.abs(it.z - p.z) < it.r;
    if (near === it.on) continue;
    it.on = near;
    if (near) scene.add(it.obj);
    else it.obj.removeFromParent();
  }
}
