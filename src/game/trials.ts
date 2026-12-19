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
const RING = 11,
  LEAVE = 26,
  COOLDOWN = 300;

let center = new THREE.Vector3();
let active = false,
  wave = -1,
  live: Enemy[] = [],
  gap = 0,
  cooldown = 0;
let altar: Interactable;

function spawnWave(i: number) {
  live = [];
  // the stones measure you: one more foe every four levels, and veterans face more elites
  const extra = Math.floor((progress.level - 1) / 4);
  const pool: Kind[] = ['ghoul', 'skeleton', 'wraith', 'shieldSkel'];
  const kinds = [...WAVES[i], ...Array.from({ length: extra }, (_, k) => pool[(i + k) % pool.length])];
  kinds.forEach((k, j) => {
    const a = (j / kinds.length) * Math.PI * 2 + range(-0.2, 0.2);
    const x = center.x + Math.sin(a) * RING,
      z = center.z + Math.cos(a) * RING;
    const e = spawnEnemy(k, x, z, { elite: (i === 2 && j === 0) || (progress.level >= 8 && j === kinds.length - 1) });
    e.summoned = true;
    e.state = 'chase';
    fx.burst(new THREE.Vector3(x, heightAt(x, z) + 1, z), FROST[0], 22, 4, 0.16);
    live.push(e);
  });
  shockwave(center, RING + 2, FROST[1].clone());
  sfx.howl();
  ui.banner(`Wave ${i + 1} of ${WAVES.length}`, i === WAVES.length - 1 ? 'The stones demand blood' : 'Hold the ring');
}

function end(won: boolean) {
  active = false;
  altar.enabled = true;
  cooldown = COOLDOWN;
  if (won) {
    const lv = 1 + (progress.level - 1) * 0.12;
    // the clear count lives in the save, so reloading can't re-earn the first purse
    const first = !quest.trials;
    const gold = Math.round((first ? 300 : 120) * lv);
    const xp = Math.round((first ? 400 : 150) * lv);
    quest.trials = (quest.trials ?? 0) + 1;
    addGold(gold);
    gainXp(xp);
    refillPotions();
    shockwave(center, 14, new THREE.Color(3, 2.2, 0.8));
    sfx.chest();
    ui.banner('Trial complete', `+${gold} gold · flask refilled`);
  } else {
    for (const e of live)
      if (e.alive) {
        fx.burst(e.position.clone().setY(e.position.y + 1), FROST[0], 16, 3, 0.14);
        e.vanish();
      }
    ui.banner('Trial failed', 'The stones fall silent');
  }
  live = [];
}

export function buildTrial(altarTop: THREE.Vector3, ground: THREE.Vector3) {
  center = ground.clone();
  altar = {
    pos: altarTop.clone().setY(ground.y),
    radius: 3.5,
    label: 'Kneel at the altar (begin the Trial)',
    enabled: true,
    use() {
      if (cooldown > 0) {
        ui.toast(`The stones are still humming. Return in ${Math.ceil(cooldown / 60)} min.`);
        return;
      }
      active = true;
      wave = -1;
      gap = 2.5;
      altar.enabled = false;
      sfx.chime();
      ui.banner('Trial of the Stones', 'Survive three waves without leaving the ring');
    },
  };
  interactables.push(altar);
}

export function updateTrial(dt: number) {
  cooldown = Math.max(0, cooldown - dt);
  if (!active) return;
  const p = game.player;
  if (!p.alive || p.position.distanceTo(center) > LEAVE) {
    end(false);
    return;
  }
  if (live.length && live.some((e) => e.alive)) return;
  gap -= dt;
  if (gap > 0) return;
  wave++;
  if (wave >= WAVES.length) {
    end(true);
    return;
  }
  spawnWave(wave);
  gap = 3;
}
