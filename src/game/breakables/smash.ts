// Smashing a prop: hide it, burst it into pieces along the blow, puff dust, play the sound and drop its loot.
import * as THREE from 'three';
import { sfx3d } from '../../core/audio';
import { fx } from '../fx';
import type { HitInfo } from '../state';
import { dropGold, dropPickup } from '../combat';
import { setPropPlaced } from './props';
import { throwShard, setShardLandingSound } from './shards';
import { effectRandom, randomBetween } from './random';
import type { Prop } from './types';

// ---------- smashing ----------
const WOOD = new THREE.Color(0xa57a48),
  WOOD_DARK = new THREE.Color(0x6a4729),
  STAVE = new THREE.Color(0x87552b),
  HOOP = new THREE.Color(0x34343a),
  CLAY = new THREE.Color(0xb0603a),
  CLAY_INSIDE = new THREE.Color(0x5a3020),
  BAND = new THREE.Color(0xd9a46a);
const DUST = new THREE.Color(0.62, 0.52, 0.4),
  CLAY_DUST = new THREE.Color(0.72, 0.5, 0.36);
const blowDirection = new THREE.Vector3(),
  effectAt = new THREE.Vector3(),
  pieceColor = new THREE.Color();

/**
 * Throw `count` pieces out of a prop: sizes are [min, max] ranges per axis (thinnest in sizeZ), colours
 * cycle through `colors`, and `push` throws them along the blow.
 */
function burstPieces(
  prop: Prop,
  count: number,
  push: number,
  sizeX: [number, number],
  sizeY: [number, number],
  sizeZ: [number, number],
  colors: THREE.Color[],
  maxHeight: number,
) {
  for (let i = 0; i < count; i++) {
    const angle = effectRandom() * 6.28,
      radius = randomBetween(0.05, prop.radius * 0.8);
    const offsetX = Math.cos(angle) * radius,
      offsetZ = Math.sin(angle) * radius;
    const outSpeed = randomBetween(1.5, 4);
    pieceColor.copy(colors[i % colors.length]).multiplyScalar(randomBetween(0.8, 1.15));
    throwShard(
      prop.x + offsetX,
      prop.y + randomBetween(0.1, maxHeight) * prop.scale,
      prop.z + offsetZ,
      Math.cos(angle) * outSpeed + blowDirection.x * push * randomBetween(0.4, 1),
      randomBetween(3, 7),
      Math.sin(angle) * outSpeed + blowDirection.z * push * randomBetween(0.4, 1),
      randomBetween(sizeX[0], sizeX[1]) * prop.scale,
      randomBetween(sizeY[0], sizeY[1]) * prop.scale,
      randomBetween(sizeZ[0], sizeZ[1]) * prop.scale,
      pieceColor,
      randomBetween(4.5, 7),
    );
  }
}

export function smash(prop: Prop, info: HitInfo) {
  if (prop.broken) return;
  prop.broken = true;
  prop.brokenTime = 0;
  setPropPlaced(prop, false);
  blowDirection.copy(info.dir).setY(0);
  if (blowDirection.lengthSq() < 1e-4) blowDirection.set(0, 0, 1);
  blowDirection.normalize();
  const push = 2.5 + info.knock * 0.35;
  effectAt.set(prop.x, prop.y + prop.height * 0.5, prop.z);
  setShardLandingSound(prop.kind === 'pot' ? 2 : 1);
  if (prop.kind === 'crate') {
    burstPieces(prop, 8, push, [0.55, 0.8], [0.1, 0.15], [0.025, 0.04], [WOOD, WOOD, WOOD_DARK], 0.75);
    burstPieces(prop, 4, push, [0.07, 0.1], [0.5, 0.8], [0.06, 0.08], [WOOD_DARK], 0.6);
    burstPieces(prop, 8, push * 1.3, [0.04, 0.12], [0.08, 0.22], [0.02, 0.03], [WOOD, WOOD_DARK], 0.7);
    fx.dust(effectAt.setY(prop.y + 0.2), 8, DUST);
    sfx3d('splinter', effectAt, false);
  } else if (prop.kind === 'barrel') {
    burstPieces(prop, 10, push, [0.13, 0.17], [0.7, 0.95], [0.035, 0.05], [STAVE, STAVE, WOOD_DARK], 0.6);
    burstPieces(prop, 3, push * 0.7, [0.4, 0.55], [0.06, 0.08], [0.025, 0.035], [HOOP], 0.9);
    burstPieces(prop, 6, push * 1.3, [0.04, 0.12], [0.08, 0.2], [0.02, 0.03], [STAVE], 0.7);
    fx.dust(effectAt.setY(prop.y + 0.2), 8, DUST);
    sfx3d('splinter', effectAt, true);
  } else {
    burstPieces(prop, 14, push * 0.9, [0.1, 0.2], [0.1, 0.2], [0.02, 0.03], [CLAY, CLAY, CLAY_INSIDE, BAND], 0.6);
    burstPieces(prop, 8, push * 1.4, [0.03, 0.07], [0.03, 0.07], [0.02, 0.03], [CLAY, CLAY_INSIDE], 0.5);
    fx.dust(effectAt.setY(prop.y + 0.15), 6, CLAY_DUST);
    sfx3d('shatter', effectAt);
  }
  setShardLandingSound(0);
  // what was inside
  const roll = effectRandom();
  effectAt.set(prop.x, prop.y, prop.z);
  if (roll < 0.3) dropGold(effectAt, 2 + Math.floor(effectRandom() * (prop.kind === 'pot' ? 6 : 10)));
  else if (roll < 0.45) dropPickup(effectAt, 'heal', 15);
  else if (roll < (prop.kind === 'pot' ? 0.52 : 0.48)) dropPickup(effectAt, 'potion', 1);
}
