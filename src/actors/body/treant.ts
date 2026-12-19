// The treant boss: a walking tree of twisted bark limbs, moss and leaves, with a glowing heart and eyes.
import * as THREE from 'three';
import type { Look } from '../humanoid';
import type { BodyKit } from './kit';
import type { Rig } from './types';
import { cachedGeometry, shapes } from './shapes';

/** Gnarled bark limb: a tapered capsule with lumpy ridges. */
const barkLimbGeometry = (radius: number, length: number, seed: number) =>
  cachedGeometry(`bark${radius}_${length}_${seed}`, () => {
    const geometry = new THREE.CylinderGeometry(radius * 0.8, radius, length, 9, 6);
    const positions = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        z = positions.getZ(i);
      const angle = Math.atan2(z, x);
      // vertical ridges, knots, and a slow twist
      const factor = 1 + Math.sin(angle * 7 + y * 3 + seed) * 0.09 + Math.sin(angle * 3 - y * 9 + seed * 2) * 0.06;
      const twist = y * 0.6;
      const bulgedX = x * factor,
        bulgedZ = z * factor;
      positions.setXYZ(
        i,
        bulgedX * Math.cos(twist) - bulgedZ * Math.sin(twist),
        y,
        bulgedX * Math.sin(twist) + bulgedZ * Math.cos(twist),
      );
    }
    geometry.computeVertexNormals();
    return geometry;
  });
