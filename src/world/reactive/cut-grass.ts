import * as THREE from 'three';
import { dropPickup } from '../../game/combat';
import { throwShard, playGrassCutSound } from '../../game/breakables';
import { cutGrass, grassCutAt, grassDensity } from '../terrain';
import { heightAt, inCrypt } from '../layout';
import { random, randomRange } from './shared';

/**
 * Cut grass: a sword swing mows the grass it passes through, clippings flutter off, and now and then
 * a coin or a heal orb was hiding in it. It grows back after about a minute (the mask lives in terrain).
 */

const CLIPPING_GREENS = [
  new THREE.Color(0x5f8a2c),
  new THREE.Color(0x86a83c),
  new THREE.Color(0x3f6a22),
  new THREE.Color(0xa6a848),
];
const clippingColor = new THREE.Color(),
  tempVector = new THREE.Vector3();

/**
 * A blow sweeps through the grass. Arcs of PI or more (spins, novas) mow a circle around the striker,
 * narrower swings mow a disc in front.
 */
export function strikeGrass(origin: THREE.Vector3, facing: number, reach: number, arc: number) {
  if (inCrypt(origin.x, origin.z)) return;
  const groundY = heightAt(origin.x, origin.z);
  if (origin.y - groundY > 1.3) return; // on a roof, a ledge or a bridge
  const facingX = Math.sin(facing),
    facingZ = Math.cos(facing);
  const isWide = arc >= 2.5;
  const radius = isWide ? Math.min(reach * 0.95, 7) : reach * 0.62;
  const centerX = origin.x + (isWide ? 0 : facingX * reach * 0.5),
    centerZ = origin.z + (isWide ? 0 : facingZ * reach * 0.5);
  // how much standing grass is in the swath?
  let liveSamples = 0;
  const SAMPLES = 10;
  for (let i = 0; i < SAMPLES; i++) {
    const angle = (i / SAMPLES) * 6.283,
      distance = i === 0 ? 0 : radius * (i % 2 ? 0.45 : 0.85);
    const x = centerX + Math.cos(angle) * distance,
      z = centerZ + Math.sin(angle) * distance;
    if (grassDensity(x, z) > 0.3 && !grassCutAt(x, z)) liveSamples++;
  }
  if (!liveSamples) return;
  cutGrass(centerX, centerZ, radius);
  // clippings: blade tips flung off along the swing, see-sawing down
  const clippingCount = Math.min(40, liveSamples * (isWide ? 5 : 4));
  const side = random() < 0.5 ? 1 : -1;
  for (let i = 0; i < clippingCount; i++) {
    const angle = random() * 6.283,
      distance = Math.sqrt(random()) * radius;
    const x = centerX + Math.cos(angle) * distance,
      z = centerZ + Math.sin(angle) * distance;
    if (grassDensity(x, z) < 0.3) continue;
    const y = heightAt(x, z) + randomRange(0.15, 0.45);
    let velocityX: number, velocityZ: number;
    if (isWide) {
      velocityX = Math.cos(angle) * randomRange(1.5, 3.5);
      velocityZ = Math.sin(angle) * randomRange(1.5, 3.5);
    } // flung outwards
    else {
      const sideways = side * randomRange(1.5, 3.5);
      velocityX = facingZ * sideways + facingX * randomRange(0.5, 2);
      velocityZ = -facingX * sideways + facingZ * randomRange(0.5, 2);
    } // across the cut
    clippingColor.copy(CLIPPING_GREENS[i % CLIPPING_GREENS.length]).multiplyScalar(randomRange(0.85, 1.15));
    throwShard(
      x,
      y,
      z,
      velocityX,
      randomRange(2, 4.5),
      velocityZ,
      randomRange(0.03, 0.045),
      randomRange(0.16, 0.3),
      0.008,
      clippingColor,
      randomRange(2, 3.2),
      4.5,
      2.2,
      randomRange(0.8, 1.6),
    );
  }
  playGrassCutSound(tempVector.set(centerX, groundY, centerZ), liveSamples / SAMPLES);
  // something was hiding in there
  if (liveSamples >= 4) {
    const roll = random();
    if (roll < 0.05)
      dropPickup(
        tempVector.set(centerX, heightAt(centerX, centerZ) - 0.6, centerZ),
        'gold',
        1 + Math.floor(random() * 3),
      );
    else if (roll < 0.075) dropPickup(tempVector.set(centerX, heightAt(centerX, centerZ) - 0.6, centerZ), 'heal', 10);
  }
}
