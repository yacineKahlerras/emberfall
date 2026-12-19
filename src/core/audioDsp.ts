// Pure sample synthesis: no WebAudio, no DOM. Every function renders into plain Float32Arrays so the
// same recipes can be rendered once into cached AudioBuffers in the game and checked numerically in node.
// Recipes are physically flavoured: modal resonators for metal, wood, bone and bells, Karplus-Strong for
// plucked strings, additive partials with inharmonicity for the piano, filtered noise for foley.

export type Mono = Float32Array;
export interface Stereo {
  l: Float32Array;
  r: Float32Array;
}
export type Surface = 'grass' | 'dirt' | 'stone' | 'wood' | 'water' | 'crypt';
export type Material = 'flesh' | 'bone' | 'metal' | 'slime' | 'wood' | 'shield';

const TAU = Math.PI * 2;
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** Small fast seeded PRNG (mulberry32), returns [0,1). */
export function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RBJ biquad, direct form 1. Coefficients can be changed while running. */
export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private sr: number;
  constructor(sr: number, type?: 'lp' | 'hp' | 'bp' | 'peak', f?: number, q?: number, db?: number) {
    this.sr = sr;
    if (type) this.set(type, f!, q ?? 0.707, db);
  }
  set(type: 'lp' | 'hp' | 'bp' | 'peak', f: number, q: number, db = 0) {
    const w = (TAU * clamp(f, 10, this.sr * 0.45)) / this.sr,
      cs = Math.cos(w),
      sn = Math.sin(w),
      al = sn / (2 * q);
    let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
    if (type === 'lp') {
      b0 = (1 - cs) / 2;
      b1 = 1 - cs;
      b2 = b0;
      a0 = 1 + al;
      a1 = -2 * cs;
      a2 = 1 - al;
    } else if (type === 'hp') {
      b0 = (1 + cs) / 2;
      b1 = -(1 + cs);
      b2 = b0;
      a0 = 1 + al;
      a1 = -2 * cs;
      a2 = 1 - al;
    } else if (type === 'bp') {
      b0 = al;
      b1 = 0;
      b2 = -al;
      a0 = 1 + al;
      a1 = -2 * cs;
      a2 = 1 - al;
    } else {
      const A = Math.pow(10, db / 40);
      b0 = 1 + al * A;
      b1 = -2 * cs;
      b2 = 1 - al * A;
      a0 = 1 + al / A;
      a1 = -2 * cs;
      a2 = 1 - al / A;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
    return this;
  }
  run(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
  process(buf: Float32Array) {
    for (let i = 0; i < buf.length; i++) buf[i] = this.run(buf[i]);
    return buf;
  }
}

export function peakOf(b: Float32Array) {
  let p = 0;
  for (let i = 0; i < b.length; i++) {
    const a = Math.abs(b[i]);
    if (a > p) p = a;
  }
  return p;
}
export function rmsOf(b: Float32Array) {
  let s = 0;
  for (let i = 0; i < b.length; i++) s += b[i] * b[i];
  return Math.sqrt(s / Math.max(1, b.length));
}
export function normalize(b: Float32Array, peak = 0.89) {
  const p = peakOf(b);
  if (p > 1e-9) {
    const k = peak / p;
    for (let i = 0; i < b.length; i++) b[i] *= k;
  }
  return b;
}
/** Short fades at both ends so nothing clicks. */
export function fadeEdges(b: Float32Array, sr: number, inMs = 1, outMs = 20) {
  const ni = Math.min(b.length, Math.floor((sr * inMs) / 1000)),
    no = Math.min(b.length, Math.floor((sr * outMs) / 1000));
  for (let i = 0; i < ni; i++) b[i] *= i / ni;
  for (let i = 0; i < no; i++) b[b.length - 1 - i] *= i / no;
  return b;
}
/** Trim trailing near-silence (keeps buffers short), then fade the new tail. */
function trim(b: Float32Array, sr: number, rel = 0.0008) {
  let end = b.length;
  const floor = peakOf(b) * rel; // about -62 dB below the peak
  while (end > sr * 0.03 && Math.abs(b[end - 1]) < floor) end--;
  const out = b.slice(0, Math.min(b.length, end + Math.floor(sr * 0.01)));
  return fadeEdges(out, sr, 0, 8);
}

const alloc = (sr: number, sec: number) => new Float32Array(Math.max(1, Math.ceil(sr * sec)));

// ---------- noise ----------
export function white(n: number, r: () => number) {
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = r() * 2 - 1;
  return b;
}
export function pink(n: number, r: () => number) {
  const b = new Float32Array(n);
  let b0 = 0,
    b1 = 0,
    b2 = 0,
    b3 = 0,
    b4 = 0,
    b5 = 0,
    b6 = 0;
  for (let i = 0; i < n; i++) {
    const w = r() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    b[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return b;
}
export function brown(n: number, r: () => number) {
  const b = new Float32Array(n);
  let v = 0;
  for (let i = 0; i < n; i++) {
    v = (v + 0.02 * (r() * 2 - 1)) * 0.998;
    b[i] = v * 3.5;
  }
  return b;
}
/** A loop-safe noise buffer: the tail is crossfaded into the head so it can loop seamlessly. */
export function loopable(b: Float32Array, sr: number, xfade = 0.25) {
  const n = Math.floor(sr * xfade),
    len = b.length - n,
    out = new Float32Array(len);
  for (let i = 0; i < len; i++) out[i] = b[i];
  for (let i = 0; i < n; i++) {
    const k = i / n;
    out[i] = b[i] * Math.sqrt(k) + b[len + i] * Math.sqrt(1 - k);
  }
  return out;
}

// ---------- resonators ----------
export interface Mode {
  f: number;
  a: number;
  d: number;
} // frequency Hz, amplitude, decay time constant (s)
/** Add a bank of exponentially decaying sinusoids, starting at sample `start`. */
export function addModes(out: Float32Array, sr: number, start: number, modes: Mode[], gain = 1, phaseR?: () => number) {
  for (const m of modes) {
    if (m.f >= sr * 0.47) continue;
    const w = (TAU * m.f) / sr,
      c = Math.cos(w),
      s = Math.sin(w),
      r = Math.exp(-1 / (m.d * sr));
    const ph = phaseR ? phaseR() * TAU : 0;
    let re = Math.cos(ph) * m.a * gain,
      im = Math.sin(ph) * m.a * gain;
    const n = Math.min(out.length - start, Math.ceil(m.d * sr * 7));
    for (let i = 0; i < n; i++) {
      out[start + i] += im;
      const nr = r * (re * c - im * s);
      im = r * (re * s + im * c);
      re = nr;
    }
  }
}
/** Excite a resonator bank with an arbitrary signal (a filter bank of narrow two-pole resonators). */
function resonate(input: Float32Array, sr: number, modes: Mode[]) {
  const out = new Float32Array(input.length);
  for (const m of modes) {
    if (m.f >= sr * 0.47) continue;
    const r = Math.exp(-1 / (m.d * sr)),
      w = (TAU * m.f) / sr,
      a1 = -2 * r * Math.cos(w),
      a2 = r * r,
      g = m.a * (1 - r) * 2;
    let y1 = 0,
      y2 = 0;
    for (let i = 0; i < input.length; i++) {
      const y = g * input[i] - a1 * y1 - a2 * y2;
      y2 = y1;
      y1 = y;
      out[i] += y;
    }
  }
  return out;
}

/** Sparse random impulses ("crackle"), density per second along a decaying envelope. */
function crackle(
  out: Float32Array,
  sr: number,
  r: () => number,
  density: number,
  decay: number,
  amp: number,
  start = 0,
  len?: number,
) {
  const n = len ?? out.length - start;
  for (let i = 0; i < n; i++) {
    const t = i / sr,
      e = Math.exp(-t / decay);
    if (r() < (density * e) / sr) {
      const a = amp * e * (0.3 + r() * 0.7) * (r() < 0.5 ? -1 : 1),
        w = 2 + Math.floor(r() * 6);
      for (let k = 0; k < w && start + i + k < out.length; k++) out[start + i + k] += a * (1 - k / w);
    }
  }
}

/** A decaying pitched thump (sine with a falling pitch). */
function thump(
  out: Float32Array,
  sr: number,
  start: number,
  f0: number,
  f1: number,
  sweep: number,
  decay: number,
  amp: number,
) {
  let ph = 0;
  const n = Math.min(out.length - start, Math.ceil(decay * sr * 7));
  for (let i = 0; i < n; i++) {
    const t = i / sr,
      f = f1 + (f0 - f1) * Math.exp(-t / sweep);
    ph += (TAU * f) / sr;
    const att = Math.min(1, t / 0.0015);
    out[start + i] += Math.sin(ph) * Math.exp(-t / decay) * amp * att;
  }
}

/** Filtered-noise burst: shaped by an attack/decay envelope, a biquad sweeping from f0 to f1. */
function noiseBurst(
  out: Float32Array,
  sr: number,
  r: () => number,
  start: number,
  o: {
    type: 'lp' | 'hp' | 'bp';
    f0: number;
    f1: number;
    q?: number;
    attack?: number;
    decay: number;
    amp: number;
    len?: number;
  },
) {
  const bq = new Biquad(sr),
    q = o.q ?? 0.8,
    attack = o.attack ?? 0.002;
  const n = Math.min(out.length - start, Math.ceil((o.len ?? o.decay * 7) * sr));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 15) === 0) bq.set(o.type, o.f1 + (o.f0 - o.f1) * Math.exp(-t / Math.max(0.01, o.decay * 0.8)), q);
    const e = (t < attack ? t / attack : Math.exp(-(t - attack) / o.decay)) * o.amp;
    out[start + i] += bq.run(r() * 2 - 1) * e;
  }
}

