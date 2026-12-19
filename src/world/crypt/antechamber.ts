/** The antechamber: knight statues, braziers, the lever and the portcullis it raises, a carved warning. */
import * as THREE from 'three';
import { staticBox, staticCylinder, world } from '../../core/physics';
import { sfx } from '../../core/audio';
import { interactables, readText, type Interactable } from '../../game/interact';
import { fx, feel } from '../../game/fx';
import { ui } from '../../game/ui';
import { rr, TRIM, IRON, RUST, skull, bonePile, candles, brazier } from './kit';
import { ANTE, T, DOOR_W, DOOR_SPRING, W } from './plan';
import { S, B, webs, root, qY } from './shared';
import { block, room, pilastersZ, cornerWebs } from './masonry';
import { fire } from './light-pool';
import { mergeParts } from './runes';

/** The antechamber: knight statues, braziers, the lever, the portcullis. */
let gate: THREE.Mesh;
let gateCol: ReturnType<typeof staticBox> | null = null;
let gateT = -1; // <0: shut
let lever: THREE.Group;
let leverT = -1;
let leverIt: Interactable;

function knight(x: number, z: number, yaw: number) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const P = (lx: number, y: number, lz: number) => ({ x: x + lx * c + lz * s, y, z: z - lx * s + lz * c });
  const K = 0x8e887c,
    K2 = 0x7e786e;
  block(1.3, 0.9, 1.3, x, 0.45, z, TRIM, yaw);
  S.add(new THREE.BoxGeometry(1.45, 0.15, 1.45), 0x9a9284, P(0, 0.92, 0), [0, yaw, 0]);
  staticBox(x, 2.3, z, 0.45, 1.4, 0.4, qY(yaw));
  for (const sx of [-1, 1])
    S.add(new THREE.CylinderGeometry(0.13, 0.15, 0.95, 8), K2, P(sx * 0.17, 1.47, 0), [0, yaw, 0]);
  S.add(new THREE.CylinderGeometry(0.33, 0.46, 0.8, 10), K, P(0, 1.7, 0), [0, yaw, 0]);
  S.add(new THREE.BoxGeometry(0.62, 0.72, 0.36), K, P(0, 2.38, 0), [0, yaw, 0]);
  for (const sx of [-1, 1]) {
    S.add(new THREE.SphereGeometry(0.2, 8, 6), K2, P(sx * 0.37, 2.62, 0), [0, yaw, 0], { x: 1, y: 0.8, z: 1 });
    S.add(new THREE.CylinderGeometry(0.09, 0.1, 0.62, 6), K, P(sx * 0.33, 2.25, 0.16), [-0.7, yaw, sx * 0.25]);
  }
  S.add(new THREE.CylinderGeometry(0.17, 0.19, 0.36, 10), K2, P(0, 2.96, 0), [0, yaw, 0]);
  S.add(new THREE.ConeGeometry(0.19, 0.22, 10), K2, P(0, 3.24, 0), [0, yaw, 0]);
  S.add(new THREE.BoxGeometry(0.26, 0.03, 0.05), 0x2a2620, P(0, 3.0, 0.18), [0, yaw, 0]);
  // sword point-down, hands on the pommel
  S.add(new THREE.BoxGeometry(0.1, 1.5, 0.03), 0x9a9488, P(0, 1.75, 0.44), [0, yaw, 0]);
  S.add(new THREE.BoxGeometry(0.52, 0.07, 0.07), K2, P(0, 2.52, 0.44), [0, yaw, 0]);
  S.add(new THREE.SphereGeometry(0.11, 8, 6), K, P(0, 2.72, 0.44), [0, yaw, 0]);
  // a kite shield leaning on the plinth
  S.add(new THREE.CylinderGeometry(0.4, 0.05, 0.9, 3, 1).scale(1, 1, 0.12), 0x7a746a, P(0.52, 1.38, 0.52), [
    0.12,
    yaw + Math.PI / 6,
    0,
  ]);
}

export function buildAntechamber() {
  const R = ANTE;
  room(R, { s: 0, skipN: true });
  pilastersZ(R.x0, 1, [-469.5, -474.5], R.h - 0.6);
  pilastersZ(R.x1, -1, [-469.5, -474.5], R.h - 0.6);
  for (const z of [-469.5, -474.5]) S.box(W(R), 0.45, 0.55, TRIM, 0, R.h - 0.22, z);
  knight(-3.5, -476.6, 0);
  knight(3.5, -476.6, 0);
  for (const s of [-1, 1]) {
    fire(brazier(B, s * 5.6, -476.4), 1.0, 10, 11);
    staticCylinder(s * 5.6, 0.6, -476.4, 0.6, 0.42);
  }
  buildPortcullis();
  buildLever();
  buildWarningAndFallenAdventurer();
}

