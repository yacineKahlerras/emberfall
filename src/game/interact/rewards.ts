// Ready-made rewards for chests and quests: each returns a function that hands the reward out when called.
import * as THREE from 'three';
import { damageNumber } from '../fx';
import { dropPickup, dropGold } from '../combat';
import { game } from '../state';
import { heightAt } from '../../world/layout';

/** Rewards. */
export const rewards = {
  orbs: (pos: THREE.Vector3, n: number) => () => {
    for (let i = 0; i < n; i++) dropPickup(pos);
  },
  /** A pile of coins and, optionally, a few flask charges. */
  loot:
    (pos: THREE.Vector3, gold: number, potions = 0) =>
    () => {
      const groundPos = pos.clone().setY(heightAt(pos.x, pos.z));
      dropGold(groundPos, gold);
      for (let i = 0; i < potions; i++) dropPickup(groundPos, 'potion');
    },
  vitality: (amount: number) => () => {
    game.player.maxHp += amount;
    game.player.heal(999);
    damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), `+${amount} max health`, 'heal');
  },
  might: (damageMultiplier: number) => () => {
    game.player.damageMult *= damageMultiplier;
    damageNumber(
      game.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)),
      `+${Math.round((damageMultiplier - 1) * 100)}% damage`,
      'crit',
    );
  },
};
