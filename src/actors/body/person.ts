// Ordinary people (the knight, villagers, bandits): legs and boots, torso and armour, belt and skirts, arms and hands.
import type * as THREE from 'three';
import type { Look } from '../humanoid';
import type { BodyKit } from './kit';
import type { Rig } from './types';
import { shapes, shadeColor } from './shapes';
import {
  CALF_PROFILE,
  FOREARM_PROFILE,
  THIGH_PROFILE,
  TORSO_PROFILE,
  UPPER_ARM_PROFILE,
  skirtProfile,
} from './profiles';
import { buildHead } from './head';

export function buildPersonBody(kit: BodyKit, look: Look, rig: Rig) {
  addLegs(kit, look, rig);
  addTorso(kit, look, rig);
  addBeltAndSkirt(kit, look, rig);
  addArms(kit, look, rig);
  buildHead(kit, look, rig);
}

/** Legs: tapered thigh and calf that bend smoothly at the knee, boots with cuffs, leg armour. */
function addLegs(kit: BodyKit, look: Look, rig: Rig) {
  const armored = look.armor !== undefined;
  const steel = look.armor ?? 0xa0a8b0;
  const trousers = look.pants;
  const boot = look.boots;

  // --- legs: tapered thigh + calf that bend smoothly at the knee, boots with cuffs
  for (const [leg, knee, foot] of [
    [rig.legR, rig.kneeR, rig.footR],
    [rig.legL, rig.kneeL, rig.footL],
  ] as const) {
    kit.add(leg, shapes.lathe('thigh', THIGH_PROFILE), trousers, 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 0.95], {
      to: knee,
      from: -0.32,
      until: -0.47,
    });
    kit.add(knee, shapes.lathe('calf', CALF_PROFILE), trousers, 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 1], {
      to: leg,
      from: -0.06,
      until: 0.06,
      max: 0.5,
    });
    // boot shaft over the lower calf, folded cuff
    kit.add(knee, shapes.cylinder(0.064, 0.056, 0.22, 14), boot, 'matte', [0, -0.29, 0], [0, 0, 0], [1, 1, 1], {
      to: foot,
      from: -0.36,
      until: -0.42,
    });
    kit.add(knee, shapes.torus(0.067, 0.022), shadeColor(boot, 1.25), 'matte', [0, -0.18, 0], [Math.PI / 2, 0, 0]);
    // foot: rounded toe, heel and sole
    kit.add(foot, shapes.sphere(0.068, 14, 10), boot, 'matte', [0, -0.03, 0.06], [0, 0, 0], [0.92, 0.72, 1.55]);
    kit.add(foot, shapes.sphere(0.06, 12, 8), boot, 'matte', [0, -0.025, -0.03], [0, 0, 0], [1, 0.9, 1]);
    kit.add(foot, shapes.box(0.11, 0.022, 0.24), shadeColor(boot, 0.55), 'matte', [0, -0.07, 0.04]);
    if (armored) {
      kit.add(knee, shapes.sphere(0.07, 12, 8), steel, 'metal', [0, 0.0, 0.045], [0, 0, 0], [1, 1, 0.8]); // knee cop
      kit.add(
        knee,
        shapes.partSphere(0.075, Math.PI * 0.1, Math.PI * 0.8, 0.3, 1.6),
        steel,
        'metal',
        [0, -0.12, -0.012],
        [0, 0, 0],
        [1, 1.6, 1],
      ); // greave
      kit.add(
        leg,
        shapes.partSphere(0.105, Math.PI * 0.08, Math.PI * 0.84, 0.25, 1.4),
        steel,
        'metal',
        [0, -0.15, 0.0],
        [0, 0, 0],
        [1, 1.5, 1],
      ); // cuisse
    }
  }
}

