// The audio engine: context, mix buses, one shared convolution reverb, a listener for positional sound,
// a voice pool with stealing, cached sample buffers and the small helpers every sound is built from.
//
// Mix graph
//   voices -> [lowpass+panner if positioned] -> bus (sfx | ui | voice | music | stinger | amb)
//   voices -(send)-> reverbIn -> convolver -> wet -> mix
//   music/amb -> duck gains -> mix ;  sfx/ui/voice -> mix
//   mix -> glue compressor -> limiter -> soft clip -> volume -> destination
import { impulseResponse, normalize, type Mono, type Stereo } from './audio/dsp';

export type Cat = 'sfx' | 'ui' | 'voice' | 'music' | 'stinger' | 'amb';
export interface Vec {
  x: number;
  y?: number;
  z: number;
}

export interface Engine {
  ctx: BaseAudioContext;
  mix: GainNode;
  out: GainNode; // master volume
  bus: Record<Cat, GainNode>;
  musicDuck: GainNode;
  ambDuck: GainNode;
  ambTone: BiquadFilterNode; // dulls the outdoors when indoors
  reverbIn: GainNode;
  wet: GainNode;
  wetTone: BiquadFilterNode;
  /** Manual clock for offline rendering; null = ctx.currentTime. */
  clock: number | null;
  voices: Voice[];
  duckUntil: number;
  duckDepth: number;
}

export let E: Engine | null = null;
export const now = () => (E ? (E.clock ?? E.ctx.currentTime) : 0);

const CAPS: Record<Cat, number> = { sfx: 34, ui: 8, voice: 4, music: 90, stinger: 40, amb: 26 };

/** Run fn with another engine current (offline rendering for tests). */
export function withEngine<T>(e: Engine, fn: () => T): T {
  const prev = E;
  E = e;
  try {
    return fn();
  } finally {
    E = prev;
  }
}
export function setEngine(e: Engine) {
  E = e;
}

export function buildEngine(ctx: BaseAudioContext): Engine {
  const g = (v = 1) => {
    const n = ctx.createGain();
    n.gain.value = v;
    return n;
  };
  const mix = g(1),
    out = g(1);
  // glue: gentle bus compression
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -10;
  glue.knee.value = 8;
  glue.ratio.value = 2.5;
  glue.attack.value = 0.006;
  glue.release.value = 0.22;
  // brickwall-ish limiter
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -3;
  lim.knee.value = 0;
  lim.ratio.value = 20;
  lim.attack.value = 0.001;
  lim.release.value = 0.09;
  // last line of defence: a soft clip that is linear below 0.8 and never exceeds 1
  const clip = ctx.createWaveShaper();
  const N = 2048,
    curve = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const x = (i / (N - 1)) * 2 - 1,
      a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2));
  }
  clip.curve = curve;
  clip.oversample = '2x';
  mix.connect(glue).connect(lim).connect(clip).connect(out).connect(ctx.destination);

  const bus = { sfx: g(0.6), ui: g(0.6), voice: g(0.7), music: g(0.0001), stinger: g(0.8), amb: g(1) } as Record<
    Cat,
    GainNode
  >;
  const musicDuck = g(1),
    ambDuck = g(1);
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
  const reverbIn = g(1),
    wet = g(0.55);
  const conv = ctx.createConvolver();
  const sr = ctx.sampleRate,
    ir = impulseResponse(sr, 7, { rt60: 2.6, pre: 0.014, damp0: 8500, damp1: 1400, early: 0.55 });
  const b = new AudioBuffer({ length: ir.l.length, numberOfChannels: 2, sampleRate: sr });
  b.copyToChannel(ir.l as Float32Array<ArrayBuffer>, 0);
  b.copyToChannel(ir.r as Float32Array<ArrayBuffer>, 1);
  conv.normalize = true;
  conv.buffer = b;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 160; // no muddy low end in the tail
  const wetTone = ctx.createBiquadFilter();
  wetTone.type = 'lowpass';
  wetTone.frequency.value = 6000;
  reverbIn.connect(hp).connect(conv).connect(wetTone).connect(wet).connect(mix);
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

