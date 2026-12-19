/** The antechamber: knight statues, braziers, the lever and the portcullis it raises, a carved warning. */
import * as THREE from 'three';
import { localToWorld } from '../../core/math';
import { staticBox, staticCylinder, world } from '../../core/physics';
import { sfx } from '../../core/audio';
import { interactables, readText, type Interactable } from '../../game/interact';
import { fx, feel } from '../../game/fx';
import { ui } from '../../game/ui';
import { randomRange, TRIM, IRON, RUST, skull, bonePile, candles, brazier } from './kit';
import { ANTECHAMBER, WALL_THICKNESS, DOORWAY_WIDTH, DOORWAY_SPRING_HEIGHT, roomWidth } from './plan';
import { masonryBatch, propBatch, cobwebs, cryptRoot, yawRotation } from './shared';
import { addSolidBlock, addRoomShell, addPilastersAlongZ, addCornerWebs } from './masonry';
import { addFire } from './light-pool';
import { mergeGeometryParts } from './runes';

/** The antechamber: knight statues, braziers, the lever, the portcullis. */
let portcullis: THREE.Mesh;
let portcullisCollider: ReturnType<typeof staticBox> | null = null;
let portcullisProgress = -1; // <0: shut
let lever: THREE.Group;
let leverProgress = -1;
let leverInteractable: Interactable;

function buildKnightStatue(x: number, z: number, yaw: number) {
  const frame = localToWorld(x, z, yaw);
  const toWorld = (lx: number, y: number, lz: number) => {
    const [worldX, worldZ] = frame(lx, lz);
    return { x: worldX, y, z: worldZ };
  };
  const STATUE_STONE = 0x8e887c,
    STATUE_STONE_DARK = 0x7e786e;
  addSolidBlock(1.3, 0.9, 1.3, x, 0.45, z, TRIM, yaw);
  masonryBatch.add(new THREE.BoxGeometry(1.45, 0.15, 1.45), 0x9a9284, toWorld(0, 0.92, 0), [0, yaw, 0]);
  staticBox(x, 2.3, z, 0.45, 1.4, 0.4, yawRotation(yaw));
  for (const sx of [-1, 1])
    masonryBatch.add(new THREE.CylinderGeometry(0.13, 0.15, 0.95, 8), STATUE_STONE_DARK, toWorld(sx * 0.17, 1.47, 0), [
      0,
      yaw,
      0,
    ]);
  masonryBatch.add(new THREE.CylinderGeometry(0.33, 0.46, 0.8, 10), STATUE_STONE, toWorld(0, 1.7, 0), [0, yaw, 0]);
  masonryBatch.add(new THREE.BoxGeometry(0.62, 0.72, 0.36), STATUE_STONE, toWorld(0, 2.38, 0), [0, yaw, 0]);
  for (const sx of [-1, 1]) {
    masonryBatch.add(new THREE.SphereGeometry(0.2, 8, 6), STATUE_STONE_DARK, toWorld(sx * 0.37, 2.62, 0), [0, yaw, 0], {
      x: 1,
      y: 0.8,
      z: 1,
    });
    masonryBatch.add(new THREE.CylinderGeometry(0.09, 0.1, 0.62, 6), STATUE_STONE, toWorld(sx * 0.33, 2.25, 0.16), [
      -0.7,
      yaw,
      sx * 0.25,
    ]);
  }
  masonryBatch.add(new THREE.CylinderGeometry(0.17, 0.19, 0.36, 10), STATUE_STONE_DARK, toWorld(0, 2.96, 0), [
    0,
    yaw,
    0,
  ]);
  masonryBatch.add(new THREE.ConeGeometry(0.19, 0.22, 10), STATUE_STONE_DARK, toWorld(0, 3.24, 0), [0, yaw, 0]);
  masonryBatch.add(new THREE.BoxGeometry(0.26, 0.03, 0.05), 0x2a2620, toWorld(0, 3.0, 0.18), [0, yaw, 0]);
  // sword point-down, hands on the pommel
  masonryBatch.add(new THREE.BoxGeometry(0.1, 1.5, 0.03), 0x9a9488, toWorld(0, 1.75, 0.44), [0, yaw, 0]);
  masonryBatch.add(new THREE.BoxGeometry(0.52, 0.07, 0.07), STATUE_STONE_DARK, toWorld(0, 2.52, 0.44), [0, yaw, 0]);
  masonryBatch.add(new THREE.SphereGeometry(0.11, 8, 6), STATUE_STONE, toWorld(0, 2.72, 0.44), [0, yaw, 0]);
  // a kite shield leaning on the plinth
  masonryBatch.add(
    new THREE.CylinderGeometry(0.4, 0.05, 0.9, 3, 1).scale(1, 1, 0.12),
    0x7a746a,
    toWorld(0.52, 1.38, 0.52),
    [0.12, yaw + Math.PI / 6, 0],
  );
}