/** Hips, torso, shoulders, collar and lacing; breastplate, pauldrons, tabard and mail skirt when armoured. */
function addTorso(kit: BodyKit, look: Look, rig: Rig) {
  const top = look.shirt;
  const armored = look.armor !== undefined;
  const steel = look.armor ?? 0xa0a8b0;
  const trousers = look.pants;
  const sleeve = look.sleeves ?? top;

  // --- hips/pelvis, blended into the torso
  kit.add(rig.hips, shapes.sphere(0.17, 18, 12), trousers, 'cloth', [0, 0.0, 0], [0, 0, 0], [1.2, 0.72, 0.92]);

  // --- torso: one smooth lathe from waist to neck, bending at the waist
  const chest = armored ? shadeColor(top, 0.9) : top;
  kit.add(rig.torso, shapes.lathe('torso', TORSO_PROFILE, 18), chest, 'cloth', [0, 0, 0], [0, 0, 0], [1.18, 1, 0.8], {
    to: rig.hips,
    from: 0.16,
    until: -0.02,
    max: 0.7,
  });
  // shoulder caps so the arm joint looks rounded at any angle
  for (const side of [-1, 1])
    kit.add(
      rig.torso,
      shapes.sphere(0.07, 12, 10),
      sleeve,
      'cloth',
      [side * 0.25, 0.52, 0],
      [0, 0, 0],
      [1.05, 0.85, 0.95],
    );
  // collar / neckline
  kit.add(
    rig.torso,
    shapes.torus(0.085, 0.024),
    shadeColor(top, 0.8),
    'cloth',
    [0, 0.6, 0.0],
    [Math.PI / 2 + 0.25, 0, 0],
    [1.05, 1, 1],
  );
  if (!armored && look.dress === undefined) {
    // front lacing
    kit.add(rig.torso, shapes.capsule(0.006, 0.14, 4), 0xe8dcc0, 'matte', [0, 0.47, 0.145], [0.15, 0, 0]);
    for (let i = 0; i < 3; i++)
      kit.add(
        rig.torso,
        shapes.capsule(0.005, 0.05, 4),
        0xe8dcc0,
        'matte',
        [0, 0.43 + i * 0.045, 0.148],
        [0, 0, Math.PI / 2],
      );
  }

  if (armored) {
    // breastplate, gorget, layered pauldrons, tabard with an emblem
    kit.add(
      rig.torso,
      shapes.partSphere(0.22, Math.PI * 0.05, Math.PI * 0.9, 0.35, 1.5),
      steel,
      'metal',
      [0, 0.33, 0.0],
      [0, 0, 0],
      [1.08, 1.05, 0.82],
    );
    kit.add(rig.torso, shapes.torus(0.09, 0.03), steel, 'metal', [0, 0.6, 0], [Math.PI / 2, 0, 0], [1.1, 1, 1]);
    for (const side of [-1, 1]) {
      kit.add(
        rig.torso,
        shapes.dome(0.13, 0.42),
        steel,
        'metal',
        [side * 0.28, 0.555, 0],
        [0, 0, side * -0.5],
        [1.05, 0.85, 1.1],
      );
      kit.add(
        rig.torso,
        shapes.dome(0.12, 0.35),
        shadeColor(steel, 0.85),
        'metal',
        [side * 0.31, 0.5, 0],
        [0, 0, side * -0.7],
        [1.05, 0.8, 1.05],
      );
      kit.add(rig.torso, shapes.sphere(0.018, 6, 4), 0xd4af37, 'metal', [side * 0.32, 0.6, 0.04]);
    }
    kit.add(rig.torso, shapes.box(0.24, 0.5, 0.02), top, 'cloth', [0, 0.22, 0.17], [-0.06, 0, 0]);
    kit.add(rig.hips, shapes.box(0.22, 0.32, 0.02), top, 'cloth', [0, -0.14, 0.17], [0.08, 0, 0]);
    kit.add(rig.torso, shapes.box(0.24, 0.025, 0.025), 0xd4af37, 'metal', [0, -0.02, 0.18]);
    // emblem: a gold sun on the tabard
    kit.add(
      rig.torso,
      shapes.cylinder(0.05, 0.05, 0.012, 16),
      0xd4af37,
      'metal',
      [0, 0.3, 0.185],
      [Math.PI / 2 - 0.06, 0, 0],
    );
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      kit.add(
        rig.torso,
        shapes.cone(0.016, 0.045, 4),
        0xd4af37,
        'metal',
        [Math.cos(angle) * 0.075, 0.3 + Math.sin(angle) * 0.075, 0.183],
        [0, 0, angle - Math.PI / 2],
      );
    }
    // chainmail skirt
    kit.add(
      rig.hips,
      shapes.lathe('mail', skirtProfile(0.24, 0.06), 18),
      0x6c7078,
      'metal',
      [0, -0.02, 0],
      [0, 0, 0],
      [1.1, 1, 0.95],
    );
  }
}

