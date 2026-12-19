/** Sir Aldric's tomb: dais, broken sarcophagus, rune circle, banners, his coffer and the spirit wisps over the circle. */
import * as THREE from 'three';
import { hdr } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { glowPointsMaterial } from '../../core/engine';
import { chest, rewards, type Interactable } from '../../game/interact';
import { ui } from '../../game/ui';
import { quest } from '../../game/story';
import { saveGame } from '../../game/save';
import { rand, rr, TRIM, DARK, IRON, bonePile, candle, candles, roots } from './kit';
import { TOMB, W } from './plan';
import { S, B, root, stone } from './shared';
import { block, room, pilastersZ, cornerWebs } from './masonry';
import { lightAt } from './light-pool';
import { runeBox, runeGeos, runeMat } from './runes';
import { aldric } from './spawns';

/** Sir Aldric's tomb: dais, broken sarcophagus, rune circle, banners, his coffer. */
let chestIt: Interactable;
let chestOpened = false;
const wisps: { p: THREE.Vector3; a: number; r: number; h: number; s: number }[] = [];
let wispPts: THREE.Points;

/** The dais under the sarcophagus: its top, and the sarcophagus's Z. */
const sy = 0.5;
const sz = -493.8;

export function buildTomb() {
  buildTombRoom();
  buildSarcophagus();
  buildCandelabra();
  buildRuneCircle();
  hangBanners();
  buildKnightsCoffins();
  buildCollapse();
  placeCoffer();
  buildWisps();
}

function buildTombRoom() {
  const R = TOMB;
  room(R, { s: 0 });
  const PZ = [-483, -488, -493];
  pilastersZ(R.x0, 1, PZ, R.h - 0.6);
  pilastersZ(R.x1, -1, PZ, R.h - 0.6);
  for (const z of PZ) {
    S.box(W(R), 0.5, 0.6, TRIM, 0, R.h - 0.25, z);
    for (const s of [-1, 1]) runeBox(0.04, 4.6, 0.09, s * (R.x1 - 0.38), 3.1, z);
  }
  S.box(0.6, 0.5, R.z1 - R.z0, TRIM, 0, R.h - 0.25, (R.z0 + R.z1) / 2);
  S.cyl(0.55, 0.4, 0.5, 8, 0x8a8276, 0, R.h - 0.6, -488);
  runeBox(0.5, 0.04, 0.5, 0, R.h - 0.86, -488, 0, Math.PI / 4);
}

function buildSarcophagus() {
  // dais and steps
  block(9.2, 0.5, 6.2, 0, 0.25, -493.6, 0x857f74);
  block(9.2, 0.25, 0.7, 0, 0.125, -490.15, 0x8a8478);
  S.box(9.4, 0.08, 6.4, TRIM, 0, 0.5, -493.6);
  // the sarcophagus, lid shoved aside from within
  block(1.4, 1.0, 2.6, 0, sy + 0.5, sz, 0x8a8478);
  S.box(1.56, 0.18, 2.76, TRIM, 0, sy + 0.09, sz);
  S.box(1.5, 0.12, 2.7, TRIM, 0, sy + 0.94, sz);
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++) S.box(0.04, 0.5, 0.62, 0x6e685e, s * 0.71, sy + 0.5, sz - 0.8 + k * 0.8);
  B.box(1.08, 0.04, 2.28, DARK, 0, sy + 1.0, sz);
  B.box(1.0, 0.02, 2.2, hdr(0x3a8cff, 0.7), 0, sy + 0.92, sz, 0, true);
  const lidYaw = 0.28;
  S.add(new THREE.BoxGeometry(1.5, 0.2, 2.75), 0x938c80, { x: 0.62, y: sy + 1.12, z: sz + 0.2 }, [0.02, lidYaw, -0.08]);
  // his effigy on the lid: a knight with his sword on his breast
  const ex = 0.62,
    ez = sz + 0.2,
    ey = sy + 1.25;
  const E = (lz: number) => ({ x: ex + Math.sin(lidYaw) * lz, y: ey - 0.03 * lz * 0, z: ez + Math.cos(lidYaw) * lz });
  S.add(new THREE.CapsuleGeometry(0.26, 1.4, 4, 8), 0x9a9488, E(-0.1), [Math.PI / 2, lidYaw, 0], {
    x: 1,
    y: 1,
    z: 0.55,
  });
  S.add(new THREE.SphereGeometry(0.2, 10, 8), 0x9a9488, E(0.98), [0, lidYaw, 0], { x: 1, y: 0.8, z: 1.1 });
  S.add(new THREE.BoxGeometry(0.08, 0.05, 1.3), 0xa8a296, { ...E(0.05), y: ey + 0.15 }, [0, lidYaw, 0]);
  S.add(new THREE.BoxGeometry(0.4, 0.06, 0.07), 0xa8a296, { ...E(0.6), y: ey + 0.16 }, [0, lidYaw, 0]);
  // a broken corner of the lid on the dais
  S.add(new THREE.BoxGeometry(0.6, 0.2, 0.5), 0x938c80, { x: -1.3, y: sy + 0.1, z: sz - 1.6 }, [0.1, 0.7, 0.15]);
  S.add(new THREE.DodecahedronGeometry(0.16, 0), 0x938c80, { x: -1.0, y: sy + 0.1, z: sz - 0.9 });
}