export function buildAntechamber() {
  const bounds = ANTECHAMBER;
  addRoomShell(bounds, { s: 0, skipN: true });
  addPilastersAlongZ(bounds.x0, 1, [-469.5, -474.5], bounds.h - 0.6);
  addPilastersAlongZ(bounds.x1, -1, [-469.5, -474.5], bounds.h - 0.6);
  for (const z of [-469.5, -474.5]) masonryBatch.box(roomWidth(bounds), 0.45, 0.55, TRIM, 0, bounds.h - 0.22, z);
  buildKnightStatue(-3.5, -476.6, 0);
  buildKnightStatue(3.5, -476.6, 0);
  for (const side of [-1, 1]) {
    addFire(brazier(propBatch, side * 5.6, -476.4), 1.0, 10, 11);
    staticCylinder(side * 5.6, 0.6, -476.4, 0.6, 0.42);
  }
  buildPortcullis();
  buildLever();
  buildWarningAndFallenAdventurer();
}

function buildPortcullis() {
  const bounds = ANTECHAMBER;
  // the portcullis: iron grid with spiked feet, sliding up into a slot in the tomb wall
  const parts: THREE.BufferGeometry[] = [];
  const addPart = (geometry: THREE.BufferGeometry, x: number, y: number) => {
    geometry.translate(x, y, 0);
    parts.push(geometry);
  };
  for (let i = 0; i < 9; i++) {
    const x = -1.76 + i * 0.44;
    addPart(new THREE.BoxGeometry(0.07, 5.2, 0.07), x, 2.6 + 0.12);
    addPart(new THREE.ConeGeometry(0.06, 0.22, 4).rotateX(Math.PI), x, 0.01);
  }
  for (const y of [0.6, 1.55, 2.5, 3.45, 4.4]) addPart(new THREE.BoxGeometry(3.8, 0.08, 0.11), 0, y);
  const merged = mergeGeometryParts(parts);
  portcullis = new THREE.Mesh(
    merged,
    new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.65, roughness: 0.55 }),
  );
  portcullis.position.set(0, 0, bounds.z0 - WALL_THICKNESS / 2);
  portcullis.castShadow = portcullis.receiveShadow = true;
  cryptRoot.add(portcullis);
  portcullisCollider = staticBox(0, 2.4, bounds.z0 - WALL_THICKNESS / 2, DOORWAY_WIDTH / 2, 2.4, 0.2);
}

function buildLever() {
  const bounds = ANTECHAMBER;
  // the lever on the west wall
  const leverX = bounds.x0 + 0.06,
    leverZ = -471.6,
    leverY = 1.35;
  propBatch.box(0.08, 0.6, 0.42, IRON, leverX, leverY, leverZ);
  propBatch.box(0.16, 0.16, 0.2, 0x3a3a40, leverX + 0.1, leverY, leverZ);
  for (const y of [-0.22, 0.22])
    propBatch.add(new THREE.SphereGeometry(0.03, 5, 4), RUST, { x: leverX + 0.05, y: leverY + y, z: leverZ - 0.15 });
  lever = new THREE.Group();
  lever.position.set(leverX + 0.16, leverY, leverZ);
  const ironMaterial = new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.6, roughness: 0.5 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.7, 6), ironMaterial);
  handle.position.y = 0.35;
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.8 }),
  );
  grip.position.y = 0.72;
  lever.add(handle, grip);
  lever.rotation.z = -0.55;
  lever.traverse((o) => {
    o.castShadow = true;
  });
  cryptRoot.add(lever);
  candles(propBatch, bounds.x0 + 0.3, 0, leverZ + 0.9, 3);
  leverInteractable = {
    pos: new THREE.Vector3(bounds.x0 + 0.9, 0, leverZ),
    radius: 1.7,
    label: 'Pull the lever',
    enabled: true,
    use: () => {
      leverInteractable.enabled = false;
      leverProgress = 0;
      sfx.clang();
    },
  };
  interactables.push(leverInteractable);
}

