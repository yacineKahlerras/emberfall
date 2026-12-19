// The player volume settings (master and music) and applying them to the mix.
import { currentEngine, now } from './engine';
import { audioState } from './state';

/** Player volume settings, 0..1 each (the pause menu sets these). */
export const volume = {
  master: 1,
  music: 1,
  set(master: number, music: number) {
    this.master = master;
    this.music = music;
    applyVolume(0.08);
  },
};
export function applyVolume(timeConstant: number) {
  if (!currentEngine) return;
  const time = now();
  currentEngine.out.gain.setTargetAtTime(volume.master * volume.master, time, timeConstant);
  currentEngine.bus.music.gain.setTargetAtTime(
    audioState.isMusicOn ? Math.max(0.0001, 0.8 * volume.music * volume.music) : 0.0001,
    time,
    audioState.isMusicOn ? timeConstant * 3 : 0.4,
  );
  currentEngine.bus.stinger.gain.setTargetAtTime(
    Math.max(0.0001, 0.85 * volume.music * volume.music),
    time,
    timeConstant,
  );
}
