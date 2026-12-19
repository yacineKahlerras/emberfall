// The purse counter: it rolls up to the real total instead of jumping.
import { hudElements } from './elements';

// the purse counter rolls up to the real total instead of jumping
let goldShown = -1,
  goldTarget = 0,
  secondsToNextGoldTick = 0;

/** Point the counter at a new total: snaps on the first draw or when spending, otherwise rolls up. */
export function setGoldTarget(gold: number) {
  if (gold !== goldTarget || goldShown < 0) {
    if (goldShown < 0 || gold < goldShown) {
      goldShown = gold; // first draw or spending: snap
      hudElements.goldN.textContent = String(gold);
    }
    goldTarget = gold;
  }
}

export function updateGoldCounter(dt: number) {
  if (goldShown >= 0 && goldShown < goldTarget) {
    // count up: quick for a fistful, still brisk for a boss hoard
    secondsToNextGoldTick -= dt;
    if (secondsToNextGoldTick <= 0) {
      const left = goldTarget - goldShown;
      goldShown += Math.max(1, Math.ceil(left / 8));
      secondsToNextGoldTick = 0.035;
      hudElements.goldN.textContent = String(goldShown);
      hudElements.gold.classList.remove('pop');
      void hudElements.gold.offsetWidth;
      hudElements.gold.classList.add('pop');
    }
    hudElements.gold.classList.add('rolling');
  } else hudElements.gold.classList.remove('rolling');
}
