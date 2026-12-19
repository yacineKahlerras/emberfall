// Stone golems: a body of lumpy rocks with moss, crystals and glowing rune cracks.
import type { Look } from '../humanoid';
import type { BodyKit } from './kit';
import type { Rig } from './types';
import { shapes } from './shapes';

export function buildGolemBody(kit: BodyKit, look: Look, rig: Rig) {
  const stoneColor = look.skin,
    stoneAccent = look.shirt,
    stoneDark = look.pants,
    mossColor = 0x5f7f3a,
    mossLight = 0x7a9a45;
  const glowColor = look.eyes ?? 0xff8a1a;
  kit.add(rig.hips, shapes.rock(0.26, 1), stoneDark, 'matte', [0, 0, 0], [0.2, 0.5, 0], [1.4, 0.8, 1]);
  for (const [leg, knee, foot, seed] of [
    [rig.legR, rig.kneeR, rig.footR, 2],
    [rig.legL, rig.kneeL, rig.footL, 3],
  ] as const) {
    kit.add(leg, shapes.rock(0.17, seed), stoneAccent, 'matte', [0, -0.2, 0], [seed, 0, 0], [1, 1.4, 1]);
    kit.add(knee, shapes.rock(0.1, seed + 13), stoneColor, 'matte', [0, 0.0, 0.06]);
    kit.add(knee, shapes.rock(0.15, seed + 4), stoneDark, 'matte', [0, -0.18, 0], [0, seed, 0], [1, 1.3, 1]);
    kit.add(foot, shapes.rock(0.17, seed + 7), stoneColor, 'matte', [0, -0.02, 0.06], [0, 0, 0], [1.1, 0.6, 1.4]);
  }
  kit.add(rig.torso, shapes.rock(0.42, 5), stoneColor, 'matte', [0, 0.36, 0], [0.3, 0.2, 0.1], [1.3, 1, 0.95]);
  kit.add(rig.torso, shapes.rock(0.2, 6), stoneAccent, 'matte', [0.12, 0.62, -0.1]);
  kit.add(rig.torso, shapes.rock(0.16, 16), stoneDark, 'matte', [-0.18, 0.66, -0.16]);
  kit.add(rig.torso, shapes.rock(0.12, 17), stoneAccent, 'matte', [0.0, 0.5, -0.32]);
  // moss, a few ferns and crystals growing on the back
  kit.add(rig.torso, shapes.sphere(0.18, 7, 5), mossColor, 'matte', [-0.2, 0.64, -0.05], [0, 0, 0], [1.3, 0.5, 1.1]);
  kit.add(rig.torso, shapes.sphere(0.14, 7, 5), mossLight, 'matte', [0.15, 0.7, -0.2], [0, 0, 0], [1.2, 0.45, 1]);
  for (let i = 0; i < 4; i++) {
    kit.add(
      rig.torso,
      shapes.cone(0.04, 0.22, 5),
      glowColor,
      'glow',
      [-0.15 + i * 0.1, 0.62 + (i % 2) * 0.06, -0.34],
      [-0.5, 0, (i - 1.5) * 0.3],
    );
  }
  // glowing rune cracks
  kit.add(rig.torso, shapes.capsule(0.025, 0.28, 6), glowColor, 'glow', [0, 0.38, 0.36], [0, 0, 0.3]);
  kit.add(rig.torso, shapes.capsule(0.02, 0.16, 6), glowColor, 'glow', [0.09, 0.47, 0.34], [0, 0, -0.9]);
  kit.add(rig.torso, shapes.capsule(0.02, 0.14, 6), glowColor, 'glow', [-0.08, 0.28, 0.35], [0, 0, 1.1]);
  kit.add(rig.torso, shapes.torus(0.07, 0.012), glowColor, 'glow', [0, 0.4, 0.37]);
  for (const [arm, elbow, hand, seed] of [
    [rig.armR, rig.elbowR, rig.handR, 8],
    [rig.armL, rig.elbowL, rig.handL, 9],
  ] as const) {
    kit.add(arm, shapes.rock(0.22, seed), stoneAccent, 'matte', [0, -0.02, 0], [seed, seed, 0], [1.2, 1, 1.1]);
    kit.add(arm, shapes.sphere(0.12, 6, 4), mossColor, 'matte', [0, 0.14, 0], [0, 0, 0], [1.3, 0.5, 1.2]);
    kit.add(arm, shapes.rock(0.14, seed + 2), stoneDark, 'matte', [0, -0.2, 0], [0, seed, 0], [1, 1.5, 1]);
    kit.add(elbow, shapes.rock(0.13, seed + 3), stoneColor, 'matte', [0, -0.13, 0], [seed, 0, seed], [1, 1.4, 1]);
    kit.add(hand, shapes.rock(0.17, seed + 5), stoneAccent, 'matte', [0, -0.02, 0.02], [0, seed, 0], [1.15, 1, 1.15]);
    kit.add(elbow, shapes.capsule(0.015, 0.12, 4), glowColor, 'glow', [0, -0.15, 0.11], [0, 0, 0.4]);
  }
  const headBone = rig.head;
  kit.add(headBone, shapes.rock(0.2, 11), stoneColor, 'matte', [0, 0.17, 0.02], [0.3, 0.4, 0], [1.1, 0.85, 1]);
  kit.add(headBone, shapes.rock(0.12, 12), stoneAccent, 'matte', [0, 0.06, 0.1], [0, 0.4, 0], [1.4, 0.6, 1]);
  kit.add(headBone, shapes.box(0.26, 0.05, 0.08), stoneDark, 'matte', [0, 0.26, 0.14], [0.2, 0, 0]); // heavy brow
  for (const side of [-1, 1])
    kit.add(
      rig.eyes,
      shapes.sphere(0.035, 8, 6),
      glowColor,
      'glow',
      [side * 0.07, -0.025, 0.02],
      [0, 0, 0],
      [1.4, 0.8, 0.5],
    );
}
