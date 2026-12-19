/** Where songbirds sit: perches found on roofs and short-grass ground, and landing a bird on one. */
import * as THREE from 'three';
import { RAPIER, world } from '../../core/physics';
import { WORLD_SIZE, heightAt } from '../layout';
import { groundMap } from '../terrain';
import { flocks, type Bird } from './bird-flocks';

/** Grass density (0..1) from the baked ground map. */
function grassDensityAt(x: number, z: number) {
  const texture = groundMap.value;
  if (!texture) return 1;
  const size = texture.image.width,
    data = texture.image.data as Float32Array;
  const column = Math.round((x / WORLD_SIZE + 0.5) * (size - 1)),
    row = Math.round((z / WORLD_SIZE + 0.5) * (size - 1));
  return column < 0 || row < 0 || column >= size || row >= size ? 1 : data[(row * size + column) * 4 + 1];
}

/** Find perches: roof ridges and wall tops by casting rays down onto the physics world, plus open ground. */
export function findPerches() {
  const ray = new RAPIER.Ray({ x: 0, y: 80, z: 0 }, { x: 0, y: -1, z: 0 });
  for (const flock of flocks) {
    const roofPerches: THREE.Vector3[] = [],
      groundPerches: THREE.Vector3[] = [];
    for (let attempt = 0; attempt < 400 && (roofPerches.length < 8 || groundPerches.length < 6); attempt++) {
      const angle = Math.random() * Math.PI * 2,
        distance = Math.sqrt(Math.random()) * flock.radius;
      const x = flock.centerX + Math.cos(angle) * distance,
        z = flock.centerZ + Math.sin(angle) * distance;
      const groundY = heightAt(x, z);
      ray.origin = { x, y: groundY + 40, z };
      const hit = world.castRay(ray, 60, true);
      const y = hit ? groundY + 40 - hit.timeOfImpact : groundY;
      if (y - groundY > 2.6 && roofPerches.length < 8) roofPerches.push(new THREE.Vector3(x, y, z));
      // ground perches only where the grass is short (paths, yards, the square): in a meadow they'd vanish
      else if (Math.abs(y - groundY) < 0.15 && groundPerches.length < 6 && grassDensityAt(x, z) < 0.25)
        groundPerches.push(new THREE.Vector3(x, groundY, z));
    }
    flock.perches = [...roofPerches, ...groundPerches];
    if (!flock.perches.length)
      flock.perches.push(new THREE.Vector3(flock.centerX, heightAt(flock.centerX, flock.centerZ), flock.centerZ));
    // start the flock sitting on one perch, spread a little
    const perch = flock.perches[Math.floor(Math.random() * flock.perches.length)];
    for (const bird of flock.birds) landBird(bird, perch);
  }
}
export function landBird(bird: Bird, perch: THREE.Vector3) {
  const angle = Math.random() * 6.28,
    radius = Math.random() * 0.9;
  bird.x = perch.x + Math.cos(angle) * radius;
  bird.z = perch.z + Math.sin(angle) * radius;
  // roofs slope: sit where the ray hit (close to the ridge); ground: on the terrain
  bird.y = perch.y > heightAt(perch.x, perch.z) + 1 ? perch.y : heightAt(bird.x, bird.z);
  bird.flying = 0;
}
