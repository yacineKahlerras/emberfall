// How the knight looks: the armour's metal finish by tier, the Emberblade upgrade, and the gear state
// that KnightGear dresses the model from.
import type { GearState } from '../gear';
import { bought, gearHooks } from '../../game/gearState';
import { progress } from '../../game/progress';
import type { Player } from './player';

/** Armour metal tint per tier: red, green, blue multipliers and roughness. */
const ARMOR_TINTS: [number, number, number, number][] = [
  [1, 1, 1, 0.3],
  [0.82, 0.92, 1.08, 0.26],
  [0.58, 0.7, 1.0, 0.22],
  [1.5, 1.12, 0.56, 0.24],
];

/** Armor finish by tier: plain steel, blued, dark blued, gilded. */
export function applyArmorTier(player: Player, tier: number) {
  const metal = player.model.materials.find((material) => material.metalness > 0.5);
  if (!metal) return;
  const [r, g, b, roughness] = ARMOR_TINTS[Math.min(tier, 3)];
  metal.color.setRGB(r, g, b);
  metal.roughness = roughness;
}

/** Everything the knight's look depends on. */
export function knightGearState(player: Player): GearState {
  return {
    honeCount: bought.edge,
    hasEmberblade: player.swordName === 'Emberblade',
    armorTier: bought.armor,
    pauldrons: bought.pauldrons,
    cloak: bought.cloak,
    charm: bought.charm,
    level: progress.level,
    shardCount: gearHooks.shards(),
    emberlingCount: gearHooks.emberlings(),
  };
}

/** The Emberblade: more damage, a hot blade and an ember-coloured trail. */
export function upgradeToEmberblade(player: Player) {
  player.damageMult = 1.6;
  player.swordName = 'Emberblade';
  if (player.bladeMaterial) {
    player.bladeMaterial.color.set(0xffd2a0);
    player.bladeBaseEmissive.set(0xff6a1a);
    player.bladeBaseEmissiveIntensity = 2.2;
  }
  player.swordTrail.color.setRGB(4, 1.7, 0.5);
}
