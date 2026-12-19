// A person's head: neck, skull, face (eyes, brows, nose, lips), hair styles and beards, hoods, hats and helmets.
import type { Look } from '../humanoid';
import type { BodyKit } from './kit';
import type { Rig } from './types';
import { shapes, shadeColor } from './shapes';
import { HEAD_PROFILE } from './profiles';

export function buildHead(kit: BodyKit, look: Look, rig: Rig) {
  addFace(kit, look, rig);
  addHairAndBeard(kit, look, rig);
  addHeadwear(kit, look, rig);
}

/** Neck, skull, jaw, cheeks and ears, blinking eyes, brows, nose and lips. */
function addFace(kit: BodyKit, look: Look, rig: Rig) {
  const headBone = rig.head,
    eyesBone = rig.eyes;
  const skin = look.skin;
  const hair = look.hair;
  // neck (blends into the head)
  kit.add(rig.neck, shapes.cylinder(0.058, 0.066, 0.14, 12), skin, 'matte', [0, 0.04, 0], [0, 0, 0], [1, 1, 0.95], {
    to: headBone,
    from: 0.02,
    until: 0.1,
    max: 0.6,
  });
  // egg-shaped skull with a jaw, cheeks, ears
  kit.add(headBone, shapes.lathe('head', HEAD_PROFILE, 22), skin, 'matte', [0, 0, 0.005], [0, 0, 0], [0.92, 1, 0.98]);
  kit.add(headBone, shapes.sphere(0.1, 14, 10), skin, 'matte', [0, 0.1, 0.06], [0, 0, 0], [1.2, 0.85, 1]); // jaw
  for (const side of [-1, 1]) {
    kit.add(headBone, shapes.sphere(0.05, 10, 8), skin, 'matte', [side * 0.085, 0.15, 0.115], [0, 0, 0], [1, 0.8, 0.7]); // cheek
    kit.add(
      headBone,
      shapes.sphere(0.04, 10, 8),
      skin,
      'matte',
      [side * 0.172, 0.2, -0.005],
      [0, side * 0.3, 0],
      [0.45, 1.05, 0.8],
    ); // ear
    kit.add(
      headBone,
      shapes.sphere(0.022, 8, 6),
      shadeColor(skin, 0.82),
      'matte',
      [side * 0.178, 0.2, 0.0],
      [0, 0, 0],
      [0.4, 0.8, 0.6],
    );
  }
  // eyes on their own bone (so they can blink): white, iris, pupil, catch-light
  const eyeY = 0.215;
  for (const side of [-1, 1]) {
    const x = side * 0.066;
    kit.add(eyesBone, shapes.sphere(0.03, 14, 10), 0xf6f1ea, 'matte', [x, 0, -0.012], [0, 0, 0], [1.1, 0.95, 0.65]);
    kit.add(
      eyesBone,
      shapes.sphere(0.019, 12, 10),
      look.eyeColor ?? 0x4a3020,
      'matte',
      [x, -0.002, 0.004],
      [0, 0, 0],
      [1, 1.08, 0.5],
    );
    kit.add(eyesBone, shapes.sphere(0.009, 8, 6), 0x0a0605, 'matte', [x, -0.002, 0.012], [0, 0, 0], [1, 1, 0.5]);
    kit.add(eyesBone, shapes.sphere(0.0055, 6, 4), 0xffffff, 'glow', [x + 0.007, 0.007, 0.016]);
    // upper lid (skin) and lash line give a calm, natural look instead of a stare
    kit.add(
      headBone,
      shapes.partSphere(0.034, 0, Math.PI * 2, 0, Math.PI * 0.42),
      skin,
      'matte',
      [x, eyeY + 0.002, 0.155],
      [0.35, 0, 0],
      [1.12, 1, 0.75],
    );
    kit.add(
      headBone,
      shapes.torus(0.03, 0.0045, Math.PI),
      0x2a1a12,
      'matte',
      [x, eyeY + 0.003, 0.164],
      [0.2, 0, 0],
      [1.08, 0.75, 1],
    );
    // brows
    kit.add(
      headBone,
      shapes.capsule(0.011, 0.05, 6),
      hair ?? 0x3a2a1e,
      'matte',
      [side * 0.07, eyeY + 0.058, 0.168],
      [0, 0, Math.PI / 2 + side * 0.14],
      [1, 1, 0.7],
    );
  }
  // nose with bridge, mouth with lips
  kit.add(headBone, shapes.capsule(0.018, 0.04, 8), skin, 'matte', [0, 0.18, 0.18], [-0.35, 0, 0]);
  kit.add(headBone, shapes.sphere(0.024, 10, 8), skin, 'matte', [0, 0.158, 0.19], [0, 0, 0], [1.1, 0.85, 0.9]);
  kit.add(
    headBone,
    shapes.torus(0.028, 0.007, Math.PI * 0.8),
    0x9a4a40,
    'matte',
    [0, 0.118, 0.176],
    [0, 0, Math.PI * 1.1],
    [1, 0.55, 1],
  );
  // the lower lip rides the mouth bone (at 0, 0.11, 0.17), which drops open to speak
  kit.add(headBone, shapes.sphere(0.02, 10, 6), 0x3a1612, 'matte', [0, 0.104, 0.164], [0, 0, 0], [1.0, 0.6, 0.45]); // inside of the mouth, shows when the lip drops
  kit.add(rig.mouth, shapes.capsule(0.008, 0.035, 6), 0xb0605a, 'matte', [0, -0.007, 0.003], [0, 0, Math.PI / 2]);
  if (look.blush)
    for (const side of [-1, 1])
      kit.add(
        headBone,
        shapes.sphere(0.028, 8, 6),
        0xf09a8a,
        'matte',
        [side * 0.105, 0.152, 0.152],
        [0, 0, 0],
        [1, 0.6, 0.3],
      );
}

