// The main quest's progress (what stage the story is at, kill counters, side-quest flags),
// the kill targets, and advanceQuest(), which moves the story to a new stage.
import { sfx } from '../../core/audio';
import { ui } from '../ui';
import { saveGame } from '../save';

// ---------- Quest line ----------
// 0 talk to elder → 1 slimes → 2 return elder → 3 visit smith → 4 find Brann
// → 5 skeletons → 6 return Brann → 7 defeat the Warden → 8 return elder → 9 done
export const quest = {
  stage: 0,
  slimes: 0,
  skeletons: 0,
  warden: false,
  wolves: -1,
  mossroot: false,
  brood: false,
  chief: false,
  lich: false,
  cobbFree: false,
  hunt: 0,
  huntActive: false,
  elsie: 0,
  shards: 0,
  barrow: false,
  trials: 0,
  secrets: 0,
};
// 9 go south to Millbrook → 10 defeat Varg Redcap → 11 return to the reeve → 12 find Brother Osric
// → 13 destroy the Hollow King → 14 return to Osric → 15 free roam
export const WOLVES_NEEDED = 5;
export const SLIMES_NEEDED = 6,
  SKELETONS_NEEDED = 5;

/** Move the story to `stage`: save soon, chime, flash the quest panel and optionally toast. */
export function advanceQuest(stage: number, toast?: string) {
  quest.stage = stage;
  setTimeout(saveGame, 100);
  sfx.chime();
  ui.questFlash();
  if (toast) ui.toast(toast);
}
