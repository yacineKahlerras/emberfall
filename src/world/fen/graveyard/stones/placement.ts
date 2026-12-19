/** Placing grave markers: per-kind instance lists, colliders, cleared turf, crow perches and random tilts. */

import * as THREE from 'three';
import { localToWorld } from '../../../../core/math';
import { staticBox } from '../../../../core/physics';
import { GRASS_CLEAR } from '../../../layout';
import { groundY, ignoreCam, rand, randRange } from '../../common';
import { MARKER_SIZES, type StoneKind } from './kinds';

export const instancesByKind = new Map<StoneKind, { matrices: THREE.Matrix4[]; colors: THREE.Color[] }>();
/** Tops of the markers, where crows may settle. */
export const markerPerches: THREE.Vector3[] = [];

/**
 * Place a marker at (x, z) facing rotY (its front, local +Z), scaled `scale`.
 * tilt: [pitch, roll] in radians (a listing stone); sink: how far it has settled into the ground.
 */
export function placeMarker(
  kind: StoneKind,
  x: number,
  z: number,
  rotY: number,
  scale = 1,
  tilt: [number, number] = [0, 0],
  sink = 0,
) {
  const y = groundY(x, z) - 0.04 - sink;
  // sit on the lowest corner of the footprint so slopes never leave a stone floating
  const [halfX, halfY, halfZ] = MARKER_SIZES[kind].halfExtents;
  let lowestY = y;
  for (const [localX, localZ] of [
    [-halfX, -halfZ],
    [halfX, -halfZ],
    [-halfX, halfZ],
    [halfX, halfZ],
  ]) {
    const [cornerX, cornerZ] = localToWorld(x, z, rotY)(localX * scale, localZ * scale);
    lowestY = Math.min(lowestY, groundY(cornerX, cornerZ) - 0.04 - sink);
  }
  const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], rotY, tilt[1], 'YXZ'));
  if (!instancesByKind.has(kind)) instancesByKind.set(kind, { matrices: [], colors: [] });
  const instances = instancesByKind.get(kind)!;
  instances.matrices.push(
    new THREE.Matrix4().compose(new THREE.Vector3(x, lowestY, z), rotation, new THREE.Vector3(scale, scale, scale)),
  );
  // each stone its own shade: a touch warmer, cooler, paler or darker
  const brightness = randRange(0.82, 1.08);
  instances.colors.push(
    new THREE.Color(brightness * randRange(0.96, 1.04), brightness, brightness * randRange(0.93, 1.03)),
  );
  if (kind !== 'shard') {
    const up = new THREE.Vector3(0, halfY * scale, 0).applyQuaternion(rotation);
    ignoreCam(staticBox(x + up.x, lowestY + up.y, z + up.z, halfX * scale, halfY * scale, halfZ * scale, rotation));
    // the turf is kept short around a marker so it stands clear of the grass
    GRASS_CLEAR.push({ x, z, r: Math.max(1.1, Math.max(halfX, halfZ) * scale + 0.75) });
  }
  if (MARKER_SIZES[kind].isPerch && Math.abs(tilt[0]) < 0.12 && Math.abs(tilt[1]) < 0.12) {
    const top = new THREE.Vector3(0, MARKER_SIZES[kind].topHeight * scale, 0).applyQuaternion(rotation);
    markerPerches.push(new THREE.Vector3(x + top.x, lowestY + top.y, z + top.z));
  }
  return lowestY;
}

/** The ordinary scatter of tilts: most stand true, some list, a few lean badly. */
export function randomTilt(kind: StoneKind): [number, number] {
  if (kind === 'obelisk' || kind === 'vault' || kind === 'chest' || kind === 'pedestal')
    return [randRange(-0.015, 0.015), randRange(-0.015, 0.015)];
  const roll = rand();
  if (roll < 0.62) return [randRange(-0.04, 0.04), randRange(-0.04, 0.04)];
  if (roll < 0.88) return [randRange(-0.12, 0.1), randRange(-0.1, 0.1)];
  return [randRange(0.2, 0.3) * (rand() < 0.6 ? -1 : 1), randRange(-0.12, 0.12)];
}