/** Hair (short, long, bun, ponytail, spiky or bald) and a beard with a moustache. */
function addHairAndBeard(kit: BodyKit, look: Look, rig: Rig) {
  const headBone = rig.head;
  const hair = look.hair;
  // hair: a cap plus layered locks so it reads as hair, not a helmet
  if (hair !== undefined && look.helmet === undefined && look.hood === undefined) {
    const style = look.hairStyle ?? 'short';
    const hairHighlight = shadeColor(hair, 1.25);
    if (style !== 'bald') {
      kit.add(
        headBone,
        shapes.dome(0.2, 0.55, 22),
        hair,
        'matte',
        [0, 0.235, -0.008],
        [-0.3, 0, 0],
        [0.96, 1.03, 1.02],
      );
      // locks around the sides and back
      for (let i = 0; i < 9; i++) {
        const angle = Math.PI * 0.05 + (i / 8) * Math.PI * 0.9;
        kit.add(
          headBone,
          shapes.capsule(0.04, 0.09, 8),
          i % 2 ? hair : hairHighlight,
          'matte',
          [Math.cos(angle) * 0.172, 0.22, Math.sin(angle) * -0.175 - 0.01],
          [Math.sin(angle) * -0.25, 0, Math.cos(angle) * 0.3],
        );
      }
      // fringe: a few swept clumps
      for (let i = 0; i < 4; i++) {
        kit.add(
          headBone,
          shapes.capsule(0.034, 0.08, 8),
          i % 2 ? hairHighlight : hair,
          'matte',
          [-0.09 + i * 0.06, 0.35 - Math.abs(i - 1.5) * 0.012, 0.15],
          [0.9, 0, -0.6 + i * 0.12],
          [1, 1, 0.75],
        );
      }
    }
    if (style === 'long') {
      for (let i = 0; i < 7; i++) {
        const x = -0.15 + i * 0.05;
        kit.add(
          headBone,
          shapes.capsule(0.045, 0.22, 8),
          i % 2 ? hair : hairHighlight,
          'matte',
          [x, 0.06, -0.1 - (1 - Math.abs(x) * 4) * 0.03],
          [0.22, 0, x * 0.6],
          [1, 1, 0.8],
        );
      }
    }
    if (style === 'bun') {
      kit.add(headBone, shapes.sphere(0.085, 14, 10), hair, 'matte', [0, 0.38, -0.13]);
      kit.add(headBone, shapes.torus(0.06, 0.012), hairHighlight, 'matte', [0, 0.36, -0.12], [0.9, 0, 0]);
    }
    if (style === 'ponytail') {
      kit.add(headBone, shapes.torus(0.035, 0.012), 0x8e1f2b, 'matte', [0, 0.27, -0.2], [0.5, 0, 0]);
      kit.add(headBone, shapes.capsule(0.05, 0.16, 8), hair, 'matte', [0, 0.18, -0.24], [0.4, 0, 0]);
      kit.add(headBone, shapes.capsule(0.04, 0.12, 8), hairHighlight, 'matte', [0, 0.06, -0.27], [0.15, 0, 0]);
    }
    if (style === 'spiky') {
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        kit.add(
          headBone,
          shapes.cone(0.05, 0.15, 6),
          i % 2 ? hair : hairHighlight,
          'matte',
          [Math.cos(angle) * 0.1, 0.38, Math.sin(angle) * 0.09 - 0.03],
          [Math.sin(angle) * 0.6, 0, -Math.cos(angle) * 0.6],
        );
      }
    }
    if (style === 'bald') {
      kit.add(
        headBone,
        shapes.partSphere(0.2, Math.PI * 0.75, Math.PI * 1.5, Math.PI * 0.4, Math.PI * 0.25),
        hair,
        'matte',
        [0, 0.2, 0],
        [0, 0, 0],
        [1.03, 1.05, 1.03],
      );
    }
  }
  if (look.beard !== undefined) {
    kit.add(
      headBone,
      shapes.sphere(0.12, 14, 10),
      look.beard,
      'matte',
      [0, 0.085, 0.09],
      [0.2, 0, 0],
      [1.22, 1.05, 0.8],
    );
    for (let i = 0; i < 5; i++)
      kit.add(
        headBone,
        shapes.capsule(0.03, 0.06, 6),
        shadeColor(look.beard, i % 2 ? 1.15 : 0.9),
        'matte',
        [-0.07 + i * 0.035, 0.03, 0.15],
        [0.3, 0, (i - 2) * 0.15],
      );
    // moustache
    for (const side of [-1, 1])
      kit.add(
        headBone,
        shapes.capsule(0.016, 0.05, 6),
        look.beard,
        'matte',
        [side * 0.03, 0.13, 0.19],
        [0, 0, Math.PI / 2 - side * 0.4],
      );
  }
}

