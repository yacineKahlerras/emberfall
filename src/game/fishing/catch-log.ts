// What the knight has caught (per species, the unsold basket, best sizes), selling the basket, and save / load.
import { sfx } from '../../core/audio';
import { addGold } from '../progress';

/** What the knight has caught: per species, the unsold basket, and the best size of each. */
export const fishingRecord = {
  caught: {} as Record<string, number>,
  catch: { count: 0, value: 0 },
  best: {} as Record<string, number>,
};

/** Sell every fish in the basket. Returns the gold paid. */
export function sellCatch() {
  const gold = fishingRecord.catch.value;
  if (!gold) return 0;
  addGold(gold);
  fishingRecord.catch.count = 0;
  fishingRecord.catch.value = 0;
  sfx.coin();
  return gold;
}

export const fishingSave = () => ({
  caught: { ...fishingRecord.caught },
  catch: { ...fishingRecord.catch },
  best: { ...fishingRecord.best },
});
export function fishingLoad(data: Partial<ReturnType<typeof fishingSave>> | undefined) {
  if (!data) return;
  fishingRecord.caught = { ...(data.caught ?? {}) };
  fishingRecord.best = { ...(data.best ?? {}) };
  fishingRecord.catch = { count: data.catch?.count ?? 0, value: data.catch?.value ?? 0 };
}
