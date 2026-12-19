/** Sir Aldric's tomb: dais, broken sarcophagus, rune circle, banners, his coffer and the spirit wisps over the circle. */
import * as THREE from 'three';
import { hdrColor } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { glowPointsMaterial } from '../../core/engine';
import { buildChest, rewards, type Interactable } from '../../game/interact';
import { ui } from '../../game/ui';
import { quest } from '../../game/story';
import { saveGame } from '../../game/save';
import { random, randomRange, TRIM, DARK, IRON, bonePile, candle, candles, roots } from './kit';
import { TOMB, roomWidth } from './plan';
import { masonryBatch, propBatch, cryptRoot, randomStoneColor } from './shared';
import { addSolidBlock, addRoomShell, addPilastersAlongZ, addCornerWebs } from './masonry';
import { addLightAnchor } from './light-pool';
import { addRuneBox, runeGeometries, runeMaterial } from './runes';
import { aldric } from './spawns';

/** Sir Aldric's tomb: dais, broken sarcophagus, rune circle, banners, his coffer. */
let cofferInteractable: Interactable;
let isCofferOpened = false;
const spiritWisps: { position: THREE.Vector3; angle: number; radius: number; height: number; speed: number }[] = [];
let wispPoints: THREE.Points;

/** The dais under the sarcophagus: its top, and the sarcophagus's Z. */
const DAIS_TOP_Y = 0.5;
const SARCOPHAGUS_Z = -493.8;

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
  const bounds = TOMB;
  addRoomShell(bounds, { s: 0 });
  const pilasterZs = [-483, -488, -493];
  addPilastersAlongZ(bounds.x0, 1, pilasterZs, bounds.h - 0.6);
  addPilastersAlongZ(bounds.x1, -1, pilasterZs, bounds.h - 0.6);
  for (const z of pilasterZs) {
    masonryBatch.box(roomWidth(bounds), 0.5, 0.6, TRIM, 0, bounds.h - 0.25, z);
    for (const side of [-1, 1]) addRuneBox(0.04, 4.6, 0.09, side * (bounds.x1 - 0.38), 3.1, z);
  }
  masonryBatch.box(0.6, 0.5, bounds.z1 - bounds.z0, TRIM, 0, bounds.h - 0.25, (bounds.z0 + bounds.z1) / 2);
  masonryBatch.cyl(0.55, 0.4, 0.5, 8, 0x8a8276, 0, bounds.h - 0.6, -488);
  addRuneBox(0.5, 0.04, 0.5, 0, bounds.h - 0.86, -488, 0, Math.PI / 4);
}

function buildSarcophagus() {
  // dais and steps
  addSolidBlock(9.2, 0.5, 6.2, 0, 0.25, -493.6, 0x857f74);
  addSolidBlock(9.2, 0.25, 0.7, 0, 0.125, -490.15, 0x8a8478);
  masonryBatch.box(9.4, 0.08, 6.4, TRIM, 0, 0.5, -493.6);
  // the sarcophagus, lid shoved aside from within
  addSolidBlock(1.4, 1.0, 2.6, 0, DAIS_TOP_Y + 0.5, SARCOPHAGUS_Z, 0x8a8478);
  masonryBatch.box(1.56, 0.18, 2.76, TRIM, 0, DAIS_TOP_Y + 0.09, SARCOPHAGUS_Z);
  masonryBatch.box(1.5, 0.12, 2.7, TRIM, 0, DAIS_TOP_Y + 0.94, SARCOPHAGUS_Z);
  for (const side of [-1, 1])
    for (let k = 0; k < 3; k++)
      masonryBatch.box(0.04, 0.5, 0.62, 0x6e685e, side * 0.71, DAIS_TOP_Y + 0.5, SARCOPHAGUS_Z - 0.8 + k * 0.8);
  propBatch.box(1.08, 0.04, 2.28, DARK, 0, DAIS_TOP_Y + 1.0, SARCOPHAGUS_Z);
  propBatch.box(1.0, 0.02, 2.2, hdrColor(0x3a8cff, 0.7), 0, DAIS_TOP_Y + 0.92, SARCOPHAGUS_Z, 0, true);
  const lidYaw = 0.28;
  masonryBatch.add(
    new THREE.BoxGeometry(1.5, 0.2, 2.75),
    0x938c80,
    { x: 0.62, y: DAIS_TOP_Y + 1.12, z: SARCOPHAGUS_Z + 0.2 },
    [0.02, lidYaw, -0.08],
  );
  // his effigy on the lid: a knight with his sword on his breast
  const effigyX = 0.62,
    effigyZ = SARCOPHAGUS_Z + 0.2,
    effigyY = DAIS_TOP_Y + 1.25;
  const alongEffigy = (along: number) => ({
    x: effigyX + Math.sin(lidYaw) * along,
    y: effigyY - 0.03 * along * 0,
    z: effigyZ + Math.cos(lidYaw) * along,
  });
  masonryBatch.add(new THREE.CapsuleGeometry(0.26, 1.4, 4, 8), 0x9a9488, alongEffigy(-0.1), [Math.PI / 2, lidYaw, 0], {
    x: 1,
    y: 1,
    z: 0.55,
  });
  masonryBatch.add(new THREE.SphereGeometry(0.2, 10, 8), 0x9a9488, alongEffigy(0.98), [0, lidYaw, 0], {
    x: 1,
    y: 0.8,
    z: 1.1,
  });
  masonryBatch.add(new THREE.BoxGeometry(0.08, 0.05, 1.3), 0xa8a296, { ...alongEffigy(0.05), y: effigyY + 0.15 }, [
    0,
    lidYaw,
    0,
  ]);
  masonryBatch.add(new THREE.BoxGeometry(0.4, 0.06, 0.07), 0xa8a296, { ...alongEffigy(0.6), y: effigyY + 0.16 }, [
    0,
    lidYaw,
    0,
  ]);
  // a broken corner of the lid on the dais
  masonryBatch.add(
    new THREE.BoxGeometry(0.6, 0.2, 0.5),
    0x938c80,
    { x: -1.3, y: DAIS_TOP_Y + 0.1, z: SARCOPHAGUS_Z - 1.6 },
    [0.1, 0.7, 0.15],
  );
  masonryBatch.add(new THREE.DodecahedronGeometry(0.16, 0), 0x938c80, {
    x: -1.0,
    y: DAIS_TOP_Y + 0.1,
    z: SARCOPHAGUS_Z - 0.9,
  });
}