// ---------- listener and positional sound ----------
export const listener = { x: 0, y: 0, z: 0, yaw: Math.PI, set: false };
/** Pending position for the next voices (set by sfx3d around a call). */
export let pendingPos: Vec | null = null;
export function withPos<T>(p: Vec | null | undefined, fn: () => T): T {
  const prev = pendingPos;
  pendingPos = p ?? null;
  try {
    return fn();
  } finally {
    pendingPos = prev;
  }
}
export const MAX_DIST = 70;
/** Distance gain, stereo pan and air-absorption cutoff for a world position, relative to the listener. */
export function spatial(p: Vec) {
  const dx = p.x - listener.x,
    dz = p.z - listener.z,
    dy = (p.y ?? listener.y) - listener.y;
  const d = Math.hypot(dx, dy, dz);
  const ref = 5;
  let gain = d <= ref ? 1 : ref / (ref + 1.15 * (d - ref));
  gain *= 1 - smooth(MAX_DIST * 0.6, MAX_DIST, d);
  // camera forward is (sin yaw, cos yaw), right is (-cos yaw, sin yaw) (see game/camera.ts)
  const rx = -Math.cos(listener.yaw),
    rz = Math.sin(listener.yaw),
    fx = Math.sin(listener.yaw),
    fz = Math.cos(listener.yaw);
  const hd = Math.hypot(dx, dz) || 1;
  const side = (dx * rx + dz * rz) / hd,
    front = (dx * fx + dz * fz) / hd;
  const pan = Math.max(-1, Math.min(1, side * 0.85 * smooth(0.5, 3, d)));
  const behind = front < 0 ? -front : 0;
  const cutoff = Math.max(1200, 19000 * Math.exp(-d / 32) * (1 - behind * 0.35));
  return { d, gain, pan, cutoff };
}
function smooth(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// ---------- voices ----------
export interface VoiceOpts {
  cat?: Cat;
  gain?: number;
  pos?: Vec | null;
  pan?: number;
  send?: number;
  t?: number;
  dest?: AudioNode;
}
export class Voice {
  out: GainNode;
  nodes: AudioNode[] = [];
  srcs = 0;
  end = 0;
  started: number;
  dead = false;
  cat: Cat;
  e: Engine;
  constructor(e: Engine, o: VoiceOpts) {
    this.e = e;
    this.cat = o.cat ?? 'sfx';
    const ctx = e.ctx;
    this.started = o.t ?? now();
    this.out = ctx.createGain();
    this.out.gain.value = o.gain ?? 1;
    let tail: AudioNode = this.out;
    let send = o.send ?? 0;
    const pos = o.pos === undefined ? pendingPos : o.pos;
    let pan = o.pan ?? 0;
    if (pos) {
      const s = spatial(pos);
      this.out.gain.value *= s.gain;
      pan = s.pan;
      send *= 1 + s.d / 25; // far things are wetter
      if (s.cutoff < 17000) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = s.cutoff;
        lp.Q.value = 0.5;
        tail.connect(lp);
        tail = lp;
        this.nodes.push(lp);
      }
    }
    if (pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      tail.connect(p);
      tail = p;
      this.nodes.push(p);
    }
    tail.connect(o.dest ?? e.bus[this.cat]);
    if (send > 0.001) {
      const sg = ctx.createGain();
      sg.gain.value = Math.min(1.5, send);
      tail.connect(sg).connect(e.reverbIn);
      this.nodes.push(sg);
    }
    this.nodes.push(this.out);
    e.voices.push(this);
  }
  /** Register a source so the voice cleans itself up when the last source ends. */
  track(src: AudioScheduledSourceNode, stopAt: number) {
    this.srcs++;
    this.end = Math.max(this.end, stopAt);
    this.nodes.push(src);
    src.onended = () => {
      if (--this.srcs <= 0) this.free();
    };
  }
  add<T extends AudioNode>(n: T): T {
    this.nodes.push(n);
    return n;
  }
  free() {
    if (this.dead) return;
    this.dead = true;
    for (const n of this.nodes) {
      try {
        n.disconnect();
      } catch {
        /* already */
      }
    }
    this.nodes.length = 0;
    const vs = this.e.voices,
      i = vs.indexOf(this);
    if (i >= 0) vs.splice(i, 1);
  }
  /** Fade out fast and stop (voice stealing). */
  kill(fade = 0.03) {
    const t = this.e.clock ?? this.e.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + fade);
    for (const n of this.nodes)
      if (n instanceof AudioScheduledSourceNode) {
        try {
          n.stop(t + fade + 0.01);
        } catch {
          /* not started */
        }
      }
    // if a source never started, onended never fires: free after the fade regardless
    setTimeout(() => this.free(), (fade + 0.1) * 1000 + Math.max(0, this.started - t) * 1000);
  }
}

