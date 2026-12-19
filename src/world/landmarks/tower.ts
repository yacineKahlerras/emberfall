/** Landmark: the Sellsword's Tower, a leaning ruin with a lit camp at its foot. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { buildChest, rewards } from '../../game/interact';
import { IRON_COLOR, LOG_COLORS, lowestGroundUnder, propBox, WOOD_DARK } from '../frontier/props';
import { GRASS_CLEAR } from '../layout';
import { buildFireRing } from './fires';
import {
  addTransformed,
  claimSpot,
  groundHeight,
  pickRandom,
  random,
  randomRange,
  addRock,
  stoneBatch,
  addTaperedCylinder,
  UP,
  vec3,
} from './kit';
import { LANDMARKS } from './places';
import { addBedroll, addSmallSword } from './props';

// ---------------------------------------------------------------------------------------------
// L4: The Sellsword's Tower, leaning on the north-east hill, a fire still burning at its foot
// ---------------------------------------------------------------------------------------------

export function buildSellswordsTower() {
  const { x, z } = LANDMARKS.tower;
  claimSpot(x, z, 12, 'tower');
  // the breach and the camp face the keep road, the tower leans away from them
  const breachDir = vec3(30 - x, 0, -70 - z).normalize();
  const breachYaw = Math.atan2(breachDir.x, breachDir.z);
  const leanYaw = breachYaw + Math.PI,
    lean = 0.12;
  const baseY = lowestGroundUnder(x, z, 3.6) - 1.2;
  const towerMatrix = new THREE.Matrix4().compose(
    vec3(x, baseY, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(lean, leanYaw, 0, 'YXZ')),
    vec3(1, 1, 1),
  );
  const towerRotation = new THREE.Quaternion().setFromRotationMatrix(towerMatrix);
  const sectionCount = 14,
    innerRadius = 3.1,
    wallThickness = 0.85,
    courseHeight = 2.1,
    maxCourses = 11;
  const sectionWidth = ((Math.PI * 2 * (innerRadius + wallThickness / 2)) / sectionCount) * 1.02;
  const stoneColors = [0x8d867b, 0x958e82, 0x857e73, 0x7f786d];
  for (let k = 0; k < sectionCount; k++) {
    const sectionAngle = (k / sectionCount) * Math.PI * 2;
    const angleFromBreach = Math.abs(
      Math.atan2(Math.sin(sectionAngle + leanYaw - breachYaw), Math.cos(sectionAngle + leanYaw - breachYaw)),
    );
    const breach = angleFromBreach < 0.3;
    // a jagged crown: high on the far side, broken low over the collapse
    const crown = 18.5 + Math.sin(k * 2.3) * 1.8 + Math.cos(k * 1.1) * 1.3 - (angleFromBreach < 1.2 ? 4.5 : 0);
    let run0 = -1,
      run1 = -1;
    for (let t = 0; t < maxCourses; t++) {
      const ty = t * courseHeight + courseHeight / 2;
      if (ty > crown) break;
      if (breach && t < 2) continue; // the doorway, smashed wide
      if ((k === 4 || k === 10) && (t === 4 || t === 6)) continue; // arrow slits
      const h = Math.min(courseHeight, crown - t * courseHeight + 0.4);
      const g = new THREE.BoxGeometry(sectionWidth, h, wallThickness)
        .translate(0, t * courseHeight + h / 2, innerRadius + wallThickness / 2)
        .rotateY(sectionAngle);
      addTransformed(stoneBatch, g, pickRandom(stoneColors), towerMatrix);
      if (run0 < 0) run0 = t * courseHeight;
      run1 = t * courseHeight + h;
    }
    if (run0 >= 0) {
      // one collider per wall section, from the lowest course it has to its top
      const c = vec3(0, (run0 + run1) / 2, innerRadius + wallThickness / 2)
        .applyAxisAngle(UP, sectionAngle)
        .applyMatrix4(towerMatrix);
      const sectionRotation = towerRotation.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, sectionAngle));
      staticBox(c.x, c.y, c.z, sectionWidth / 2, (run1 - run0) / 2, wallThickness / 2, sectionRotation);
    }
  }
  // string courses and a broken parapet corbel ring part-way up
  for (let k = 0; k < sectionCount; k++) {
    const sectionAngle = (k / sectionCount) * Math.PI * 2;
    const angleFromBreach = Math.abs(
      Math.atan2(Math.sin(sectionAngle + leanYaw - breachYaw), Math.cos(sectionAngle + leanYaw - breachYaw)),
    );
    if (angleFromBreach < 1.3) continue;
    addTransformed(
      stoneBatch,
      new THREE.BoxGeometry(sectionWidth * 1.02, 0.35, 0.35)
        .translate(0, 13.3, innerRadius + wallThickness + 0.12)
        .rotateY(sectionAngle),
      0x9a9386,
      towerMatrix,
    );
  }
  // the collapse: fallen masonry spilled out on the leaning side
  for (let i = 0; i < 26; i++) {
    const a = leanYaw + randomRange(-0.9, 0.9),
      d = randomRange(4.5, 11);
    const px = x + Math.sin(a) * d,
      pz = z + Math.cos(a) * d,
      s = randomRange(0.4, 1.0);
    const yr = random() * 6.28;
    stoneBatch.add(
      new THREE.BoxGeometry(s * 1.4, s * 0.7, s),
      pickRandom(stoneColors),
      { x: px, y: groundHeight(px, pz) + s * 0.25, z: pz },
      [randomRange(-0.4, 0.4), yr, randomRange(-0.4, 0.4)],
    );
    if (s > 0.75) propBox(px, groundHeight(px, pz) + s * 0.25, pz, s * 0.7, s * 0.35, s * 0.5, yr);
  }
  // rubble inside
  for (let i = 0; i < 6; i++)
    addRock(
      stoneBatch,
      x + randomRange(-1.6, 1.6),
      groundHeight(x, z) + 0.15,
      z + randomRange(-1.6, 1.6),
      randomRange(0.3, 0.5),
      pickRandom(stoneColors),
    );
  buildSellswordCamp(x, z, breachYaw);
  // what he guards: inside the tower
  const [cx, cz] = localToWorld(x, z, breachYaw)(0, -0.8);
  buildChest(cx, cz, breachYaw, rewards.vitality(5), "Open the sellsword's strongbox");
}

/** The sellsword's camp outside the breach: fire and cookpot, bedroll and lean-to, his sword and a seat log. */
function buildSellswordCamp(x: number, z: number, breachYaw: number) {
  // the sellsword's camp outside the breach
  const toWorld = localToWorld(x, z, breachYaw);
  const [fireX, fireZ] = toWorld(0, 7.2);
  buildFireRing(fireX, fireZ, true);
  // a cookpot on a tripod over the fire
  {
    const y = groundHeight(fireX, fireZ);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      addTaperedCylinder(
        batch,
        vec3(fireX + Math.cos(a) * 0.75, y - 0.05, fireZ + Math.sin(a) * 0.75),
        vec3(fireX, y + 1.45, fireZ),
        0.03,
        0.03,
        WOOD_DARK,
        4,
      );
    }
    batch.add(new THREE.SphereGeometry(0.24, 9, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0x2e2a28, {
      x: fireX,
      y: y + 0.95,
      z: fireZ,
    });
    addTaperedCylinder(batch, vec3(fireX, y + 1.45, fireZ), vec3(fireX, y + 0.95, fireZ), 0.008, 0.008, IRON_COLOR, 3);
  }
  // bedroll and a lean-to of poles and hide
  const [bx, bz] = toWorld(-2.6, 8.4);
  addBedroll(bx, bz, breachYaw + 1.2, 0x6a4a3a, 0x4a5a6a);
  {
    const [lx, lz] = toWorld(-2.6, 9.6),
      y = groundHeight(lx, lz);
    const leanToToWorld = localToWorld(lx, lz, breachYaw + 1.2);
    for (const s of [-1, 1]) {
      const [px, pz] = leanToToWorld(s * 1.0, 0.1);
      addTaperedCylinder(batch, vec3(px, y - 0.1, pz), vec3(px, y + 1.35, pz), 0.045, 0.04, WOOD_DARK, 5);
    }
    const [rx, rz] = leanToToWorld(0, -0.4);
    batch.add(new THREE.BoxGeometry(2.3, 0.05, 1.5), 0x6e5440, { x: rx, y: y + 0.85, z: rz }, [
      0.75,
      breachYaw + 1.2,
      0,
    ]);
    propBox(rx, y + 0.7, rz, 1.15, 0.6, 0.2, breachYaw + 1.2);
  }
  // his sword left leaning on a stone, a seat log
  const [sx, sz] = toWorld(2.2, 8.8);
  addRock(batch, sx, groundHeight(sx, sz) + 0.3, sz, 0.6, 0x8b877c, 0.8);
  addSmallSword(vec3(sx - 0.55, groundHeight(sx, sz) - 0.05, sz), breachYaw + 1.6, 0.35, 1.05);
  {
    const [lx, lz] = toWorld(1.6, 6.0),
      y = groundHeight(lx, lz) + 0.22;
    batch.add(
      new THREE.CylinderGeometry(0.22, 0.24, 1.8, 8).rotateZ(Math.PI / 2),
      pickRandom(LOG_COLORS),
      { x: lx, y, z: lz },
      [0, breachYaw + 0.5, 0],
    );
    propBox(lx, y, lz, 0.9, 0.22, 0.22, breachYaw + 0.5);
  }
  GRASS_CLEAR.push({ x: fireX, z: fireZ, r: 3.2 }, { x: bx, z: bz, r: 2.0 });
}