// ---------- reverb ----------
/** Stereo impulse response: early reflections plus a decorrelated exponentially decaying tail that darkens over time. */
export function impulseResponse(
  sr: number,
  seed: number,
  o: { rt60: number; pre: number; damp0: number; damp1: number; early: number; len?: number },
): Stereo {
  const r = rng(seed),
    len = o.len ?? Math.min(o.rt60 * 1.1, 4.5),
    n = Math.ceil(sr * len);
  const ch = (side: number): Float32Array => {
    const b = new Float32Array(n);
    const pre = Math.floor(o.pre * sr);
    // early reflections: a handful of distinct taps, slightly different per ear
    for (let i = 0; i < 12; i++) {
      const t = 0.006 + Math.pow(r(), 1.3) * 0.075 + side * r() * 0.004;
      const at = Math.floor(t * sr);
      if (at < n) b[at] += (r() < 0.5 ? -1 : 1) * o.early * (0.9 - t * 7) * (0.5 + r() * 0.5);
    }
    let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr,
        k = t / len;
      const cut = o.damp0 * Math.pow(o.damp1 / o.damp0, k);
      const a = 1 - Math.exp((-TAU * cut) / sr);
      lp += a * (r() * 2 - 1 - lp);
      const fadeIn = Math.min(1, t / 0.012);
      b[i] += lp * Math.exp((-6.91 * t) / o.rt60) * fadeIn * 1.6;
    }
    return fadeEdges(b, sr, 0, 40);
  };
  return { l: ch(0), r: ch(1) };
}

// ---------- foley ----------
/** One footfall: heel then toe, texture by surface. weight is baked in only as subtle body; the player scales gain/pitch live. */
export function footstep(sr: number, surface: Surface, seed: number): Mono {
  const r = rng(seed * 31 + surface.length * 7);
  const out = alloc(sr, surface === 'water' ? 0.5 : 0.28);
  const toe = Math.floor(sr * (0.022 + r() * 0.025));
  const heel = (start: number, k: number) => {
    switch (surface) {
      case 'grass':
        thump(out, sr, start, 120, 60, 0.012, 0.025, 0.45 * k);
        noiseBurst(out, sr, r, start, {
          type: 'bp',
          f0: 3800,
          f1: 2200,
          q: 0.7,
          attack: 0.004,
          decay: 0.045,
          amp: 0.35 * k,
        });
        noiseBurst(out, sr, r, start, {
          type: 'lp',
          f0: 1400,
          f1: 500,
          q: 0.6,
          attack: 0.006,
          decay: 0.05,
          amp: 0.25 * k,
        });
        crackle(out, sr, r, 900, 0.05, 0.25 * k, start, Math.floor(sr * 0.12));
        break;
      case 'dirt':
        thump(out, sr, start, 140, 65, 0.01, 0.022, 0.6 * k);
        noiseBurst(out, sr, r, start, {
          type: 'bp',
          f0: 1800,
          f1: 900,
          q: 0.9,
          attack: 0.002,
          decay: 0.035,
          amp: 0.45 * k,
        });
        crackle(out, sr, r, 2200, 0.035, 0.35 * k, start, Math.floor(sr * 0.1));
        break;
      case 'stone':
      case 'crypt':
        noiseBurst(out, sr, r, start, {
          type: 'hp',
          f0: 2500,
          f1: 1800,
          q: 0.7,
          attack: 0.0005,
          decay: 0.006,
          amp: 0.9 * k,
        });
        addModes(
          out,
          sr,
          start,
          [
            { f: 380 + r() * 120, a: 0.25 * k, d: 0.012 },
            { f: 1150 + r() * 300, a: 0.12 * k, d: 0.008 },
          ],
          1,
          r,
        );
        thump(out, sr, start, 160, 80, 0.008, 0.015, 0.35 * k);
        noiseBurst(out, sr, r, start + Math.floor(sr * 0.008), {
          type: 'bp',
          f0: 5200,
          f1: 3500,
          q: 1,
          attack: 0.01,
          decay: 0.03,
          amp: (surface === 'crypt' ? 0.3 : 0.18) * k,
        });
        if (surface === 'crypt') crackle(out, sr, r, 1500, 0.04, 0.2 * k, start, Math.floor(sr * 0.09));
        break;
      case 'wood':
        noiseBurst(out, sr, r, start, {
          type: 'hp',
          f0: 1800,
          f1: 1200,
          q: 0.7,
          attack: 0.0005,
          decay: 0.004,
          amp: 0.5 * k,
        });
        addModes(
          out,
          sr,
          start,
          [
            { f: 150 + r() * 40, a: 0.55 * k, d: 0.05 },
            { f: 380 + r() * 70, a: 0.4 * k, d: 0.04 },
            { f: 760 + r() * 120, a: 0.22 * k, d: 0.025 },
            { f: 1320 + r() * 200, a: 0.12 * k, d: 0.015 },
          ],
          1,
          r,
        );
        break;
      case 'water': {
        noiseBurst(out, sr, r, start, {
          type: 'bp',
          f0: 900,
          f1: 2600,
          q: 0.6,
          attack: 0.012,
          decay: 0.09,
          amp: 0.55 * k,
        });
        noiseBurst(out, sr, r, start, {
          type: 'lp',
          f0: 700,
          f1: 300,
          q: 0.7,
          attack: 0.008,
          decay: 0.07,
          amp: 0.4 * k,
        });
        const nb = 2 + Math.floor(r() * 3);
        for (let b = 0; b < nb; b++)
          bubble(
            out,
            sr,
            start + Math.floor(sr * (0.02 + r() * 0.16)),
            500 + r() * 700,
            0.02 + r() * 0.02,
            0.22 * k * (0.5 + r() * 0.5),
          );
        break;
      }
    }
  };
  heel(0, 1);
  heel(toe, 0.55);
  return normalize(trim(out, sr), 0.89);
}

/** A bubble: a sine whose pitch rises as it pops (Minnaert resonance). */
function bubble(out: Float32Array, sr: number, start: number, f: number, decay: number, amp: number) {
  let ph = 0;
  const n = Math.min(out.length - start, Math.ceil(decay * sr * 6));
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += (TAU * f * (1 + (t / decay) * 0.35)) / sr;
    out[start + i] += Math.sin(ph) * Math.exp(-t / decay) * amp * Math.min(1, t / 0.001);
  }
}

/** Air moving past something: a band of noise whose centre follows the speed envelope. */
export function whoosh(sr: number, kind: 'blade' | 'cloth' | 'heavy' | 'arrow', seed: number): Mono {
  const r = rng(seed * 13 + kind.length);
  const dur = kind === 'blade' ? 0.3 : kind === 'cloth' ? 0.42 : kind === 'heavy' ? 0.5 : 0.28;
  const out = alloc(sr, dur + 0.05),
    n = out.length;
  const peakAt = kind === 'arrow' ? 0.08 : 0.5 + r() * 0.12;
  const [fLo, fHi] =
    kind === 'blade'
      ? [700, 2900 + r() * 700]
      : kind === 'cloth'
        ? [260, 900]
        : kind === 'heavy'
          ? [260, 1500]
          : [1400, 4200];
  const bp = new Biquad(sr),
    edge = new Biquad(sr),
    lp = new Biquad(sr, 'lp', 7000, 0.7);
  const flutter = 14 + r() * 10;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    const env = x < peakAt ? Math.pow(x / peakAt, 1.8) : Math.exp(-(x - peakAt) * (kind === 'arrow' ? 6 : 9));
    if ((i & 15) === 0) {
      const f = fLo + (fHi - fLo) * env;
      bp.set('bp', f, kind === 'cloth' ? 0.8 : 1.3);
      edge.set('bp', f * 2.3, 9);
    }
    const w = r() * 2 - 1;
    let s = bp.run(w);
    if (kind === 'blade' || kind === 'arrow') s += edge.run(w) * 0.35;
    if (kind === 'cloth') s *= 0.75 + 0.25 * Math.sin(TAU * flutter * (i / sr) + r() * 0.3);
    out[i] = lp.run(s) * env;
  }
  if (kind === 'heavy') thump(out, sr, Math.floor(n * peakAt * 0.7), 90, 50, 0.05, 0.12, 0.2);
  return normalize(fadeEdges(out, sr, 2, 20), 0.89);
}

