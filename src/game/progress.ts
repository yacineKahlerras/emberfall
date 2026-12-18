import * as THREE from 'three';
import { sfx } from '../core/audio';
import { game } from './state';
import { damageNumber, feel, flashLight, fx, shockwave } from './fx';
import { pillarOfLight } from './levelfx';
import { ui } from './ui';

/**
 * Character progression: experience and levels, gold, and the healing flask.
 * Levels add health and damage; the flask holds a few charges that refill at shrines.
 */
export const progress = {
  level: 1,
  xp: 0,
  gold: 0,
  potions: 3,
  maxPotions: 3,
  /** Fires whenever anything here changes, so the HUD can redraw. */
  onChange: null as null | (() => void),
  onLevel: null as null | ((level: number) => void),
};

export const MAX_LEVEL = 15;
export const xpToNext = (lv: number) => Math.round(50 * Math.pow(lv, 1.5));
/** +5% damage per level. */
export const levelDamage = () => 1 + (progress.level - 1) * 0.05;
export const HP_PER_LEVEL = 10;

const changed = () => progress.onChange?.();

export function gainXp(n: number) {
  if (progress.level >= MAX_LEVEL) return;
  progress.xp += n;
  while (progress.level < MAX_LEVEL && progress.xp >= xpToNext(progress.level)) {
    progress.xp -= xpToNext(progress.level);
    progress.level++;
    levelUp();
  }
  if (progress.level >= MAX_LEVEL) progress.xp = 0;
  changed();
}

function levelUp() {
  const p = game.player;
  p.maxHp += HP_PER_LEVEL;
  p.hp = p.maxHp;
  const at = p.position.clone();
  const gold = new THREE.Color(4, 2.6, 0.8);
  shockwave(at, 7, gold.clone());
  fx.burst(at.clone().setY(at.y + 1.2), gold, 60, 6, 0.12, -2);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    fx.burst(at.clone().add(new THREE.Vector3(Math.cos(a) * 1.2, 0.2, Math.sin(a) * 1.2)), gold, 1, 2, 0.1, -6);
  }
  flashLight(at.clone().setY(at.y + 2), new THREE.Color(1, 0.8, 0.4), 18, 0.8);
  damageNumber(at.clone().setY(at.y + 2.6), 'LEVEL UP', 'crit');
  // the ceremony: a pillar of light, a breath of slow motion, the HUD coin rings out
  pillarOfLight(at);
  feel.slowmo(0.45);
  ui.levelUp();
  sfx.levelUp();
  progress.onLevel?.(progress.level);
}

export function addGold(n: number) {
  progress.gold += n;
  changed();
}

export function spendGold(n: number) {
  if (progress.gold < n) return false;
  progress.gold -= n;
  changed();
  return true;
}

/** Add flask charges; returns how many fit. */
export function addPotion(n = 1) {
  const room = progress.maxPotions - progress.potions;
  const k = Math.min(room, n);
  progress.potions += k;
  changed();
  return k;
}

export function refillPotions() {
  progress.potions = progress.maxPotions;
  changed();
}

export function usePotion() {
  if (progress.potions <= 0) return false;
  progress.potions--;
  changed();
  return true;
}

export function upgradeFlask() {
  progress.maxPotions++;
  progress.potions = progress.maxPotions;
  changed();
}

/** Experience and gold each kind of enemy is worth. */
export const BOUNTY: Record<string, [xp: number, gold: [number, number]]> = {
  slime: [8, [1, 3]],
  skeleton: [16, [3, 6]],
  shieldSkel: [20, [4, 7]],
  archer: [15, [3, 6]],
  mage: [22, [5, 9]],
  wolf: [12, [0, 2]],
  spider: [14, [1, 3]],
  spiderling: [3, [0, 0]],
  bandit: [18, [6, 12]],
  banditArcher: [16, [5, 10]],
  ghoul: [18, [2, 5]],
  wraith: [26, [4, 8]],
  golem: [260, [120, 120]],
  treant: [300, [120, 120]],
  brood: [280, [120, 120]],
  chief: [220, [90, 90]],
  lich: [340, [150, 150]],
};
