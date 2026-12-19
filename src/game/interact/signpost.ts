// Wooden signposts the player can read.
import * as THREE from 'three';
import { cullable } from '../../core/cull';
import { scene } from '../../core/engine';
import { heightAt } from '../../world/layout';
import { staticMerge } from '../../actors/merge';
import { interactables } from './registry';
import { interactHandlers } from './handlers';
import { woodMaterial, darkWoodMaterial } from './materials';

/** Wooden signpost you can read. */
export function buildSignpost(x: number, z: number, rotY: number, text: string) {
  const y = heightAt(x, z);
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), darkWoodMaterial);
  post.position.y = 1.1;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 0.06), woodMaterial);
  board.position.set(0.3, 1.7, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.25, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.3), woodMaterial);
  tip.position.set(0.97, 1.7, 0);
  group.add(post, board, tip);
  group.traverse((object) => {
    object.castShadow = true;
  });
  staticMerge(group);
  scene.add(group);
  cullable(group);
  interactables.push({
    pos: new THREE.Vector3(x, y, z),
    radius: 2,
    label: 'Read sign',
    enabled: true,
    use() {
      interactHandlers.onRead?.(text);
    },
  });
}