/** Make a voice, stealing the oldest one of its category if the category is full. Null if inaudible. */
export function voice(o: VoiceOpts = {}): Voice | null {
  if (!E) return null;
  const pos = o.pos === undefined ? pendingPos : o.pos;
  if (pos && spatial(pos).gain < 0.015) return null;
  const cat = o.cat ?? 'sfx';
  let n = 0,
    oldest: Voice | null = null;
  for (const v of E.voices)
    if (v.cat === cat && !v.dead && v.srcs > 0) {
      n++;
      if (!oldest || v.started < oldest.started) oldest = v;
    }
  // (offline renders schedule everything before playing, so nothing has ended yet: no stealing there)
  if (n >= CAPS[cat] && oldest && E.clock === null) {
    oldest.kill();
    const i = E.voices.indexOf(oldest);
    if (i >= 0) E.voices.splice(i, 1);
  }
  return new Voice(E, o);
}

// ---------- buffers ----------
const cache = new Map<string, AudioBuffer>();
export function toBuffer(data: Mono | Stereo, sr: number): AudioBuffer {
  const st = !(data instanceof Float32Array);
  const l = st ? (data as Stereo).l : (data as Mono),
    r = st ? (data as Stereo).r : null;
  const b = new AudioBuffer({ length: l.length, numberOfChannels: st ? 2 : 1, sampleRate: sr });
  b.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
  if (r) b.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
  return b;
}
/** Render once, cache forever. sr defaults to the context rate. */
export function buf(key: string, render: (sr: number) => Mono | Stereo, sr?: number): AudioBuffer {
  let b = cache.get(key);
  if (!b) {
    const rate = sr ?? (E ? E.ctx.sampleRate : 48000);
    b = toBuffer(render(rate), rate);
    cache.set(key, b);
  }
  return b;
}
export const hasBuf = (key: string) => cache.has(key);

/** Idle-time pre-rendering so first plays never hitch. */
const warmQ: (() => void)[] = [];
let warming = false;
export function prewarm(jobs: (() => void)[]) {
  warmQ.push(...jobs);
  if (warming) return;
  warming = true;
  const step = () => {
    const t0 = performance.now();
    while (warmQ.length && performance.now() - t0 < 6) warmQ.shift()!();
    if (warmQ.length) setTimeout(step, 30);
    else warming = false;
  };
  setTimeout(step, 200);
}

// ---------- anti-repeat ----------
const lastPick = new Map<string, number>();
/** A variant index in [0,n) never equal to the previous one for this key. */
export function pick(key: string, n: number) {
  if (n <= 1) return 0;
  const last = lastPick.get(key) ?? -1;
  let i = Math.floor(Math.random() * (n - 1));
  if (i >= last && last >= 0) i++;
  lastPick.set(key, i);
  return i;
}
export const jitter = (amt: number) => 1 + (Math.random() * 2 - 1) * amt;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);