/** A blow landing on something. */
export function impact(sr: number, mat: Material, seed: number, heavy: boolean): Mono {
  const r = rng(seed * 97 + mat.length * 5 + (heavy ? 1 : 0));
  const out = alloc(sr, mat === 'metal' ? (heavy ? 1.6 : 1.1) : mat === 'shield' ? 0.8 : heavy ? 0.5 : 0.35);
  const k = heavy ? 1 : 0.8;
  switch (mat) {
    case 'flesh':
      thump(out, sr, 0, heavy ? 120 : 160, heavy ? 42 : 55, 0.02, heavy ? 0.09 : 0.06, 1);
      noiseBurst(out, sr, r, 0, {
        type: 'lp',
        f0: 2200,
        f1: 450,
        q: 0.7,
        attack: 0.001,
        decay: heavy ? 0.05 : 0.035,
        amp: 0.8,
      });
      noiseBurst(out, sr, r, 0, { type: 'bp', f0: 2800, f1: 1800, q: 1.2, attack: 0.0005, decay: 0.01, amp: 0.6 });
      if (heavy) crackle(out, sr, r, 3000, 0.03, 0.4, Math.floor(sr * 0.004), Math.floor(sr * 0.06));
      break;
    case 'bone': {
      noiseBurst(out, sr, r, 0, { type: 'hp', f0: 3200, f1: 2000, q: 0.8, attack: 0.0003, decay: 0.004, amp: 1 });
      const b = 0.9 + r() * 0.25;
      addModes(
        out,
        sr,
        0,
        [
          { f: 820 * b, a: 0.5, d: 0.06 },
          { f: 1430 * b, a: 0.4, d: 0.045 },
          { f: 2210 * b, a: 0.3, d: 0.03 },
          { f: 3150 * b, a: 0.2, d: 0.018 },
        ],
        k,
        r,
      );
      thump(out, sr, 0, 220, 100, 0.01, 0.03, 0.4 * k);
      crackle(out, sr, r, 2500, 0.04, 0.35, Math.floor(sr * 0.006), Math.floor(sr * 0.08));
      break;
    }
    case 'metal': {
      const f = (heavy ? 420 : 560) * (0.92 + r() * 0.16);
      const ratios = [1, 2.32, 4.25, 6.63, 9.38, 12.1],
        amps = [1, 0.75, 0.55, 0.35, 0.22, 0.12],
        dec = [0.55, 0.42, 0.3, 0.2, 0.13, 0.08];
      const modes: Mode[] = [];
      ratios.forEach((q, i) => {
        const d = dec[i] * (heavy ? 1.3 : 1);
        modes.push({ f: f * q, a: amps[i] * 0.5, d }, { f: f * q + 0.6 + r() * 1.8, a: amps[i] * 0.4, d });
      });
      addModes(out, sr, 0, modes, 0.6, r);
      noiseBurst(out, sr, r, 0, { type: 'hp', f0: 4000, f1: 2500, q: 0.7, attack: 0.0003, decay: 0.006, amp: 1.2 });
      thump(out, sr, 0, 200, 90, 0.01, 0.03, 0.4);
      break;
    }
    case 'slime': {
      const bp = new Biquad(sr),
        n = Math.floor(sr * 0.28);
      for (let i = 0; i < n; i++) {
        const t = i / sr,
          x = t / 0.28;
        if ((i & 15) === 0)
          bp.set('bp', 260 + 700 * Math.sin(Math.PI * Math.min(1, x * 1.3)) + 80 * Math.sin(TAU * 18 * t), 4);
        out[i] += bp.run(r() * 2 - 1) * Math.sin(Math.PI * Math.min(1, x * 1.1 + 0.02)) * 1.6;
      }
      thump(out, sr, 0, 180, 70, 0.02, 0.06, 0.5);
      for (let b = 0; b < 3; b++) bubble(out, sr, Math.floor(sr * (0.03 + r() * 0.15)), 300 + r() * 400, 0.025, 0.35);
      break;
    }
    case 'wood': {
      noiseBurst(out, sr, r, 0, { type: 'hp', f0: 2500, f1: 1200, q: 0.7, attack: 0.0005, decay: 0.008, amp: 1 });
      addModes(
        out,
        sr,
        0,
        [
          { f: 240 + r() * 60, a: 0.6, d: 0.07 },
          { f: 590 + r() * 90, a: 0.5, d: 0.05 },
          { f: 1100 + r() * 200, a: 0.3, d: 0.03 },
        ],
        1,
        r,
      );
      crackle(out, sr, r, 4000, 0.09, 0.6, Math.floor(sr * 0.004), Math.floor(sr * 0.3));
      thump(out, sr, 0, 130, 60, 0.02, 0.08, 0.6);
      break;
    }
    case 'shield': {
      // a braced shield: a dull wooden thunk with an iron boss ringing underneath
      thump(out, sr, 0, 150, 70, 0.015, 0.07, 1);
      addModes(
        out,
        sr,
        0,
        [
          { f: 190, a: 0.5, d: 0.08 },
          { f: 470, a: 0.35, d: 0.05 },
        ],
        1,
        r,
      );
      const f = 680 * (0.95 + r() * 0.1);
      addModes(
        out,
        sr,
        0,
        [
          { f, a: 0.22, d: 0.35 },
          { f: f * 2.71, a: 0.16, d: 0.22 },
          { f: f * 5.1, a: 0.1, d: 0.12 },
          { f: f * 2.71 + 1.3, a: 0.12, d: 0.22 },
        ],
        1,
        r,
      );
      noiseBurst(out, sr, r, 0, { type: 'lp', f0: 3000, f1: 600, q: 0.7, attack: 0.0005, decay: 0.03, amp: 0.8 });
      break;
    }
  }
  return normalize(trim(out, sr), 0.89);
}

/** A struck bright metal ring (parry), long and shimmering. */
export function ring(sr: number, seed: number, f = 1350): Mono {
  const r = rng(seed * 7 + 3),
    out = alloc(sr, 2.2);
  const ratios = [1, 2.76, 5.4, 8.93],
    dec = [1.5, 0.9, 0.5, 0.3],
    amps = [1, 0.6, 0.35, 0.2];
  const modes: Mode[] = [];
  ratios.forEach((q, i) => {
    modes.push({ f: f * q, a: amps[i], d: dec[i] }, { f: f * q * 1.0018 + 0.7, a: amps[i] * 0.8, d: dec[i] * 0.9 });
  });
  addModes(out, sr, 0, modes, 0.5, r);
  noiseBurst(out, sr, r, 0, { type: 'hp', f0: 6000, f1: 3500, q: 0.7, attack: 0.0003, decay: 0.008, amp: 1.4 });
  return normalize(trim(out, sr), 0.89);
}

/** A coin: two quick clinks of small bright inharmonic modes. */
export function coin(sr: number, seed: number): Mono {
  const r = rng(seed * 11 + 1),
    out = alloc(sr, 0.7);
  const clink = (at: number, f: number, a: number) =>
    addModes(
      out,
      sr,
      Math.floor(at * sr),
      [
        { f, a, d: 0.22 },
        { f: f * 1.53, a: a * 0.6, d: 0.16 },
        { f: f * 2.31, a: a * 0.4, d: 0.1 },
        { f: f * 3.04, a: a * 0.25, d: 0.06 },
        { f: f * 1.003 + 2, a: a * 0.5, d: 0.2 },
      ],
      1,
      r,
    );
  const f = 2100 + r() * 300;
  clink(0, f, 1);
  clink(0.045 + r() * 0.03, f * (1.08 + r() * 0.1), 0.45);
  noiseBurst(out, sr, r, 0, { type: 'hp', f0: 7000, f1: 5000, q: 0.7, attack: 0.0002, decay: 0.003, amp: 0.8 });
  return normalize(trim(out, sr), 0.89);
}

/** Wood stick-slip creak (doors, lids, branches): a jittered pulse train through wooden resonances. */
export function creak(sr: number, seed: number, dur = 0.7, pitch = 1): Mono {
  const r = rng(seed * 19 + 5),
    n = Math.ceil(sr * dur),
    src = new Float32Array(n);
  let next = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    if (i >= next) {
      src[i] = (0.6 + r() * 0.4) * Math.sin(Math.PI * Math.min(1, x * 1.2));
      const f = (28 + 40 * Math.sin(Math.PI * x) + 12 * Math.sin(TAU * 1.7 * x)) * pitch;
      next = i + Math.max(4, Math.floor((sr / f) * (0.8 + r() * 0.4)));
    }
  }
  const out = resonate(src, sr, [
    { f: 340 * pitch, a: 1, d: 0.02 },
    { f: 790 * pitch, a: 0.8, d: 0.016 },
    { f: 1460 * pitch, a: 0.5, d: 0.012 },
    { f: 2550 * pitch, a: 0.3, d: 0.008 },
  ]);
  return normalize(fadeEdges(out, sr, 5, 30), 0.89);
}

// ---------- voices (creatures and people) ----------
interface VoiceSpec {
  dur: number;
  f0: (x: number) => number;
  formants: [number, number, number][];
  amp: (x: number) => number;
  breath: number;
  harm: number;
  rough?: number;
  jitter?: number;
}
/** A glottal source (band-limited harmonic sum) through parallel formant band-passes, plus aspiration noise. */
export function voiced(sr: number, seed: number, v: VoiceSpec): Mono {
  const r = rng(seed),
    n = Math.ceil(sr * v.dur),
    out = new Float32Array(n),
    src = new Float32Array(n);
  let ph = 0,
    jit = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    jit += ((r() * 2 - 1) * (v.jitter ?? 0.01) - jit) * 0.01;
    const f = v.f0(x) * (1 + jit);
    ph += (TAU * f) / sr;
    if (ph > TAU * 1000) ph -= TAU * 1000;
    let s = 0;
    const kmax = Math.min(v.harm, Math.floor((sr * 0.45) / f));
    for (let k = 1; k <= kmax; k++) s += Math.sin(ph * k) / Math.pow(k, 1.1);
    const rough = v.rough ? 1 - v.rough * (0.5 + 0.5 * Math.sin(ph * 0.5)) : 1;
    src[i] = (s * 0.4 * rough + (r() * 2 - 1) * v.breath) * v.amp(x);
  }
  for (const [f, q, g] of v.formants) {
    const bq = new Biquad(sr, 'bp', f, q);
    for (let i = 0; i < n; i++) out[i] += bq.run(src[i]) * g;
  }
  return normalize(fadeEdges(out, sr, 3, 25), 0.89);
}
const swell = (a: number, d: number) => (x: number) =>
  x < a ? x / a : Math.pow(Math.max(0, 1 - (x - a) / (1 - a)), d);