function buildPortcullis() {
  const R = ANTE;
  // the portcullis: iron grid with spiked feet, sliding up into a slot in the tomb wall
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, x: number, y: number) => {
    g.translate(x, y, 0);
    parts.push(g);
  };
  for (let i = 0; i < 9; i++) {
    const x = -1.76 + i * 0.44;
    add(new THREE.BoxGeometry(0.07, 5.2, 0.07), x, 2.6 + 0.12);
    add(new THREE.ConeGeometry(0.06, 0.22, 4).rotateX(Math.PI), x, 0.01);
  }
  for (const y of [0.6, 1.55, 2.5, 3.45, 4.4]) add(new THREE.BoxGeometry(3.8, 0.08, 0.11), 0, y);
  const merged = mergeParts(parts);
  gate = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.65, roughness: 0.55 }));
  gate.position.set(0, 0, R.z0 - T / 2);
  gate.castShadow = gate.receiveShadow = true;
  root.add(gate);
  gateCol = staticBox(0, 2.4, R.z0 - T / 2, DOOR_W / 2, 2.4, 0.2);
}

function buildLever() {
  const R = ANTE;
  // the lever on the west wall
  const lx = R.x0 + 0.06,
    lz = -471.6,
    ly = 1.35;
  B.box(0.08, 0.6, 0.42, IRON, lx, ly, lz);
  B.box(0.16, 0.16, 0.2, 0x3a3a40, lx + 0.1, ly, lz);
  for (const y of [-0.22, 0.22])
    B.add(new THREE.SphereGeometry(0.03, 5, 4), RUST, { x: lx + 0.05, y: ly + y, z: lz - 0.15 });
  lever = new THREE.Group();
  lever.position.set(lx + 0.16, ly, lz);
  const ironM = new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.6, roughness: 0.5 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.7, 6), ironM);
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
  root.add(lever);
  candles(B, R.x0 + 0.3, 0, lz + 0.9, 3);
  leverIt = {
    pos: new THREE.Vector3(R.x0 + 0.9, 0, lz),
    radius: 1.7,
    label: 'Pull the lever',
    enabled: true,
    use: () => {
      leverIt.enabled = false;
      leverT = 0;
      sfx.clang();
    },
  };
  interactables.push(leverIt);
}

function buildWarningAndFallenAdventurer() {
  const R = ANTE;
  // a carved warning beside the gate
  S.box(1.5, 0.9, 0.1, 0x9a9488, -5.2, 2.6, R.z0 + 0.06);
  for (let i = 0; i < 4; i++) B.box(rr(0.8, 1.2), 0.05, 0.02, 0x2a2620, -5.2, 2.85 - i * 0.16, R.z0 + 0.12);
  interactables.push({
    pos: new THREE.Vector3(-5.2, 0, R.z0 + 1.2),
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
  bonePile(B, 5.9, 0, -468.4, 0.45, 7);
  skull(B, 6.25, 0.5, -468.1, -1.9, 1, 0.4);
  B.add(new THREE.BoxGeometry(0.06, 0.02, 0.5), 0x8a8a90, { x: 5.4, y: 0.02, z: -469.1 }, [0, 1.1, 0]);
  B.add(new THREE.BoxGeometry(0.3, 0.38, 0.12), 0x5a3a24, { x: 6.3, y: 0.2, z: -468.9 }, [0.2, 0.3, 0]);
  cornerWebs(R, R.h - 0.6);
  for (const s of [-1, 1])
    webs.corner(
      new THREE.Vector3(s * (DOOR_W / 2 + 0.05), DOOR_SPRING + 0.8, R.z0 + 0.52),
      new THREE.Vector3(-s, 0.2, 0).normalize(),
      new THREE.Vector3(0, -1, 0),
      0.8,
      1.0,
    );
}

function openGateNow() {
  gateT = 1;
  gate.position.y = 4.6;
  if (gateCol) {
    world.removeCollider(gateCol, false);
    gateCol = null;
  }
}

export function updateGate(dt: number) {
  if (leverT >= 0 && leverT < 1) {
    leverT = Math.min(1, leverT + dt * 2.2);
    lever.rotation.z = -0.55 - leverT * leverT * 1.75;
    if (leverT >= 1) {
      gateT = 0;
      sfx.slam();
      feel.addShake(0.4);
      ui.toast('Somewhere ahead, chains grind and the gate begins to rise');
    }
  }
  if (gateT >= 0 && gateT < 1) {
    gateT = Math.min(1, gateT + dt / 3.2);
    const k = gateT < 0.5 ? 2 * gateT * gateT : 1 - (-2 * gateT + 2) ** 2 / 2;
    gate.position.y = k * 4.6 + Math.sin(gateT * 60) * 0.008 * (1 - gateT);
    if (Math.random() < dt * 14) fx.dust(new THREE.Vector3((Math.random() - 0.5) * 3.4, 4.6, ANTE.z0 - 0.6), 2);
    if (gateT > 0.4 && gateCol) {
      world.removeCollider(gateCol, false);
      gateCol = null;
    }
    if (gateT >= 1) {
      sfx.boom();
      feel.addShake(0.5);
    }
  }
}

/** After a save where the barrow was finished: the lever is already pulled and the gate stands open. */
export function restoreOpenedGate() {
  leverIt.enabled = false;
  lever.rotation.z = -2.3;
  openGateNow();
}
