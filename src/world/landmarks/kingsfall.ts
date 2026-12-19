/** Landmark: Kingsfall, a giant's sword driven into a cracked hillock, an old battlefield around it. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch, hdrColor } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { buildChest, rewards } from '../../game/interact';
import { WOOD_DARK, propCylinder } from '../frontier/props';
import {
  UP,
  addTransformed,
  claimSpot,
  groundHeight,
  lump,
  pickRandom,
  random,
  randomRange,
  addRock,
  stoneBatch,
  addTaperedCylinder,
  vec3,
} from './kit';
import { LANDMARKS } from './places';
import { scatterFlowers, addHelmet, addRoundShield, addSmallSword } from './props';

// ---------------------------------------------------------------------------------------------
// L2: Kingsfall, a giant's sword driven into a cracked hillock, an old battlefield around it
// ---------------------------------------------------------------------------------------------

export function buildKingsfall() {
  const { x, z } = LANDMARKS.kingsfall;
  claimSpot(x, z, 13, 'kingsfall');
  const y0 = groundHeight(x, z);
  const yaw = 0.6,
    tilt = 0.24;
  const swordMatrix = new THREE.Matrix4().compose(
    vec3(x, y0 - 0.4, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, tilt, 'YXZ')),
    vec3(1, 1, 1),
  );
  const swordRotation = new THREE.Quaternion().setFromRotationMatrix(swordMatrix);
  const swordPoint = (lx: number, ly: number, lz: number) => vec3(lx, ly, lz).applyMatrix4(swordMatrix);
  const STEEL = 0x98a0a6,
    STEEL_D = 0x7c8388,
    RUST = 0x7a5a48;
  // blade: a diamond section (4-sided cylinder, squashed), tip buried
  addTransformed(
    batch,
    new THREE.CylinderGeometry(1, 0.82, 14, 4)
      .rotateY(Math.PI / 4)
      .scale(0.95, 1, 0.2)
      .translate(0, 4.5, 0),
    STEEL,
    swordMatrix,
  );
  addTransformed(batch, new THREE.BoxGeometry(0.34, 11.5, 0.3).translate(0, 5.2, 0), STEEL_D, swordMatrix); // the fuller
  // rust blooms and nicks along the edges
  for (let i = 0; i < 6; i++) {
    const ly = randomRange(-1, 5.5),
      side = random() < 0.5 ? -1 : 1;
    addTransformed(
      batch,
      new THREE.BoxGeometry(randomRange(0.2, 0.4), randomRange(0.3, 0.8), 0.3)
        .rotateZ(randomRange(-0.5, 0.5))
        .translate(side * randomRange(0.25, 0.6), ly, 0),
      RUST,
      swordMatrix,
    );
  }
  // crossguard with drooping quillons, a gold-chased centre
  addTransformed(batch, new THREE.BoxGeometry(4.2, 0.75, 0.95).translate(0, 11.6, 0), 0x3c3c42, swordMatrix);
  for (const s of [-1, 1]) {
    addTransformed(
      batch,
      new THREE.BoxGeometry(1.5, 0.55, 0.8).rotateZ(s * 0.45).translate(s * 2.6, 11.85, 0),
      0x3c3c42,
      swordMatrix,
    );
    addTransformed(batch, new THREE.DodecahedronGeometry(0.42, 0).translate(s * 3.2, 12.25, 0), 0x9a7a3a, swordMatrix);
  }
  addTransformed(batch, new THREE.BoxGeometry(1.4, 1.05, 1.05).translate(0, 11.6, 0), 0x9a7a3a, swordMatrix);
  // grip wound in old leather, pommel with an ember-stone
  addTransformed(batch, new THREE.CylinderGeometry(0.36, 0.42, 3.2, 8).translate(0, 13.6, 0), 0x4a2e20, swordMatrix);
  for (let i = 0; i < 5; i++)
    addTransformed(
      batch,
      new THREE.TorusGeometry(0.4, 0.07, 4, 10).rotateX(Math.PI / 2).translate(0, 12.3 + i * 0.62, 0),
      0x6a4a2a,
      swordMatrix,
    );
  addTransformed(batch, new THREE.DodecahedronGeometry(0.85, 0).translate(0, 15.6, 0), 0x8a7a50, swordMatrix);
  addTransformed(
    batch,
    new THREE.IcosahedronGeometry(0.34, 0).translate(0, 15.6, 0.62),
    hdrColor(0xff7a2a, 2.6),
    swordMatrix,
    true,
  );
  addTransformed(
    batch,
    new THREE.IcosahedronGeometry(0.34, 0).translate(0, 15.6, -0.62),
    hdrColor(0xff7a2a, 2.6),
    swordMatrix,
    true,
  );
  // a faded war-banner tied round the guard, hanging in rags
  for (let i = 0; i < 4; i++)
    addTransformed(
      batch,
      new THREE.BoxGeometry(0.42, randomRange(1.6, 2.8), 0.04).translate(-1.4 + i * 0.36, 10.4 - i * 0.12, 0.52),
      pickRandom([0x8a2a22, 0x7a2620, 0x9a3a2a]),
      swordMatrix,
    );
  // colliders: the blade and the guard
  const bladeCenter = swordPoint(0, 4.5, 0);
  staticBox(bladeCenter.x, bladeCenter.y, bladeCenter.z, 0.95, 7, 0.25, swordRotation);
  const guardCenter = swordPoint(0, 11.6, 0);
  staticBox(guardCenter.x, guardCenter.y, guardCenter.z, 2.2, 0.4, 0.5, swordRotation);
  buildBattlefield(x, z, yaw);
  // the knight who fell here: a reward at the blade's foot
  const [cx, cz] = localToWorld(x, z, yaw)(-0.6, -3.4);
  buildChest(cx, cz, yaw + Math.PI, rewards.might(1.05), "Open the fallen champion's coffer");
  scatterFlowers(x, z, 18, 7, [0xe85a6a, 0xffffff, 0xf2e7a0]);
}

/** Around the sword: the cracked earth, the old battlefield's debris and a broken standard. */
function buildBattlefield(x: number, z: number, yaw: number) {
  // the earth cracked open where it struck: slabs heaved up and outward
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + randomRange(-0.15, 0.15),
      d = randomRange(2.4, 4.2);
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d,
      s = randomRange(0.9, 1.6);
    const g = lump(new THREE.BoxGeometry(s * 1.6, s * 0.5, s * 1.1), 0.08, k);
    const py = groundHeight(px, pz) + s * 0.25;
    stoneBatch.add(g, pickRandom([0x8b877c, 0x7d786e, 0x938d82]), { x: px, y: py, z: pz }, [
      0,
      -a,
      randomRange(0.35, 0.7),
    ]);
    staticBox(px, py, pz, s * 0.6, s * 0.35, s * 0.45, new THREE.Quaternion().setFromAxisAngle(UP, -a));
  }
  for (let k = 0; k < 16; k++) {
    const a = random() * 6.28,
      d = randomRange(4.5, 7.5);
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    addRock(
      batch,
      px,
      groundHeight(px, pz) + 0.1,
      pz,
      randomRange(0.2, 0.45),
      pickRandom([0x8b877c, 0x7a756c, 0x6e6a62]),
    );
  }
  // the old battlefield: blades, shields, helms and broken spears in the grass
  const shields = [0x7a3a32, 0x3a4a6a, 0x6a5a3a, 0x4a5a3a];
  for (let i = 0; i < 9; i++) {
    const a = random() * 6.28,
      d = randomRange(7, 17);
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d,
      py = groundHeight(px, pz);
    const k = i % 3;
    if (k === 0)
      addSmallSword(
        vec3(px, py - 0.25, pz),
        random() * 6.28,
        randomRange(0.1, 0.45),
        randomRange(0.9, 1.2),
        random() < 0.5,
      );
    else if (k === 1)
      addRoundShield(px, pz, py + 0.08, random() * 6.28, Math.PI / 2 - randomRange(0.05, 0.25), pickRandom(shields));
    else addHelmet(px, py + 0.12, pz, random() * 6.28, randomRange(-0.6, 0.6), randomRange(-0.8, 0.8));
  }
  for (let i = 0; i < 5; i++) {
    const a = random() * 6.28,
      d = randomRange(8, 16);
    const px = x + Math.cos(a) * d,
      pz = z + Math.sin(a) * d;
    const b = random() * 6.28,
      L = randomRange(1.2, 2.2);
    const p0 = vec3(px, groundHeight(px, pz) + 0.06, pz),
      p1 = vec3(px + Math.cos(b) * L, 0, pz + Math.sin(b) * L);
    p1.y = groundHeight(p1.x, p1.z) + (i % 2 ? 0.06 : 0.7);
    addTaperedCylinder(batch, p0, p1, 0.035, 0.03, 0x5a4030, 5);
  }
  // a broken standard still upright, rags on the crossbar
  {
    const a = yaw + 2.2,
      px = x + Math.cos(a) * 9,
      pz = z + Math.sin(a) * 9,
      py = groundHeight(px, pz);
    addTaperedCylinder(batch, vec3(px, py - 0.3, pz), vec3(px + 0.25, py + 3.6, pz), 0.07, 0.05, WOOD_DARK, 6);
    addTaperedCylinder(batch, vec3(px - 0.45, py + 3.3, pz), vec3(px + 0.9, py + 3.45, pz), 0.035, 0.035, WOOD_DARK, 5);
    for (let i = 0; i < 3; i++)
      batch.add(
        new THREE.BoxGeometry(0.4, randomRange(0.7, 1.3), 0.03),
        0x3a4a6a,
        { x: px - 0.2 + i * 0.38, y: py + 2.75, z: pz + 0.02 },
        [0, 0, randomRange(-0.08, 0.08)],
      );
    propCylinder(px, py + 1.5, pz, 1.5, 0.12);
  }
}
