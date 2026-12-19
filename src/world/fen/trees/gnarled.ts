/** Shape of a gnarled dead oak: twisting trunk, clawing roots, crooked forking limbs, fungus, moss. */

import * as THREE from 'three';
import { shadeByHeight } from '../../../core/batch';
import { jitterColors, limbGeometry, mergeParts, paint, strandGeometry } from '../geo';
import { BARK, BARK_DARK, MOSS_DARK, MOSS_LIGHT } from './palette';
import { seededRandom, type SeededRandom } from './seeded';

/** Trunk radius at each joint, from the ground up. */
const TRUNK_RADII = [0.46, 0.38, 0.3, 0.22, 0.15];

// twisting trunk: offset segments with knots at the joints
function addTrunk(random: SeededRandom, parts: THREE.BufferGeometry[], seed: number) {
  const height = random.range(3.8, 4.8);
  const joints: THREE.Vector3[] = [new THREE.Vector3(0, -0.8, 0)];
  let offsetX = 0,
    offsetZ = 0;
  for (let i = 1; i <= 4; i++) {
    offsetX += random.range(-0.32, 0.32) + 0.05;
    offsetZ += random.range(-0.32, 0.32);
    joints.push(new THREE.Vector3(offsetX, -0.8 + ((height + 0.8) * i) / 4, offsetZ));
  }
  const radii = TRUNK_RADII;
  for (let i = 0; i < 4; i++) {
    parts.push(jitterColors(limbGeometry(joints[i], joints[i + 1], radii[i], radii[i + 1], BARK, 7), 0.2, seed + i));
    if (i > 0)
      parts.push(
        paint(
          new THREE.DodecahedronGeometry(radii[i] * 1.12, 0).translate(joints[i].x, joints[i].y, joints[i].z),
          BARK_DARK,
        ),
      );
  }
  return joints;
}

// buttress roots clawing into the mud
function addRoots(random: SeededRandom, parts: THREE.BufferGeometry[]) {
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + random.range(0, 0.8);
    parts.push(
      limbGeometry(
        new THREE.Vector3(Math.cos(angle) * 0.2, 0.45, Math.sin(angle) * 0.2),
        new THREE.Vector3(Math.cos(angle) * random.range(1.0, 1.6), -0.35, Math.sin(angle) * random.range(1.0, 1.6)),
        0.22,
        0.05,
        BARK_DARK,
        5,
      ),
    );
  }
}

// forking limbs, crooked and thinning; returns the branch tips
function addLimbs(random: SeededRandom, parts: THREE.BufferGeometry[], joints: THREE.Vector3[]) {
  const tips: THREE.Vector3[] = [];
  const grow = (start: THREE.Vector3, direction: THREE.Vector3, length: number, radius: number, depth: number) => {
    const end = start.clone().addScaledVector(direction, length);
    parts.push(limbGeometry(start, end, radius, radius * 0.62, BARK, depth > 1 ? 6 : 4));
    if (depth === 0) {
      tips.push(end);
      return;
    }
    const forks = depth > 1 ? 2 : random.next() < 0.5 ? 2 : 3;
    for (let i = 0; i < forks; i++) {
      const side = new THREE.Vector3(random.range(-1, 1), 0, random.range(-1, 1))
        .normalize()
        .multiplyScalar(random.range(0.45, 0.9));
      const forkDirection = direction
        .clone()
        .add(side)
        .add(new THREE.Vector3(0, random.range(-0.25, 0.35), 0))
        .normalize();
      grow(end, forkDirection, length * random.range(0.6, 0.78), radius * 0.62, depth - 1);
    }
    if (depth === 1) tips.push(end);
  };
  const limbCount = 3 + Math.floor(random.next() * 2);
  for (let i = 0; i < limbCount; i++) {
    const angle = (i / limbCount) * Math.PI * 2 + random.range(0, 1);
    const from = joints[3 + (i % 2)].clone();
    grow(
      from,
      new THREE.Vector3(Math.cos(angle), random.range(0.5, 1.1), Math.sin(angle)).normalize(),
      random.range(1.3, 1.9),
      0.13,
      2 + (i % 2),
    );
  }
  return tips;
}

// bracket fungus shelves on the trunk
function addFungus(random: SeededRandom, parts: THREE.BufferGeometry[], joints: THREE.Vector3[]) {
  for (let i = 0; i < 3; i++) {
    const heightFraction = random.range(0.15, 0.6),
      segment = Math.floor(heightFraction * 4);
    const position = joints[segment].clone().lerp(joints[segment + 1], heightFraction * 4 - segment);
    const angle = random.range(0, Math.PI * 2),
      trunkRadius = TRUNK_RADII[segment] * 0.95;
    const shelf = new THREE.CylinderGeometry(0.2, 0.17, 0.05, 8, 1, false, -Math.PI / 2, Math.PI).rotateY(-angle);
    parts.push(
      paint(
        shelf.translate(
          position.x + Math.cos(angle) * trunkRadius,
          position.y,
          position.z + Math.sin(angle) * trunkRadius,
        ),
        0xb3a688,
      ),
    );
  }
}

export function gnarledGeometry(seed: number, isMossy: boolean) {
  const random = seededRandom(seed * 977 + 13);
  const parts: THREE.BufferGeometry[] = [];
  const joints = addTrunk(random, parts, seed);
  addRoots(random, parts);
  const tips = addLimbs(random, parts, joints);
  addFungus(random, parts, joints);
  // a dark hollow
  parts.push(
    paint(
      new THREE.SphereGeometry(0.16, 6, 4)
        .scale(0.8, 1.3, 0.5)
        .translate(joints[1].x + TRUNK_RADII[1] * 0.85, joints[1].y + 0.3, joints[1].z),
      0x15110e,
    ),
  );
  // grey beards of moss hanging from the limbs
  if (isMossy) {
    tips.forEach((tip, i) => {
      if (random.next() < 0.45 || tip.y < 2.6) return;
      parts.push(
        strandGeometry(
          tip,
          Math.min(random.range(0.9, 2.2), tip.y - 0.6),
          random.range(0.12, 0.22),
          MOSS_LIGHT,
          MOSS_DARK,
          seed * 3 + i,
        ),
      );
    });
  }
  return shadeByHeight(mergeParts(parts), -0.5, 5, 0.6, 1.08);
}
