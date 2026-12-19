// Starting the audio: the context, the engine, the score and the ambience, on the first user gesture.
import { audioState } from './state';
import { buildEngine, setEngine } from './engine';
import { volume } from './volume';
import { MusicDirector } from './music';
import { Ambience } from './ambience';
import { prewarmCommonSounds } from './prewarm';

export function initAudio() {
  if (audioState.context) {
    if (audioState.context.state === 'suspended') void audioState.context.resume();
    return;
  }
  audioState.context = new AudioContext({ latencyHint: 'interactive' });
  const engine = buildEngine(audioState.context);
  setEngine(engine);
  engine.out.gain.value = volume.master * volume.master;
  // the score swells in
  engine.bus.music.gain.setValueAtTime(0.0001, audioState.context.currentTime);
  engine.bus.music.gain.linearRampToValueAtTime(
    Math.max(0.0001, 0.8 * volume.music * volume.music),
    audioState.context.currentTime + 4,
  );
  engine.bus.stinger.gain.value = 0.85 * volume.music * volume.music;
  audioState.musicDirector = new MusicDirector(engine);
  audioState.ambience = new Ambience(engine);
  prewarmCommonSounds();
}