function buildCandelabra() {
  // candelabra either side
  for (const s of [-1, 1]) {
    const x = s * 2.7,
      z = -491.6;
    B.cyl(0.035, 0.05, 1.7, 6, IRON, x, sy + 0.85, z);
    B.cyl(0.25, 0.3, 0.05, 8, IRON, x, sy + 0.03, z);
    B.add(new THREE.TorusGeometry(0.3, 0.025, 4, 12, Math.PI), IRON, { x, y: sy + 1.7, z }, [0, 0, Math.PI]);
    for (const dx of [-0.3, 0, 0.3]) {
      B.cyl(0.06, 0.04, 0.05, 6, IRON, x + dx, sy + 1.72 + (dx === 0 ? 0.12 : 0), z);
      candle(B, x + dx, sy + 1.74 + (dx === 0 ? 0.12 : 0), z, rr(0.22, 0.32), 0.04);
    }
    lightAt(new THREE.Vector3(x, sy + 2.3, z), 0xffa050, 6, 9);
    candles(B, s * 1.4, sy, -490.9, 4, 0.25);
  }
}

function buildRuneCircle() {
  // the rune circle before the dais
  const rc = new THREE.Vector3(0, 0.012, -484.8);
  for (const [r0, w] of [
    [3.3, 0.07],
    [2.85, 0.05],
    [1.2, 0.05],
  ] as const) {
    const ring = new THREE.RingGeometry(r0 - w, r0, 64).rotateX(-Math.PI / 2).translate(rc.x, rc.y, rc.z);
    runeGeos.push(ring);
  }
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2,
      a1 = a0 + (Math.PI * 2) / 3;
    const p0 = new THREE.Vector3(Math.cos(a0) * 2.85, 0, Math.sin(a0) * 2.85),
      p1 = new THREE.Vector3(Math.cos(a1) * 2.85, 0, Math.sin(a1) * 2.85);
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    runeBox(
      p0.distanceTo(p1),
      0.004,
      0.045,
      rc.x + mid.x,
      rc.y,
      rc.z + mid.z,
      0,
      -Math.atan2(p1.z - p0.z, p1.x - p0.x),
    );
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1,
      r = 3.07;
    const x = rc.x + Math.cos(a) * r,
      z = rc.z + Math.sin(a) * r;
    runeBox(0.04, 0.004, 0.26, x, rc.y, z, 0, -a + (i % 3) * 0.4);
    runeBox(
      0.16,
      0.004,
      0.035,
      x + Math.cos(a) * 0.05,
      rc.y,
      z + Math.sin(a) * 0.05,
      0,
      -a + Math.PI / 2 + (i % 2) * 0.5,
    );
  }
  lightAt(new THREE.Vector3(0, 1.3, rc.z), 0x5aa8ff, 9, 12, true);
}

function hangBanners() {
  const R = TOMB;
  // tattered banners of the Ember Watch between the pilasters
  for (const s of [-1, 1])
    for (const z of [-485.5, -490.5]) {
      const x = s * (R.x1 - 0.12);
      B.add(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 5), IRON, { x: x - s * 0.06, y: 6.62, z }, [Math.PI / 2, 0, 0]);
      const strips = 7;
      for (let k = 0; k < strips; k++) {
        const len = rr(2.4, 3.4) - Math.abs(k - 3) * 0.12;
        const zz = z - 0.66 + (k + 0.5) * (1.32 / strips);
        B.box(
          0.03,
          len,
          1.32 / strips + 0.005,
          k === 0 || k === strips - 1 ? 0x8a6a2a : 0x4a1414,
          x - s * 0.04,
          6.55 - len / 2,
          zz,
          0,
        );
      }
      B.box(0.035, 0.5, 0.5, 0x9a7a3a, x - s * 0.06, 5.5, z, Math.PI / 4);
      B.add(
        new THREE.BoxGeometry(0.04, 0.3, 0.3),
        hdr(0xff8a3a, 0.9),
        { x: x - s * 0.08, y: 5.5, z },
        [Math.PI / 4, 0, 0],
        undefined,
        true,
      );
    }
}

