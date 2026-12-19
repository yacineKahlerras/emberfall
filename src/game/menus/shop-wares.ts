// What the merchants sell: each ware's name, description, price, whether it can be bought, and what buying does.
import { game } from '../state';
import { quest } from '../story';
import { fishingRecord, sellCatch } from '../fishing';
import { ui } from '../ui';
import { bought, gearHooks } from '../gearState';
import { progress, addPotion, upgradeFlask } from '../progress';

/** Number of set bits (shards or emberlings found). */
const countBits = (bits: number) => {
  let count = 0;
  for (; bits; bits &= bits - 1) count++;
  return count;
};
gearHooks.shards = () => countBits(quest.shards);
gearHooks.emberlings = () => countBits(quest.secrets);
export interface Ware {
  name: string;
  desc: string;
  price: () => number;
  /** why it cannot be bought right now (sold out, flask full...), or null if it can */
  unavailableReason: () => string | null;
  buy: () => void;
  earn?: () => number;
}
export const WARES: Ware[] = [
  {
    name: 'Healing Potion',
    desc: 'Refills one charge of your flask.',
    price: () => 25,
    unavailableReason: () => (progress.potions >= progress.maxPotions ? 'Flask is full' : null),
    buy: () => {
      addPotion(1);
    },
  },
  {
    name: 'Larger Flask',
    desc: 'One more potion charge, filled to the brim.',
    price: () => 120 + (progress.maxPotions - 3) * 80,
    unavailableReason: () => (progress.maxPotions >= 7 ? 'Sold out' : null),
    buy: () => upgradeFlask(),
  },
  {
    name: 'Whetstone',
    desc: 'Hone your blade: +12% damage.',
    price: () => [90, 200, 380, 600][bought.edge] ?? 0,
    unavailableReason: () => (bought.edge >= 4 ? 'Sold out' : null),
    buy: () => {
      bought.edge++;
      game.player.damageMult *= 1.12;
      ui.showHonedTier(bought.edge);
    },
  },
  {
    get name() {
      return ['Padded Gambeson', 'Blued Steel Plate', 'Gilded Plate'][Math.min(bought.armor, 2)];
    },
    desc: 'Better armor: +20 max health, and it shows.',
    price: () => [110, 240, 420][bought.armor] ?? 0,
    unavailableReason: () => (bought.armor >= 3 ? 'Sold out' : null),
    buy: () => {
      bought.armor++;
      game.player.maxHp += 20;
      game.player.heal(20);
      game.player.armorTier(bought.armor);
    },
  },
  {
    name: 'Ember-forged Pauldrons',
    desc: 'Blackened plate quenched in ember-coal: take 10% less damage.',
    price: () => 340,
    unavailableReason: () => (bought.pauldrons >= 1 ? 'Sold out' : null),
    buy: () => {
      bought.pauldrons = 1;
    },
  },
  {
    name: "Warden's Cloak",
    desc: 'Crimson, gold-hemmed: out of a fight, wounds knit twice as fast.',
    price: () => 220,
    unavailableReason: () => (bought.cloak >= 1 ? 'Sold out' : null),
    buy: () => {
      bought.cloak = 1;
    },
  },
  {
    name: 'Ember Charm',
    desc: 'Spells recharge 20% faster.',
    price: () => 260,
    unavailableReason: () => (bought.charm >= 1 ? 'Sold out' : null),
    buy: () => {
      bought.charm++;
      game.player.cooldownMultiplier *= 0.8;
    },
  },
  {
    name: 'Sell your catch',
    get desc() {
      return fishingRecord.catch.count
        ? `${fishingRecord.catch.count} fish in the creel`
        : 'Bring fish from Mirrormere or Gloamfen.';
    },
    price: () => 0,
    earn: () => fishingRecord.catch.value,
    unavailableReason: () => (fishingRecord.catch.count ? null : 'No fish'),
    buy: () => {
      sellCatch();
    },
  },
];
