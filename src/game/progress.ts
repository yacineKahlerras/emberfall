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
export const xpForNextLevel = (level: number) => Math.round(50 * Math.pow(level, 1.5));
/** +5% damage per level. */
export const levelDamageMultiplier = () => 1 + (progress.level - 1) * 0.05;
export const HP_PER_LEVEL = 10;

const notifyChanged = () => progress.onChange?.();

export function gainXp(amount: number) {
  if (progress.level >= MAX_LEVEL) return;
  progress.xp += amount;
  while (progress.level < MAX_LEVEL && progress.xp >= xpForNextLevel(progress.level)) {
    progress.xp -= xpForNextLevel(progress.level);
    progress.level++;
    applyLevelUp();
  }
  if (progress.level >= MAX_LEVEL) progress.xp = 0;
  notifyChanged();
}

function applyLevelUp() {
  const player = game.player;
  player.maxHp += HP_PER_LEVEL;
  player.hp = player.maxHp;
  const position = player.position.clone();
  const goldColor = new THREE.Color(4, 2.6, 0.8);
  shockwave(position, 7, goldColor.clone());
  fx.burst(position.clone().setY(position.y + 1.2), goldColor, 60, 6, 0.12, -2);
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    fx.burst(
      position.clone().add(new THREE.Vector3(Math.cos(angle) * 1.2, 0.2, Math.sin(angle) * 1.2)),
      goldColor,
      1,
      2,
      0.1,
      -6,
    );
  }
  flashLight(position.clone().setY(position.y + 2), new THREE.Color(1, 0.8, 0.4), 18, 0.8);
  damageNumber(position.clone().setY(position.y + 2.6), 'LEVEL UP', 'crit');
  // the ceremony: a pillar of light, a breath of slow motion, the HUD coin rings out
  pillarOfLight(position);
  feel.slowmo(0.45);
  ui.levelUp();
  sfx.levelUp();
  progress.onLevel?.(progress.level);
}

export function addGold(amount: number) {
  progress.gold += amount;
  notifyChanged();
}

export function spendGold(amount: number) {
  if (progress.gold < amount) return false;
  progress.gold -= amount;
  notifyChanged();
  return true;
}

/** Add flask charges; returns how many fit. */
export function addPotion(count = 1) {
  const room = progress.maxPotions - progress.potions;
  const added = Math.min(room, count);
  progress.potions += added;
  notifyChanged();
  return added;
}

export function refillPotions() {
  progress.potions = progress.maxPotions;
  notifyChanged();
}

export function usePotion() {
  if (progress.potions <= 0) return false;
  progress.potions--;
  notifyChanged();
  return true;
}

export function upgradeFlask() {
  progress.maxPotions++;
  progress.potions = progress.maxPotions;
  notifyChanged();
}

/** Experience and gold each kind of enemy is worth. */
export const ENEMY_REWARDS: Record<string, [xp: number, gold: [number, number]]> = {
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
