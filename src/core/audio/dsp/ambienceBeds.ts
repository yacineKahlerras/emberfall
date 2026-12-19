// Stereo ambience loops: distant crowd murmur and crickets.
// ---------- ambience beds (stereo loops) ----------
import type { Stereo } from './types';
import { rng, TAU, peakOf } from './util';
import { Biquad } from './biquad';
import { loopable } from './noise';

/** Distant crowd murmur: many formant-filtered babbling voices, low-passed by distance. */
export function murmur(sampleRate: number, seed: number, seconds = 9, voices = 12): Stereo {
  const random = rng(seed),
    sampleCount = Math.ceil(sampleRate * (seconds + 0.6)),
    left = new Float32Array(sampleCount),
    right = new Float32Array(sampleCount);
  const VOWEL_FORMANTS: [number, number][] = [
    [730, 1090],
    [530, 1840],
    [270, 2290],
    [570, 840],
    [440, 1020],
    [660, 1700],
  ];
  for (let v = 0; v < voices; v++) {
    const f0 = 100 + random() * 130,
      pan = random() * 2 - 1,
      gainLeft = Math.sqrt((1 - pan) / 2),
      gainRight = Math.sqrt((1 + pan) / 2),
      dist = 0.35 + random() * 0.65;
    const f1 = new Biquad(sampleRate),
      f2 = new Biquad(sampleRate);
    let phase = 0,
      syllable = 0,
      sylLen = 1,
      talking = random() < 0.6,
      phraseLeft = random() * 3 * sampleRate;
    for (let i = 0; i < sampleCount; i++) {
      if (--phraseLeft <= 0) {
        talking = !talking;
        phraseLeft = (talking ? 1 + random() * 3 : 0.4 + random() * 2.5) * sampleRate;
      }
      if (syllable <= 0) {
        sylLen = Math.floor((0.09 + random() * 0.14) * sampleRate);
        syllable = sylLen;
        const [a, b] = VOWEL_FORMANTS[Math.floor(random() * VOWEL_FORMANTS.length)];
        f1.set('bp', a * (f0 > 170 ? 1.15 : 1), 5);
        f2.set('bp', b * (f0 > 170 ? 1.15 : 1), 7);
      }
      const x = 1 - syllable / sylLen;
      syllable--;
      const envelope = talking ? Math.sin(Math.PI * x) ** 2 : 0;
      phase += (TAU * f0 * (1 + 0.08 * Math.sin((TAU * 0.7 * i) / sampleRate + v))) / sampleRate;
      if (phase > TAU) phase -= TAU;
      const source = (phase / Math.PI - 1) * 0.6 + (random() * 2 - 1) * 0.25;
      const s = (f1.run(source) + f2.run(source) * 0.5) * envelope * dist;
      left[i] += s * gainLeft;
      right[i] += s * gainRight;
    }
  }
  for (const b of [left, right]) {
    const lowpass = new Biquad(sampleRate, 'lp', 1700, 0.6),
      lowpass2 = new Biquad(sampleRate, 'lp', 2600, 0.6);
    for (let i = 0; i < sampleCount; i++) b[i] = lowpass2.run(lowpass.run(b[i]));
  }
  const leftLoop = loopable(left, sampleRate, 0.6),
    rightLoop = loopable(right, sampleRate, 0.6),
    peak = Math.max(peakOf(leftLoop), peakOf(rightLoop));
  for (let i = 0; i < leftLoop.length; i++) {
    leftLoop[i] *= 0.8 / peak;
    rightLoop[i] *= 0.8 / peak;
  }
  return { l: leftLoop, r: rightLoop };
}
/** A field of crickets, each chirping its own rhythm at its own pitch and distance. */
export function crickets(sampleRate: number, seed: number, seconds = 7, count = 6, marsh = false): Stereo {
  const random = rng(seed),
    sampleCount = Math.ceil(sampleRate * (seconds + 0.5)),
    left = new Float32Array(sampleCount),
    right = new Float32Array(sampleCount);
  for (let c = 0; c < count; c++) {
    const frequency = (marsh ? 3300 : 4200) + random() * 900,
      pan = random() * 1.8 - 0.9,
      gainLeft = Math.sqrt((1 - pan) / 2),
      gainRight = Math.sqrt((1 + pan) / 2),
      amplitude = 0.25 + random() * 0.75;
    const period = 0.35 + random() * 0.6,
      pulses = 2 + Math.floor(random() * 4),
      pulseLen = 0.012 + random() * 0.01,
      gap = pulseLen * 1.6;
    let t0 = random() * period;
    const omega = (TAU * frequency) / sampleRate;
    while (t0 < seconds + 0.5) {
      for (let p = 0; p < pulses; p++) {
        const startSample = Math.floor((t0 + p * gap) * sampleRate),
          length = Math.floor(pulseLen * sampleRate);
        for (let i = 0; i < length && startSample + i < sampleCount; i++) {
          const envelope = Math.sin((Math.PI * i) / length),
            s = Math.sin(omega * (startSample + i)) * envelope * amplitude;
          left[startSample + i] += s * gainLeft;
          right[startSample + i] += s * gainRight;
        }
      }
      t0 += period * (0.92 + random() * 0.16);
    }
  }
  if (marsh) {
    // a reedy insect buzz under it all
    const bandpass = new Biquad(sampleRate, 'bp', 5200, 3);
    for (let i = 0; i < sampleCount; i++) {
      const time = i / sampleRate;
      const s =
        bandpass.run(random() * 2 - 1) *
        (0.2 + 0.15 * Math.sin(TAU * 0.13 * time)) *
        (0.6 + 0.4 * Math.sin(TAU * 38 * time));
      left[i] += s;
      right[i] += s * 0.8;
    }
  }
  const leftLoop = loopable(left, sampleRate, 0.4),
    rightLoop = loopable(right, sampleRate, 0.4),
    peak = Math.max(peakOf(leftLoop), peakOf(rightLoop));
  for (let i = 0; i < leftLoop.length; i++) {
    leftLoop[i] *= 0.8 / peak;
    rightLoop[i] *= 0.8 / peak;
  }
  return { l: leftLoop, r: rightLoop };
}