export function grunt(sr: number, seed: number, kind: 'hurt' | 'death'): Mono {
  const r = rng(seed + 77),
    base = 125 + r() * 30;
  return kind === 'hurt'
    ? voiced(sr, seed, {
        dur: 0.2 + r() * 0.06,
        f0: (x) => base * (1.15 - x * 0.3),
        formants: [
          [640 + r() * 80, 5, 1],
          [1150 + r() * 100, 6, 0.6],
          [2500, 8, 0.25],
        ],
        amp: swell(0.08, 1.4),
        breath: 0.35,
        harm: 30,
        jitter: 0.03,
      })
    : voiced(sr, seed, {
        dur: 0.75,
        f0: (x) => base * (1.1 - x * 0.45),
        formants: [
          [700 - 200 * 0.5, 5, 1],
          [1100, 6, 0.5],
          [2400, 8, 0.2],
        ],
        amp: swell(0.06, 1.2),
        breath: 0.45,
        harm: 30,
        jitter: 0.04,
        rough: 0.3,
      });
}
export function bark(sr: number, seed: number): Mono {
  const r = rng(seed + 5);
  return voiced(sr, seed, {
    dur: 0.13 + r() * 0.04,
    f0: (x) => (480 + r() * 0 + 160 * Math.sin(Math.PI * Math.min(1, x * 1.6))) * (0.9 + 0.2 * ((seed % 5) / 5)),
    formants: [
      [900, 3, 1],
      [1800, 4, 0.7],
      [3000, 6, 0.3],
    ],
    amp: swell(0.1, 1.8),
    breath: 0.5,
    harm: 14,
    rough: 0.3,
    jitter: 0.05,
  });
}
export function howl(sr: number, seed: number): Mono {
  const r = rng(seed + 9),
    b = 360 + r() * 60,
    dur = 2.1 + r() * 0.5;
  return voiced(sr, seed, {
    dur,
    f0: (x) =>
      x < 0.25
        ? b * (1 + 0.7 * Math.pow(x / 0.25, 0.7))
        : x < 0.7
          ? b * 1.7 * (1 + 0.012 * Math.sin(TAU * 5.5 * x * dur))
          : b * (1.7 - 0.55 * ((x - 0.7) / 0.3)),
    formants: [
      [700, 2, 1],
      [1300, 3, 0.4],
      [2600, 5, 0.12],
    ],
    amp: swell(0.15, 1.2),
    breath: 0.12,
    harm: 8,
    jitter: 0.006,
  });
}
export function roar(sr: number, seed: number): Mono {
  const r = rng(seed + 3);
  return voiced(sr, seed, {
    dur: 1.5,
    f0: (x) => (70 + r() * 15) * (1.1 - 0.35 * x),
    formants: [
      [480, 3, 1],
      [900, 4, 0.7],
      [2300, 5, 0.35],
      [3400, 6, 0.15],
    ],
    amp: swell(0.18, 1.1),
    breath: 0.9,
    harm: 60,
    rough: 0.8,
    jitter: 0.1,
  });
}
export function neigh(sr: number, seed: number): Mono {
  return voiced(sr, seed, {
    dur: 1.15,
    f0: (x) =>
      (x < 0.15 ? 650 + 2600 * x : 1040 - 520 * (x - 0.15)) * (1 + 0.07 * (1 - x) * Math.sin(TAU * 11 * x * 1.15)),
    formants: [
      [1000, 3, 1],
      [2200, 4, 0.6],
      [3400, 6, 0.2],
    ],
    amp: swell(0.08, 1.4),
    breath: 0.35,
    harm: 12,
    rough: 0.25,
    jitter: 0.03,
  });
}
export function caw(sr: number, seed: number): Mono {
  const r = rng(seed + 2);
  return voiced(sr, seed, {
    dur: 0.32 + r() * 0.1,
    f0: (x) => 520 * (1.1 - 0.25 * x),
    formants: [
      [1300, 4, 1],
      [2200, 5, 0.6],
    ],
    amp: swell(0.12, 0.9),
    breath: 0.6,
    harm: 18,
    rough: 0.9,
    jitter: 0.08,
  });
}
/** A horse snort / breath: fluttering lips over a puff of noise. */
export function snort(sr: number, seed: number): Mono {
  const r = rng(seed + 4),
    out = alloc(sr, 0.45),
    lp = new Biquad(sr, 'lp', 1100, 0.8),
    bp = new Biquad(sr, 'bp', 520, 1);
  const flap = 24 + r() * 10;
  for (let i = 0; i < out.length; i++) {
    const x = i / out.length,
      t = i / sr,
      w = r() * 2 - 1;
    const e = x < 0.08 ? x / 0.08 : Math.pow(1 - (x - 0.08) / 0.92, 1.5);
    out[i] = (lp.run(w) * 0.7 + bp.run(w) * 0.6) * e * (0.55 + 0.45 * Math.abs(Math.sin(Math.PI * flap * t)));
  }
  return normalize(fadeEdges(out, sr, 3, 20), 0.89);
}
/** A swallow: a throaty glug. */
export function gulp(sr: number, seed: number): Mono {
  const r = rng(seed + 8),
    out = alloc(sr, 0.2);
  thump(out, sr, 0, 240 + r() * 60, 140, 0.03, 0.04, 0.8);
  bubble(out, sr, Math.floor(sr * 0.02), 330 + r() * 120, 0.035, 0.6);
  noiseBurst(out, sr, r, 0, { type: 'lp', f0: 900, f1: 300, q: 1.5, attack: 0.008, decay: 0.03, amp: 0.4 });
  return normalize(trim(out, sr), 0.89);
}

// ---------- big and elemental ----------
export function boom(sr: number, seed: number, big = true): Mono {
  const r = rng(seed + 50),
    dur = big ? 1.8 : 1.0,
    out = alloc(sr, dur);
  thump(out, sr, 0, big ? 70 : 90, 28, 0.08, big ? 0.35 : 0.2, 1);
  const lp = new Biquad(sr),
    br = brown(out.length, r);
  for (let i = 0; i < out.length; i++) {
    const t = i / sr;
    if ((i & 31) === 0) lp.set('lp', 180 + 3200 * Math.exp(-t / 0.15), 0.7);
    out[i] += lp.run(br[i]) * (t < 0.004 ? t / 0.004 : Math.exp(-t / (big ? 0.45 : 0.25))) * 1.4;
  }
  crackle(out, sr, r, big ? 900 : 500, 0.5, 0.18, Math.floor(sr * 0.05));
  return normalize(trim(out, sr), 0.89);
}
export function slam(sr: number, seed: number): Mono {
  const r = rng(seed + 60),
    out = alloc(sr, 1.2);
  thump(out, sr, 0, 85, 34, 0.05, 0.22, 1);
  noiseBurst(out, sr, r, 0, { type: 'lp', f0: 1200, f1: 140, q: 0.7, attack: 0.002, decay: 0.2, amp: 0.8 });
  // rubble: tiny stones clattering after the blow
  const deb = new Float32Array(out.length);
  crackle(deb, sr, r, 700, 0.35, 0.8, Math.floor(sr * 0.06));
  const rocks = resonate(deb, sr, [
    { f: 1300, a: 1, d: 0.01 },
    { f: 2300, a: 0.7, d: 0.008 },
    { f: 3700, a: 0.4, d: 0.005 },
  ]);
  for (let i = 0; i < out.length; i++) out[i] += rocks[i] * 0.5;
  return normalize(trim(out, sr), 0.89);
}
export function fireWhoosh(sr: number, seed: number): Mono {
  const r = rng(seed + 70),
    out = alloc(sr, 0.7),
    bp = new Biquad(sr);
  for (let i = 0; i < out.length; i++) {
    const x = i / out.length;
    if ((i & 15) === 0) bp.set('bp', 300 + 1300 * Math.sin(Math.PI * Math.min(1, x * 1.4)), 0.7);
    out[i] = bp.run(r() * 2 - 1) * (x < 0.15 ? x / 0.15 : Math.exp(-(x - 0.15) * 5));
  }
  crackle(out, sr, r, 1500, 0.3, 0.35);
  thump(out, sr, 0, 110, 60, 0.05, 0.15, 0.4);
  return normalize(fadeEdges(out, sr, 3, 30), 0.89);
}

// ---------- musical instruments (rendered at a modest rate, pitched by playbackRate) ----------
/** Piano note: additive partials with stiffness inharmonicity, two-string beating and a two-stage decay. */
export function piano(sr: number, midi: number, seed: number): Mono {
  const r = rng(seed + midi * 3),
    f0 = mtof(midi),
    dur = clamp(2 + (100 - midi) * 0.065, 1.8, 6),
    n = Math.ceil(sr * dur),
    out = new Float32Array(n);
  const B = 0.00008 * Math.pow(2, (midi - 48) / 18);
  const slow = clamp(9 - (midi - 36) * 0.11, 1.6, 9);
  for (let k = 1; k <= 36; k++) {
    const fk = k * f0 * Math.sqrt(1 + B * k * k);
    if (fk > Math.min(sr * 0.45, 9000)) break;
    let a = (1 / Math.pow(k, 1.25)) * (0.25 + 0.75 * Math.abs(Math.sin((Math.PI * k) / 7.4)));
    a /= 1 + Math.pow(fk / 2600, 2);
    const tf = 0.22 + 0.9 / k,
      ts = slow / (1 + 0.3 * (k - 1));
    const rf = Math.exp(-1 / (tf * sr)),
      rs = Math.exp(-1 / (ts * sr));
    const det = (0.4 + r() * 0.8) / 1200;
    const w1 = (TAU * fk * (1 + det)) / sr,
      w2 = (TAU * fk * (1 - det)) / sr;
    const c1 = Math.cos(w1),
      s1 = Math.sin(w1),
      c2 = Math.cos(w2),
      s2 = Math.sin(w2);
    let re1 = 1,
      im1 = 0,
      re2 = Math.cos(r() * 0.5),
      im2 = Math.sin(r() * 0.5),
      ef = 0.62 * a,
      es = 0.38 * a;
    for (let i = 0; i < n; i++) {
      out[i] += (im1 + im2) * (ef + es);
      ef *= rf;
      es *= rs;
      const a1 = re1 * c1 - im1 * s1;
      im1 = re1 * s1 + im1 * c1;
      re1 = a1;
      const a2 = re2 * c2 - im2 * s2;
      im2 = re2 * s2 + im2 * c2;
      re2 = a2;
    }
  }
  noiseBurst(out, sr, r, 0, { type: 'lp', f0: 2500, f1: 900, q: 0.7, attack: 0.0005, decay: 0.006, amp: 0.25 });
  return normalize(fadeEdges(out, sr, 1.5, 80), 0.8);
}

/** Plucked string (Karplus-Strong with fractional delay and a pluck-position comb), with a small body. */
export function pluck(
  sr: number,
  midi: number,
  seed: number,
  o: { bright: number; decay: number; body: 'lute' | 'harp' | 'bass' },
): Mono {
  const r = rng(seed + midi * 5),
    f = mtof(midi),
    dur = o.decay + 0.3,
    n = Math.ceil(sr * dur),
    out = new Float32Array(n);
  const s = 0.5 - o.bright * 0.42; // loop filter weight on the older sample: 0.5 darkest
  const N = sr / f - s;
  const L = Math.ceil(N) + 4,
    line = new Float32Array(L);
  const g = Math.pow(10, -3 / (o.decay * f));
  // excitation: a short noise burst, softened and combed by pluck position
  const exLen = Math.max(2, Math.floor(N)),
    ex = new Float32Array(exLen);
  let lp = 0;
  const a = 0.15 + o.bright * 0.8;
  for (let i = 0; i < exLen; i++) {
    lp += a * (r() * 2 - 1 - lp);
    ex[i] = lp;
  }
  const pos = Math.floor(exLen * (o.body === 'harp' ? 0.5 : 0.18));
  for (let i = exLen - 1; i >= pos; i--) ex[i] -= ex[i - pos];
  let w = 0,
    prev = 0;
  for (let i = 0; i < n; i++) {
    const rp = w - N;
    const ri = Math.floor(rp),
      fr = rp - ri;
    const i0 = ((ri % L) + L) % L,
      i1 = (i0 + 1) % L;
    const d = line[i0] * (1 - fr) + line[i1] * fr; // delayed by N
    const y = (i < exLen ? ex[i] : 0) + g * ((1 - s) * d + s * prev);
    prev = d;
    line[w % L] = y;
    out[i] = y;
    w++;
  }
  const bodies: [number, number, number][] =
    o.body === 'lute'
      ? [
          [260, 2, 5],
          [560, 2.5, 3.5],
          [2600, 1, -3],
        ]
      : o.body === 'harp'
        ? [
            [200, 1.5, 3],
            [3500, 0.8, -4],
          ]
        : [
            [110, 1.5, 4],
            [900, 0.8, -6],
          ];
  for (const [bf, q, db] of bodies) new Biquad(sr, 'peak', bf, q, db).process(out);
  new Biquad(sr, 'hp', Math.min(70, f * 0.6), 0.7).process(out);
  return normalize(trim(fadeEdges(out, sr, 0.5, 60), sr), 0.8);
}

