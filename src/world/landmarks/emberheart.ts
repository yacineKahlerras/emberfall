/** Landmark: the Emberheart, a vast dead tree with a live ember in its hollow. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { batch, hdrColor } from '../../core/batch';
import { cullable } from '../../core/cull';
import { scene } from '../../core/engine';
import { staticBox, staticCylinder } from '../../core/physics';
import { glowSprite } from '../../game/fx';
import { buildChest, rewards } from '../../game/interact';
import { lowestGroundUnder } from '../frontier/props';
import { fireSpots } from '../structures';
import {
  addTransformed,
  claimSpot,
  groundHeight,
  landmarkAnimations,
  lump,
  pickRandom,
  randomRange,
  addRock,
  addTaperedCylinder,
  UP,
  vec3,
} from './kit';
import { LANDMARKS } from './places';
import { scatterFlowers } from './props';

// ---------------------------------------------------------------------------------------------
// L1: The Emberheart, an ancient dead tree with a living ember in its hollow
// ---------------------------------------------------------------------------------------------

export function buildEmberheart() {
  const { x, z } = LANDMARKS.emberheart;
  claimSpot(x, z, 11, 'emberheart');
  const y0 = lowestGroundUnder(x, z, 2.6) - 0.3;
  // the hollow faces the lake road, so travellers see the glow
  const hollowDir = vec3(120 - x, 0, 15 - z).normalize();
  const hollowYaw = Math.atan2(hollowDir.x, hollowDir.z);
  buildDeadTree(x, z, y0, hollowDir, hollowYaw);
  buildHollowAndEmber(x, z, y0, hollowDir, hollowYaw);
  buildOfferings(x, z, hollowDir, hollowYaw);
}

/** The tree itself: twisting trunk, fluted buttresses, bare limbs, a fallen limb, and their colliders. */
function buildDeadTree(x: number, z: number, y0: number, hollowDir: THREE.Vector3, hollowYaw: number) {
  const BARK = [0x433832, 0x4c4038, 0x3c322c, 0x524640];
  // trunk: a slightly twisting column, thick and fluted at the base
  const spine = [vec3(0, 0, 0), vec3(0.3, 3.5, -0.2), vec3(-0.2, 7, 0.4), vec3(0.5, 10.5, 0.1), vec3(0.2, 13, -0.4)];
  const radii = [2.6, 2.0, 1.6, 1.15, 0.75];
  for (let i = 0; i < spine.length - 1; i++)
    addTaperedCylinder(
      batch,
      spine[i].clone().add(vec3(x, y0, z)),
      spine[i + 1].clone().add(vec3(x, y0, z)),
      radii[i],
      radii[i + 1],
      BARK[i % BARK.length],
      10,
    );
  // fluted buttresses at the foot
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.3;
    if (Math.abs(Math.atan2(Math.sin(a - (Math.PI / 2 - hollowYaw)), Math.cos(a - (Math.PI / 2 - hollowYaw)))) < 0.35)
      continue; // keep the hollow clear
    const c = Math.cos(a),
      s = Math.sin(a);
    addTaperedCylinder(
      batch,
      vec3(x + c * 1.6, y0 + 3.2, z + s * 1.6),
      vec3(x + c * 3.0, y0 + 0.4, z + s * 3.0),
      0.75,
      0.55,
      BARK[k % 4],
      6,
    );
    addTaperedCylinder(
      batch,
      vec3(x + c * 2.9, y0 + 0.6, z + s * 2.9),
      vec3(x + c * randomRange(5, 6.8), y0 - 0.2, z + s * randomRange(5, 6.8)),
      0.5,
      0.12,
      BARK[(k + 1) % 4],
      5,
    );
  }
  // limbs: gnarled and bare, spreading wide so the crown reads as a hand against the sky
  const branch = (p: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, depth: number) => {
    const bend = dir
      .clone()
      .add(vec3(randomRange(-0.25, 0.25), randomRange(-0.1, 0.15), randomRange(-0.25, 0.25)))
      .normalize();
    const mid = p.clone().addScaledVector(dir, len * 0.5);
    const end = mid.clone().addScaledVector(bend, len * 0.5);
    addTaperedCylinder(batch, p, mid, r, r * 0.82, pickRandom(BARK), 6);
    addTaperedCylinder(batch, mid, end, r * 0.82, r * 0.6, pickRandom(BARK), 6);
    if (depth <= 0) return;
    const n = depth >= 2 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const nd = bend
        .clone()
        .add(vec3(randomRange(-0.8, 0.8), randomRange(-0.1, 0.55), randomRange(-0.8, 0.8)))
        .normalize();
      branch(end, nd, len * randomRange(0.55, 0.72), r * 0.6, depth - 1);
    }
  };
  const top = spine[spine.length - 1].clone().add(vec3(x, y0, z));
  branch(top, vec3(0.15, 1, -0.1).normalize(), 4.5, 0.7, 2);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.7;
    const h = 7.5 + k * 1.1;
    const t = (h - 7) / 3.5;
    const base = spine[2]
      .clone()
      .lerp(spine[3], Math.min(1, t))
      .add(vec3(x, y0, z));
    branch(base, vec3(Math.cos(a), randomRange(0.45, 0.8), Math.sin(a)).normalize(), randomRange(5.5, 7), 0.72, 3);
  }
  // a dead limb on the ground beneath
  addTaperedCylinder(
    batch,
    vec3(
      x - hollowDir.z * 6 + hollowDir.x * 2,
      groundHeight(x - hollowDir.z * 6, z + hollowDir.x * 6) + 0.3,
      z + hollowDir.x * 6 + hollowDir.z * 2,
    ),
    vec3(
      x - hollowDir.z * 10 - hollowDir.x * 1,
      groundHeight(x - hollowDir.z * 10, z + hollowDir.x * 10) + 0.2,
      z + hollowDir.x * 10 - hollowDir.z * 1,
    ),
    0.38,
    0.2,
    BARK[1],
    6,
  );
  staticCylinder(x, y0 + 5.5, z, 5.5, 2.25);
  staticBox(
    x - hollowDir.z * 8 + hollowDir.x * 0.5,
    groundHeight(x - hollowDir.z * 8, z + hollowDir.x * 8) + 0.3,
    z + hollowDir.x * 8 + hollowDir.z * 0.5,
    2.2,
    0.3,
    0.3,
    new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-hollowDir.x, -hollowDir.z) + Math.PI / 2),
  );
}

