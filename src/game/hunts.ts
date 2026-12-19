import * as THREE from 'three';
import { scene } from '../core/engine';
import { cullable } from '../core/cull';
import { spawnEnemy, type Enemy, type Kind } from '../actors/enemies';
import { heightAt } from '../world/layout';
import { interactables, readText } from './interact';
import { lairs, navOrigin } from './menus';
import { quest } from './story';
import { addGold, gainXp } from './progress';
import { game } from './state';
import { ui } from './ui';
import { sfx } from '../core/audio';
import { saveGame } from './save';
import { staticMerge } from '../actors/merge';

/**
 * The hunt board: named, oversized elites posted one at a time. Taking a
 * contract wakes the beast somewhere out in the wilds, pins it on the compass,
 * and pays out the moment it falls.
 */
interface Hunt {
  name: string;
  kind: Kind;
  x: number;
  z: number;
  hp: number;
  gold: number;
  xp: number;
  notice: string;
}
const HUNTS: Hunt[] = [
  {
    name: 'Old Greymuzzle',
    kind: 'wolf',
    x: 205,
    z: 45,
    hp: 2.2,
    gold: 120,
    xp: 150,
    notice:
      "BOUNTY: OLD GREYMUZZLE\nA grey wolf the size of a pony has taken nine sheep and a shepherd's boy on the east heath.\nReward: 120 gold.",
  },
  {
    name: 'Silkfang',
    kind: 'spider',
    x: -222,
    z: 64,
    hp: 2.4,
    gold: 160,
    xp: 200,
    notice:
      'BOUNTY: SILKFANG\nWoodcutters will not enter the western pines. Something white and many-legged nests there.\nReward: 160 gold.',
  },
  {
    name: 'Mad Ansel',
    kind: 'bandit',
    x: -78,
    z: 140,
    hp: 2.6,
    gold: 200,
    xp: 240,
    notice:
      'BOUNTY: MAD ANSEL\nThrown out by the Redcaps for being too cruel. Haunts the southern wood with a stolen axe.\nReward: 200 gold.',
  },
  {
    name: 'The Bog Mother',
    kind: 'slime',
    x: 148,
    z: 104,
    hp: 3.2,
    gold: 220,
    xp: 260,
    notice:
      'BOUNTY: THE BOG MOTHER\nA slime grown fat on drowned things crawls the edge of the fen. Bring fire.\nReward: 220 gold.',
  },
  {
    name: 'Gravemaw',
    kind: 'ghoul',
    x: 104,
    z: 200,
    hp: 2.8,
    gold: 260,
    xp: 320,
    notice:
      'BOUNTY: GRAVEMAW\nThe gravediggers of the fen chapel swear one of the dead walks by day, and eats.\nReward: 260 gold.',
  },
  {
    name: 'The Weeping Lady',
    kind: 'wraith',
    x: -252,
    z: -16,
    hp: 3,
    gold: 320,
    xp: 400,
    notice:
      "BOUNTY: THE WEEPING LADY\nTravellers past the Old Watch hear a woman crying, and are found frozen at dawn.\nReward: 320 gold. The Guild's final posting.",
  },
];

let huntTarget: Enemy | null = null;
let isTargetAnnounced = false;
// standing contract once the named bounties are done: slay elites anywhere
const ELITES_NEEDED = 5;
let eliteCount = 0,
  standingBountiesPaid = 0;
const deadElites = new WeakSet<Enemy>();
let isStandingBountyArmed = false;

function spawnHuntTarget(hunt: Hunt) {
  const beast = spawnEnemy(hunt.kind, hunt.x, hunt.z, { elite: true });
  beast.maxHp = beast.hp = Math.round(beast.maxHp * hunt.hp);
  beast.dmgMult = 1.5;
  beast.summoned = true; // never comes back once slain
  beast.grow(1.15);
  huntTarget = beast;
  isTargetAnnounced = false;
  lairs.push({ name: hunt.name, pos: beast.home, alive: () => beast.alive, hunt: true });
}

function huntBoardText(): string {
  if (quest.hunt >= HUNTS.length)
    return `STANDING BOUNTY\nThe Guild pays for every five champions slain: the gold-barred brutes that lead the packs and camps.\n\nProgress: ${eliteCount}/${ELITES_NEEDED}. Reward: ${200 + standingBountiesPaid * 25} gold.`;
  const hunt = HUNTS[quest.hunt];
  if (quest.huntActive) return hunt.notice + '\n\n(Contract taken. The target is marked on your compass.)';
  return hunt.notice;
}

