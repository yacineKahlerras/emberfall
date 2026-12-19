import * as THREE from 'three';
import { staticBox, staticCylinder, cameraIgnoredColliders } from '../../core/physics';
import { range, rng } from '../../core/math';
import { FOREST_E, FOREST_W, FOREST_S, PINES_W, heightAt } from '../layout';
import { reserve, isFree } from './spots';
import { isOpenGround } from './open-ground';
import { bushGeometry, fernGeometry, logGeometry, stumpGeometry } from './ground-cover-geometry';
import { addInstancedChunks } from './instancing';
import type { NatureMaterials } from './materials';

/** Undergrowth: bushes, ferns, fallen logs, stumps. Solid things get colliders (the camera ignores them). */
export function growUndergrowth(materials: NatureMaterials) {
  const matrix = new THREE.Matrix4(),
    up = new THREE.Vector3(0, 1, 0);
  const bushesByShape: THREE.Matrix4[][] = [[], []],
    ferns: THREE.Matrix4[] = [],
    logs: THREE.Matrix4[] = [],
    stumps: THREE.Matrix4[] = [];
  /** Add one randomly turned, slightly stretched instance at (x, z); returns its yaw. */
  const scatter = (x: number, z: number, list: THREE.Matrix4[], scale: number, yOffset = 0) => {
    const yaw = rng() * 6.28;
    matrix.compose(
      new THREE.Vector3(x, heightAt(x, z) + yOffset, z),
      new THREE.Quaternion().setFromAxisAngle(up, yaw),
      new THREE.Vector3(scale, scale * range(0.8, 1.2), scale),
    );
    list.push(matrix.clone());
    return yaw;
  };
  const makeSolid = (collider: { handle: number }) => cameraIgnoredColliders.add(collider.handle);
  for (const forest of [FOREST_W, FOREST_E, FOREST_S, PINES_W]) {
    for (let i = 0; i < (forest === FOREST_W || forest === FOREST_E ? 700 : 420); i++) {
      const angle = rng() * Math.PI * 2,
        distance = Math.sqrt(rng()) * (forest.r + 8);
      const x = forest.x + Math.cos(angle) * distance,
        z = forest.z + Math.sin(angle) * distance;
      if (!isOpenGround(x, z) || !isFree(x, z, 0.6)) continue;
      const roll = rng(),
        y = heightAt(x, z);
      if (roll < 0.55) scatter(x, z, ferns, range(0.8, 1.5));
      else if (roll < 0.85) {
        const scale = range(0.7, 1.3);
        scatter(x, z, bushesByShape[i % 2], scale);
        makeSolid(staticCylinder(x, y + 0.5, z, 0.5, 0.6 * scale));
        reserve(x, z, 0.9 * scale);
      } else if (roll < 0.93) {
        const scale = range(0.7, 1.1);
        const yaw = scatter(x, z, logs, scale, 0.2);
        makeSolid(
          staticBox(
            x,
            y + 0.25,
            z,
            2 * scale,
            0.32 * scale,
            0.34 * scale,
            new THREE.Quaternion().setFromAxisAngle(up, yaw),
          ),
        );
        reserve(x, z, 2);
      } else {
        const scale = range(0.8, 1.2);
        scatter(x, z, stumps, scale);
        makeSolid(staticCylinder(x, y + 0.3, z, 0.3, 0.45 * scale));
        reserve(x, z, 0.6);
      }
    }
  }
  for (let i = 0; i < 1400; i++) {
    const x = range(-290, 290),
      z = range(-290, 290);
    if (!isOpenGround(x, z) || !isFree(x, z, 1.2)) continue;
    const scale = range(0.6, 1.2);
    scatter(x, z, bushesByShape[i % 2], scale);
    makeSolid(staticCylinder(x, heightAt(x, z) + 0.5, z, 0.5, 0.6 * scale));
    reserve(x, z, 0.8);
  }
  addInstancedChunks(bushGeometry(1), materials.bush, bushesByShape[0], undefined, false);
  addInstancedChunks(bushGeometry(2), materials.bush, bushesByShape[1], undefined, false);
  addInstancedChunks(fernGeometry(), materials.plant, ferns, undefined, false);
  addInstancedChunks(logGeometry(), materials.solid, logs);
  addInstancedChunks(stumpGeometry(), materials.solid, stumps);
}
