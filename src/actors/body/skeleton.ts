// Skeleton bodies: bones, a ribcage, a grinning skull with glowing eyes, scraps of armour or cultist robes.
import type { Look } from '../humanoid';
import type { BodyKit } from './kit';
import type { Rig } from './types';
import { shapes, shadeColor } from './shapes';
import { skirtProfile } from './profiles';

export function buildSkeletonBody(kit: BodyKit, look: Look, rig: Rig) {
  const boneColor = look.skin,
    darkColor = 0x1a1412,
    agedBoneColor = shadeColor(look.skin, 0.8);
  kit.add(rig.hips, shapes.sphere(0.12, 12, 8), boneColor, 'matte', [0, 0.02, 0], [0, 0, 0], [1.35, 0.6, 0.85]);
  for (const side of [-1, 1])
    kit.add(
      rig.hips,
      shapes.sphere(0.07, 8, 6),
      agedBoneColor,
      'matte',
      [side * 0.11, 0.02, 0.0],
      [0, 0, side * 0.5],
      [1, 1.4, 0.6],
    );
  kit.add(
    rig.hips,
    shapes.lathe('rag', skirtProfile(0.3, 0.08), 9),
    look.shirt,
    'cloth',
    [0, 0.0, 0],
    [0, 0, 0],
    [1.05, 1, 0.9],
  ); // tattered loincloth
  kit.add(rig.torso, shapes.torus(0.13, 0.02), 0x3a2a1e, 'matte', [0, 0.04, 0], [Math.PI / 2, 0, 0], [1.15, 0.85, 1]);
  for (const [leg, knee, foot] of [
    [rig.legR, rig.kneeR, rig.footR],
    [rig.legL, rig.kneeL, rig.footL],
  ] as const) {
    kit.add(leg, shapes.capsule(0.033, 0.34, 8), boneColor, 'matte', [0, -0.21, 0]);
    kit.add(leg, shapes.sphere(0.045, 8, 6), agedBoneColor, 'matte', [0, -0.03, 0]);
    kit.add(knee, shapes.sphere(0.048, 8, 6), agedBoneColor, 'matte', [0, 0, 0.01]);
    kit.add(knee, shapes.capsule(0.028, 0.3, 8), boneColor, 'matte', [0.012, -0.19, 0]);
    kit.add(knee, shapes.capsule(0.018, 0.3, 6), agedBoneColor, 'matte', [-0.025, -0.19, 0]);
    kit.add(
      foot,
      shapes.capsule(0.035, 0.1, 6),
      boneColor,
      'matte',
      [0, -0.03, 0.05],
      [Math.PI / 2, 0, 0],
      [1.2, 1, 0.6],
    );
    for (let i = 0; i < 3; i++)
      kit.add(
        foot,
        shapes.capsule(0.012, 0.05, 4),
        agedBoneColor,
        'matte',
        [-0.025 + i * 0.025, -0.05, 0.13],
        [Math.PI / 2, 0, 0],
      );
  }
  // spine & ribcage
  for (let i = 0; i < 6; i++)
    kit.add(
      rig.torso,
      shapes.sphere(0.03, 8, 6),
      agedBoneColor,
      'matte',
      [0, 0.04 + i * 0.09, -0.08],
      [0, 0, 0],
      [1.2, 0.8, 1],
    );
  kit.add(rig.torso, shapes.capsule(0.022, 0.52, 6), boneColor, 'matte', [0, 0.3, -0.07]);
  for (let i = 0; i < 5; i++) {
    const ribScale = 1 - Math.abs(i - 1.8) * 0.12;
    kit.add(
      rig.torso,
      shapes.torus(0.14 * ribScale, 0.017, Math.PI * 1.75),
      boneColor,
      'matte',
      [0, 0.22 + i * 0.075, 0.0],
      [Math.PI / 2 + 0.15, 0, Math.PI * 1.375],
      [1.15, 0.8, 1],
    );
  }
  kit.add(rig.torso, shapes.capsule(0.02, 0.2, 6), boneColor, 'matte', [0, 0.35, 0.12], [0.1, 0, 0]); // sternum
  kit.add(rig.torso, shapes.capsule(0.026, 0.44, 6), boneColor, 'matte', [0, 0.56, 0.01], [0, 0, Math.PI / 2]); // collarbone
  if (look.armor !== undefined) {
    kit.add(
      rig.torso,
      shapes.partSphere(0.21, Math.PI * 0.05, Math.PI * 0.9, 0.35, 1.4),
      look.armor,
      'metal',
      [0, 0.36, 0.0],
      [0, 0, 0],
      [1.05, 1, 0.85],
    );
    for (const side of [-1, 1])
      kit.add(
        rig.torso,
        shapes.dome(0.11, 0.4),
        shadeColor(look.armor, 0.85),
        'metal',
        [side * 0.27, 0.56, 0],
        [0, 0, side * -0.5],
      );
  }
  for (const [arm, elbow, hand] of [
    [rig.armR, rig.elbowR, rig.handR],
    [rig.armL, rig.elbowL, rig.handL],
  ] as const) {
    kit.add(arm, shapes.sphere(0.05, 8, 6), agedBoneColor, 'matte', [0, 0, 0]);
    kit.add(arm, shapes.capsule(0.028, 0.3, 6), boneColor, 'matte', [0, -0.18, 0]);
    kit.add(elbow, shapes.sphere(0.035, 8, 6), agedBoneColor, 'matte', [0, 0, 0]);
    kit.add(elbow, shapes.capsule(0.022, 0.27, 6), boneColor, 'matte', [0.012, -0.16, 0]);
    kit.add(elbow, shapes.capsule(0.015, 0.27, 6), agedBoneColor, 'matte', [-0.018, -0.16, 0]);
    kit.add(hand, shapes.sphere(0.035, 8, 6), boneColor, 'matte', [0, -0.02, 0], [0, 0, 0], [0.8, 1.1, 1]);
    for (let i = 0; i < 4; i++)
      kit.add(
        hand,
        shapes.capsule(0.009, 0.05, 4),
        agedBoneColor,
        'matte',
        [-0.024 + i * 0.016, -0.06, 0.02],
        [0.6, 0, 0],
      );
  }
  // skull: cranium, cheekbones, deep sockets with glowing eyes, jaw with teeth
  const headBone = rig.head;
  kit.add(rig.neck, shapes.capsule(0.022, 0.1, 6), boneColor, 'matte', [0, 0.04, -0.02]);
  kit.add(headBone, shapes.sphere(0.17, 18, 14), boneColor, 'matte', [0, 0.24, -0.01], [0, 0, 0], [0.98, 1.0, 1.1]);
  kit.add(headBone, shapes.sphere(0.1, 12, 8), boneColor, 'matte', [0, 0.17, 0.08], [0, 0, 0], [1.25, 0.8, 0.9]);
  for (const side of [-1, 1]) {
    kit.add(
      headBone,
      shapes.sphere(0.048, 10, 8),
      darkColor,
      'matte',
      [side * 0.065, 0.22, 0.135],
      [0, 0, 0],
      [1, 1.05, 0.6],
    );
    kit.add(rig.eyes, shapes.sphere(0.02, 8, 6), look.eyes ?? 0xff3a1a, 'glow', [side * 0.065, 0.005, -0.03]);
    kit.add(
      headBone,
      shapes.sphere(0.04, 8, 6),
      agedBoneColor,
      'matte',
      [side * 0.11, 0.16, 0.1],
      [0, 0, 0],
      [1, 0.6, 0.8],
    );
  }
  kit.add(headBone, shapes.cone(0.025, 0.04, 3), darkColor, 'matte', [0, 0.16, 0.172], [Math.PI, 0, 0]);
  kit.add(
    headBone,
    shapes.sphere(0.085, 12, 8),
    agedBoneColor,
    'matte',
    [0, 0.07, 0.06],
    [0.2, 0, 0],
    [1.15, 0.6, 1.0],
  ); // jaw
  for (let i = -3; i <= 3; i++)
    kit.add(headBone, shapes.box(0.018, 0.026, 0.014), 0xf4f0e0, 'matte', [
      i * 0.021,
      0.115,
      0.14 - Math.abs(i) * 0.008,
    ]);
  if (look.helmet !== undefined) {
    kit.add(headBone, shapes.dome(0.2, 0.48, 18), look.helmet, 'metal', [0, 0.27, -0.01]);
    kit.add(
      headBone,
      shapes.torus(0.195, 0.015),
      shadeColor(look.helmet, 0.8),
      'metal',
      [0, 0.28, -0.01],
      [Math.PI / 2, 0, 0],
    );
    for (const side of [-1, 1])
      kit.add(headBone, shapes.cone(0.03, 0.18, 6), 0xd8d0c0, 'matte', [side * 0.17, 0.4, 0], [0, 0, side * -0.9]); // horns
  }
  // cultist robes: deep hood, tattered robe, mantle, sleeves
  if (look.hood !== undefined) {
    kit.add(headBone, shapes.dome(0.215, 0.32, 18), look.hood, 'cloth', [0, 0.25, -0.02], [-0.2, 0, 0]);
    kit.add(
      headBone,
      shapes.partSphere(0.22, Math.PI / 2 + 0.85, Math.PI * 2 - 1.7, Math.PI * 0.25, Math.PI * 0.45),
      look.hood,
      'cloth',
      [0, 0.25, -0.02],
      [-0.2, 0, 0],
    );
    kit.add(headBone, shapes.cone(0.1, 0.32, 8), look.hood, 'cloth', [0, 0.2, -0.24], [-2.0, 0, 0]);
    kit.add(
      rig.torso,
      shapes.torus(0.15, 0.045),
      look.hood,
      'cloth',
      [0, 0.56, -0.01],
      [Math.PI / 2 + 0.2, 0, 0],
      [1.15, 1, 1],
    );
  }
  if (look.dress !== undefined) {
    const robeLength = look.dressLength ?? 0.9;
    kit.add(
      rig.hips,
      shapes.lathe(`robe${robeLength}`, skirtProfile(robeLength, 0.14), 12),
      look.dress,
      'cloth',
      [0, 0.02, 0],
      [0, 0, 0],
      [1.05, 1, 0.95],
    );
    kit.add(
      rig.torso,
      shapes.partSphere(0.2, 0, Math.PI * 2, 0.5, 1.6),
      look.dress,
      'cloth',
      [0, 0.3, -0.01],
      [0, 0, 0],
      [1.05, 1.25, 0.85],
    );
    for (const [arm, elbow] of [
      [rig.armR, rig.elbowR],
      [rig.armL, rig.elbowL],
    ] as const) {
      kit.add(arm, shapes.cylinder(0.07, 0.1, 0.32, 10, true), look.dress, 'cloth', [0, -0.17, 0]);
      kit.add(elbow, shapes.cylinder(0.1, 0.13, 0.22, 10, true), look.dress, 'cloth', [0, -0.12, 0]);
    }
    if (look.belt !== undefined)
      kit.add(
        rig.torso,
        shapes.torus(0.165, 0.018),
        look.belt,
        'metal',
        [0, 0.06, 0],
        [Math.PI / 2, 0, 0],
        [1.1, 0.85, 1],
      );
  }
}
