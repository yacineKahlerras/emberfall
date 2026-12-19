// Building a character's body: one skinned mesh per material, the right body type for the look, and a cape.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Look } from '../humanoid';
import { BodyKit } from './kit';
import { addRim } from './rim';
import type { Rig } from './types';
import { buildPersonBody } from './person';
import { buildSkeletonBody } from './skeleton';
import { buildTreantBody } from './treant';
import { buildGolemBody } from './golem';

/**
 * Builds a stylized character as ONE skinned mesh per material.
 *
 * Every part (thigh, sleeve, ear, buckle...) is placed on a bone in bind pose.
 * Parts that cross a joint (thigh -> knee, forearm -> elbow, waist -> hips)
 * get blended skin weights, so elbows and knees bend smoothly instead of
 * looking like separate robot segments.
 */
export function buildBody(look: Look, rig: Rig) {
  const kit = new BodyKit();
  const isGolem = !!look.bulky,
    isSkeleton = !!look.bony;
  const matte = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: isGolem ? 0.95 : 0.75,
    flatShading: isGolem,
  });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.8 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  addRim(matte, isGolem ? 0.25 : 0.4);
  addRim(metal, 0.3);
  const materials = { matte, metal, glow, cloth: matte };

  if (look.treant) buildTreantBody(kit, look, rig);
  else if (isGolem) buildGolemBody(kit, look, rig);
  else if (isSkeleton) buildSkeletonBody(kit, look, rig);
  else buildPersonBody(kit, look, rig);

  kit.build(rig.root, materials);
  glow.color.setScalar(3.5);

  let cape: THREE.Group | null = null;
  if (look.cape !== undefined) {
    cape = new THREE.Group();
    cape.position.set(0, 0.56, -0.15);
    rig.torso.add(cape);
    const capeGeometry = new THREE.PlaneGeometry(0.5, 1.02, 6, 12);
    const positions = capeGeometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i);
      const down = 0.5 - y;
      // wraps around the back, flares out, with soft vertical folds
      positions.setZ(i, -x * x * 0.8 - down * 0.05 - Math.cos(x * 26) * 0.012 * down);
      positions.setX(i, x * (1 + down * 0.4));
    }
    capeGeometry.translate(0, -0.5, 0);
    capeGeometry.computeVertexNormals();
    const capeMaterial = new THREE.MeshStandardMaterial({ color: look.cape, roughness: 0.85, side: THREE.DoubleSide });
    addRim(capeMaterial, 0.35);
    const mesh = new THREE.Mesh(capeGeometry, capeMaterial);
    mesh.castShadow = true;
    cape.add(mesh);
    // gold clasps at the shoulders
    // (both in one mesh: one draw call)
    const clasps = mergeGeometries(
      [-1, 1].map((side) => new THREE.SphereGeometry(0.04, 10, 8).translate(side * 0.2, 0.0, 0.04)),
    )!;
    cape.add(
      new THREE.Mesh(clasps, new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.3 })),
    );
  }
  return {
    glow,
    materials: [
      matte,
      metal,
      ...(cape ? [(cape.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial] : []),
    ],
    cape,
  };
}
