import type { Engine, MixCategory } from './types';
import { impulseResponse } from '../dsp';

// Builds an engine: the mix buses, compression, limiter, soft clip and the shared hall reverb.
// Mix graph
//   voices -> [lowpass+panner if positioned] -> bus (sfx | ui | voice | music | stinger | amb)
//   voices -(send)-> reverbIn -> convolver -> wet -> mix
//   music/amb -> duck gains -> mix ;  sfx/ui/voice -> mix
//   mix -> glue compressor -> limiter -> soft clip -> volume -> destination

export function buildEngine(ctx: BaseAudioContext): Engine {
  const makeGain = (value = 1) => {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  };
  const mix = makeGain(1),
    out = makeGain(1);
  // glue: gentle bus compression
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -10;
  glue.knee.value = 8;
  glue.ratio.value = 2.5;
  glue.attack.value = 0.006;
  glue.release.value = 0.22;
  // brickwall-ish limiter
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -3;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.09;
  // last line of defence: a soft clip that is linear below 0.8 and never exceeds 1
  const clip = ctx.createWaveShaper();
  const CURVE_SIZE = 2048,
    curve = new Float32Array(CURVE_SIZE);
  for (let i = 0; i < CURVE_SIZE; i++) {
    const x = (i / (CURVE_SIZE - 1)) * 2 - 1,
      magnitude = Math.abs(x);
    curve[i] = Math.sign(x) * (magnitude < 0.8 ? magnitude : 0.8 + 0.2 * Math.tanh((magnitude - 0.8) / 0.2));
  }
  clip.curve = curve;
  clip.oversample = '2x';
  mix.connect(glue).connect(limiter).connect(clip).connect(out).connect(ctx.destination);

  const bus = {
    sfx: makeGain(0.6),
    ui: makeGain(0.6),
    voice: makeGain(0.7),
    music: makeGain(0.0001),
    stinger: makeGain(0.8),
    amb: makeGain(1),
  } as Record<MixCategory, GainNode>;
  const musicDuck = makeGain(1),
    ambDuck = makeGain(1);
  const ambTone = ctx.createBiquadFilter();
  ambTone.type = 'lowpass';
  ambTone.frequency.value = 20000;
  ambTone.Q.value = 0.5;
  bus.music.connect(musicDuck).connect(mix);
  bus.stinger.connect(mix);
  bus.amb.connect(ambTone).connect(ambDuck).connect(mix);
  bus.sfx.connect(mix);
  bus.ui.connect(mix);
  bus.voice.connect(mix);

  // one shared hall: a 2.6 s warm stone-and-timber space
  const reverbIn = makeGain(1),
    wet = makeGain(0.55);
  const conv = ctx.createConvolver();
  const sampleRate = ctx.sampleRate,
    impulse = impulseResponse(sampleRate, 7, { rt60: 2.6, pre: 0.014, damp0: 8500, damp1: 1400, early: 0.55 });
  const buffer = new AudioBuffer({ length: impulse.l.length, numberOfChannels: 2, sampleRate: sampleRate });
  buffer.copyToChannel(impulse.l as Float32Array<ArrayBuffer>, 0);
  buffer.copyToChannel(impulse.r as Float32Array<ArrayBuffer>, 1);
  conv.normalize = true;
  conv.buffer = buffer;
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 160; // no muddy low end in the tail
  const wetTone = ctx.createBiquadFilter();
  wetTone.type = 'lowpass';
  wetTone.frequency.value = 6000;
  reverbIn.connect(highpass).connect(conv).connect(wetTone).connect(wet).connect(mix);
  return {
    ctx,
    mix,
    out,
    bus,
    musicDuck,
    ambDuck,
    ambTone,
    reverbIn,
    wet,
    wetTone,
    clock: null,
    voices: [],
    duckUntil: 0,
    duckDepth: 0,
  };
}