function buildCandelabra() {
  // candelabra either side
  for (const side of [-1, 1]) {
    const x = side * 2.7,
      z = -491.6;
    propBatch.cyl(0.035, 0.05, 1.7, 6, IRON, x, DAIS_TOP_Y + 0.85, z);
    propBatch.cyl(0.25, 0.3, 0.05, 8, IRON, x, DAIS_TOP_Y + 0.03, z);
    propBatch.add(new THREE.TorusGeometry(0.3, 0.025, 4, 12, Math.PI), IRON, { x, y: DAIS_TOP_Y + 1.7, z }, [
      0,
      0,
      Math.PI,
    ]);
    for (const dx of [-0.3, 0, 0.3]) {
      propBatch.cyl(0.06, 0.04, 0.05, 6, IRON, x + dx, DAIS_TOP_Y + 1.72 + (dx === 0 ? 0.12 : 0), z);
      candle(propBatch, x + dx, DAIS_TOP_Y + 1.74 + (dx === 0 ? 0.12 : 0), z, randomRange(0.22, 0.32), 0.04);
    }
    addLightAnchor(new THREE.Vector3(x, DAIS_TOP_Y + 2.3, z), 0xffa050, 6, 9);
    candles(propBatch, side * 1.4, DAIS_TOP_Y, -490.9, 4, 0.25);
  }
}

function buildRuneCircle() {
  // the rune circle before the dais
  const circleCenter = new THREE.Vector3(0, 0.012, -484.8);
  for (const [outerRadius, ringWidth] of [
    [3.3, 0.07],
    [2.85, 0.05],
    [1.2, 0.05],
  ] as const) {
    const ring = new THREE.RingGeometry(outerRadius - ringWidth, outerRadius, 64)
      .rotateX(-Math.PI / 2)
      .translate(circleCenter.x, circleCenter.y, circleCenter.z);
    runeGeometries.push(ring);
  }
  for (let i = 0; i < 6; i++) {
    const fromAngle = (i / 6) * Math.PI * 2,
      toAngle = fromAngle + (Math.PI * 2) / 3;
    const from = new THREE.Vector3(Math.cos(fromAngle) * 2.85, 0, Math.sin(fromAngle) * 2.85),
      to = new THREE.Vector3(Math.cos(toAngle) * 2.85, 0, Math.sin(toAngle) * 2.85);
    const mid = from.clone().add(to).multiplyScalar(0.5);
    addRuneBox(
      from.distanceTo(to),
      0.004,
      0.045,
      circleCenter.x + mid.x,
      circleCenter.y,
      circleCenter.z + mid.z,
      0,
      -Math.atan2(to.z - from.z, to.x - from.x),
    );
  }
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2 + 0.1,
      radius = 3.07;
    const x = circleCenter.x + Math.cos(angle) * radius,
      z = circleCenter.z + Math.sin(angle) * radius;
    addRuneBox(0.04, 0.004, 0.26, x, circleCenter.y, z, 0, -angle + (i % 3) * 0.4);
    addRuneBox(
      0.16,
      0.004,
      0.035,
      x + Math.cos(angle) * 0.05,
      circleCenter.y,
      z + Math.sin(angle) * 0.05,
      0,
      -angle + Math.PI / 2 + (i % 2) * 0.5,
    );
  }
  addLightAnchor(new THREE.Vector3(0, 1.3, circleCenter.z), 0x5aa8ff, 9, 12, true);
}

