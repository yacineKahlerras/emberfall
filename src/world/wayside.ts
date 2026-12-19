import * as THREE from 'three';
import { batch } from '../core/batch';
import { heightAt } from './layout';
import { reserve } from './nature';
import { addFlame } from './structures';
import { barrel, cart, crate, sack, seatLog, woodpile, banner } from './frontier/props';
import { spawnEnemy } from '../actors/enemies';
import { buildChest, rewards } from '../game/interact';

/**
 * Small discoveries in the open country between the big landmarks, so that
 * leaving the road pays: a looted cart, a woodcutters' camp the dead found
 * first, a hermit's fire and a waystation on the eastern road.
 */
export const WAYSIDE = {
  cart: { x: 64, z: 176 },
  woodcut: { x: 162, z: -62 },
  hermit: { x: -160, z: -92 },
  waystation: { x: 128, z: -2 },
};

function buildCampfire(x: number, z: number, hasLight = true) {
  const y = heightAt(x, z);
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    batch.add(new THREE.DodecahedronGeometry(0.16, 0), 0x77706a, {
      x: x + Math.cos(angle) * 0.55,
      y: y + 0.08,
      z: z + Math.sin(angle) * 0.55,
    });
  }
  for (let i = 0; i < 3; i++)
    batch.add(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6).rotateZ(Math.PI / 2), 0x3a2a1e, { x, y: y + 0.12, z }, [
      0,
      (i * Math.PI) / 3,
      0,
    ]);
  addFlame(x, y + 0.1, z, hasLight, 1.1);
}

// --- An ambushed cart by the fen road: wolves got there first ---
function buildAmbushedCart() {
  const { x, z } = WAYSIDE.cart;
  reserve(x, z, 7);
  cart(x, z, 0.4, 'produce');
  crate(x + 2.2, z + 1.4, 0.7, 0.7);
  crate(x - 1.8, z + 2.6, -0.4, 0.6);
  sack(x + 1.4, z - 1.8, 1.2);
  sack(x - 0.6, z - 2.4, 0.3, 0.9);
  barrel(x + 3.1, z - 0.6, 0.9);
  for (let i = 0; i < 3; i++) spawnEnemy('wolf', x + 4 + i * 1.5, z + (i - 1) * 2.4);
  buildChest(
    x - 2.6,
    z - 0.2,
    1.9,
    rewards.loot(new THREE.Vector3(x - 2.6, 0, z - 0.2), 60, 1),
    "Search the merchant's strongbox",
  );
}

// --- Woodcutters' camp on the heath: the fire is cold, the graves are fresh ---
function buildWoodcuttersCamp() {
  const { x, z } = WAYSIDE.woodcut;
  reserve(x, z, 9);
  woodpile(x + 3, z - 2, 0.3, 5);
  woodpile(x + 3.6, z + 0.8, 0.25, 4);
  seatLog(x - 1.6, z + 1.2, 0.8, 2.2);
  seatLog(x + 0.4, z - 2.4, -0.6, 1.8);
  buildCampfire(x, z, false);
  cart(x - 4.5, z - 3, 2.6, 'none');
  for (const [offsetX, offsetZ] of [
    [-3, 4],
    [2, 5],
    [5, 3],
  ])
    spawnEnemy('ghoul', x + offsetX, z + offsetZ, { buried: true });
  buildChest(x - 2.6, z - 4.6, 0.6, rewards.vitality(10), "Open the woodcutters' chest");
}

// --- The hermit's fire in the north-west hills ---
function buildHermitsFire() {
  const { x, z } = WAYSIDE.hermit;
  reserve(x, z, 7);
  buildCampfire(x, z, true);
  seatLog(x + 1.6, z + 0.6, 1.4, 1.8);
  woodpile(x - 2.8, z + 1.6, 0.9, 3);
  // a lean-to of poles and a hide roof
  const y = heightAt(x - 2, z - 2.5);
  for (const side of [-1, 1])
    batch.add(
      new THREE.CylinderGeometry(0.06, 0.07, 2.4, 6),
      0x5e4130,
      { x: x - 2 + side * 1.1, y: y + 1.0, z: z - 3.2 },
      [0.5, 0, 0],
    );
  batch.add(new THREE.BoxGeometry(2.6, 0.05, 2.2), 0x8a6a48, { x: x - 2, y: y + 1.15, z: z - 2.6 }, [0.55, 0, 0]);
  batch.add(new THREE.BoxGeometry(1.2, 0.12, 1.9), 0x6a5a48, { x: x - 2, y: y + 0.07, z: z - 2.4 });
  sack(x - 0.6, z - 2.6, 0.4, 0.8);
}

// --- A waystation on the eastern road: a fire, a banner and a tinker's wares ---
function buildWaystation() {
  const { x, z } = WAYSIDE.waystation;
  reserve(x, z, 7);
  buildCampfire(x + 2.5, z + 3.5, true);
  seatLog(x + 4.2, z + 3.4, 1.5, 1.8);
  cart(x - 2.5, z + 4, 1.2, 'barrels');
  crate(x - 0.6, z + 6, 0.2, 0.75);
  crate(x - 0.2, z + 6.9, -0.3, 0.6);
  barrel(x + 0.8, z + 6.4, 0.9);
  banner(x - 3.6, z + 1.6, 0.6, 0x2e6a8a, 3.2, 0.8, 1.4, 'none');
}

export function buildWayside() {
  buildAmbushedCart();
  buildWoodcuttersCamp();
  buildHermitsFire();
  buildWaystation();
}
