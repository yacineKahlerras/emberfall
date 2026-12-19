// A building's local frame: helpers that place batched boxes, colliders and meshes in the building's own
// coordinates (lx along its width, lz along its depth, +Z towards the door), rotated into the world.
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { staticBox } from '../../core/physics';

export type LocalFrame = ReturnType<typeof localFrame>;

export function localFrame(x: number, z: number, rot: number) {
  const cos = Math.cos(rot),
    sin = Math.sin(rot);
  /** Local (lx, lz) to world [x, z]. */
  const toWorld = (lx: number, lz: number): [number, number] => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
  const box = (
    w: number,
    h: number,
    d: number,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
    glow = false,
    ry = 0,
  ) => {
    const [px, pz] = toWorld(lx, lz);
    batch.box(w, h, d, color, px, y, pz, rot + ry, glow);
  };
  /** A box that also blocks movement. */
  const solid = (
    w: number,
    h: number,
    d: number,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
  ) => {
    box(w, h, d, color, lx, y, lz);
    const [px, pz] = toWorld(lx, lz);
    staticBox(px, y, pz, w / 2, h / 2, d / 2, rotation);
  };
  const add = (
    geometry: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
    localRotation: [number, number, number] = [0, 0, 0],
    glow = false,
  ) => {
    const [px, pz] = toWorld(lx, lz);
    batch.add(
      geometry,
      color,
      { x: px, y, z: pz },
      [localRotation[0], rot + localRotation[1], localRotation[2]],
      undefined,
      glow,
    );
  };
  const cyl = (
    radiusTop: number,
    radiusBottom: number,
    h: number,
    segments: number,
    color: THREE.ColorRepresentation,
    lx: number,
    y: number,
    lz: number,
    glow = false,
  ) => add(new THREE.CylinderGeometry(radiusTop, radiusBottom, h, segments), color, lx, y, lz, [0, 0, 0], glow);
  /** Local (lx, y, lz) to a world-space point. */
  const worldPoint = (lx: number, y: number, lz: number) => {
    const [px, pz] = toWorld(lx, lz);
    return new THREE.Vector3(px, y, pz);
  };
  return { toWorld, rotation, box, solid, add, cyl, worldPoint };
}
