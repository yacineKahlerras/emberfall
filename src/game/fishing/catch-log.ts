// What the knight has caught (per species, the unsold basket, best sizes), selling the basket, and save / load.
import { sfx } from '../../core/audio';
import { addGold } from '../progress';

/** What the knight has caught: per species, the unsold basket, and the best size of each. */
export const fishing = {
  caught: {} as Record<string, number>,
  catch: { count: 0, value: 0 },
  best: {} as Record<string, number>,
};

/** Sell every fish in the basket. Returns the gold paid. */
export function sellCatch() {
  const gold = fishing.catch.value;
  if (!gold) return 0;
  addGold(gold);
  fishing.catch.count = 0;
  fishing.catch.value = 0;
  sfx.coin();
  return gold;
}

export const fishingSave = () => ({
  caught: { ...fishing.caught },
  catch: { ...fishing.catch },
  best: { ...fishing.best },
});
export function fishingLoad(data: Partial<ReturnType<typeof fishingSave>> | undefined) {
  if (!data) return;
  fishing.caught = { ...(data.caught ?? {}) };
  fishing.best = { ...(data.best ?? {}) };
  fishing.catch = { count: data.catch?.count ?? 0, value: data.catch?.value ?? 0 };
}