/** The hollow in the trunk with fiery cracks above it, and the living ember glowing inside. */
function buildHollowAndEmber(x: number, z: number, y0: number, hollowDir: THREE.Vector3, hollowYaw: number) {
  // the hollow: a dark mouth in the trunk, rimmed with gnarled bark, an ember alive inside
  const hollowY = y0 + 2.7,
    hollowRadius = 2.12;
  const hollowCenter = vec3(x + hollowDir.x * hollowRadius, hollowY, z + hollowDir.z * hollowRadius);
  const hollowMatrix = new THREE.Matrix4().compose(
    hollowCenter,
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, hollowYaw, 0, 'YXZ')),
    vec3(1, 1, 1),
  );
  addTransformed(
    batch,
    new THREE.CircleGeometry(1, 14).scale(0.85, 1.4, 1).translate(0, 0, 0.06),
    0x0e0705,
    hollowMatrix,
  );
  addTransformed(
    batch,
    new THREE.CircleGeometry(1, 14).scale(0.55, 0.95, 1).translate(0, -0.1, 0.07),
    hdrColor(0x7a2a0a, 1.2),
    hollowMatrix,
    true,
  ); // the glow on the inner walls
  addTransformed(
    batch,
    lump(new THREE.TorusGeometry(1, 0.26, 5, 14), 0.1, 3)
      .scale(0.92, 1.45, 1)
      .translate(0, 0, 0.16),
    0x2e2622,
    hollowMatrix,
  );
  // fiery cracks in the bark running up from the hollow
  for (let i = 0; i < 4; i++) {
    const a = hollowYaw + randomRange(-0.5, 0.5);
    const y1 = hollowY + randomRange(0.8, 1.2),
      y2 = y1 + randomRange(1.2, 2.6);
    const r1 = 2.08,
      r2 = 1.9;
    addTaperedCylinder(
      batch,
      vec3(x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1),
      vec3(x + Math.sin(a + randomRange(-0.15, 0.15)) * r2, y2, z + Math.cos(a + randomRange(-0.15, 0.15)) * r2),
      0.05,
      0.02,
      hdrColor(0xff5a1a, 1.8),
      3,
      true,
    );
  }
  const emberMat = new THREE.MeshBasicMaterial({ color: hdrColor(0xff6a1a, 3.5), toneMapped: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: hdrColor(0xffd080, 5), toneMapped: false });
  const ember = new THREE.Group();
  const emberShell = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 0), emberMat);
  const emberCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), coreMat);
  emberCore.position.z = 0.18;
  ember.add(emberShell, emberCore);
  ember.position.copy(hollowCenter).addScaledVector(hollowDir, 0.05);
  ember.position.y -= 0.15;
  const halo = glowSprite(new THREE.Color(2.2, 0.9, 0.25), 2.6);
  halo.position.copy(ember.position).addScaledVector(hollowDir, 0.4);
  scene.add(ember, halo);
  cullable(ember, 260);
  cullable(halo, 260);
  fireSpots.push(ember.position.clone());
  landmarkAnimations.push((t) => {
    const glow = 0.75 + 0.25 * Math.sin(t * 1.3) + 0.06 * Math.sin(t * 7.1);
    emberMat.color.setHex(0xff6a1a).multiplyScalar(2.4 + glow * 1.8);
    ember.rotation.y = t * 0.4;
    ember.rotation.x = t * 0.27;
    halo.material.opacity = 0.3 + glow * 0.3;
    halo.scale.setScalar(2.2 + glow * 0.8);
  });
}

/** Charred offerings before the hollow: a coffer, warming stones and flowers. */
function buildOfferings(x: number, z: number, hollowDir: THREE.Vector3, hollowYaw: number) {
  // charred offerings and the tinder of travellers who stopped to warm their hands
  const toWorld = localToWorld(x, z, hollowYaw);
  const [cx, cz] = toWorld(1.6, 4.4);
  buildChest(cx, cz, hollowYaw + 0.3, rewards.loot(vec3(cx, 0, cz), 60, 1), 'Open the charred coffer');
  const [sx, sz] = toWorld(-1.8, 4.2);
  for (let i = 0; i < 3; i++)
    addRock(
      batch,
      sx + randomRange(-0.6, 0.6),
      groundHeight(sx, sz) + 0.2,
      sz + randomRange(-0.6, 0.6),
      randomRange(0.35, 0.55),
      pickRandom([0x8b877c, 0x7a756c]),
    );
  scatterFlowers(x + hollowDir.x * 4, z + hollowDir.z * 4, 10, 2.2, [0xff9a3a, 0xffd060, 0xe85a2a]);
}