/** A bell: the classic church-bell partial set (hum, prime, minor third, fifth, nominal...) with beating pairs. */
export function bell(sr: number, f0: number, seed: number, dur = 5): Mono {
  const r = rng(seed + 400),
    out = alloc(sr, dur);
  const P: [number, number, number][] = [
    [0.5, 0.55, 1],
    [1, 1, 0.75],
    [1.183, 0.55, 0.55],
    [1.506, 0.35, 0.45],
    [2, 0.5, 0.35],
    [2.514, 0.22, 0.25],
    [2.662, 0.2, 0.22],
    [3.011, 0.16, 0.16],
    [4.166, 0.09, 0.1],
  ];
  const modes: Mode[] = [];
  for (const [q, a, d] of P) {
    modes.push({ f: f0 * q, a, d: d * dur * 0.55 }, { f: f0 * q + 0.4 + r() * 1.4, a: a * 0.7, d: d * dur * 0.5 });
  }
  addModes(out, sr, 0, modes, 0.6, r);
  noiseBurst(out, sr, r, 0, { type: 'bp', f0: f0 * 4, f1: f0 * 3, q: 1, attack: 0.0005, decay: 0.01, amp: 0.3 });
  return normalize(trim(fadeEdges(out, sr, 1, 200), sr), 0.8);
}

/** Small glassy chime (FM-like: a sine pair with a 3.5:1 partial). For UI sparkle and potions. */
export function tink(sr: number, f: number, seed: number): Mono {
  const r = rng(seed + 900),
    out = alloc(sr, 1.2);
  addModes(
    out,
    sr,
    0,
    [
      { f, a: 1, d: 0.35 },
      { f: f * 2.01, a: 0.25, d: 0.18 },
      { f: f * 3.5, a: 0.18, d: 0.09 },
      { f: f * 1.002 + 1, a: 0.5, d: 0.3 },
    ],
    1,
    r,
  );
  return normalize(trim(out, sr), 0.8);
}

// ---------- percussion ----------
export function drum(
  sr: number,
  kind: 'taiko' | 'tom' | 'snare' | 'shaker' | 'rim' | 'timpani' | 'cymbal' | 'gong',
  seed: number,
  midi = 43,
): Mono {
  const r = rng(seed + kind.length * 101);
  let out: Float32Array;
  switch (kind) {
    case 'taiko':
      out = alloc(sr, 0.9);
      thump(out, sr, 0, 120, 52, 0.04, 0.22, 1);
      addModes(
        out,
        sr,
        0,
        [
          { f: 92, a: 0.3, d: 0.15 },
          { f: 160, a: 0.2, d: 0.08 },
        ],
        1,
        r,
      );
      noiseBurst(out, sr, r, 0, { type: 'lp', f0: 1500, f1: 200, q: 0.7, attack: 0.001, decay: 0.05, amp: 0.5 });
      break;
    case 'tom':
      out = alloc(sr, 0.5);
      thump(out, sr, 0, 210, 130, 0.03, 0.12, 1);
      noiseBurst(out, sr, r, 0, { type: 'bp', f0: 1200, f1: 600, q: 1, attack: 0.001, decay: 0.03, amp: 0.45 });
      break;
    case 'snare':
      out = alloc(sr, 0.35);
      thump(out, sr, 0, 240, 180, 0.01, 0.05, 0.55);
      noiseBurst(out, sr, r, 0, { type: 'bp', f0: 5000, f1: 3200, q: 0.6, attack: 0.001, decay: 0.07, amp: 1 });
      break;
    case 'rim':
      out = alloc(sr, 0.12);
      addModes(
        out,
        sr,
        0,
        [
          { f: 1750, a: 1, d: 0.012 },
          { f: 820, a: 0.5, d: 0.015 },
        ],
        1,
        r,
      );
      break;
    case 'shaker':
      out = alloc(sr, 0.14);
      noiseBurst(out, sr, r, 0, { type: 'hp', f0: 7000, f1: 6000, q: 0.7, attack: 0.012, decay: 0.03, amp: 1 });
      break;
    case 'timpani': {
      out = alloc(sr, 2.4);
      const f = mtof(midi);
      addModes(
        out,
        sr,
        0,
        [
          { f, a: 1, d: 0.7 },
          { f: f * 1.5, a: 0.5, d: 0.5 },
          { f: f * 1.98, a: 0.35, d: 0.4 },
          { f: f * 2.44, a: 0.2, d: 0.3 },
          { f: f * 1.003 + 0.5, a: 0.5, d: 0.6 },
        ],
        1,
        r,
      );
      thump(out, sr, 0, f * 1.6, f, 0.015, 0.08, 0.6);
      noiseBurst(out, sr, r, 0, { type: 'lp', f0: 2000, f1: 400, q: 0.7, attack: 0.001, decay: 0.03, amp: 0.4 });
      break;
    }
    case 'cymbal': {
      out = alloc(sr, 3);
      const hp = new Biquad(sr, 'hp', 3500, 0.6),
        pk = new Biquad(sr, 'peak', 7000, 1.5, 4);
      for (let i = 0; i < out.length; i++) {
        const t = i / sr;
        out[i] = pk.run(hp.run(r() * 2 - 1)) * Math.exp(-t / 0.9) * Math.min(1, t / 0.002);
      }
      break;
    }
    case 'gong': {
      out = alloc(sr, 6);
      const f = mtof(midi);
      const modes: Mode[] = [];
      [1, 1.47, 2.09, 2.56, 3.13, 3.69, 4.42].forEach((q, i) =>
        modes.push(
          { f: f * q, a: 1 / (i + 1), d: 2.2 / (1 + i * 0.3) },
          { f: f * q + 0.8, a: 0.6 / (i + 1), d: 2 / (1 + i * 0.3) },
        ),
      );
      addModes(out, sr, 0, modes, 0.6, r);
      thump(out, sr, 0, f * 1.4, f, 0.03, 0.2, 0.5);
      break;
    }
  }
  return normalize(trim(out, sr), 0.85);
}

// ---------- ambience beds (stereo loops) ----------
/** Distant crowd murmur: many formant-filtered babbling voices, low-passed by distance. */
export function murmur(sr: number, seed: number, sec = 9, voices = 12): Stereo {
  const r = rng(seed),
    n = Math.ceil(sr * (sec + 0.6)),
    l = new Float32Array(n),
    rr = new Float32Array(n);
  const VOW: [number, number][] = [
    [730, 1090],
    [530, 1840],
    [270, 2290],
    [570, 840],
    [440, 1020],
    [660, 1700],
  ];
  for (let v = 0; v < voices; v++) {
    const f0 = 100 + r() * 130,
      pan = r() * 2 - 1,
      gL = Math.sqrt((1 - pan) / 2),
      gR = Math.sqrt((1 + pan) / 2),
      dist = 0.35 + r() * 0.65;
    const f1 = new Biquad(sr),
      f2 = new Biquad(sr);
    let ph = 0,
      syl = 0,
      sylLen = 1,
      talking = r() < 0.6,
      phraseLeft = r() * 3 * sr;
    for (let i = 0; i < n; i++) {
      if (--phraseLeft <= 0) {
        talking = !talking;
        phraseLeft = (talking ? 1 + r() * 3 : 0.4 + r() * 2.5) * sr;
      }
      if (syl <= 0) {
        sylLen = Math.floor((0.09 + r() * 0.14) * sr);
        syl = sylLen;
        const [a, b] = VOW[Math.floor(r() * VOW.length)];
        f1.set('bp', a * (f0 > 170 ? 1.15 : 1), 5);
        f2.set('bp', b * (f0 > 170 ? 1.15 : 1), 7);
      }
      const x = 1 - syl / sylLen;
      syl--;
      const env = talking ? Math.sin(Math.PI * x) ** 2 : 0;
      ph += (TAU * f0 * (1 + 0.08 * Math.sin((TAU * 0.7 * i) / sr + v))) / sr;
      if (ph > TAU) ph -= TAU;
      const src = (ph / Math.PI - 1) * 0.6 + (r() * 2 - 1) * 0.25;
      const s = (f1.run(src) + f2.run(src) * 0.5) * env * dist;
      l[i] += s * gL;
      rr[i] += s * gR;
    }
  }
  for (const b of [l, rr]) {
    const lp = new Biquad(sr, 'lp', 1700, 0.6),
      lp2 = new Biquad(sr, 'lp', 2600, 0.6);
    for (let i = 0; i < n; i++) b[i] = lp2.run(lp.run(b[i]));
  }
  const L = loopable(l, sr, 0.6),
    R = loopable(rr, sr, 0.6),
    p = Math.max(peakOf(L), peakOf(R));
  for (let i = 0; i < L.length; i++) {
    L[i] *= 0.8 / p;
    R[i] *= 0.8 / p;
  }
  return { l: L, r: R };
}
/** A field of crickets, each chirping its own rhythm at its own pitch and distance. */
export function crickets(sr: number, seed: number, sec = 7, count = 6, marsh = false): Stereo {
  const r = rng(seed),
    n = Math.ceil(sr * (sec + 0.5)),
    l = new Float32Array(n),
    rr = new Float32Array(n);
  for (let c = 0; c < count; c++) {
    const f = (marsh ? 3300 : 4200) + r() * 900,
      pan = r() * 1.8 - 0.9,
      gL = Math.sqrt((1 - pan) / 2),
      gR = Math.sqrt((1 + pan) / 2),
      amp = 0.25 + r() * 0.75;
    const period = 0.35 + r() * 0.6,
      pulses = 2 + Math.floor(r() * 4),
      pulseLen = 0.012 + r() * 0.01,
      gap = pulseLen * 1.6;
    let t0 = r() * period;
    const w = (TAU * f) / sr;
    while (t0 < sec + 0.5) {
      for (let p = 0; p < pulses; p++) {
        const st = Math.floor((t0 + p * gap) * sr),
          len = Math.floor(pulseLen * sr);
        for (let i = 0; i < len && st + i < n; i++) {
          const e = Math.sin((Math.PI * i) / len),
            s = Math.sin(w * (st + i)) * e * amp;
          l[st + i] += s * gL;
          rr[st + i] += s * gR;
        }
      }
      t0 += period * (0.92 + r() * 0.16);
    }
  }
  if (marsh) {
    // a reedy insect buzz under it all
    const bp = new Biquad(sr, 'bp', 5200, 3);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const s = bp.run(r() * 2 - 1) * (0.2 + 0.15 * Math.sin(TAU * 0.13 * t)) * (0.6 + 0.4 * Math.sin(TAU * 38 * t));
      l[i] += s;
      rr[i] += s * 0.8;
    }
  }
  const L = loopable(l, sr, 0.4),
    R = loopable(rr, sr, 0.4),
    p = Math.max(peakOf(L), peakOf(R));
  for (let i = 0; i < L.length; i++) {
    L[i] *= 0.8 / p;
    R[i] *= 0.8 / p;
  }
  return { l: L, r: R };
}
/** A plain loopable noise bed. */
export function noiseLoop(sr: number, seed: number, kind: 'white' | 'pink' | 'brown', sec = 4): Mono {
  const r = rng(seed),
    n = Math.ceil(sr * (sec + 0.3));
  const b = kind === 'white' ? white(n, r) : kind === 'pink' ? pink(n, r) : brown(n, r);
  return normalize(loopable(b, sr, 0.3), 0.8);
}

