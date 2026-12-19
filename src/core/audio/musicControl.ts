// The music controls the game uses: on/off, per-frame update, boss fights, region override, stingers.
import { audioState } from './state';
import { applyVolume } from './volume';
import { currentEngine, updateDuck } from './engine';
import type { Region, StingerKind } from './music';

// ---------- music ----------
export const music = {
  get on() {
    return audioState.isMusicOn;
  },
  toggle() {
    audioState.isMusicOn = !audioState.isMusicOn;
    applyVolume(0.4);
    return audioState.isMusicOn;
  },
  /** Call every frame. `combat`: enemies are fighting you; `dark`: haunted places (used if no listener is set). */
  update(dt: number, combat: boolean, dark: boolean) {
    if (!currentEngine || !audioState.musicDirector) return;
    updateDuck();
    audioState.musicDirector.update(dt, combat, dark);
  },
  /** True while a boss is engaged: the heavier combat layer. */
  setBoss(isOn: boolean) {
    if (audioState.musicDirector) audioState.musicDirector.boss = isOn;
  },
  /** Force a region (otherwise it follows the listener position). Pass null to release. */
  setRegion(region: Region | null) {
    if (audioState.musicDirector) audioState.musicDirector.regionOverride = region;
  },
  /** Short musical cue: discovery, shrine, levelUp, quest, chest, victory, death, secret, rest (waking by a campfire). */
  stinger(kind: StingerKind) {
    audioState.musicDirector?.stinger(kind);
  },
  /** Plays the discovery stinger the first time a place is entered this session. */
  discover(place: string, kind: StingerKind = 'discovery') {
    return audioState.musicDirector?.discover(place, kind) ?? false;
  },
};