function useHuntBoard() {
  if (quest.hunt < HUNTS.length && !quest.huntActive) {
    quest.huntActive = true;
    spawnHuntTarget(HUNTS[quest.hunt]);
    sfx.shop();
    ui.toast(`Contract taken: ${HUNTS[quest.hunt].name}`);
    saveGame();
  }
  readText(huntBoardText(), 'Hunt Board');
}

/** A notice board with pinned bounties, by the town square. */
export function buildHuntBoard(x: number, z: number, rotY: number) {
  const y = heightAt(x, z);
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3e2a1a, roughness: 0.9 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xe8dcbc, roughness: 0.95 });
  const red = new THREE.MeshStandardMaterial({ color: 0x9a2a20, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.16), dark);
    post.position.set(side * 1.05, 1.35, 0);
    group.add(post);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.25, 0.08), wood);
  board.position.set(0, 1.7, 0);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.7), dark);
  roof.position.set(0, 2.62, 0.05);
  roof.rotation.x = -0.25;
  group.add(board, roof);
  // pinned notices at slight angles, one with a red wax seal
  const notes: [number, number, number, number, number][] = [
    [-0.6, 1.85, 0.42, 0.55, 0.06],
    [0.05, 1.75, 0.5, 0.68, -0.05],
    [0.65, 1.9, 0.38, 0.48, 0.1],
    [-0.4, 1.35, 0.46, 0.34, -0.08],
    [0.55, 1.38, 0.4, 0.4, 0.04],
  ];
  for (const [noteX, noteY, width, height, tilt] of notes) {
    const note = new THREE.Mesh(new THREE.PlaneGeometry(width, height), paper);
    note.position.set(noteX, noteY, 0.045);
    note.rotation.z = tilt;
    group.add(note);
  }
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10).rotateX(Math.PI / 2), red);
  seal.position.set(0.05, 1.5, 0.055);
  group.add(seal);
  group.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  staticMerge(group); // one draw call
  scene.add(group);
  cullable(group);
  interactables.push({
    pos: new THREE.Vector3(x, y, z),
    radius: 2.4,
    label: 'Read the hunt board',
    enabled: true,
    use: useHuntBoard,
  });
}

/** One line for the quest panel while a contract is open. */
export function huntLine(): string | null {
  if (quest.hunt >= HUNTS.length) return `Standing bounty: ${eliteCount}/${ELITES_NEEDED} elites`;
  if (!quest.huntActive) return null;
  const hunt = HUNTS[quest.hunt];
  const origin = navOrigin(); // underground in the barrow: from its door
  const distance = Math.hypot(hunt.x - origin.x, hunt.z - origin.z);
  return `Contract: ${hunt.name} · ${Math.round(distance)} m`;
}

/** After loading a save: put an accepted-but-unfinished target back out in the wild. */
export function restoreHunt() {
  if (quest.huntActive && quest.hunt < HUNTS.length && !huntTarget) spawnHuntTarget(HUNTS[quest.hunt]);
}

export function updateHunts() {
  if (quest.hunt >= HUNTS.length) {
    // elites already lying dead when the standing bounty starts don't count
    if (!isStandingBountyArmed) {
      isStandingBountyArmed = true;
      for (const enemy of game.enemies) if (enemy.elite && !enemy.alive) deadElites.add(enemy);
    }
    for (const enemy of game.enemies) {
      if (enemy.alive) {
        deadElites.delete(enemy);
        continue;
      } // respawned: it can count again
      if (!enemy.elite || deadElites.has(enemy)) continue;
      deadElites.add(enemy);
      eliteCount++;
      if (eliteCount >= ELITES_NEEDED) {
        const reward = 200 + standingBountiesPaid * 25;
        eliteCount = 0;
        standingBountiesPaid++;
        addGold(reward);
        gainXp(250);
        ui.banner('Standing bounty paid', `+${reward} gold`);
      } else ui.toast(`Elite slain: ${eliteCount}/${ELITES_NEEDED} for the Guild`);
    }
  }
  if (!huntTarget) return;
  const hunt = HUNTS[quest.hunt];
  if (!isTargetAnnounced && huntTarget.alive && huntTarget.position.distanceTo(game.player.position) < 24) {
    isTargetAnnounced = true;
    ui.banner(hunt.name, 'Bounty target');
  }
  if (!huntTarget.alive) {
    huntTarget = null;
    quest.huntActive = false;
    quest.hunt++;
    addGold(hunt.gold);
    gainXp(hunt.xp);
    ui.banner('Bounty claimed', `${hunt.name} · +${hunt.gold} gold`);
    saveGame();
  }
}
