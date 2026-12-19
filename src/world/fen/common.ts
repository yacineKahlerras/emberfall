import * as THREE from 'three';
import { Batcher, stoneMaterial } from '../../core/batch';
import { mulberry32 } from '../../core/math';
import { cameraIgnoredColliders } from '../../core/physics';
import { MARSH_WATER, heightAt } from '../layout';

/** Shared bits for the Gloamfen builders. */

export const WATER_LEVEL = MARSH_WATER;
export const groundY = heightAt;

// The fen has its own seeded stream so it neither depends on nor disturbs the rest of the world's rng.
export const rand = mulberry32(0x6f3a91);
export const randRange = (min: number, max: number) => min + rand() * (max - min);
export const randomPick = <T>(items: readonly T[]) => items[Math.floor(rand() * items.length)];

/** Masonry for the chapel, crypt and headstones (its own batch: the castle's is already built). */
export const fenStone = new Batcher(stoneMaterial);

/** Small props, plants and particles: hidden when the player is far from the fen. */
export const nearGroup = new THREE.Group();
nearGroup.name = 'fen-near';
/** Big silhouettes (water, trees): always visible. */
export const farGroup = new THREE.Group();
farGroup.name = 'fen-far';

export const UP_AXIS = new THREE.Vector3(0, 1, 0);
export const yawQuaternion = (yaw: number) => new THREE.Quaternion().setFromAxisAngle(UP_AXIS, yaw);
/** Lets the camera pass through a collider (small props it should not snap in front of). */
export const ignoreCam = (collider: { handle: number }) => {
  cameraIgnoredColliders.add(collider.handle);
  return collider;
};

/** Euler (YXZ, as Batcher.add wants) that turns local +X onto the direction a -> b. */
export function eulerAlongX(a: THREE.Vector3, b: THREE.Vector3, roll = 0): [number, number, number] {
  const direction = b.clone().sub(a).normalize();
  const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), direction);
  if (roll) rotation.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll));
  const euler = new THREE.Euler().setFromQuaternion(rotation, 'YXZ');
  return [euler.x, euler.y, euler.z];
}

/** A box stretched between two points (beams, rafters, planks). */
export function beamGeometry(a: THREE.Vector3, b: THREE.Vector3, width: number, height: number) {
  return {
    geometry: new THREE.BoxGeometry(a.distanceTo(b), height, width),
    position: a.clone().add(b).multiplyScalar(0.5),
    rotation: eulerAlongX(a, b),
  };
}

/** Areas that plants and props keep out of (the boardwalks, the chapel plinth, the graveyard). */
type KeepOutTest = (x: number, z: number, pad: number) => boolean;
const keepOutTests: KeepOutTest[] = [];
export const addKeepOut = (isInside: KeepOutTest) => keepOutTests.push(isInside);
export const isBlocked = (x: number, z: number, pad = 0) => keepOutTests.some((isInside) => isInside(x, z, pad));

/** An InstancedMesh with one instance per matrix (and per-instance colours, if given), its bounds computed. */
export function instancedMeshOf(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: THREE.Matrix4[],
  colors?: THREE.Color[],
) {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((matrix, i) => {
    mesh.setMatrixAt(i, matrix);
    if (colors) mesh.setColorAt(i, colors[i]);
  });
  mesh.computeBoundingSphere();
  return mesh;
}
