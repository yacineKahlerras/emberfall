import * as THREE from 'three';
import { spawnEnemy, type Enemy, type Kind } from '../actors/enemies';
import { heightAt } from '../world/layout';
import { interactables, type Interactable } from './interact';
import { fx, shockwave, FROST } from './fx';
import { addGold, gainXp, refillPotions, progress } from './progress';
import { game } from './state';
import { quest } from './story';
import { ui } from './ui';
import { sfx } from '../core/audio';
import { range } from '../core/math';

/**
 * The Trial of the Stones: kneel at the altar and the ring wakes. Three waves
 * of the restless dead pour in from between the stones; outlast them all for a
 * prize. Leave the ring or fall and the trial is lost. It can be retried after a
 * short rest, with a smaller purse each time.
 */
const WAVES: Kind[][] = [
  ['ghoul', 'ghoul', 'skeleton', 'skeleton'],
  ['wraith', 'shieldSkel', 'archer', 'skeleton', 'ghoul'],
  ['wolf', 'wolf', 'wraith', 'mage', 'shieldSkel', 'ghoul'],
];
const RING_RADIUS = 11,
  LEAVE_RADIUS = 26,
  RETRY_COOLDOWN = 300;

let ringCenter = new THREE.Vector3();
let isActive = false,
  waveIndex = -1,
  waveEnemies: Enemy[] = [],
  nextWaveTimer = 0,
  retryCooldown = 0;
let altar: Interactable;

function spawnWave(wave: number) {
  waveEnemies = [];
  // the stones measure you: one more foe every four levels, and veterans face more elites
  const extraFoes = Math.floor((progress.level - 1) / 4);
  const extraPool: Kind[] = ['ghoul', 'skeleton', 'wraith', 'shieldSkel'];
  const kinds = [
    ...WAVES[wave],
    ...Array.from({ length: extraFoes }, (_, k) => extraPool[(wave + k) % extraPool.length]),
  ];
  kinds.forEach((kind, j) => {
    const angle = (j / kinds.length) * Math.PI * 2 + range(-0.2, 0.2);
    const x = ringCenter.x + Math.sin(angle) * RING_RADIUS,
      z = ringCenter.z + Math.cos(angle) * RING_RADIUS;
    const enemy = spawnEnemy(kind, x, z, {
      elite: (wave === 2 && j === 0) || (progress.level >= 8 && j === kinds.length - 1),
    });
    enemy.summoned = true;
    enemy.state = 'chase';
    fx.burst(new THREE.Vector3(x, heightAt(x, z) + 1, z), FROST[0], 22, 4, 0.16);
    waveEnemies.push(enemy);
  });
  shockwave(ringCenter, RING_RADIUS + 2, FROST[1].clone());
  sfx.howl();
  ui.banner(
    `Wave ${wave + 1} of ${WAVES.length}`,
    wave === WAVES.length - 1 ? 'The stones demand blood' : 'Hold the ring',
  );
}

function endTrial(won: boolean) {
  isActive = false;
  altar.enabled = true;
  retryCooldown = RETRY_COOLDOWN;
  if (won) {
    const levelScale = 1 + (progress.level - 1) * 0.12;
    // the clear count lives in the save, so reloading can't re-earn the first purse
    const isFirstClear = !quest.trials;
    const gold = Math.round((isFirstClear ? 300 : 120) * levelScale);
    const xp = Math.round((isFirstClear ? 400 : 150) * levelScale);
    quest.trials = (quest.trials ?? 0) + 1;
    addGold(gold);
    gainXp(xp);
    refillPotions();
    shockwave(ringCenter, 14, new THREE.Color(3, 2.2, 0.8));
    sfx.chest();
    ui.banner('Trial complete', `+${gold} gold · flask refilled`);
  } else {
    for (const enemy of waveEnemies)
      if (enemy.alive) {
        fx.burst(enemy.position.clone().setY(enemy.position.y + 1), FROST[0], 16, 3, 0.14);
        enemy.vanish();
      }
    ui.banner('Trial failed', 'The stones fall silent');
  }
  waveEnemies = [];
}

export function buildTrial(altarTop: THREE.Vector3, ground: THREE.Vector3) {
  ringCenter = ground.clone();
  altar = {
    pos: altarTop.clone().setY(ground.y),
    radius: 3.5,
    label: 'Kneel at the altar (begin the Trial)',
    enabled: true,
    use() {
      if (retryCooldown > 0) {
        ui.toast(`The stones are still humming. Return in ${Math.ceil(retryCooldown / 60)} min.`);
        return;
      }
      isActive = true;
      waveIndex = -1;
      nextWaveTimer = 2.5;
      altar.enabled = false;
      sfx.chime();
      ui.banner('Trial of the Stones', 'Survive three waves without leaving the ring');
    },
  };
  interactables.push(altar);
}

export function updateTrial(dt: number) {
  retryCooldown = Math.max(0, retryCooldown - dt);
  if (!isActive) return;
  const player = game.player;
  if (!player.alive || player.position.distanceTo(ringCenter) > LEAVE_RADIUS) {
    endTrial(false);
    return;
  }
  if (waveEnemies.length && waveEnemies.some((e) => e.alive)) return;
  nextWaveTimer -= dt;
  if (nextWaveTimer > 0) return;
  waveIndex++;
  if (waveIndex >= WAVES.length) {
    endTrial(true);
    return;
  }
  spawnWave(waveIndex);
  nextWaveTimer = 3;
}