export function buildTreantBody(kit: BodyKit, look: Look, rig: Rig) {
  const barkColor = look.skin,
    barkAccent = look.shirt,
    rootColor = look.pants,
    mossColor = 0x5a7a2e,
    leafColor = 0x4f8a2e,
    leafLight = 0x6aa83a,
    leafDark = 0x3c6e24;
  const glowColor = look.eyes ?? 0xa8ff5a;
  // root mass at the hips
  kit.add(rig.hips, barkLimbGeometry(0.3, 0.35, 1), barkColor, 'matte', [0, 0.02, 0], [0, 0, 0], [1.2, 1, 1]);
  for (let i = 0; i < 5; i++)
    kit.add(
      rig.hips,
      barkLimbGeometry(0.07, 0.4, i),
      rootColor,
      'matte',
      [Math.cos(i * 1.3) * 0.22, -0.08, Math.sin(i * 1.3) * 0.18],
      [Math.sin(i * 1.3) * 0.6, 0, -Math.cos(i * 1.3) * 0.6],
    );
  // legs: twisted trunks that end in splayed roots
  for (const [leg, knee, foot, seed] of [
    [rig.legR, rig.kneeR, rig.footR, 2],
    [rig.legL, rig.kneeL, rig.footL, 3],
  ] as const) {
    kit.add(leg, barkLimbGeometry(0.14, 0.46, seed), barkColor, 'matte', [0, -0.21, 0], [0, seed, 0], [1, 1, 1], {
      to: knee,
      from: -0.4,
      until: -0.47,
    });
    kit.add(knee, shapes.sphere(0.12, 8, 6), barkAccent, 'matte', [0, 0, 0.02], [0, 0, 0], [1, 1, 1.1]);
    kit.add(knee, barkLimbGeometry(0.11, 0.42, seed + 4), barkAccent, 'matte', [0, -0.2, 0], [0, -seed, 0]);
    for (let k = 0; k < 4; k++) {
      const angle = (k / 4) * Math.PI * 2 + 0.4;
      kit.add(
        foot,
        shapes.cone(0.055, 0.32, 6),
        rootColor,
        'matte',
        [Math.cos(angle) * 0.1, -0.03, Math.sin(angle) * 0.1 + 0.05],
        [Math.sin(angle) * 1.25, 0, -Math.cos(angle) * 1.25],
      );
    }
    kit.add(foot, shapes.sphere(0.13, 8, 6), barkColor, 'matte', [0, -0.02, 0.04], [0, 0, 0], [1.1, 0.6, 1.4]);
  }
  // trunk body, hollow chest with a glowing heart
  kit.add(rig.torso, barkLimbGeometry(0.34, 0.75, 5), barkColor, 'matte', [0, 0.32, 0], [0, 0, 0], [1.25, 1, 1]);
  kit.add(rig.torso, shapes.sphere(0.36, 12, 9), barkAccent, 'matte', [0, 0.58, -0.02], [0, 0, 0], [1.35, 0.7, 1.05]);
  kit.add(rig.torso, shapes.sphere(0.15, 10, 8), 0x1a120c, 'matte', [0, 0.36, 0.27], [0, 0, 0], [1, 1.3, 0.5]);
  kit.add(rig.torso, shapes.sphere(0.075, 10, 8), glowColor, 'glow', [0, 0.36, 0.28]);
  for (let i = 0; i < 6; i++) {
    // bark ridges and glowing sap cracks
    const angle = -0.9 + i * 0.36;
    kit.add(
      rig.torso,
      shapes.capsule(0.03, 0.5, 5),
      rootColor,
      'matte',
      [Math.sin(angle) * 0.4, 0.3, Math.cos(angle) * 0.33],
      [0, 0, 0.1 * (i - 2.5)],
    );
    if (i % 2)
      kit.add(
        rig.torso,
        shapes.capsule(0.012, 0.22, 4),
        glowColor,
        'glow',
        [Math.sin(angle + 0.18) * 0.41, 0.2 + i * 0.03, Math.cos(angle + 0.18) * 0.34],
        [0, 0, 0.5 - i * 0.2],
      );
  }
  // moss blanket, mushrooms, shoulder canopies
  kit.add(rig.torso, shapes.sphere(0.3, 8, 6), mossColor, 'matte', [0, 0.72, -0.08], [0, 0, 0], [1.5, 0.35, 1.2]);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++)
      kit.add(
        rig.torso,
        shapes.rock(0.16 + (k % 2) * 0.05, k + side * 3),
        [leafColor, leafLight, leafDark][k % 3],
        'matte',
        [side * (0.35 + (k % 3) * 0.1), 0.75 + (k % 2) * 0.12, -0.15 + (k - 2) * 0.08],
      );
    kit.add(rig.torso, shapes.dome(0.06, 0.5), 0xc0392b, 'matte', [side * 0.3, 0.45, 0.25], [0.5, 0, side * 0.4]);
    kit.add(
      rig.torso,
      shapes.cylinder(0.015, 0.02, 0.06, 5),
      0xe8dcc0,
      'matte',
      [side * 0.3, 0.42, 0.24],
      [0.5, 0, side * 0.4],
    );
  }
  // arms: long branch limbs with twig claws
  for (const [arm, elbow, hand, seed] of [
    [rig.armR, rig.elbowR, rig.handR, 8],
    [rig.armL, rig.elbowL, rig.handL, 9],
  ] as const) {
    kit.add(arm, shapes.sphere(0.16, 8, 6), barkAccent, 'matte', [0, 0, 0]);
    kit.add(arm, barkLimbGeometry(0.12, 0.42, seed), barkColor, 'matte', [0, -0.2, 0], [0, seed, 0], [1, 1, 1], {
      to: elbow,
      from: -0.36,
      until: -0.42,
    });
    kit.add(elbow, barkLimbGeometry(0.095, 0.4, seed + 2), barkAccent, 'matte', [0, -0.19, 0], [0, -seed, 0]);
    kit.add(elbow, shapes.rock(0.08, seed), leafLight, 'matte', [0.08, -0.1, -0.05]);
    kit.add(hand, shapes.sphere(0.1, 8, 6), barkColor, 'matte', [0, -0.02, 0]);
    for (let k = 0; k < 4; k++) {
      const angle = -0.5 + k * 0.33;
      kit.add(
        hand,
        shapes.cone(0.03, 0.32, 5),
        rootColor,
        'matte',
        [Math.sin(angle) * 0.08, -0.17, Math.cos(angle) * 0.04 + 0.02],
        [Math.PI + 0.25, 0, angle * 0.6],
      );
    }
  }
  // head: knotted stump, deep-set glowing eyes, a hollow mouth, antler-branch crown
  const headBone = rig.head;
  kit.add(rig.neck, barkLimbGeometry(0.12, 0.2, 7), barkColor, 'matte', [0, 0.04, 0]);
  kit.add(headBone, barkLimbGeometry(0.19, 0.38, 11), barkColor, 'matte', [0, 0.2, 0.0]);
  kit.add(headBone, shapes.box(0.32, 0.06, 0.1), rootColor, 'matte', [0, 0.27, 0.15], [0.25, 0, 0]);
  kit.add(headBone, shapes.sphere(0.08, 10, 8), 0x120c08, 'matte', [0, 0.09, 0.15], [0, 0, 0], [1.3, 0.7, 0.5]);
  kit.add(headBone, shapes.sphere(0.04, 8, 6), glowColor, 'glow', [0, 0.09, 0.16], [0, 0, 0], [1.3, 0.5, 0.4]);
  for (const side of [-1, 1]) {
    kit.add(
      rig.eyes,
      shapes.sphere(0.035, 8, 6),
      glowColor,
      'glow',
      [side * 0.075, -0.0, 0.0],
      [0, 0, 0],
      [1.3, 0.8, 0.5],
    );
    // antler branches with sub-twigs and leaf tufts
    kit.add(
      headBone,
      shapes.capsule(0.035, 0.42, 5),
      barkAccent,
      'matte',
      [side * 0.15, 0.5, -0.02],
      [0.1, 0, -side * 0.5],
    );
    kit.add(
      headBone,
      shapes.capsule(0.025, 0.25, 5),
      barkAccent,
      'matte',
      [side * 0.3, 0.68, 0.02],
      [0.3, 0, -side * 1.1],
    );
    kit.add(
      headBone,
      shapes.capsule(0.02, 0.2, 5),
      barkAccent,
      'matte',
      [side * 0.2, 0.75, -0.05],
      [-0.4, 0, -side * 0.1],
    );
    kit.add(headBone, shapes.rock(0.11, 20 + side), leafColor, 'matte', [side * 0.42, 0.76, 0.02]);
    kit.add(headBone, shapes.rock(0.09, 22 + side), leafLight, 'matte', [side * 0.2, 0.88, -0.06]);
  }
  kit.add(headBone, shapes.sphere(0.2, 8, 6), mossColor, 'matte', [0, 0.38, -0.02], [0, 0, 0], [1, 0.3, 1]);
}