/** Ash and embers crumbling: a soft fading hiss full of tiny crackles. */
export function ash(sr: number, seed: number): Mono {
  const r = rng(seed + 123),
    out = alloc(sr, 0.8),
    bp = new Biquad(sr);
  for (let i = 0; i < out.length; i++) {
    const x = i / out.length;
    if ((i & 15) === 0) bp.set('bp', 3400 - 2200 * x, 0.8);
    out[i] = bp.run(r() * 2 - 1) * (x < 0.12 ? x / 0.12 : Math.pow(1 - (x - 0.12) / 0.88, 1.6)) * 0.6;
  }
  crackle(out, sr, r, 900, 0.35, 0.5);
  return normalize(fadeEdges(out, sr, 5, 40), 0.89);
}

// ---------- breakables, cut grass, wading ----------
/** A fired-clay pot shattering: a short hollow knock, bright ceramic clinks as it comes apart, then shards skittering out. */
export function pottery(sr: number, seed: number): Mono {
  const r = rng(seed * 41 + 9),
    out = alloc(sr, 1.0);
  const body = 260 + r() * 80;
  addModes(
    out,
    sr,
    0,
    [
      { f: body, a: 0.35, d: 0.018 },
      { f: body * 2.3, a: 0.25, d: 0.012 },
    ],
    1,
    r,
  );
  thump(out, sr, 0, 210, 110, 0.008, 0.02, 0.35);
  noiseBurst(out, sr, r, 0, { type: 'hp', f0: 3500, f1: 2200, q: 0.7, attack: 0.0003, decay: 0.006, amp: 0.9 });
  const clink = (at: number, f: number, a: number, d: number) => {
    const s = Math.floor(at * sr);
    addModes(
      out,
      sr,
      s,
      [
        { f, a, d },
        { f: f * (1.47 + r() * 0.1), a: a * 0.6, d: d * 0.7 },
        { f: f * (2.6 + r() * 0.3), a: a * 0.35, d: d * 0.45 },
      ],
      1,
      r,
    );
    noiseBurst(out, sr, r, s, { type: 'hp', f0: 6000, f1: 4500, q: 0.7, attack: 0.0002, decay: 0.0015, amp: a * 0.8 });
  };
  // the crack: a quick cluster of clinks
  const nc = 4 + Math.floor(r() * 3);
  for (let i = 0; i < nc; i++) clink(0.002 + r() * 0.05, 1800 + r() * 2600, 0.35 + r() * 0.25, 0.025 + r() * 0.03);
  // the scatter: small pieces landing and skittering, bunched early and thinning out
  const ns = 10 + Math.floor(r() * 6);
  for (let i = 0; i < ns; i++) {
    const x = Math.pow(r(), 1.6);
    clink(0.09 + x * 0.6, 2600 + r() * 4200, (0.22 - x * 0.14) * (0.5 + r() * 0.5), 0.008 + r() * 0.018);
  }
  // grit and crumbs
  const grit = new Float32Array(out.length),
    hp = new Biquad(sr, 'hp', 2500, 0.7);
  crackle(grit, sr, r, 1800, 0.12, 0.35, Math.floor(sr * 0.01), Math.floor(sr * 0.45));
  for (let i = 0; i < out.length; i++) out[i] += hp.run(grit[i]) * 0.6;
  return normalize(trim(out, sr), 0.89);
}

/** A crate or barrel giving way: the blow on a hollow box, fibres tearing, then planks (or staves and a hoop) clattering down. */
export function splinter(sr: number, seed: number, barrel: boolean): Mono {
  const r = rng(seed * 53 + (barrel ? 17 : 3)),
    out = alloc(sr, 1.1);
  const f0 = barrel ? 120 + r() * 30 : 170 + r() * 50;
  thump(out, sr, 0, f0 * 1.6, f0 * 0.7, 0.015, barrel ? 0.09 : 0.06, 0.8);
  addModes(
    out,
    sr,
    0,
    barrel
      ? [
          { f: f0, a: 0.5, d: 0.11 },
          { f: f0 * 2.05, a: 0.35, d: 0.07 },
          { f: f0 * 3.4, a: 0.2, d: 0.04 },
        ]
      : [
          { f: f0 * 1.4, a: 0.45, d: 0.06 },
          { f: f0 * 3.2, a: 0.35, d: 0.04 },
          { f: f0 * 5.9, a: 0.2, d: 0.025 },
        ],
    1,
    r,
  );
  noiseBurst(out, sr, r, 0, { type: 'hp', f0: 2800, f1: 1400, q: 0.7, attack: 0.0004, decay: 0.007, amp: 1 });
  // the splinter: a fast irregular burst of cracks rung through the wood
  const tear = new Float32Array(out.length),
    tlen = 0.08 + r() * 0.1;
  crackle(tear, sr, r, 9000, tlen * 0.6, 1, Math.floor(sr * 0.004), Math.floor(sr * tlen * 2));
  const res = resonate(tear, sr, [
    { f: 700 + r() * 300, a: 1, d: 0.006 },
    { f: 1500 + r() * 400, a: 0.8, d: 0.005 },
    { f: 2900 + r() * 600, a: 0.6, d: 0.003 },
  ]);
  for (let i = 0; i < out.length; i++) out[i] += res[i] * 0.9 + tear[i] * 0.25;
  // the last board letting go
  if (r() < 0.6) {
    const s = Math.floor(sr * (0.05 + r() * 0.08));
    noiseBurst(out, sr, r, s, { type: 'bp', f0: 2200, f1: 1200, q: 0.9, attack: 0.0005, decay: 0.012, amp: 0.5 });
    crackle(out, sr, r, 5000, 0.03, 0.4, s, Math.floor(sr * 0.06));
  }
  // loose pieces knocking on the ground
  const np = 3 + Math.floor(r() * 3);
  for (let i = 0; i < np; i++) {
    const at = Math.floor(sr * (0.16 + i * (0.07 + r() * 0.07) + r() * 0.03)),
      a = (0.35 - i * 0.05) * (0.6 + r() * 0.4);
    const f = (barrel ? 380 : 520) + r() * 400;
    addModes(
      out,
      sr,
      at,
      [
        { f, a, d: 0.03 },
        { f: f * 2.7, a: a * 0.5, d: 0.016 },
        { f: f * 0.5, a: a * 0.4, d: 0.04 },
      ],
      1,
      r,
    );
    noiseBurst(out, sr, r, at, { type: 'hp', f0: 2400, f1: 1500, q: 0.7, attack: 0.0004, decay: 0.004, amp: a * 0.6 });
  }
  if (barrel) {
    // an iron hoop dropping
    const at = Math.floor(sr * (0.22 + r() * 0.15)),
      f = 520 + r() * 120;
    addModes(
      out,
      sr,
      at,
      [
        { f, a: 0.12, d: 0.25 },
        { f: f * 2.43, a: 0.09, d: 0.16 },
        { f: f * 4.1, a: 0.06, d: 0.09 },
        { f: f * 2.43 + 1.7, a: 0.06, d: 0.15 },
      ],
      1,
      r,
    );
  }
  return normalize(trim(out, sr), 0.89);
}

/** One small piece of debris landing: a dry wooden tick or a tiny clay clink. */
export function debrisTick(sr: number, seed: number, clay: boolean): Mono {
  const r = rng(seed * 61 + (clay ? 5 : 1)),
    out = alloc(sr, 0.12);
  const f = clay ? 3000 + r() * 2500 : 900 + r() * 700;
  addModes(
    out,
    sr,
    0,
    [
      { f, a: 0.5, d: clay ? 0.012 : 0.01 },
      { f: f * 2.3, a: 0.3, d: 0.006 },
    ],
    1,
    r,
  );
  noiseBurst(out, sr, r, 0, {
    type: 'hp',
    f0: clay ? 6000 : 3000,
    f1: 2000,
    q: 0.7,
    attack: 0.0002,
    decay: 0.002,
    amp: 0.6,
  });
  return normalize(trim(out, sr), 0.89);
}