function buildKnightsCoffins() {
  // stone coffins of his men along the walls
  for (const [x, z] of [
    [-8.2, -481.4],
    [8.2, -481.4],
    [-8.2, -495.4],
  ] as const) {
    block(1.0, 0.75, 2.2, x, 0.375, z, 0x7e786e);
    S.box(1.12, 0.16, 2.32, 0x8e887c, x, 0.83, z);
    if (rand() < 0.7) candles(B, x, 0.91, z + rr(-0.5, 0.5), 3, 0.2);
  }
}

function buildCollapse() {
  const R = TOMB;
  // a collapse in the north-east corner, roots through the crack
  for (let i = 0; i < 14; i++) {
    const s = rr(0.25, 0.75);
    S.add(new THREE.DodecahedronGeometry(s, 0), stone(), { x: rr(6.4, 9.4), y: s * 0.5, z: rr(-496.5, -492.5) }, [
      rand() * 3,
      rand() * 3,
      0,
    ]);
  }
  staticBox(8, 0.6, -494.5, 1.6, 0.6, 2);
  roots(B, 7.8, R.h, -494.6, 9, 3.4);
  for (const [x, z, r, n] of [
    [-7, -486.4, 0.6, 8],
    [6.4, -484.2, 0.5, 6],
    [-3.6, -480.6, 0.4, 5],
    [2.2, -489.2, 0.4, 4],
  ] as const)
    bonePile(B, x, 0, z, r, n);
  cornerWebs(R, R.h - 0.6);
}

function placeCoffer() {
  // the coffer, and its keeper
  const cp = new THREE.Vector3(0, 0, -488.75);
  chestIt = chest(
    cp.x,
    cp.z,
    0,
    () => {
      chestOpened = true;
      rewards.loot(cp, 250, 2)();
      rewards.might(1.1)();
      quest.barrow = true;
      saveGame();
      setTimeout(() => ui.banner('The Barrow is Quiet', "Sir Aldric's oath is ended"), 1400);
    },
    "Open Sir Aldric's coffer",
  );
}

function buildWisps() {
  // blue spirit motes drifting over the circle
  for (let i = 0; i < 14; i++)
    wisps.push({
      p: new THREE.Vector3(),
      a: rand() * 6.3,
      r: rr(0.6, 3.4),
      h: rr(0.3, 2.6),
      s: rr(0.15, 0.45) * (rand() < 0.5 ? -1 : 1),
    });
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(wisps.length * 3), 3));
  wispPts = new THREE.Points(wg, glowPointsMaterial(new THREE.Color(0.5, 1.1, 2.4), 0.12, 10));
  wispPts.frustumCulled = false;
  root.add(wispPts);
}

/** After a save where the barrow was finished: the coffer is already plundered. */
export function markCofferPlundered() {
  chestOpened = true;
  chestIt.enabled = false;
}

/** Per frame inside: the runes breathe while Aldric walks, the wisps circle, and both calm once he is laid to rest. */
export function updateTombGlow(dt: number, time: number) {
  // runes breathe while he walks; dim once he is laid to rest
  const calm = aldric && !aldric.alive;
  const pulse = calm ? 0.35 : 0.8 + Math.sin(time * 1.4) * 0.2 + (aldric.engaged ? 0.35 : 0);
  runeMat.color.copy(hdr(0x4ab8ff, 2.2 * pulse));
  // spirit motes circling the rune circle
  const wp = wispPts.geometry.attributes.position as THREE.BufferAttribute;
  wisps.forEach((w, i) => {
    w.a += w.s * dt;
    wp.setXYZ(i, Math.cos(w.a) * w.r, w.h + Math.sin(time * 0.8 + i) * 0.25, -484.8 + Math.sin(w.a) * w.r);
  });
  wp.needsUpdate = true;
  wispPts.visible = !calm;
}

/** The coffer stays sealed while its keeper stands. */
export function updateCoffer() {
  // the coffer stays sealed while its keeper stands
  if (!chestOpened) chestIt.enabled = !aldric.alive;
}