function buildWarningAndFallenAdventurer() {
  const bounds = ANTECHAMBER;
  // a carved warning beside the gate
  masonryBatch.box(1.5, 0.9, 0.1, 0x9a9488, -5.2, 2.6, bounds.z0 + 0.06);
  for (let i = 0; i < 4; i++)
    propBatch.box(randomRange(0.8, 1.2), 0.05, 0.02, 0x2a2620, -5.2, 2.85 - i * 0.16, bounds.z0 + 0.12);
  interactables.push({
    pos: new THREE.Vector3(-5.2, 0, bounds.z0 + 1.2),
    radius: 1.5,
    label: 'Read the carving',
    enabled: true,
    use: () =>
      readText(
        'BEYOND THIS GATE SLEEPS ALDRIC, SWORN OF THE EMBER WATCH.\nRAISE IT AND YOU RAISE HIM.\nLET HIS OATH BE ENDED BY A WORTHIER BLADE.',
        'Carved over the gate',
      ),
  });
  // an adventurer who made it this far, slumped by the wall
  bonePile(propBatch, 5.9, 0, -468.4, 0.45, 7);
  skull(propBatch, 6.25, 0.5, -468.1, -1.9, 1, 0.4);
  propBatch.add(new THREE.BoxGeometry(0.06, 0.02, 0.5), 0x8a8a90, { x: 5.4, y: 0.02, z: -469.1 }, [0, 1.1, 0]);
  propBatch.add(new THREE.BoxGeometry(0.3, 0.38, 0.12), 0x5a3a24, { x: 6.3, y: 0.2, z: -468.9 }, [0.2, 0.3, 0]);
  addCornerWebs(bounds, bounds.h - 0.6);
  for (const side of [-1, 1])
    cobwebs.corner(
      new THREE.Vector3(side * (DOORWAY_WIDTH / 2 + 0.05), DOORWAY_SPRING_HEIGHT + 0.8, bounds.z0 + 0.52),
      new THREE.Vector3(-side, 0.2, 0).normalize(),
      new THREE.Vector3(0, -1, 0),
      0.8,
      1.0,
    );
}

function openPortcullisNow() {
  portcullisProgress = 1;
  portcullis.position.y = 4.6;
  if (portcullisCollider) {
    world.removeCollider(portcullisCollider, false);
    portcullisCollider = null;
  }
}

export function updatePortcullis(dt: number) {
  if (leverProgress >= 0 && leverProgress < 1) {
    leverProgress = Math.min(1, leverProgress + dt * 2.2);
    lever.rotation.z = -0.55 - leverProgress * leverProgress * 1.75;
    if (leverProgress >= 1) {
      portcullisProgress = 0;
      sfx.slam();
      feel.addShake(0.4);
      ui.toast('Somewhere ahead, chains grind and the gate begins to rise');
    }
  }
  if (portcullisProgress >= 0 && portcullisProgress < 1) {
    portcullisProgress = Math.min(1, portcullisProgress + dt / 3.2);
    const eased =
      portcullisProgress < 0.5
        ? 2 * portcullisProgress * portcullisProgress
        : 1 - (-2 * portcullisProgress + 2) ** 2 / 2;
    portcullis.position.y = eased * 4.6 + Math.sin(portcullisProgress * 60) * 0.008 * (1 - portcullisProgress);
    if (Math.random() < dt * 14) fx.dust(new THREE.Vector3((Math.random() - 0.5) * 3.4, 4.6, ANTECHAMBER.z0 - 0.6), 2);
    if (portcullisProgress > 0.4 && portcullisCollider) {
      world.removeCollider(portcullisCollider, false);
      portcullisCollider = null;
    }
    if (portcullisProgress >= 1) {
      sfx.boom();
      feel.addShake(0.5);
    }
  }
}

/** After a save where the barrow was finished: the lever is already pulled and the gate stands open. */
export function restoreOpenedPortcullis() {
  leverInteractable.enabled = false;
  lever.rotation.z = -2.3;
  openPortcullisNow();
}