// ---------- building blocks ----------
/** Play a buffer through a voice. Returns the source. */
export function playBuf(
  v: Voice,
  b: AudioBuffer,
  o: {
    t?: number;
    rate?: number;
    gain?: number;
    filter?: { type: BiquadFilterType; f: number; q?: number };
    offset?: number;
    dur?: number;
    loop?: boolean;
    fadeIn?: number;
  } = {},
) {
  const ctx = v.e.ctx,
    t = o.t ?? now();
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.playbackRate.value = o.rate ?? 1;
  s.loop = !!o.loop;
  let head: AudioNode = s;
  if (o.filter) {
    const f = ctx.createBiquadFilter();
    f.type = o.filter.type;
    f.frequency.value = o.filter.f;
    f.Q.value = o.filter.q ?? 0.7;
    head.connect(f);
    head = f;
    v.add(f);
  }
  const g = ctx.createGain();
  const gain = o.gain ?? 1;
  if (o.fadeIn) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + o.fadeIn);
  } else g.gain.value = gain;
  head.connect(g).connect(v.out);
  v.add(g);
  const len = o.dur ?? (b.duration - (o.offset ?? 0)) / (o.rate ?? 1);
  s.start(t, o.offset ?? 0);
  if (o.dur !== undefined || o.loop) {
    g.gain.setValueAtTime(gain, t + Math.max(0, len - 0.04));
    g.gain.linearRampToValueAtTime(0, t + len);
    s.stop(t + len + 0.01);
  }
  v.track(s, t + len + 0.02);
  return s;
}
/** Exponential attack/decay envelope on a gain param. */
export function envAD(p: AudioParam, t: number, peak: number, attack: number, decay: number) {
  p.setValueAtTime(0.0001, t);
  p.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  p.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}
/** A plain oscillator tone with pitch glide and AD envelope. */
export function tone(
  v: Voice,
  type: OscillatorType,
  f0: number,
  f1: number,
  dur: number,
  peak: number,
  delay = 0,
  attack = 0.005,
) {
  const ctx = v.e.ctx,
    t = now() + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  envAD(g.gain, t, peak, attack, dur);
  o.connect(g).connect(v.out);
  v.add(g);
  o.start(t);
  o.stop(t + attack + dur + 0.05);
  v.track(o, t + attack + dur + 0.05);
  return o;
}
/** Filtered noise burst with a swept filter. */
export function noise(
  v: Voice,
  b: AudioBuffer,
  type: BiquadFilterType,
  f0: number,
  f1: number,
  dur: number,
  peak: number,
  q = 1,
  delay = 0,
  attack = 0.01,
) {
  const ctx = v.e.ctx,
    t = now() + delay;
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  envAD(g.gain, t, peak, attack, dur);
  s.connect(f).connect(g).connect(v.out);
  v.add(f);
  v.add(g);
  s.start(t, Math.random() * (b.duration - 0.1));
  s.stop(t + attack + dur + 0.05);
  v.track(s, t + attack + dur + 0.05);
}

// ---------- ducking ----------
/** Pull music and ambience down for a moment (dialogue, big hits). Depth 0..1. */
export function duck(depth: number, hold: number) {
  if (!E) return;
  const t = now();
  E.duckDepth = t > E.duckUntil ? depth : Math.max(depth, E.duckDepth);
  E.duckUntil = Math.max(E.duckUntil, t + hold);
}
let lastDuckK = 1;
/** Called every frame: applies the current duck to the buses. */
export function updateDuck() {
  if (!E) return;
  const t = now();
  if (t > E.duckUntil) E.duckDepth = 0;
  const k = 1 - E.duckDepth;
  if (k === lastDuckK) return;
  lastDuckK = k;
  E.musicDuck.gain.setTargetAtTime(0.35 + 0.65 * k, t, E.duckDepth > 0 ? 0.05 : 0.6);
  E.ambDuck.gain.setTargetAtTime(0.5 + 0.5 * k, t, E.duckDepth > 0 ? 0.05 : 0.6);
}

export { normalize };
