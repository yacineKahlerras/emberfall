import * as THREE from 'three';
import { staticBall } from '../../core/physics';
import { range, rng } from '../../core/math';
import { CASTLE, MARSH, KEEP_CLEAR, distanceToCastle, heightAt, edgeRadius } from '../layout';
import { reserve, isFree } from './spots';
import { isOpenGround } from './open-ground';
import { rockGeometry } from './ground-cover-geometry';
import { addInstancedChunks } from './instancing';

/** Scatters mossy rocks (in three shapes, with pebbles around the big ones) over the countryside. */
export function scatterRocks(solidMaterial: THREE.Material) {
  const matrix = new THREE.Matrix4();
  const rocksByShape: THREE.Matrix4[][] = [[], [], []],
    rockTintsByShape: THREE.Color[][] = [[], [], []];
  for (let i = 0; i < 760; i++) {
    const x = range(-320, 320),
      z = range(-320, 320);
    if (!isOpenGround(x, z) && Math.hypot(x, z) < edgeRadius(x, z) - 44) continue;
    if (
      KEEP_CLEAR().some((spot) => Math.hypot(x - spot.x, z - spot.z) < spot.r + 4) ||
      Math.hypot(x - MARSH.x, z - MARSH.z) < MARSH.r * 0.8
    )
      continue;
    if (!isFree(x, z, 1.5) || distanceToCastle(x, z) < CASTLE.half + 8 || heightAt(x, z) > 18) continue;
    const size = range(0.5, 2.2);
    const y = heightAt(x, z);
    matrix.compose(
      new THREE.Vector3(x, y + size * 0.15, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(range(-0.3, 0.3), rng() * 6, range(-0.3, 0.3))),
      new THREE.Vector3(size * range(0.9, 1.4), size * range(0.55, 0.9), size),
    );
    rocksByShape[i % 3].push(matrix.clone());
    rockTintsByShape[i % 3].push(new THREE.Color().setScalar(range(0.8, 1.1)));
    if (size > 0.6) staticBall(x, y + size * 0.2, z, size * 0.8);
    reserve(x, z, size);
    // pebbles around big rocks
    if (size > 1.2)
      for (let pebble = 0; pebble < 3; pebble++) {
        const angle = rng() * 6.28,
          distance = size * range(1.1, 1.6),
          pebbleSize = range(0.15, 0.3);
        const pebbleX = x + Math.cos(angle) * distance,
          pebbleZ = z + Math.sin(angle) * distance;
        matrix.compose(
          new THREE.Vector3(pebbleX, heightAt(pebbleX, pebbleZ), pebbleZ),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rng(), rng() * 6, rng())),
          new THREE.Vector3(pebbleSize, pebbleSize * 0.6, pebbleSize),
        );
        rocksByShape[pebble % 3].push(matrix.clone());
        rockTintsByShape[pebble % 3].push(new THREE.Color().setScalar(range(0.8, 1.05)));
      }
  }
  rocksByShape.forEach((matrices, shape) =>
    addInstancedChunks(rockGeometry(shape * 7 + 1), solidMaterial, matrices, rockTintsByShape[shape]),
  );
}
