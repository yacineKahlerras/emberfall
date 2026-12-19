/**
 * What the knight has bought and earned, in a module with no imports so the player model,
 * the shop and the save can all read it without import cycles.
 */
export const bought = {
  edge: 0, // whetstone hones, 0..4
  armor: 0, // plate tier, 0..3
  charm: 0, // Ember Charm
  pauldrons: 0, // Ember-forged Pauldrons: 10% less damage taken
  cloak: 0, // Warden's Cloak: wounds knit faster out of combat
};

/** Counters owned by other modules (wired up by the shop, which already knows the quest log). */
export const gearHooks = {
  shards: () => 0,
  emberlings: () => 0,
};

/** Damage taken is multiplied by this. */
export const damageTakenMultiplier = () => (bought.pauldrons ? 0.9 : 1);
/** Out-of-combat regeneration speed. */
export const regenMultiplier = () => (bought.cloak ? 2 : 1);
