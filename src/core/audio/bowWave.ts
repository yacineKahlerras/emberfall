// The bow wave: water rushing round the legs while wading deep and fast, as one looping voice.
import type { Voice } from './engine';
import { currentEngine, now, createVoice } from './engine';
import { rushLoopSample } from './sfx/samples';

// ---------- bow wave ----------
let rushLoop: { voice: Voice; gain: GainNode; lowpass: BiquadFilterNode; source: AudioBufferSourceNode } | null = null,
  rushLevel = -1,
  rushReleaseAt = 0;
/**
 * Water rushing round the player's legs while wading deep and fast. Call every frame with k 0..1 (0 = none):
 * one looping voice that swells, brightens and fades with k, and is released after a moment of silence.
 */
export function bowWave(level: number) {
  if (!currentEngine) return;
  const time = now();
  if (rushLoop && rushLoop.voice.isDead) {
    rushLoop = null;
    rushLevel = -1;
  }
  level = Math.max(0, Math.min(1, level));
  if (level > 0.01) {
    rushReleaseAt = 0;
    if (!rushLoop) {
      const voice = createVoice({ category: 'sfx', gain: 1, send: 0.05, position: null });
      if (!voice) return;
      const ctx = voice.engine.ctx,
        gain = voice.addNode(ctx.createGain()),
        lowpass = voice.addNode(ctx.createBiquadFilter()),
        source = ctx.createBufferSource();
      gain.gain.value = 0.0001;
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 800;
      lowpass.Q.value = 0.6;
      source.buffer = rushLoopSample();
      source.loop = true;
      source.connect(lowpass).connect(gain).connect(voice.out);
      source.start(time, Math.random() * 2.5);
      voice.trackSource(source, time + 3600);
      rushLoop = { voice, gain, lowpass, source };
    }
  } else if (rushLoop) {
    if (!rushReleaseAt) rushReleaseAt = time + 1.5;
    else if (time > rushReleaseAt) {
      try {
        rushLoop.source.stop(time + 0.05);
      } catch {
        /* stopped */
      }
      rushLoop = null;
      rushLevel = -1;
      rushReleaseAt = 0;
      return;
    }
  }
  if (!rushLoop || Math.abs(level - rushLevel) < 0.01) return;
  rushLoop.gain.gain.setTargetAtTime(0.0001 + level * level * 0.14, time, level > rushLevel ? 0.12 : 0.3);
  rushLoop.lowpass.frequency.setTargetAtTime(700 + 2800 * level, time, 0.2);
  rushLevel = level;
}
