// Weather sounds: thunder from a lightning strike.
import { currentEngine, now, randomBetween, createVoice, playBuffer, pickVariant, jitter, duck } from '../engine';
import { ambience } from '../ambienceControl';
import { thunderCrackSample, brownNoiseLoop } from './samples';

export const weatherSounds = {
  /**
   * Thunder from a lightning strike, timed by the caller to arrive after the flash (world/lightning.ts).
   * distance in metres (~140 near to ~3000 in-cloud), loudness 0..1. Near: a sharp tearing crack, then a
   * heavy rumble; far: a low, slow, long roll. Heard dull and far underground (ambience.rainMuffled).
   */
  thunder: (distance = 800, loudness = 0.7) => {
    if (!currentEngine || !Number.isFinite(distance) || !Number.isFinite(loudness)) return;
    const loudnessLevel = Math.min(1, Math.max(0, loudness)),
      near = Math.min(1, Math.max(0, 1 - (distance - 150) / 900));
    const muffled = ambience.rainMuffled,
      time = now() + 0.02,
      pan = randomBetween(-0.6, 0.6);
    // the crack, for strikes close enough to hear the channel tear
    if (near > 0.2) {
      const voice = createVoice({
        category: 'amb',
        gain: (muffled ? 0.2 : 0.5) * loudnessLevel * near,
        pan,
        send: 0.5,
        position: null,
      });
      if (voice)
        playBuffer(voice, thunderCrackSample(pickVariant('tcrack', 2)), {
          t: time,
          rate: jitter(0.06) * (0.85 + 0.15 * near),
          filter: { type: 'lowpass', f: muffled ? 500 : 1500 + 9000 * near * near },
        });
    }
    // the rumble: brown noise under a closing lowpass, rolling in a few swells
    const rumbleVoice = createVoice({ category: 'amb', pan: pan * 0.6, send: 0.6, position: null });
    if (!rumbleVoice) return;
    const ctx = rumbleVoice.engine.ctx,
      source = ctx.createBufferSource();
    source.buffer = brownNoiseLoop();
    source.loop = true;
    source.playbackRate.value = 0.55 + 0.15 * near;
    const duration = 4 + 4.5 * (1 - near) + randomBetween(0, 1.5),
      attack = 0.08 + 0.9 * (1 - near) + randomBetween(0, 0.3);
    const lowpass = rumbleVoice.addNode(ctx.createBiquadFilter());
    lowpass.type = 'lowpass';
    lowpass.Q.value = 0.8;
    lowpass.frequency.setValueAtTime(muffled ? 110 : 140 + 380 * near, time);
    lowpass.frequency.exponentialRampToValueAtTime(muffled ? 60 : 65 + 20 * near, time + duration);
    const gain = rumbleVoice.addNode(ctx.createGain()),
      peak = (muffled ? 0.25 : 0.42 + 0.3 * near) * (0.45 + 0.55 * loudnessLevel);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + attack);
    // the rolls: each a fresh swell a little lower than the last
    let rollTime = time + attack,
      level = peak;
    const rolls = 2 + Math.floor(Math.random() * 3 + (1 - near) * 1.5);
    for (let i = 0; i < rolls && rollTime < time + duration - 1; i++) {
      const dipAt = rollTime + randomBetween(0.3, 0.8),
        swellAt = dipAt + randomBetween(0.3, 0.9);
      level *= randomBetween(0.6, 0.85);
      gain.gain.exponentialRampToValueAtTime(level * randomBetween(0.3, 0.5), dipAt);
      gain.gain.exponentialRampToValueAtTime(level, Math.min(swellAt, time + duration - 0.6));
      rollTime = swellAt;
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(lowpass).connect(gain).connect(rumbleVoice.out);
    source.start(time, Math.random() * 4);
    source.stop(time + duration + 0.1);
    rumbleVoice.trackSource(source, time + duration + 0.1);
    if (near > 0.5 && !muffled) duck(0.3 * near * loudnessLevel, 0.8);
  },
};
