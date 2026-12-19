/** The entry hall at the foot of the stair: the way out, the door left ajar, torches, coffins and Sir Aldric's memorial tablet. */
import * as THREE from 'three';
import { hdrColor } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { interactables, readText } from '../../game/interact';
import {
  randomRange,
  pickRandom,
  TRIM,
  IRON,
  WOOD,
  WOOD_D,
  skull,
  bonePile,
  candles,
  urn,
  coffin,
  sconce,
} from './kit';
import { HALL, STAIR, roomWidth } from './plan';
import { shaftTexture } from './light-shaft';
import { masonryBatch, propBatch, cryptRoot, UP_AXIS, yawRotation } from './shared';
import { addSolidBlock, addRoomShell, addPilastersAlongZ, addCornerWebs } from './masonry';
import { addLightAnchor, addFire } from './light-pool';

export function buildHall() {
  const bounds = HALL;
  addRoomShell(bounds, { n: 0 });
  addPilastersAlongZ(bounds.x0, 1, [-403, -396], bounds.h - 0.5);
  addPilastersAlongZ(bounds.x1, -1, [-403, -396], bounds.h - 0.5);
  for (const z of [-403, -396]) masonryBatch.box(roomWidth(bounds), 0.45, 0.6, TRIM, 0, bounds.h - 0.22, z);
  buildEntryStair();
  buildDoorAjar();
  buildHallDressing();
  buildMemorialTablet();
  // ribs and webs
  for (const z of [-399.5]) masonryBatch.box(roomWidth(bounds), 0.4, 0.5, TRIM, 0, bounds.h - 0.2, z);
  addCornerWebs(bounds, bounds.h - 0.5);
}

function buildEntryStair() {
  const bounds = HALL;
  // the stair climbing south to the way out, between stepped parapets
  for (let i = 0; i < STAIR.stepCount; i++) {
    const stepTop = (i + 1) * STAIR.rise,
      front = STAIR.bottom + i * STAIR.run;
    const depth = bounds.z1 - front;
    addSolidBlock(STAIR.x * 2, stepTop, depth, 0, stepTop / 2, front + depth / 2, 0x8a8478);
    masonryBatch.box(STAIR.x * 2 + 0.04, 0.07, 0.12, 0x9a9284, 0, stepTop - 0.02, front + 0.06);
    for (const side of [-1, 1])
      addSolidBlock(
        0.36,
        stepTop + 0.95,
        STAIR.run + 0.01,
        side * (STAIR.x + 0.18),
        (stepTop + 0.95) / 2,
        front + STAIR.run / 2,
        TRIM,
      );
  }
  // landing parapets run to the wall
  const stepTop = STAIR.stepCount * STAIR.rise,
    landingFront = STAIR.bottom + STAIR.stepCount * STAIR.run;
  for (const side of [-1, 1])
    addSolidBlock(
      0.36,
      stepTop + 0.95,
      bounds.z1 - landingFront,
      side * (STAIR.x + 0.18),
      (stepTop + 0.95) / 2,
      (landingFront + bounds.z1) / 2,
      TRIM,
    );
  for (const side of [-1, 1]) {
    masonryBatch.box(
      0.5,
      0.28,
      0.5,
      0x9a9284,
      side * (STAIR.x + 0.18),
      STAIR.rise + 1.05,
      STAIR.bottom + STAIR.run / 2,
    );
    masonryBatch.add(new THREE.SphereGeometry(0.2, 10, 8), 0x8a8478, {
      x: side * (STAIR.x + 0.18),
      y: STAIR.rise + 1.36,
      z: STAIR.bottom + STAIR.run / 2,
    });
  }
}