/** A blade through standing grass: an airy band of noise that swells and fades, brushed by the blades, with a few soft snips. */
export function grassSwish(sr: number, seed: number): Mono {
  const r = rng(seed * 71 + 2),
    dur = 0.3 + r() * 0.1,
    out = alloc(sr, dur),
    n = out.length;
  const bp = new Biquad(sr),
    hp = new Biquad(sr, 'hp', 1000, 0.6),
    lp = new Biquad(sr, 'lp', 6500, 0.6);
  const peakAt = 0.22 + r() * 0.12,
    fA = 1500 + r() * 500,
    fB = 3300 + r() * 900;
  const src = pink(n, r);
  let m = 0.8,
    mt = 0.8;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    const env = x < peakAt ? Math.pow(x / peakAt, 1.4) : Math.pow(1 - (x - peakAt) / (1 - peakAt), 2.2);
    if ((i & 15) === 0) bp.set('bp', fA + (fB - fA) * Math.sin(Math.PI * Math.min(1, x * 1.15)), 0.55);
    if (i % 900 === 0) mt = 0.55 + r() * 0.45; // blades brushing past: a soft irregular flutter
    m += (mt - m) * 0.004;
    out[i] = lp.run(hp.run(bp.run(src[i]))) * env * m;
  }
  const sn = new Float32Array(n),
    h2 = new Biquad(sr, 'bp', 4800, 1.2);
  crackle(sn, sr, r, 220, 0.15, 0.5, Math.floor(n * peakAt * 0.6), Math.floor(n * 0.6));
  const pk = peakOf(out) || 1;
  for (let i = 0; i < n; i++) out[i] += h2.run(sn[i]) * pk * 0.5;
  return normalize(fadeEdges(out, sr, 3, 30), 0.89);
}

/** Wading: a leg pushing through water, the slosh as it lifts, a gulp or two and droplets falling back. */
export function wade(sr: number, seed: number): Mono {
  const r = rng(seed * 83 + 4),
    out = alloc(sr, 0.7);
  noiseBurst(out, sr, r, 0, { type: 'lp', f0: 900, f1: 260, q: 0.8, attack: 0.03, decay: 0.12, amp: 0.7 });
  noiseBurst(out, sr, r, Math.floor(sr * 0.03), {
    type: 'bp',
    f0: 700,
    f1: 2000,
    q: 0.7,
    attack: 0.04,
    decay: 0.1,
    amp: 0.55,
  });
  const ng = 1 + Math.floor(r() * 2);
  for (let i = 0; i < ng; i++)
    bubble(out, sr, Math.floor(sr * (0.02 + r() * 0.13)), 250 + r() * 350, 0.03 + r() * 0.03, 0.3 * (0.5 + r() * 0.5));
  const nd = 5 + Math.floor(r() * 6);
  for (let i = 0; i < nd; i++)
    bubble(
      out,
      sr,
      Math.floor(sr * (0.12 + Math.pow(r(), 1.3) * 0.4)),
      1200 + r() * 2200,
      0.006 + r() * 0.008,
      0.12 * (0.4 + r() * 0.6),
    );
  return normalize(trim(out, sr), 0.89);
}

/** Water rushing round the legs (a bow wave), loopable: a churning low wash with a slow surge, fizz and small bubbles. */
export function rushLoop(sr: number, seed: number, sec = 3): Mono {
  const r = rng(seed * 91 + 6),
    n = Math.ceil(sr * (sec + 0.3)),
    out = new Float32Array(n);
  const br = brown(n, r),
    pk = pink(n, r),
    lp = new Biquad(sr),
    bp = new Biquad(sr),
    hp = new Biquad(sr, 'hp', 3500, 0.7);
  let m = 0.6,
    mt = 0.6;
  for (let i = 0; i < n; i++) {
    if (i % 4000 === 0) mt = 0.3 + r() * 0.7;
    m += (mt - m) * 0.0006;
    if ((i & 31) === 0) {
      lp.set('lp', 350 + 500 * m, 0.7);
      bp.set('bp', 800 + 900 * m, 0.6);
    }
    out[i] = lp.run(br[i]) * 0.8 + bp.run(pk[i]) * 2.2 * m;
  }
  const fizz = new Float32Array(n);
  crackle(fizz, sr, r, 500, 1e6, 0.25);
  for (let i = 0; i < n; i++) out[i] += hp.run(fizz[i]);
  const nb = Math.floor(sec * 22);
  for (let i = 0; i < nb; i++)
    bubble(out, sr, Math.floor(r() * (n - sr * 0.06)), 500 + r() * 1600, 0.008 + r() * 0.012, 0.06 + r() * 0.06);
  return normalize(loopable(out, sr, 0.3), 0.8);
}

// ---------- swimming, mantling, crows, horse, campfire ----------
/**
 * One swimming stroke. pull: the arms sweeping back under the surface, a soft rounded draw of water with a
 * gurgle and a few drops off the hands; kick: the legs, a lighter, quicker swish with a fizz of droplets.
 */
export function swimStroke(sr: number, seed: number, kick: boolean): Mono {
  const r = rng(seed * 113 + (kick ? 7 : 2)),
    out = alloc(sr, kick ? 0.45 : 0.7),
    n = out.length;
  const dur = kick ? 0.16 + r() * 0.05 : 0.3 + r() * 0.08,
    peakAt = kick ? 0.35 : 0.45;
  const bp = new Biquad(sr),
    lp = new Biquad(sr),
    src = pink(n, r);
  const fA = kick ? 900 + r() * 300 : 380 + r() * 120,
    fB = kick ? 2300 + r() * 600 : 1000 + r() * 250;
  const m = Math.floor(dur * sr);
  for (let i = 0; i < m; i++) {
    const x = i / m;
    const env = x < peakAt ? Math.pow(x / peakAt, 1.6) : Math.pow(1 - (x - peakAt) / (1 - peakAt), 1.8);
    if ((i & 15) === 0) {
      const f = fA + (fB - fA) * Math.sin(Math.PI * x);
      bp.set('bp', f, kick ? 0.9 : 0.75);
      lp.set('lp', f * 2.2, 0.6);
    }
    out[i] = lp.run(bp.run(src[i])) * env * (kick ? 1 : 1.3);
  }
  // body: the water moving as a mass (pull only)
  if (!kick)
    noiseBurst(out, sr, r, Math.floor(sr * dur * 0.2), {
      type: 'lp',
      f0: 520,
      f1: 220,
      q: 0.7,
      attack: dur * 0.3,
      decay: dur * 0.35,
      amp: 0.35,
    });
  const ng = kick ? (r() < 0.5 ? 1 : 0) : 1 + Math.floor(r() * 2);
  for (let i = 0; i < ng; i++)
    bubble(
      out,
      sr,
      Math.floor(sr * dur * (0.3 + r() * 0.5)),
      kick ? 500 + r() * 400 : 260 + r() * 260,
      0.025 + r() * 0.02,
      0.16 * (0.5 + r() * 0.5),
    );
  const nd = kick ? 4 + Math.floor(r() * 4) : 3 + Math.floor(r() * 4);
  for (let i = 0; i < nd; i++)
    bubble(
      out,
      sr,
      Math.floor(sr * (dur * 0.6 + Math.pow(r(), 1.2) * (kick ? 0.2 : 0.32))),
      1400 + r() * 2400,
      0.004 + r() * 0.006,
      0.07 * (0.4 + r() * 0.6),
    );
  return normalize(trim(out, sr), 0.89);
}

/**
 * A body plunging into deep water: the slap of the surface, the heavy whump of the water closing over,
 * the cavity's deep gulp, then a crown of spray raining back down.
 */
export function plunge(sr: number, seed: number): Mono {
  const r = rng(seed * 127 + 11),
    out = alloc(sr, 1.4);
  noiseBurst(out, sr, r, 0, { type: 'hp', f0: 2600, f1: 1200, q: 0.6, attack: 0.001, decay: 0.012, amp: 0.55 });
  noiseBurst(out, sr, r, 0, { type: 'bp', f0: 1600, f1: 500, q: 0.6, attack: 0.004, decay: 0.07, amp: 0.8 });
  noiseBurst(out, sr, r, Math.floor(sr * 0.01), {
    type: 'lp',
    f0: 900,
    f1: 180,
    q: 0.7,
    attack: 0.012,
    decay: 0.16,
    amp: 0.9,
  });
  thump(out, sr, 0, 120, 55, 0.03, 0.09, 0.45);
  // the cavity closing: a big low bubble, then a few smaller ones
  bubble(out, sr, Math.floor(sr * (0.09 + r() * 0.04)), 130 + r() * 50, 0.07, 0.55);
  for (let i = 0; i < 4; i++)
    bubble(out, sr, Math.floor(sr * (0.12 + r() * 0.25)), 280 + r() * 500, 0.02 + r() * 0.03, 0.22 * (0.5 + r() * 0.5));
  // the spray falls back: a hiss that thins, and droplets
  noiseBurst(out, sr, r, Math.floor(sr * 0.18), {
    type: 'hp',
    f0: 3500,
    f1: 2500,
    q: 0.6,
    attack: 0.08,
    decay: 0.22,
    amp: 0.12,
  });
  const nd = 22 + Math.floor(r() * 10);
  for (let i = 0; i < nd; i++)
    bubble(
      out,
      sr,
      Math.floor(sr * (0.2 + Math.pow(r(), 1.5) * 0.85)),
      1100 + r() * 2800,
      0.004 + r() * 0.008,
      0.1 * (0.3 + r() * 0.7),
    );
  return normalize(trim(out, sr), 0.89);
}