function hangBanners() {
  const bounds = TOMB;
  // tattered banners of the Ember Watch between the pilasters
  for (const side of [-1, 1])
    for (const z of [-485.5, -490.5]) {
      const x = side * (bounds.x1 - 0.12);
      propBatch.add(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 5), IRON, { x: x - side * 0.06, y: 6.62, z }, [
        Math.PI / 2,
        0,
        0,
      ]);
      const stripCount = 7;
      for (let strip = 0; strip < stripCount; strip++) {
        const stripLength = randomRange(2.4, 3.4) - Math.abs(strip - 3) * 0.12;
        const stripZ = z - 0.66 + (strip + 0.5) * (1.32 / stripCount);
        propBatch.box(
          0.03,
          stripLength,
          1.32 / stripCount + 0.005,
          strip === 0 || strip === stripCount - 1 ? 0x8a6a2a : 0x4a1414,
          x - side * 0.04,
          6.55 - stripLength / 2,
          stripZ,
          0,
        );
      }
      propBatch.box(0.035, 0.5, 0.5, 0x9a7a3a, x - side * 0.06, 5.5, z, Math.PI / 4);
      propBatch.add(
        new THREE.BoxGeometry(0.04, 0.3, 0.3),
        hdrColor(0xff8a3a, 0.9),
        { x: x - side * 0.08, y: 5.5, z },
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
    addSolidBlock(1.0, 0.75, 2.2, x, 0.375, z, 0x7e786e);
    masonryBatch.box(1.12, 0.16, 2.32, 0x8e887c, x, 0.83, z);
    if (random() < 0.7) candles(propBatch, x, 0.91, z + randomRange(-0.5, 0.5), 3, 0.2);
  }
}

function buildCollapse() {
  const bounds = TOMB;
  // a collapse in the north-east corner, roots through the crack
  for (let i = 0; i < 14; i++) {
    const rockSize = randomRange(0.25, 0.75);
    masonryBatch.add(
      new THREE.DodecahedronGeometry(rockSize, 0),
      randomStoneColor(),
      { x: randomRange(6.4, 9.4), y: rockSize * 0.5, z: randomRange(-496.5, -492.5) },
      [random() * 3, random() * 3, 0],
    );
  }
  staticBox(8, 0.6, -494.5, 1.6, 0.6, 2);
  roots(propBatch, 7.8, bounds.h, -494.6, 9, 3.4);
  for (const [x, z, radius, count] of [
    [-7, -486.4, 0.6, 8],
    [6.4, -484.2, 0.5, 6],
    [-3.6, -480.6, 0.4, 5],
    [2.2, -489.2, 0.4, 4],
  ] as const)
    bonePile(propBatch, x, 0, z, radius, count);
  addCornerWebs(bounds, bounds.h - 0.6);
}

function placeCoffer() {
  // the coffer, and its keeper
  const cofferPosition = new THREE.Vector3(0, 0, -488.75);
  cofferInteractable = buildChest(
    cofferPosition.x,
    cofferPosition.z,
    0,
    () => {
      isCofferOpened = true;
      rewards.loot(cofferPosition, 250, 2)();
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
    spiritWisps.push({
      position: new THREE.Vector3(),
      angle: random() * 6.3,
      radius: randomRange(0.6, 3.4),
      height: randomRange(0.3, 2.6),
      speed: randomRange(0.15, 0.45) * (random() < 0.5 ? -1 : 1),
    });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(spiritWisps.length * 3), 3));
  wispPoints = new THREE.Points(geometry, glowPointsMaterial(new THREE.Color(0.5, 1.1, 2.4), 0.12, 10));
  wispPoints.frustumCulled = false;
  cryptRoot.add(wispPoints);
}

/** After a save where the barrow was finished: the coffer is already plundered. */
export function markCofferPlundered() {
  isCofferOpened = true;
  cofferInteractable.enabled = false;
}

/** Per frame inside: the runes breathe while Aldric walks, the wisps circle, and both calm once he is laid to rest. */
export function updateTombGlow(dt: number, time: number) {
  // runes breathe while he walks; dim once he is laid to rest
  const isAtRest = aldric && !aldric.alive;
  const pulse = isAtRest ? 0.35 : 0.8 + Math.sin(time * 1.4) * 0.2 + (aldric.engaged ? 0.35 : 0);
  runeMaterial.color.setHex(0x4ab8ff).multiplyScalar(2.2 * pulse); // as hdrColor, without a new Color a frame
  // spirit motes circling the rune circle
  const positions = wispPoints.geometry.attributes.position as THREE.BufferAttribute;
  spiritWisps.forEach((wisp, i) => {
    wisp.angle += wisp.speed * dt;
    positions.setXYZ(
      i,
      Math.cos(wisp.angle) * wisp.radius,
      wisp.height + Math.sin(time * 0.8 + i) * 0.25,
      -484.8 + Math.sin(wisp.angle) * wisp.radius,
    );
  });
  positions.needsUpdate = true;
  wispPoints.visible = !isAtRest;
}

/** The coffer stays sealed while its keeper stands. */
export function updateCoffer() {
  // the coffer stays sealed while its keeper stands
  if (!isCofferOpened) cofferInteractable.enabled = !aldric.alive;
}
