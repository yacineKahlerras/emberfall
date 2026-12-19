import * as THREE from 'three';
import { Batcher, stoneMaterial } from '../../core/batch';
import { mulberry32 } from '../../core/math';
import { camIgnore } from '../../core/physics';
import { MARSH_WATER, heightAt } from '../layout';

/** Shared bits for the Gloamfen builders. */

export const W = MARSH_WATER;
export const gy = heightAt;

// The fen has its own seeded stream so it neither depends on nor disturbs the rest of the world's rng.
export const rand = mulberry32(0x6f3a91);
export const rr = (a: number, b: number) => a + rand() * (b - a);
export const pickR = <T>(a: readonly T[]) => a[Math.floor(rand() * a.length)];

/** Masonry for the chapel, crypt and headstones (its own batch: the castle's is already built). */
export const fenStone = new Batcher(stoneMaterial);

/** Small props, plants and particles: hidden when the player is far from the fen. */
export const nearGroup = new THREE.Group();
nearGroup.name = 'fen-near';
/** Big silhouettes (water, trees): always visible. */
export const farGroup = new THREE.Group();
farGroup.name = 'fen-far';

export const UP = new THREE.Vector3(0, 1, 0);
export const quatY = (a: number) => new THREE.Quaternion().setFromAxisAngle(UP, a);
export const ignoreCam = (c: { handle: number }) => {
  camIgnore.add(c.handle);
  return c;
};

/** Local (lx, lz) in a frame at (cx, cz) turned by rotY, the same way Batcher turns boxes. */
export function toWorld(cx: number, cz: number, rotY: number, lx: number, lz: number): [number, number] {
  const c = Math.cos(rotY),
    s = Math.sin(rotY);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}

/** Euler (YXZ, as Batcher.add wants) that turns local +X onto the direction a -> b. */
export function alongX(a: THREE.Vector3, b: THREE.Vector3, roll = 0): [number, number, number] {
  const d = b.clone().sub(a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d);
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll));
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  return [e.x, e.y, e.z];
}

/** A box stretched between two points (beams, rafters, planks). */
export function beamGeo(a: THREE.Vector3, b: THREE.Vector3, w: number, h: number) {
  return {
    geo: new THREE.BoxGeometry(a.distanceTo(b), h, w),
    pos: a.clone().add(b).multiplyScalar(0.5),
    rot: alongX(a, b),
  };
}

/** Areas that plants and props keep out of (the boardwalks, the chapel plinth, the graveyard). */
const keepOut: ((x: number, z: number, pad: number) => boolean)[] = [];
export const addKeepOut = (f: (x: number, z: number, pad: number) => boolean) => keepOut.push(f);
export const blocked = (x: number, z: number, pad = 0) => keepOut.some((f) => f(x, z, pad));