/** A hood, a straw hat or cap, or a bascinet helmet with a plume. */
function addHeadwear(kit: BodyKit, look: Look, rig: Rig) {
  const headBone = rig.head;
  if (look.hood !== undefined) {
    kit.add(headBone, shapes.dome(0.232, 0.3, 20), look.hood, 'cloth', [0, 0.215, -0.01], [-0.15, 0, 0]);
    kit.add(
      headBone,
      shapes.partSphere(0.235, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, Math.PI * 0.25, Math.PI * 0.42),
      look.hood,
      'cloth',
      [0, 0.215, -0.01],
      [-0.15, 0, 0],
    );
    kit.add(headBone, shapes.cone(0.11, 0.3, 10), look.hood, 'cloth', [0, 0.14, -0.25], [-2.2, 0, 0]);
    kit.add(
      rig.torso,
      shapes.torus(0.14, 0.035),
      look.hood,
      'cloth',
      [0, 0.58, -0.01],
      [Math.PI / 2 + 0.2, 0, 0],
      [1.1, 1, 1],
    );
  }
  if (look.hat === 'straw') {
    kit.add(headBone, shapes.cylinder(0.36, 0.4, 0.02, 24), 0xe0c070, 'matte', [0, 0.35, 0]);
    kit.add(headBone, shapes.torus(0.39, 0.012), 0xcaa858, 'matte', [0, 0.35, 0], [Math.PI / 2, 0, 0]);
    kit.add(
      headBone,
      shapes.lathe(
        'strawtop',
        [
          [0, 0],
          [0.002, 0.2],
          [0.08, 0.18],
          [0.14, 0.15],
          [0.15, 0],
        ],
        18,
      ),
      0xe0c070,
      'matte',
      [0, 0.35, 0],
    );
    kit.add(headBone, shapes.cylinder(0.198, 0.2, 0.04, 18), 0xb0402a, 'matte', [0, 0.38, 0]);
  }
  if (look.hat === 'cap') {
    const capColor = look.hatColor ?? 0x8e1f2b;
    kit.add(headBone, shapes.dome(0.21, 0.45, 20), capColor, 'cloth', [0, 0.235, 0], [-0.25, 0, 0], [1.05, 1, 1.05]);
    kit.add(
      headBone,
      shapes.torus(0.19, 0.03),
      shadeColor(capColor, 0.75),
      'cloth',
      [0, 0.3, 0.01],
      [Math.PI / 2 + 0.2, 0, 0],
      [1.05, 1, 1],
    );
    kit.add(headBone, shapes.cone(0.02, 0.25, 6), 0xf2e6c8, 'matte', [0.12, 0.42, -0.1], [0.4, 0, -0.9]); // feather
  }
  if (look.helmet !== undefined) {
    // bascinet: dome, brow band with rivets, nasal guard, cheek plates, crest
    const helmetColor = look.helmet;
    kit.add(headBone, shapes.dome(0.218, 0.52, 22), helmetColor, 'metal', [0, 0.215, 0], [0, 0, 0], [1, 1.08, 1.05]);
    kit.add(
      headBone,
      shapes.torus(0.212, 0.016),
      shadeColor(helmetColor, 0.8),
      'metal',
      [0, 0.245, 0],
      [Math.PI / 2, 0, 0],
      [1, 1.04, 1],
    );
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      kit.add(headBone, shapes.sphere(0.009, 6, 4), 0xd4af37, 'metal', [
        Math.sin(angle) * 0.226,
        0.245,
        Math.cos(angle) * 0.226,
      ]);
    }
    kit.add(headBone, shapes.box(0.03, 0.13, 0.02), helmetColor, 'metal', [0, 0.2, 0.218]);
    for (const side of [-1, 1]) {
      kit.add(
        headBone,
        shapes.partSphere(0.2, Math.PI / 2 - side * 1.05 - 0.3, 0.6, Math.PI * 0.42, Math.PI * 0.26),
        helmetColor,
        'metal',
        [0, 0.2, 0.0],
        [0, 0, 0],
        [1.08, 1.1, 1.08],
      );
    }
    kit.add(
      headBone,
      shapes.partSphere(0.21, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.35, Math.PI * 0.4),
      helmetColor,
      'metal',
      [0, 0.2, 0],
      [0, 0, 0],
      [1.06, 1.1, 1.08],
    ); // neck guard
    if (look.plume !== undefined) {
      for (let i = 0; i < 9; i++) {
        const angle = -0.9 + i * 0.26;
        // on the plume bone (head-local 0, 0.46, -0.06) so the crest can bob and trail
        kit.add(
          rig.plume,
          shapes.capsule(0.03, 0.12, 6),
          i % 2 ? look.plume : shadeColor(look.plume, 1.2),
          'cloth',
          [0, Math.cos(angle) * 0.05, Math.sin(angle) * 0.2],
          [angle * 0.7 - 0.2, 0, 0],
          [0.8, 1, 1],
        );
      }
    }
  }
}