/** Belt with buckle and pouch, an apron, and a dress, tunic skirt or nothing below it. */
function addBeltAndSkirt(kit: BodyKit, look: Look, rig: Rig) {
  const top = look.shirt;
  const armored = look.armor !== undefined;
  const leather = look.belt ?? 0x4a3020;

  // belt with buckle and pouch
  kit.add(rig.torso, shapes.torus(0.165, 0.03), leather, 'matte', [0, 0.04, 0], [Math.PI / 2, 0, 0], [1.16, 0.84, 1]);
  kit.add(rig.torso, shapes.box(0.065, 0.055, 0.02), 0xd4af37, 'metal', [0, 0.04, 0.145]);
  kit.add(rig.torso, shapes.box(0.035, 0.03, 0.022), leather, 'matte', [0, 0.04, 0.152]);
  kit.add(
    rig.hips,
    shapes.sphere(0.055, 10, 8),
    shadeColor(leather, 1.2),
    'matte',
    [0.16, -0.06, 0.07],
    [0, 0, 0],
    [0.8, 1, 0.6],
  );
  kit.add(
    rig.hips,
    shapes.sphere(0.035, 8, 6),
    shadeColor(leather, 0.9),
    'matte',
    [0.165, -0.015, 0.075],
    [0, 0, 0],
    [1.1, 0.5, 0.8],
  );
  if (look.apron !== undefined) {
    kit.add(rig.torso, shapes.box(0.27, 0.42, 0.02), look.apron, 'cloth', [0, 0.28, 0.16], [-0.05, 0, 0]);
    kit.add(rig.hips, shapes.box(0.3, 0.42, 0.02), look.apron, 'cloth', [0, -0.18, 0.175], [0.05, 0, 0]);
    kit.add(
      rig.torso,
      shapes.capsule(0.008, 0.38, 4),
      shadeColor(look.apron, 0.7),
      'cloth',
      [0, 0.58, 0.05],
      [0, 0, Math.PI / 2],
      [1, 1, 1],
    );
  }

  // skirt / tunic / dress hang from the hips with a hem trim
  if (look.dress !== undefined) {
    const long = look.dressLength ?? 0.7;
    kit.add(
      rig.hips,
      shapes.lathe(`dress${long}`, skirtProfile(long, long * 0.22), 20),
      look.dress,
      'cloth',
      [0, 0.04, 0],
      [0, 0, 0],
      [1.1, 1, 1],
    );
    kit.add(
      rig.hips,
      shapes.torus(0.2 + long * 0.22, 0.016),
      shadeColor(look.dress, 0.72),
      'cloth',
      [0, 0.06 - long, 0],
      [Math.PI / 2, 0, 0],
      [1.1, 1, 1],
    );
    // bodice lacing
    kit.add(
      rig.torso,
      shapes.box(0.16, 0.24, 0.02),
      shadeColor(look.dress, 0.85),
      'cloth',
      [0, 0.28, 0.145],
      [-0.1, 0, 0],
    );
    for (let i = 0; i < 4; i++)
      kit.add(rig.torso, shapes.sphere(0.011, 6, 4), 0xd4af37, 'metal', [0, 0.2 + i * 0.055, 0.158]);
  } else if (look.tunic !== false && !armored) {
    kit.add(
      rig.hips,
      shapes.lathe('tunic', skirtProfile(0.26, 0.05), 18),
      top,
      'cloth',
      [0, 0.02, 0],
      [0, 0, 0],
      [1.1, 1, 0.95],
    );
    kit.add(
      rig.hips,
      shapes.torus(0.235, 0.014),
      shadeColor(top, 0.7),
      'cloth',
      [0, -0.235, 0],
      [Math.PI / 2, 0, 0],
      [1.1, 0.95, 1],
    );
  }
}

/** Arms: shaped upper arm, forearm with a cuff or armour, and hands. */
function addArms(kit: BodyKit, look: Look, rig: Rig) {
  const top = look.shirt;
  const skin = look.skin;
  const armored = look.armor !== undefined;
  const steel = look.armor ?? 0xa0a8b0;
  const sleeve = look.sleeves ?? top;

  // --- arms: shaped upper arm, forearm with a cuff, real hands
  for (const [arm, elbow, hand] of [
    [rig.armR, rig.elbowR, rig.handR],
    [rig.armL, rig.elbowL, rig.handL],
  ] as const) {
    kit.add(arm, shapes.lathe('uarm', UPPER_ARM_PROFILE), sleeve, 'cloth', [0, 0, 0], [0, 0, 0], [1, 1, 1], {
      to: elbow,
      from: -0.26,
      until: -0.4,
    });
    const fore = armored ? steel : (look.forearm ?? sleeve);
    kit.add(
      elbow,
      shapes.lathe('farm', FOREARM_PROFILE),
      fore,
      armored ? 'metal' : 'cloth',
      [0, 0, 0],
      [0, 0, 0],
      [1, 1, 1],
      {
        to: arm,
        from: -0.05,
        until: 0.06,
        max: 0.5,
      },
    );
    if (armored) {
      kit.add(elbow, shapes.sphere(0.06, 10, 8), steel, 'metal', [0, 0.0, -0.03], [0, 0, 0], [1, 1, 0.9]); // couter
      kit.add(elbow, shapes.cylinder(0.058, 0.05, 0.07, 12), shadeColor(steel, 0.85), 'metal', [0, -0.29, 0]); // gauntlet cuff
    } else {
      kit.add(elbow, shapes.torus(0.044, 0.014), shadeColor(fore, 0.75), 'cloth', [0, -0.27, 0], [Math.PI / 2, 0, 0]);
    }
    const handColor = armored ? 0x3a2a1e : skin;
    buildHand(kit, hand, handColor);
  }
}

/** A relaxed fist: palm, curled finger row with knuckles, and a thumb. */
function buildHand(kit: BodyKit, hand: THREE.Bone, color: number) {
  kit.add(hand, shapes.sphere(0.045, 12, 10), color, 'matte', [0, -0.025, 0], [0, 0, 0], [0.75, 1.15, 1.05]);
  kit.add(hand, shapes.capsule(0.022, 0.05, 8), color, 'matte', [0, -0.06, 0.03], [0, 0, Math.PI / 2], [1, 1, 1.1]);
  for (let i = 0; i < 4; i++)
    kit.add(hand, shapes.sphere(0.017, 6, 5), color, 'matte', [-0.033 + i * 0.022, -0.05, 0.045]);
  kit.add(hand, shapes.capsule(0.016, 0.035, 6), color, 'matte', [0.035, -0.035, 0.03], [0.5, 0, -0.5]);
}