function buildDoorAjar() {
  const bounds = HALL;
  const stairTop = STAIR.stepCount * STAIR.rise;
  // the door at the top, left ajar: a blade of cold daylight
  const doorZ = bounds.z1 - 0.02,
    doorY = stairTop;
  for (const side of [-1, 1]) masonryBatch.box(0.34, 2.7, 0.3, TRIM, side * 0.98, doorY + 1.35, doorZ - 0.1);
  masonryBatch.add(
    new THREE.TorusGeometry(0.98, 0.17, 6, 18, Math.PI),
    TRIM,
    { x: 0, y: doorY + 2.7, z: doorZ - 0.1 },
    undefined,
    {
      x: 1,
      y: 1,
      z: 0.9,
    },
  );
  propBatch.box(1.64, 2.7, 0.04, hdrColor(0xdfe8ff, 2.6), 0, doorY + 1.35, doorZ + 0.01, 0, true);
  propBatch.add(
    new THREE.CylinderGeometry(0.82, 0.82, 0.04, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2),
    hdrColor(0xdfe8ff, 2.6),
    { x: 0, y: doorY + 2.7, z: doorZ + 0.01 },
    undefined,
    undefined,
    true,
  );
  // door leaf hinged on the left, swung in a little
  const hingeX = -0.82,
    swing = 0.42,
    leafWidth = 1.64;
  const leafX = hingeX + (Math.cos(swing) * leafWidth) / 2,
    leafZ = doorZ - 0.08 - (Math.sin(swing) * leafWidth) / 2;
  for (let plank = 0; plank < 5; plank++) {
    const plankOffset = ((plank + 0.5) / 5) * leafWidth - leafWidth / 2;
    propBatch.box(
      leafWidth / 5 - 0.02,
      2.66,
      0.1,
      pickRandom([WOOD, WOOD_D, 0x3e2c1e]),
      leafX + Math.cos(swing) * plankOffset,
      doorY + 1.33,
      leafZ - Math.sin(swing) * plankOffset,
      swing,
    );
  }
  for (const y of [0.5, 2.2]) propBatch.box(leafWidth, 0.1, 0.13, IRON, leafX, doorY + y, leafZ, swing);
  staticBox(leafX, doorY + 1.33, leafZ, leafWidth / 2, 1.33, 0.07, yawRotation(swing));
  propBatch.add(
    new THREE.TorusGeometry(0.1, 0.018, 4, 10),
    IRON,
    { x: leafX + Math.cos(swing) * 0.55, y: doorY + 1.3, z: leafZ - Math.sin(swing) * 0.55 - 0.08 },
    [0, swing, 0],
  );
  addLightAnchor(new THREE.Vector3(0.3, doorY + 2.0, bounds.z1 - 1.4), 0x9ab8ff, 4, 9, true);
  addLightShafts(new THREE.Vector3(0.4, doorY + 2.2, doorZ - 0.1), new THREE.Vector3(0.7, 0.9, STAIR.bottom + 1.2));
}

function buildHallDressing() {
  const bounds = HALL;
  // torches either side of the arch into the barrow
  for (const side of [-1, 1]) addFire(sconce(propBatch, side * 3.1, 2.75, bounds.z0 + 0.02, 0, 1), 0.55, 8, 11);
  // beside the stair: stone coffins and urns, offerings and bones
  for (const side of [-1, 1]) {
    const x = side * 3.7;
    addSolidBlock(1.1, 0.75, 2.3, x, 0.375, -396.6, 0x7e786e);
    masonryBatch.box(1.25, 0.16, 2.45, 0x8e887c, x, 0.82, -396.6);
    masonryBatch.box(0.5, 0.2, 1.6, 0x8e887c, x, 0.98, -396.7);
    urn(propBatch, x - side * 0.1, 0, -394.3, 1.3);
    urn(propBatch, x + side * 0.55, 0, -393.6, 1.0);
    candles(propBatch, x, 0.9, -398.1, 3);
  }
  bonePile(propBatch, -3.8, 0, -404.8, 0.5, 6);
  skull(propBatch, 4.1, 0, -404.5, -2.2, 1, 0.2);
  coffin(propBatch, 3.8, 0, -401.3, 1.4, 'broken', 0);
}

function buildMemorialTablet() {
  const bounds = HALL;
  // a memorial tablet on the east wall that you can read
  masonryBatch.box(0.12, 1.3, 2.0, 0x9a9488, bounds.x1 - 0.06, 1.75, -400.5);
  masonryBatch.box(0.16, 0.18, 2.2, TRIM, bounds.x1 - 0.08, 2.48, -400.5);
  for (let i = 0; i < 6; i++)
    propBatch.box(
      0.02,
      0.06,
      randomRange(1.1, 1.6),
      0x2a2620,
      bounds.x1 - 0.13,
      2.2 - i * 0.16,
      -400.5 + randomRange(-0.1, 0.1),
    );
  candles(propBatch, bounds.x1 - 0.35, 0, -399.3, 2);
  candles(propBatch, bounds.x1 - 0.35, 0, -401.7, 3);
  interactables.push({
    pos: new THREE.Vector3(bounds.x1 - 1, 0, -400.5),
    radius: 1.7,
    label: 'Read the tablet',
    enabled: true,
    use: () =>
      readText(
        'HERE LIES SIR ALDRIC OF HOLLOW REST\nKnight of the Ember Watch, who held the fen road nine winters against the dead.\n\nHe swore he would not rest while one of them still walked.\nHe kept his oath.\n\nScratched beneath, in a newer hand:\n"He does not sleep. The gate is the only thing holding him."',
        'A memorial tablet',
      ),
  });
}

/** Crossed additive planes: a shaft of light from `from` down to `to`. */
function addLightShafts(from: THREE.Vector3, to: THREE.Vector3) {
  const texture = shaftTexture();
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color: new THREE.Color(0.55, 0.64, 0.85).multiplyScalar(0.13),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const length = from.distanceTo(to);
  const direction = from.clone().sub(to).normalize();
  for (let i = 0; i < 3; i++) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.9 + i * 0.25, length), material);
    plane.position.copy(from).addScaledVector(direction, -length / 2);
    plane.quaternion.setFromUnitVectors(UP_AXIS, direction);
    plane.rotateY((i / 3) * Math.PI);
    plane.renderOrder = 3;
    cryptRoot.add(plane);
  }
}
