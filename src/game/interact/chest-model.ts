// Builds a treasure chest's model (box, iron bands, hinged lid, lock, hidden glow) and its collider.
import * as THREE from 'three';
import { cullable } from '../../core/cull';
import { scene } from '../../core/engine';
import { staticBox } from '../../core/physics';
import { glowSprite } from '../fx';
import { skinMerge } from '../../actors/merge';
import { woodMaterial, darkWoodMaterial, ironMaterial, goldMaterial } from './materials';

export function buildChestModel(x: number, y: number, z: number, rotY: number) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.65), woodMaterial);
  box.position.y = 0.3;
  group.add(box);
  for (const sx of [-0.36, 0.36]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.57, 0.67), ironMaterial);
    band.position.set(sx, 0.3, 0);
    group.add(band);
  }
  const lid = new THREE.Group();
  lid.position.set(0, 0.57, -0.32);
  const lidMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.33, 0.33, 1.0, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(Math.PI / 2),
    darkWoodMaterial,
  );
  lidMesh.position.set(0, 0, 0.32);
  lidMesh.scale.set(1, 1, 0.55);
  lid.add(lidMesh);
  for (const sx of [-0.36, 0.36]) {
    const lidBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.345, 0.345, 0.08, 12, 1, false, 0, Math.PI)
        .rotateZ(Math.PI / 2)
        .rotateX(Math.PI / 2),
      ironMaterial,
    );
    lidBand.position.set(sx, 0, 0.32);
    lidBand.scale.set(1, 1, 0.55);
    lid.add(lidBand);
  }
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.05), goldMaterial);
  lock.position.set(0, -0.02, 0.66);
  lid.add(lock);
  group.add(lid);
  const glow = glowSprite(new THREE.Color(1.6, 1.1, 0.4), 1.6);
  glow.position.y = 0.6;
  glow.visible = false;
  group.add(glow);
  group.traverse((object) => {
    object.castShadow = object.receiveShadow = true;
  });
  skinMerge(group); // box and swinging lid in one draw call (the lid group is its bone)
  scene.add(group);
  cullable(group);
  staticBox(x, y + 0.3, z, 0.5, 0.3, 0.33, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY));
  return { group, lid, glow };
}