/** Hands landing on a ledge: the flat slap of palms (or gauntlets) on the edge, then a short gritty scrape as they take the weight. */
export function ledgeGrab(sr: number, seed: number, stone: boolean): Mono {
  const r = rng(seed * 131 + (stone ? 3 : 9)),
    out = alloc(sr, 0.45);
  const slap = (at: number, k: number) => {
    const s = Math.floor(at * sr);
    noiseBurst(out, sr, r, s, { type: 'bp', f0: 2400, f1: 1300, q: 0.7, attack: 0.0006, decay: 0.009, amp: 0.9 * k });
    noiseBurst(out, sr, r, s, { type: 'lp', f0: 1200, f1: 400, q: 0.7, attack: 0.001, decay: 0.02, amp: 0.5 * k });
    thump(out, sr, s, 170, 80, 0.008, 0.025, 0.4 * k);
    if (stone)
      addModes(
        out,
        sr,
        s,
        [
          { f: 420 + r() * 140, a: 0.12 * k, d: 0.012 },
          { f: 1250 + r() * 300, a: 0.06 * k, d: 0.007 },
        ],
        1,
        r,
      );
    else
      addModes(
        out,
        sr,
        s,
        [
          { f: 190 + r() * 50, a: 0.22 * k, d: 0.04 },
          { f: 470 + r() * 80, a: 0.14 * k, d: 0.03 },
        ],
        1,
        r,
      );
  };
  // two hands, a hair apart
  slap(0, 1);
  slap(0.018 + r() * 0.02, 0.7);
  // the scrape: grit under the fingers dragging a little
  const st = Math.floor(sr * 0.05),
    len = Math.floor(sr * (0.12 + r() * 0.05));
  const bp = new Biquad(sr, 'bp', stone ? 3200 : 1900, 0.9),
    grit = new Float32Array(len);
  crackle(grit, sr, r, stone ? 1600 : 900, 0.08, 0.6);
  for (let i = 0; i < len && st + i < out.length; i++) {
    const x = i / len,
      e = Math.sin(Math.PI * Math.min(1, x * 1.6)) * Math.pow(1 - x, 0.6);
    out[st + i] += (bp.run(r() * 2 - 1) * 0.22 + grit[i] * 0.5) * e;
  }
  return normalize(trim(out, sr), 0.89);
}

/** A short effort breath through the nose and teeth as the body hauls up: mostly air, a whisper of voice. */
export function effort(sr: number, seed: number): Mono {
  const r = rng(seed + 141),
    base = 115 + r() * 25;
  const v = voiced(sr, seed + 141, {
    dur: 0.24 + r() * 0.06,
    f0: (x) => base * (1.05 - x * 0.15),
    formants: [
      [560 + r() * 80, 4, 1],
      [1150 + r() * 120, 5, 0.5],
      [2600, 6, 0.25],
    ],
    amp: swell(0.18, 1.6),
    breath: 1.3,
    harm: 12,
    jitter: 0.03,
  });
  // a soft airy edge on top
  const hp = new Biquad(sr, 'hp', 1800, 0.7),
    n = v.length;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    v[i] += hp.run(r() * 2 - 1) * 0.1 * (x < 0.15 ? x / 0.15 : Math.pow(1 - (x - 0.15) / 0.85, 2));
  }
  return normalize(fadeEdges(v, sr, 4, 30), 0.89);
}

/** A crow beating up off its perch: n fast wing-beats, each a papery whump, slowing and fading as it climbs. */
export function wingFlaps(sr: number, seed: number, n = 7): Mono {
  const r = rng(seed * 151 + 5),
    out = alloc(sr, 0.2 + n * 0.13);
  let t = 0.005,
    gap = 0.085 + r() * 0.015;
  for (let i = 0; i < n; i++) {
    const k = (1 - i / (n + 2)) * (0.75 + r() * 0.25),
      s = Math.floor(t * sr);
    noiseBurst(out, sr, r, s, { type: 'lp', f0: 900, f1: 280, q: 0.8, attack: 0.012, decay: 0.03, amp: 0.8 * k });
    noiseBurst(out, sr, r, s + Math.floor(sr * 0.006), {
      type: 'bp',
      f0: 2200 + r() * 800,
      f1: 1300,
      q: 0.8,
      attack: 0.006,
      decay: 0.022,
      amp: 0.4 * k,
    });
    crackle(out, sr, r, 1400, 0.02, 0.1 * k, s, Math.floor(sr * 0.04)); // feathers rattling
    t += gap;
    gap *= 1.07 + r() * 0.05;
  }
  return normalize(trim(out, sr), 0.89);
}

/** A horse's whinny: a high squealing rise that breaks into a shaking, falling neigh, shorter than a full call. */
export function whinny(sr: number, seed: number): Mono {
  const r = rng(seed + 161),
    dur = 0.85 + r() * 0.15,
    top = 1150 + r() * 150,
    trem = 10 + r() * 2.5;
  return voiced(sr, seed + 161, {
    dur,
    f0: (x) => {
      const t = x * dur;
      const f =
        x < 0.12 ? 700 + (top - 700) * Math.pow(x / 0.12, 0.7) : top * (1 - 0.55 * Math.pow((x - 0.12) / 0.88, 1.2));
      return f * (1 + (0.025 + 0.09 * Math.min(1, x * 2.5)) * Math.sin(TAU * trem * t)); // the whinny's shudder grows
    },
    formants: [
      [1050, 3, 1],
      [2300, 4, 0.55],
      [3500, 6, 0.18],
      [600, 3, 0.4],
    ],
    amp: (x) => swell(0.06, 1.3)(x) * (0.75 + 0.25 * Math.sin(TAU * trem * x * dur)),
    breath: 0.45,
    harm: 12,
    rough: 0.35,
    jitter: 0.035,
  });
}

/** A log settling in a campfire: a few sharp sap pops rung through the wood, a soft fwump of air and a hiss. big: a log shifting. */
export function fireCrackle(sr: number, seed: number, big = false): Mono {
  const r = rng(seed * 171 + (big ? 13 : 1)),
    out = alloc(sr, big ? 1.1 : 0.6);
  const pops = new Float32Array(out.length);
  const np = (big ? 6 : 3) + Math.floor(r() * 4);
  for (let i = 0; i < np; i++) {
    const at = Math.floor(sr * Math.pow(r(), 1.4) * (big ? 0.7 : 0.4)),
      a = (0.4 + r() * 0.6) * (i === 0 ? 1 : 0.7),
      w = 2 + Math.floor(r() * 4);
    for (let k = 0; k < w && at + k < pops.length; k++) pops[at + k] += a * (r() < 0.5 ? -1 : 1) * (1 - k / w);
  }
  crackle(pops, sr, r, big ? 260 : 140, big ? 0.35 : 0.2, 0.35);
  const rung = resonate(pops, sr, [
    { f: 1100 + r() * 500, a: 1, d: 0.004 },
    { f: 2600 + r() * 900, a: 0.8, d: 0.003 },
    { f: 5200 + r() * 1200, a: 0.5, d: 0.002 },
  ]);
  for (let i = 0; i < out.length; i++) out[i] += rung[i] * 1.2 + pops[i] * 0.35;
  // the flames breathing: a low, soft fwump under the pops
  noiseBurst(out, sr, r, 0, {
    type: 'lp',
    f0: big ? 700 : 500,
    f1: 160,
    q: 0.7,
    attack: big ? 0.05 : 0.03,
    decay: big ? 0.25 : 0.12,
    amp: big ? 0.5 : 0.25,
  });
  noiseBurst(out, sr, r, Math.floor(sr * 0.02), {
    type: 'bp',
    f0: 3500,
    f1: 2200,
    q: 0.6,
    attack: 0.04,
    decay: big ? 0.3 : 0.15,
    amp: 0.06,
  });
  return normalize(trim(out, sr), 0.89);
}

/** A campfire burning, loopable: a low breathy roar that swells and settles, a faint hiss and a sparse crackle of sap and embers. */
export function fireLoop(sr: number, seed: number, sec = 6): Mono {
  const r = rng(seed * 181 + 3),
    n = Math.ceil(sr * (sec + 0.3)),
    out = new Float32Array(n);
  const br = brown(n, r),
    pk = pink(n, r),
    lp = new Biquad(sr),
    hs = new Biquad(sr, 'bp', 3000, 0.5);
  let m = 0.6,
    mt = 0.6;
  for (let i = 0; i < n; i++) {
    if (i % 3000 === 0) mt = 0.35 + r() * 0.65;
    m += (mt - m) * 0.0005;
    if ((i & 31) === 0) lp.set('lp', 220 + 260 * m, 0.7);
    out[i] = lp.run(br[i]) * 0.9 * m + hs.run(pk[i]) * 0.05 * (0.6 + 0.4 * m);
  }
  const pops = new Float32Array(n);
  crackle(pops, sr, r, 9, 1e6, 0.9); // sparse sharp ticks
  crackle(pops, sr, r, 55, 1e6, 0.25); // fine sizzle of embers
  const rung = resonate(pops, sr, [
    { f: 1400, a: 1, d: 0.004 },
    { f: 3100, a: 0.7, d: 0.003 },
    { f: 5600, a: 0.4, d: 0.002 },
  ]);
  for (let i = 0; i < n; i++) out[i] += rung[i] * 0.9 + pops[i] * 0.25;
  return normalize(loopable(out, sr, 0.3), 0.8);
}

/** The crack of a near lightning strike: a tearing, ripping burst of discharges that splits the air, with a hard low punch. */
export function thunderCrack(sr: number, seed: number): Mono {
  const r = rng(seed * 191 + 7),
    out = alloc(sr, 1.6),
    n = out.length;
  // the rip: a dense run of discharges whose rate and brightness fall away
  const rip = new Float32Array(n);
  crackle(rip, sr, r, 9000, 0.12, 1);
  crackle(rip, sr, r, 1800, 0.45, 0.6, Math.floor(sr * 0.05));
  const hp = new Biquad(sr, 'hp', 700, 0.6),
    lp = new Biquad(sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 31) === 0) lp.set('lp', 900 + 8000 * Math.exp(-t / 0.18), 0.6);
    out[i] = lp.run(hp.run(rip[i])) * 0.9;
  }
  noiseBurst(out, sr, r, 0, { type: 'hp', f0: 4000, f1: 1500, q: 0.6, attack: 0.001, decay: 0.03, amp: 0.8 });
  noiseBurst(out, sr, r, 0, { type: 'lp', f0: 1500, f1: 120, q: 0.7, attack: 0.004, decay: 0.25, amp: 0.9 });
  thump(out, sr, 0, 75, 32, 0.08, 0.3, 0.7);
  return normalize(trim(out, sr), 0.89);
}
