// Adaptive score. Each region has its own theme (key, mode, tempo, instruments and motifs); a phrase
// generator states, varies and answers the motifs with rests between, so it never loops audibly. Themes
// crossfade on region change. A combat layer (drums + ostinato, plus a boss layer) fades in over the
// region theme and ends on a resolving cadence. Stingers mark discoveries, rewards, victory and death.
import * as D from './audio/dsp';
import { E, cachedBuffer, listener, now, playBuffer, createVoice, type Engine, type Voice } from './audio/engine';
import { inCrypt, zoneAt, type Zone } from '../world/layout';

const MSR = 32000; // instrument sample rate
const LOOK = 0.9; // schedule this far ahead (s)
const mtof = D.mtof;

// ---------- instruments ----------
type Sampled = 'piano' | 'lute' | 'harp' | 'bell' | 'pizz';
export type Inst = Sampled | 'flute' | 'brass' | 'strings' | 'choir' | 'warm' | 'bass' | 'drone';

const ROOT_STEP: Record<Sampled, number> = { piano: 3, lute: 3, harp: 3, bell: 6, pizz: 4 };
function sample(kind: Sampled, midi: number) {
  const st = ROOT_STEP[kind],
    root = Math.round(midi / st) * st;
  const b = cachedBuffer(
    `${kind}:${root}`,
    (sr) => {
      switch (kind) {
        case 'piano':
          return D.piano(sr, root, 11);
        case 'lute':
          return D.pluck(sr, root, 12, { bright: 0.45, decay: 2.2, body: 'lute' });
        case 'harp':
          return D.pluck(sr, root, 13, { bright: 0.55, decay: 4, body: 'harp' });
        case 'pizz':
          return D.pluck(sr, root, 14, { bright: 0.3, decay: 0.6, body: 'bass' });
        case 'bell':
          return D.bell(sr, mtof(root), 15, 5);
      }
    },
    MSR,
  );
  return { b, rate: Math.pow(2, (midi - root) / 12) };
}
/** Render a sample root ahead of time (idle prewarm). */
export function warmNote(kind: Sampled, midi: number) {
  sample(kind, midi);
}
const TRIM: Record<Inst, number> = {
  piano: 0.42,
  lute: 0.75,
  harp: 0.6,
  bell: 0.3,
  pizz: 0.6,
  flute: 0.16,
  brass: 0.11,
  strings: 0.045,
  choir: 0.05,
  warm: 0.04,
  bass: 0.18,
  drone: 0.05,
};
const SEND: Record<Inst, number> = {
  piano: 0.45,
  lute: 0.3,
  harp: 0.5,
  bell: 0.7,
  pizz: 0.25,
  flute: 0.45,
  brass: 0.4,
  strings: 0.45,
  choir: 0.6,
  warm: 0.4,
  bass: 0.1,
  drone: 0.4,
};

const waves = new WeakMap<BaseAudioContext, PeriodicWave>();
function fluteWave(ctx: BaseAudioContext) {
  let w = waves.get(ctx);
  if (!w) {
    const re = new Float32Array([0, 0, 0, 0, 0, 0]),
      im = new Float32Array([0, 1, 0.22, 0.07, 0.03, 0.01]);
    w = ctx.createPeriodicWave(re, im);
    waves.set(ctx, w);
  }
  return w;
}
const whiteBuf = () => cachedBuffer('noise:white', (sr) => D.noiseLoop(sr, 3, 'white', 2));

/** Play one note. dur is the held length in seconds (sampled instruments ring past it naturally). */
export function note(
  inst: Inst,
  t: number,
  midi: number,
  vel: number,
  dur: number,
  dest: AudioNode,
  sendMul = 1,
): void {
  if (!E) return;
  const v = createVoice({ cat: dest === E.bus.stinger ? 'stinger' : 'music', dest, send: SEND[inst] * sendMul, t });
  if (!v) return;
  const g = vel * TRIM[inst];
  switch (inst) {
    case 'piano':
    case 'lute':
    case 'harp':
    case 'bell':
    case 'pizz': {
      const { b, rate } = sample(inst, midi);
      const len = inst === 'piano' && dur < 1.2 ? Math.min(b.duration / rate, dur + 1.4) : undefined;
      playBuffer(v, b, { t, rate: rate * (1 + (Math.random() - 0.5) * 0.002), gain: g, dur: len });
      return;
    }
    case 'flute':
      return flute(v, t, midi, g, dur);
    case 'brass':
      return brass(v, t, midi, g, dur);
    case 'bass':
      return bass(v, t, midi, g, dur);
    default:
      return pad(v, t, [midi], g, dur, inst);
  }
}
/** A sustained chord on one voice (shared filter): pads, choir, strings, drone. */
export function chord(
  inst: 'strings' | 'choir' | 'warm' | 'drone',
  t: number,
  midis: number[],
  vel: number,
  dur: number,
  dest: AudioNode,
  attack?: number,
) {
  if (!E) return;
  const v = createVoice({ cat: dest === E.bus.stinger ? 'stinger' : 'music', dest, send: SEND[inst], t });
  if (v) pad(v, t, midis, vel * TRIM[inst], dur, inst, attack);
}

function flute(v: Voice, t: number, midi: number, g: number, dur: number) {
  const ctx = v.engine.ctx,
    f = mtof(midi),
    end = t + dur;
  const o = ctx.createOscillator();
  o.setPeriodicWave(fluteWave(ctx));
  o.frequency.setValueAtTime(f * 0.985, t);
  o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
  const lfo = ctx.createOscillator(),
    lg = v.addNode(ctx.createGain());
  lfo.frequency.value = 4.6 + Math.random() * 0.9;
  lg.gain.setValueAtTime(0, t);
  lg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(dur, 0.7) + 0.01);
  lfo.connect(lg).connect(o.frequency);
  const amp = v.addNode(ctx.createGain());
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(g, t + 0.08);
  amp.gain.setTargetAtTime(g * 0.82, t + 0.08, 0.25);
  amp.gain.setTargetAtTime(0, end, 0.09);
  o.connect(amp).connect(v.out);
  // breath: a chiff at the start, then a whisper of air around the pitch
  const n = ctx.createBufferSource();
  n.buffer = whiteBuf();
  n.loop = true;
  const bp = v.addNode(ctx.createBiquadFilter());
  bp.type = 'bandpass';
  bp.frequency.value = f * 2;
  bp.Q.value = 1.5;
  const ng = v.addNode(ctx.createGain());
  ng.gain.setValueAtTime(0, t);
  ng.gain.linearRampToValueAtTime(g * 0.5, t + 0.02);
  ng.gain.setTargetAtTime(g * 0.08, t + 0.03, 0.05);
  ng.gain.setTargetAtTime(0, end, 0.08);
  n.connect(bp).connect(ng).connect(v.out);
  const stop = end + 0.6;
  for (const s of [o, lfo, n]) {
    s.start(t, s === n ? Math.random() : 0);
    s.stop(stop);
    v.trackSource(s, stop);
  }
}

function brass(v: Voice, t: number, midi: number, g: number, dur: number) {
  const ctx = v.engine.ctx,
    f = mtof(midi),
    end = t + dur;
  const lp = v.addNode(ctx.createBiquadFilter());
  lp.type = 'lowpass';
  lp.Q.value = 1.1;
  lp.frequency.setValueAtTime(f * 1.2, t);
  lp.frequency.linearRampToValueAtTime(Math.min(9000, f * (3 + g * 25)), t + 0.07);
  lp.frequency.setTargetAtTime(Math.min(6000, f * 3), t + 0.08, 0.3);
  lp.frequency.setTargetAtTime(f, end, 0.1);
  const amp = v.addNode(ctx.createGain());
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(g, t + 0.05);
  amp.gain.setTargetAtTime(g * 0.75, t + 0.05, 0.3);
  amp.gain.setTargetAtTime(0, end, 0.12);
  lp.connect(amp).connect(v.out);
  const stop = end + 0.8;
  for (const det of [-6, 5, 0]) {
    const o = ctx.createOscillator();
    o.type = det === 0 ? 'square' : 'sawtooth';
    o.frequency.setValueAtTime(det === 0 ? f / 2 : f, t);
    o.detune.setValueAtTime(det - 35, t);
    o.detune.linearRampToValueAtTime(det, t + 0.06);
    const og = v.addNode(ctx.createGain());
    og.gain.value = det === 0 ? 0.25 : 0.5;
    o.connect(og).connect(lp);
    o.start(t);
    o.stop(stop);
    v.trackSource(o, stop);
  }
}

function bass(v: Voice, t: number, midi: number, g: number, dur: number) {
  const ctx = v.engine.ctx,
    f = mtof(midi);
  const lp = v.addNode(ctx.createBiquadFilter());
  lp.type = 'lowpass';
  lp.Q.value = 2;
  lp.frequency.setValueAtTime(f * 9, t);
  lp.frequency.exponentialRampToValueAtTime(f * 2, t + 0.18);
  const amp = v.addNode(ctx.createGain());
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(g, t + 0.006);
  amp.gain.setTargetAtTime(g * 0.5, t + 0.01, 0.12);
  amp.gain.setTargetAtTime(0, t + dur, 0.05);
  lp.connect(amp).connect(v.out);
  const stop = t + dur + 0.4;
  for (const [type, mul, lvl] of [
    ['sawtooth', 1, 0.6],
    ['sine', 0.5, 0.7],
  ] as const) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * mul;
    const og = v.addNode(ctx.createGain());
    og.gain.value = lvl;
    o.connect(og).connect(lp);
    o.start(t);
    o.stop(stop);
    v.trackSource(o, stop);
  }
}

function pad(v: Voice, t: number, midis: number[], g: number, dur: number, kind: Inst, attackIn?: number) {
  const ctx = v.engine.ctx,
    end = t + dur;
  const attack = attackIn ?? Math.min(dur * 0.4, kind === 'drone' ? 3 : 1.6),
    release = kind === 'drone' ? 2.5 : 1.4;
  const lp = v.addNode(ctx.createBiquadFilter());
  lp.type = 'lowpass';
  lp.Q.value = 0.4;
  lp.frequency.value = kind === 'warm' ? 850 : kind === 'strings' ? 1900 : kind === 'drone' ? 420 : 2600;
  const amp = v.addNode(ctx.createGain());
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.linearRampToValueAtTime(g, t + attack);
  amp.gain.setValueAtTime(g, Math.max(t + attack, end));
  amp.gain.linearRampToValueAtTime(0.0001, Math.max(t + attack, end) + release);
  if (kind === 'choir') {
    // "aah": two vowel formants in parallel
    const sum = v.addNode(ctx.createGain());
    for (const [f, q, lvl] of [
      [700, 4, 1],
      [1150, 5, 0.6],
      [2600, 6, 0.15],
    ]) {
      const bp = v.addNode(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const bg = v.addNode(ctx.createGain());
      bg.gain.value = lvl * 2.2;
      lp.connect(bp).connect(bg).connect(sum);
    }
    sum.connect(amp);
  } else lp.connect(amp);
  amp.connect(v.out);
  const stop = Math.max(t + attack, end) + release + 0.1;
  const dets = kind === 'drone' ? [-4, 4] : kind === 'strings' ? [-9, 0, 8] : [-7, 6];
  for (const m of midis)
    for (const det of dets) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(m);
      o.detune.value = det + (Math.random() - 0.5) * 3;
      const og = v.addNode(ctx.createGain());
      og.gain.value = 1 / dets.length;
      o.connect(og).connect(lp);
      o.start(t + Math.random() * 0.01);
      o.stop(stop);
      v.trackSource(o, stop);
    }
  if (kind === 'drone') {
    const s = ctx.createOscillator();
    s.type = 'sine';
    s.frequency.value = mtof(midis[0]) / 2;
    const sg = v.addNode(ctx.createGain());
    sg.gain.value = 1.2;
    s.connect(sg).connect(amp);
    s.start(t);
    s.stop(stop);
    v.trackSource(s, stop);
  }
}

type Drum = 'taiko' | 'tom' | 'snare' | 'shaker' | 'rim' | 'timpani' | 'cymbal' | 'gong' | 'swell';
const DRUM_TRIM: Record<Drum, number> = {
  taiko: 0.85,
  tom: 0.5,
  snare: 0.32,
  shaker: 0.13,
  rim: 0.25,
  timpani: 0.6,
  cymbal: 0.22,
  gong: 0.5,
  swell: 0.3,
};
export function hit(kind: Drum, t: number, vel: number, dest: AudioNode, midi = 38) {
  if (!E) return;
  const v = createVoice({
    cat: dest === E.bus.stinger ? 'stinger' : 'music',
    dest,
    send: kind === 'shaker' || kind === 'rim' ? 0.15 : 0.35,
    t,
  });
  if (!v) return;
  if (kind === 'swell') {
    const b = cachedBuffer('drum:swell', (sr) => D.drum(sr, 'cymbal', 4).reverse());
    const st = t - b.duration,
      cur = now() + 0.01;
    playBuffer(v, b, { t: Math.max(st, cur), offset: Math.max(0, cur - st), gain: vel * DRUM_TRIM.swell });
    return;
  }
  const pitched = kind === 'timpani' || kind === 'gong';
  const base = pitched ? Math.round(midi / 5) * 5 : 0;
  const vi = pitched ? 0 : Math.floor(Math.random() * 3);
  const b = cachedBuffer(
    `drum:${kind}:${pitched ? base : vi}`,
    (sr) => D.drum(sr, kind, vi + 1, base),
    kind === 'gong' ? MSR : undefined,
  );
  const rate = pitched ? Math.pow(2, (midi - base) / 12) : 1 + (Math.random() - 0.5) * 0.04;
  playBuffer(v, b, { t, rate, gain: vel * DRUM_TRIM[kind] * (0.9 + Math.random() * 0.2) });
}

/** Idle prewarm jobs for the percussion kit (combat starts must not hitch). */
export function drumWarmJobs(): (() => void)[] {
  const jobs: (() => void)[] = [];
  for (const k of ['taiko', 'tom', 'snare', 'shaker', 'rim', 'cymbal'] as const)
    for (let vi = 0; vi < 3; vi++) jobs.push(() => cachedBuffer(`drum:${k}:${vi}`, (sr) => D.drum(sr, k, vi + 1, 0)));
  for (const m of [25, 30, 35, 40, 45])
    jobs.push(() => cachedBuffer(`drum:timpani:${m}`, (sr) => D.drum(sr, 'timpani', 1, m)));
  jobs.push(() => cachedBuffer('drum:swell', (sr) => D.drum(sr, 'cymbal', 4).reverse()));
  for (const m of [48, 52, 56, 60, 64, 68, 72]) jobs.push(() => warmNote('pizz', m));
  return jobs;
}

// ---------- themes ----------
type Accomp = 'strum' | 'arp' | 'piano' | 'march' | 'drone' | 'none';
interface Theme {
  id: string;
  root: number;
  scale: number[];
  bpm: number;
  beats: number;
  minor: boolean;
  prog: number[];
  barsPerChord: number;
  lead: Inst;
  alt?: Inst;
  leadOct: number;
  motifs: [number[], number[]][];
  rest: number;
  accomp: Accomp;
  pad?: 'warm' | 'choir' | 'strings';
  padVel: number;
  bells: number;
  level: number;
  fragment?: boolean;
}
const MAJ = [0, 2, 4, 5, 7, 9, 11],
  LYD = [0, 2, 4, 6, 7, 9, 11],
  DOR = [0, 2, 3, 5, 7, 9, 10],
  AEO = [0, 2, 3, 5, 7, 8, 10],
  PHR = [0, 1, 3, 5, 7, 8, 10];
const THEMES: Record<string, Theme> = {
  // Emberfall and Millbrook: a lilting folk tune in D major, 3/4, on lute and recorder
  town: {
    id: 'town',
    root: 62,
    scale: MAJ,
    bpm: 104,
    beats: 3,
    minor: false,
    prog: [0, 3, 0, 4, 5, 3, 4, 0],
    barsPerChord: 1,
    lead: 'lute',
    alt: 'flute',
    leadOct: 0,
    motifs: [
      [
        [4, 2, 0, 1, 2, 3, 4],
        [1, 0.5, 0.5, 1, 0.5, 0.5, 2],
      ],
      [
        [7, 6, 4, 5, 4, 2, 1],
        [1, 0.5, 0.5, 1, 1, 1, 3],
      ],
      [
        [4, 5, 4, 2, 0],
        [0.5, 0.5, 1, 1, 3],
      ],
    ],
    rest: 0.2,
    accomp: 'strum',
    pad: 'warm',
    padVel: 0.35,
    bells: 0,
    level: 0.85,
  },
  // the open fields: sparse piano fragments in C, long silences (Lydian colour on the IV)
  fields: {
    id: 'fields',
    root: 60,
    scale: MAJ,
    bpm: 70,
    beats: 4,
    minor: false,
    prog: [0, 2, 3, 0, 5, 3, 1, 4],
    barsPerChord: 2,
    lead: 'piano',
    leadOct: 1,
    fragment: true,
    motifs: [
      [
        [4, 7, 6, 4],
        [1, 1, 1, 3],
      ],
      [
        [0, 4, 9, 8, 7],
        [0.5, 0.5, 1.5, 0.5, 3],
      ],
      [
        [7, 6, 4, 2, 4],
        [1, 0.5, 0.5, 1, 3],
      ],
    ],
    rest: 0.5,
    accomp: 'piano',
    padVel: 0,
    bells: 0,
    level: 1,
  },
  lake: {
    id: 'lake',
    root: 65,
    scale: LYD,
    bpm: 64,
    beats: 4,
    minor: false,
    prog: [0, 1, 0, 4, 5, 1],
    barsPerChord: 2,
    lead: 'piano',
    alt: 'harp',
    leadOct: 1,
    fragment: true,
    motifs: [
      [
        [4, 3, 4, 7],
        [1, 1, 1, 3],
      ],
      [
        [9, 7, 4, 2, 3],
        [1, 0.5, 0.5, 1, 3],
      ],
    ],
    rest: 0.4,
    accomp: 'piano',
    pad: 'warm',
    padVel: 0.35,
    bells: 0.12,
    level: 1.3,
  },
  // the Whispering Woods: woodwind over a harp, E Dorian
  forest: {
    id: 'forest',
    root: 64,
    scale: DOR,
    bpm: 78,
    beats: 4,
    minor: true,
    prog: [0, 3, 0, 6, 0, 3, 4, 6],
    barsPerChord: 1,
    lead: 'flute',
    alt: 'harp',
    leadOct: 0,
    motifs: [
      [
        [4, 3, 4, 6, 4, 2],
        [1, 0.5, 0.5, 1, 1, 4],
      ],
      [
        [2, 3, 4, 7, 6, 4],
        [0.5, 0.5, 1, 1.5, 0.5, 4],
      ],
      [
        [0, 2, 3, 2, 0, -1, 0],
        [1, 0.5, 0.5, 1, 1, 1, 3],
      ],
    ],
    rest: 0.3,
    accomp: 'arp',
    pad: 'warm',
    padVel: 0.3,
    bells: 0,
    level: 0.9,
  },
  thorn: {
    id: 'thorn',
    root: 59,
    scale: AEO,
    bpm: 66,
    beats: 4,
    minor: true,
    prog: [0, 5, 3, 4],
    barsPerChord: 2,
    lead: 'flute',
    alt: 'piano',
    leadOct: 0,
    motifs: [
      [
        [0, 1, 2, 4, 2, 1, -1, 0],
        [1, 0.5, 0.5, 1.5, 0.5, 1, 1, 3],
      ],
      [
        [4, 5, 4, 2, 1],
        [1, 1, 1, 1, 4],
      ],
    ],
    rest: 0.4,
    accomp: 'arp',
    pad: 'strings',
    padVel: 0.3,
    bells: 0,
    level: 0.85,
  },
  // Gloamfen, Hollow Rest, the Old Watch: D Phrygian, drone, tolling bells, a choir
  fen: {
    id: 'fen',
    root: 50,
    scale: PHR,
    bpm: 58,
    beats: 4,
    minor: true,
    prog: [0, 1, 0, 6, 0, 5, 1, 0],
    barsPerChord: 2,
    lead: 'piano',
    alt: 'bell',
    leadOct: 1,
    fragment: true,
    motifs: [
      [
        [0, -1, 0, 2, 1],
        [1.5, 0.5, 1, 1, 4],
      ],
      [
        [4, 3, 1, 0],
        [1, 1, 2, 4],
      ],
    ],
    rest: 0.55,
    accomp: 'drone',
    pad: 'choir',
    padVel: 0.35,
    bells: 0.25,
    level: 0.95,
  },
  stones: {
    id: 'stones',
    root: 57,
    scale: LYD,
    bpm: 56,
    beats: 4,
    minor: false,
    prog: [0, 1, 0, 4],
    barsPerChord: 2,
    lead: 'piano',
    alt: 'bell',
    leadOct: 1,
    fragment: true,
    motifs: [
      [
        [0, 3, 4, 7],
        [1, 1, 1, 4],
      ],
      [
        [7, 6, 3, 4],
        [1, 1, 2, 4],
      ],
    ],
    rest: 0.5,
    accomp: 'drone',
    pad: 'choir',
    padVel: 0.25,
    bells: 0.15,
    level: 0.95,
  },
  // Ravenhold Keep: a martial horn call in C minor over a soft snare and timpani
  castle: {
    id: 'castle',
    root: 60,
    scale: AEO,
    bpm: 84,
    beats: 4,
    minor: true,
    prog: [0, 5, 6, 0, 0, 3, 4, 0],
    barsPerChord: 1,
    lead: 'brass',
    alt: 'strings',
    leadOct: -1,
    motifs: [
      [
        [0, 4, 4, 5, 4, 2, 0],
        [1, 1, 0.5, 0.5, 1, 1, 3],
      ],
      [
        [4, 7, 6, 4, 2, 4],
        [1, 1.5, 0.5, 1, 1, 3],
      ],
    ],
    rest: 0.3,
    accomp: 'march',
    pad: 'strings',
    padVel: 0.4,
    bells: 0,
    level: 0.8,
  },
  // the barrow: almost nothing; a drone, a bell, the odd low note far away
  crypt: {
    id: 'crypt',
    root: 50,
    scale: AEO,
    bpm: 48,
    beats: 4,
    minor: true,
    prog: [0, 5, 0, 1],
    barsPerChord: 2,
    lead: 'piano',
    alt: 'bell',
    leadOct: -1,
    fragment: true,
    motifs: [
      [
        [0, 2, 1, -2],
        [2, 2, 2, 6],
      ],
      [
        [4, 2, 0],
        [2, 2, 8],
      ],
    ],
    rest: 0.6,
    accomp: 'drone',
    pad: 'choir',
    padVel: 0.25,
    bells: 0.2,
    level: 0.9,
  },
};
export type Region = Zone | 'crypt';
const REGION_THEME: Record<Region, string> = {
  city: 'town',
  hamlet: 'town',
  fields: 'fields',
  bandits: 'fields',
  lake: 'lake',
  forestW: 'forest',
  forestE: 'thorn',
  marsh: 'fen',
  graveyard: 'fen',
  ruins: 'fen',
  stones: 'stones',
  castle: 'castle',
  crypt: 'crypt',
};

const deg2midi = (th: Theme, d: number) => {
  const n = th.scale.length,
    o = Math.floor(d / n);
  return th.root + th.scale[((d % n) + n) % n] + 12 * o;
};

interface Ev {
  beat: number;
  deg: number;
  dur: number;
  vel: number;
  inst: Inst;
}

class ThemePlayer {
  th: Theme;
  out: GainNode; // level (combat/stinger ducking), automated only on change
  fade: GainNode; // crossfade in/out, automated once
  lastLevel = -1;
  nextBar: number;
  bar = 0;
  phraseN = 0;
  phrase: Ev[] = [];
  dead = false;
  constructor(e: Engine, th: Theme, start: number, fade: number) {
    this.th = th;
    this.out = e.ctx.createGain();
    this.out.gain.value = th.level;
    this.fade = e.ctx.createGain();
    this.fade.gain.setValueAtTime(0.0001, now());
    this.fade.gain.setValueAtTime(0.0001, start);
    this.fade.gain.linearRampToValueAtTime(1, start + fade);
    this.out.connect(this.fade).connect(e.bus.music);
    this.nextBar = start + 0.05;
    this.phraseN = Math.floor(Math.random() * 2);
  }
  get beat() {
    return 60 / this.th.bpm;
  }
  level(k: number, tau: number, t: number) {
    if (Math.abs(k - this.lastLevel) < 0.01) return;
    this.lastLevel = k;
    this.out.gain.setTargetAtTime(Math.max(0.0001, this.th.level * k), t, tau);
  }
  fadeOut(t: number, sec: number) {
    this.dead = true;
    const g = this.fade.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.0001, t + sec);
    const o = this.out,
      f = this.fade;
    this.goneAt = t + sec;
    setTimeout(
      () => {
        try {
          o.disconnect();
          f.disconnect();
        } catch {
          /* gone */
        }
      },
      (sec + 8) * 1000,
    );
  }
  goneAt = Infinity;
  update(t: number) {
    if (this.dead) return;
    while (this.nextBar < t + LOOK) {
      this.genBar(this.nextBar);
      this.nextBar += this.beat * this.th.beats;
      this.bar++;
    }
  }
  /** Plan the next 4-bar phrase: statement, varied restatement, contrast, return, with rests mixed in. */
  plan(chordDeg: number) {
    const th = this.th,
      form = ['A', 'A2', 'B', 'A3'][this.phraseN++ % 4];
    this.phrase = [];
    if (Math.random() < th.rest) {
      // a resting phrase; in sparse themes now and then a lone high note or a dyad
      if (th.fragment && Math.random() < 0.35) {
        const d = chordDeg + [0, 2, 4][Math.floor(Math.random() * 3)] + 7;
        this.phrase.push({ beat: 1 + Math.floor(Math.random() * 6), deg: d, dur: 3, vel: 0.35, inst: th.lead });
      }
      return;
    }
    const pickM = form === 'B' ? 1 + Math.floor(Math.random() * (th.motifs.length - 1)) : 0;
    let [degs, durs] = th.motifs[Math.min(pickM, th.motifs.length - 1)].map((a) => a.slice()) as [number[], number[]];
    const n = th.scale.length;
    if (form === 'A2' || form === 'A3' || Math.random() < 0.3) {
      const ops = [
        () => {
          const k = [1, 2, -1, -2, 3][Math.floor(Math.random() * 5)];
          degs = degs.map((d) => d + k);
        }, // sequence
        () => {
          const d0 = degs[0];
          degs = degs.map((d) => d0 - (d - d0));
        }, // inversion
        () => {
          degs = degs.slice(0, Math.max(3, degs.length - 2));
          durs = durs.slice(0, degs.length);
          durs[durs.length - 1] = 3;
        }, // truncation
        () => {
          durs = durs.map((x) => x * 1.5);
        }, // augmentation
        () => {
          const i = 1 + Math.floor(Math.random() * (degs.length - 2));
          if (durs[i] >= 1) {
            degs.splice(i, 0, degs[i] + 1);
            durs.splice(i, 1, durs[i] / 2, durs[i] / 2);
          }
        }, // ornament
        () => {
          const i = Math.floor(Math.random() * degs.length);
          degs[i] += Math.random() < 0.5 ? n : -n;
        }, // octave leap
      ];
      const k = form === 'A3' ? 2 : 1;
      for (let i = 0; i < k; i++) ops[Math.floor(Math.random() * ops.length)]();
    }
    // land the phrase on a chord tone
    const last = degs.length - 1,
      tones = [chordDeg, chordDeg + 2, chordDeg + 4];
    let best = degs[last],
      bd = 99;
    for (const c of tones)
      for (const o of [-n, 0, n]) {
        const d = c + o;
        if (Math.abs(d - degs[last]) < bd) {
          bd = Math.abs(d - degs[last]);
          best = d;
        }
      }
    degs[last] = best;
    const total = th.beats * 4;
    let b = th.fragment ? Math.floor(Math.random() * 3) : Math.random() < 0.3 ? th.beats - 1 : 0;
    const inst = form === 'B' && th.alt ? th.alt : th.lead;
    for (let i = 0; i < degs.length && b < total; i++) {
      const dur = Math.min(durs[i] ?? 1, total - b);
      this.phrase.push({
        beat: b,
        deg: degs[i] + th.leadOct * n,
        dur,
        vel: 0.55 + Math.random() * 0.2 - (i === 0 ? 0 : 0.05) + (durs[i] >= 2 ? 0.05 : 0),
        inst,
      });
      b += durs[i] ?? 1;
    }
  }
  genBar(t0: number) {
    const th = this.th,
      beat = this.beat,
      B = th.beats,
      out = this.out;
    const ci = Math.floor(this.bar / th.barsPerChord) % th.prog.length,
      cd = th.prog[ci];
    const chordStart = this.bar % th.barsPerChord === 0;
    const triad = [0, 2, 4].map((k) => deg2midi(th, cd + k));
    const root = triad[0] - 12;
    const hum = () => (Math.random() - 0.5) * 0.02;
    if (this.bar % 4 === 0) this.plan(cd);
    // melody
    const pb = (this.bar % 4) * B;
    for (const ev of this.phrase)
      if (ev.beat >= pb && ev.beat < pb + B) {
        note(ev.inst, t0 + (ev.beat - pb) * beat + hum(), deg2midi(th, ev.deg), ev.vel, ev.dur * beat * 0.95, out);
        // fragments: sometimes a soft octave or third under a long note, the left hand answering
        if (th.fragment && ev.dur >= 3 && Math.random() < 0.4)
          note(th.lead, t0 + (ev.beat - pb) * beat + 0.03, deg2midi(th, ev.deg - 2), ev.vel * 0.5, ev.dur * beat, out);
      }
    // pad
    if (th.pad && chordStart && th.padVel > 0) {
      const v = [root, triad[1], triad[2], triad[0] + 12].map((m) => (th.pad === 'warm' ? m - 12 : m));
      chord(th.pad, t0, v, th.padVel, th.barsPerChord * B * beat * 1.02, out);
    }
    switch (th.accomp) {
      case 'strum': {
        const bassN = this.bar % 2 === 0 ? root - 12 : deg2midi(th, cd + 4) - 24;
        note('lute', t0 + hum(), bassN, 0.55, beat, out);
        for (let k = 1; k < B; k++)
          triad.forEach((m, i) =>
            note(
              'lute',
              t0 + k * beat + i * 0.014 + hum(),
              m - 12 + (i === 0 ? 12 : 0),
              0.24 - i * 0.03,
              beat * 0.8,
              out,
            ),
          );
        break;
      }
      case 'arp': {
        const notes = [root, triad[0], triad[1], triad[2], triad[0] + 12, triad[2]];
        for (let k = 0; k < B * 2; k++)
          if (k === 0 || Math.random() < 0.8)
            note('harp', t0 + k * beat * 0.5 + hum(), notes[k % notes.length], k === 0 ? 0.45 : 0.25, beat, out);
        break;
      }
      case 'piano': {
        if (chordStart && Math.random() < 0.75) {
          note('piano', t0 + hum(), root - 12, 0.4, B * beat * 2, out);
          if (Math.random() < 0.6) note('piano', t0 + beat * 0.5 + hum(), root - 5, 0.25, B * beat * 2, out);
          if (Math.random() < 0.4) note('piano', t0 + beat * 1 + hum(), triad[1], 0.22, B * beat * 2, out);
        }
        break;
      }
      case 'march': {
        if (chordStart) hit('timpani', t0, 0.55, out, root - 12);
        for (let k = 0; k < B * 4; k++) {
          const s = k % 16;
          if (s === 4 || s === 12) hit('snare', t0 + k * beat * 0.25, 0.35, out);
          else if ((s === 14 || s === 15) && this.bar % 2 === 1) hit('snare', t0 + k * beat * 0.25, 0.18, out);
          else if (s === 0 || s === 8) hit('rim', t0 + k * beat * 0.25, 0.2, out);
        }
        break;
      }
      case 'drone': {
        if (this.bar % 4 === 0) chord('drone', t0, [th.root - 24, th.root - 17], 0.55, B * beat * 4.2, out, 2.5);
        break;
      }
    }
    if (th.bells > 0 && Math.random() < th.bells)
      note('bell', t0 + Math.floor(Math.random() * B) * beat, triad[0] + (Math.random() < 0.5 ? 0 : -12), 0.6, 4, out);
  }
}

// ---------- combat ----------
class CombatLayer {
  out: GainNode;
  boss: GainNode;
  on = false;
  ending = false;
  next = 0;
  step = 0;
  bar = 0;
  root = 45;
  scale = AEO;
  bpm = 128;
  idleT = 0;
  constructor(e: Engine) {
    this.out = e.ctx.createGain();
    this.out.gain.value = 0.0001;
    this.out.connect(e.bus.music);
    this.boss = e.ctx.createGain();
    this.boss.gain.value = 0.0001;
    this.boss.connect(this.out);
  }
  start(t: number, th: Theme) {
    if (this.on && !this.ending) return;
    this.root = 45 + ((((th.root - 45) % 12) + 12) % 12);
    if (this.root > 50) this.root -= 12;
    this.scale = th.id === 'fen' || th.id === 'crypt' ? PHR : AEO;
    this.on = true;
    this.ending = false;
    // a fight that restarts mid-cadence left next = Infinity: restart the pattern cleanly
    if (!Number.isFinite(this.next) || this.next < t) {
      this.next = t + 0.05;
      this.step = 0;
      this.bar = 0;
      hit('taiko', this.next, 1, this.out);
      hit('cymbal', this.next, 0.6, this.out);
    }
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setTargetAtTime(0.5, t, 0.25);
  }
  bossOn = false;
  setBoss(on: boolean, t: number) {
    if (on === this.bossOn) return;
    this.bossOn = on;
    this.boss.gain.setTargetAtTime(on ? 0.75 : 0.0001, t, on ? 0.4 : 1.5);
  }
  /** Combat is over: a V - I cadence with a timpani roll, then fade. */
  end(t: number) {
    if (!this.on || this.ending) return;
    this.ending = true;
    if (!Number.isFinite(this.next)) this.next = t;
    const sixteenth = 60 / this.bpm / 4;
    // finish at the next bar line
    let tb = this.next + ((16 - (this.step % 16)) % 16) * sixteenth;
    if (tb < t + 0.1) tb += sixteenth * 16;
    const r = this.root + 12,
      out = this.out;
    const beat = 60 / this.bpm;
    // V (major, borrowed) on the bar line, timpani roll into I
    for (const m of [r - 5, r - 1, r + 2]) note('brass', tb, m, 0.5, beat * 2, out);
    chord('strings', tb, [r - 17, r - 5, r - 1, r + 2], 0.6, beat * 2, out, 0.05);
    for (let i = 0; i < 8; i++) hit('timpani', tb + beat + (i * beat) / 8, 0.25 + i * 0.06, out, r - 17);
    const ti = tb + beat * 2;
    for (const m of [r - 12, r - 8, r - 5, r]) note('brass', ti, m, 0.55, beat * 3, out);
    chord('strings', ti, [r - 24, r - 12, r - 8, r - 5, r + 4], 0.7, beat * 4, out, 0.05);
    hit('taiko', ti, 0.9, out);
    hit('cymbal', ti, 0.5, out);
    hit('timpani', ti, 0.8, out, r - 24);
    this.next = Infinity;
    this.out.gain.setTargetAtTime(0.0001, ti + beat * 3, 1.2);
    this.endAt = ti + beat * 5;
  }
  endAt = 0;
  update(t: number) {
    if (this.ending && t > this.endAt) {
      this.on = false;
      this.ending = false;
      this.next = 0;
    }
    if (!this.on || this.ending) return;
    const sixteenth = 60 / this.bpm / 4,
      out = this.out,
      boss = this.boss;
    while (this.next < t + LOOK) {
      const s = this.step % 16,
        tt = this.next,
        bar = Math.floor(this.step / 16);
      const prog = [0, 0, 5, 6],
        cd = prog[bar % 4];
      const n = this.scale.length;
      const m = (d: number) => this.root + this.scale[((d % n) + n) % n] + 12 * Math.floor(d / n);
      const fill = bar % 4 === 3;
      // drums
      if (s === 0 || s === 8 || s === 10 || (s === 7 && bar % 2 === 1)) hit('taiko', tt, s === 0 ? 1 : 0.7, out);
      if (fill && s >= 12) hit('tom', tt, 0.4 + (s - 12) * 0.12, out);
      if (s === 4 || s === 12) hit('snare', tt, 0.55, out);
      if (s % 2 === 0) hit('shaker', tt, s % 4 === 2 ? 0.8 : 0.45, out);
      // ostinato: an insistent eighth-note figure in the low strings
      if (s % 2 === 0) {
        const fig = [0, 0, 7, 0, 4, 0, 5, 4][(s / 2) % 8];
        note('bass', tt, m(cd + fig), s === 0 ? 0.9 : 0.6, sixteenth * 1.6, out);
      }
      if (s === 0)
        chord(
          'strings',
          tt,
          [m(cd), m(cd + 2), m(cd + 4)].map((x) => x + 12),
          0.35,
          sixteenth * 16,
          out,
          0.15,
        );
      if (s === 0 && bar % 2 === 0) note('pizz', tt, m(cd) + 24, 0.5, 0.3, out);
      // boss: brass stabs, a choir, the timpani
      if (s === 0 || s === 6 || s === 12)
        for (const x of [m(cd), m(cd + 4)]) note('brass', tt, x, s === 0 ? 0.75 : 0.5, sixteenth * 3, boss);
      if (s === 0 && bar % 2 === 0)
        chord('choir', tt, [m(cd) + 12, m(cd + 2) + 12, m(cd + 4) + 12], 0.6, sixteenth * 32, boss, 0.4);
      if (s === 0) hit('timpani', tt, 0.7, boss, m(cd) - 12);
      if (fill && s >= 8) hit('taiko', tt, 0.35 + (s - 8) * 0.05, boss);
      this.step++;
      this.next += sixteenth;
    }
  }
}

// ---------- stingers ----------
export type Stinger = 'discovery' | 'shrine' | 'levelUp' | 'quest' | 'chest' | 'victory' | 'death' | 'secret' | 'rest';
function stingerNotes(kind: Stinger, t: number, majorRoot: number, dest: AudioNode) {
  const r = majorRoot;
  switch (kind) {
    case 'discovery':
    case 'shrine': {
      chord('warm', t, [r - 12, r - 5, r + 2, r + 4], 0.55, 3, dest, 0.8);
      [r - 12, r - 5, r + 2, r + 4, r + 7, r + 14].forEach((m, i) =>
        note('piano', t + i * 0.13, m, 0.6 - i * 0.04, 3, dest),
      );
      [r + 26, r + 24, r + 19, r + 16].forEach((m, i) => note('harp', t + 1 + i * 0.1, m, 0.35, 1, dest));
      note('bell', t + 0.7, r + 12, 0.45, 3, dest);
      if (kind === 'shrine') chord('choir', t + 0.4, [r, r + 4, r + 7, r + 11], 0.5, 3, dest, 1);
      return 4.5;
    }
    case 'rest': {
      // waking by the fire: a lullaby phrase in 3/4 on the harp, a soft piano under it, a warm pad (I - IV - I)
      const b = 0.42;
      const mel: [number, number, number][] = [
        [0, 7, 1],
        [1, 4, 1],
        [2, 7, 1],
        [3, 9, 1],
        [4, 7, 1],
        [5, 4, 1],
        [6, 2, 1],
        [7, 4, 1],
        [8, 0, 3],
      ];
      mel.forEach(([at, d, len], i) =>
        note(
          'harp',
          t + at * b + (i % 3 ? 0.01 : 0),
          r + 12 + d,
          (i % 3 === 0 ? 0.36 : 0.28) * (i === 8 ? 1.1 : 1),
          len * b,
          dest,
        ),
      );
      note('piano', t, r - 12, 0.3, 3 * b, dest);
      note('piano', t + b, r - 5, 0.18, 2 * b, dest);
      note('piano', t + 3 * b, r - 7, 0.28, 3 * b, dest);
      note('piano', t + 4 * b, r, 0.16, 2 * b, dest);
      note('piano', t + 6 * b, r - 12, 0.28, 2 * b, dest);
      note('piano', t + 7 * b, r - 8, 0.15, b, dest);
      note('piano', t + 8 * b, r - 12, 0.3, 4, dest);
      note('piano', t + 8 * b + 0.04, r - 5, 0.2, 4, dest);
      note('piano', t + 8 * b + 0.08, r + 4, 0.18, 4, dest);
      chord('warm', t, [r - 12, r - 5, r + 4], 0.45, 3 * b, dest, 0.6);
      chord('warm', t + 3 * b, [r - 7, r, r + 5], 0.4, 3 * b, dest, 0.4);
      chord('warm', t + 6 * b, [r - 12, r - 5, r + 4], 0.45, 3 * b + 1.5, dest, 0.4);
      note('bell', t + 8 * b + 0.3, r + 24, 0.22, 3, dest);
      return 5;
    }
    case 'secret':
      [r + 12, r + 16, r + 19, r + 23, r + 24].forEach((m, i) => note('harp', t + i * 0.08, m, 0.4, 1, dest));
      note('bell', t + 0.4, r + 24, 0.3, 2, dest);
      return 2;
    case 'levelUp': {
      const sc = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
      sc.forEach((s, i) => note('harp', t + i * 0.04, r - 5 + s, 0.35 + i * 0.02, 1.2, dest));
      const tc = t + 0.5;
      for (const m of [r - 12, r - 5, r, r + 4, r + 7]) note('brass', tc, m, 0.6, 1.5, dest);
      chord('strings', tc, [r - 24, r - 12, r + 4, r + 7, r + 12], 0.7, 1.8, dest, 0.1);
      hit('timpani', tc, 0.8, dest, r - 24);
      hit('cymbal', tc, 0.35, dest);
      note('bell', tc + 0.05, r + 24, 0.35, 3, dest);
      note('bell', tc + 0.2, r + 19, 0.25, 3, dest);
      return 3.2;
    }
    case 'quest': {
      const p = [
        [0, r - 5, 0.14],
        [0.17, r - 5, 0.14],
        [0.34, r - 5, 0.14],
        [0.52, r, 1.6],
      ] as const;
      for (const [d, m, len] of p) {
        note('brass', t + d, m, 0.65, len, dest);
        note('brass', t + d, m - 12, 0.4, len, dest);
      }
      chord('strings', t, [r - 19, r - 15, r - 12], 0.5, 0.5, dest, 0.05);
      chord('strings', t + 0.52, [r - 24, r - 12, r - 8, r - 5, r + 4], 0.7, 2, dest, 0.08);
      hit('timpani', t + 0.52, 0.8, dest, r - 24);
      hit('swell', t + 0.52, 0.8, dest);
      [r, r + 4, r + 7, r + 12, r + 16, r + 19].forEach((m, i) => note('harp', t + 0.9 + i * 0.07, m, 0.35, 1, dest));
      return 3.2;
    }
    case 'chest': {
      [r, r + 4, r + 7, r + 11, r + 12, r + 16, r + 19, r + 23, r + 24].forEach((m, i) =>
        note('harp', t + i * 0.055, m, 0.35 + i * 0.03, 1.5, dest),
      );
      chord('warm', t, [r - 12, r - 5, r + 4, r + 11], 0.45, 1.8, dest, 0.3);
      note('bell', t + 0.55, r + 24, 0.4, 3, dest);
      note('piano', t + 0.55, r + 12, 0.45, 2, dest);
      note('piano', t + 0.55, r + 16, 0.35, 2, dest);
      return 2.6;
    }
    case 'victory': {
      for (let i = 0; i < 14; i++) hit('timpani', t + i * (0.11 - i * 0.004), 0.2 + i * 0.05, dest, r - 24);
      hit('swell', t + 1.2, 1, dest);
      const t1 = t + 1.2;
      const line: [number, number, number][] = [
        [0, r, 0.18],
        [0.2, r + 4, 0.18],
        [0.4, r + 7, 0.18],
        [0.6, r + 12, 1],
      ];
      for (const [d, m, len] of line) {
        note('brass', t1 + d, m, 0.7, len, dest);
        note('brass', t1 + d, m - 12, 0.5, len, dest);
      }
      hit('taiko', t1, 1, dest);
      hit('cymbal', t1, 0.5, dest);
      chord('strings', t1, [r - 24, r - 12, r - 5, r + 4], 0.7, 1.5, dest, 0.05);
      const t2 = t1 + 1.7; // bVI - bVII - I
      for (const [d, ch] of [
        [0, [r - 4, r, r + 3]],
        [0.45, [r - 2, r + 2, r + 5]],
        [0.9, [r, r + 4, r + 7, r + 12]],
      ] as const) {
        for (const m of ch) note('brass', t2 + d, m, 0.65, d === 0.9 ? 2.8 : 0.4, dest);
        hit('timpani', t2 + d, 0.7, dest, d === 0.9 ? r - 24 : ch[0] - 24);
      }
      const t3 = t2 + 0.9;
      chord('strings', t3, [r - 24, r - 12, r - 5, r + 4, r + 7, r + 12], 0.8, 3, dest, 0.05);
      chord('choir', t3, [r, r + 4, r + 7], 0.6, 3, dest, 0.3);
      hit('cymbal', t3, 0.7, dest);
      hit('taiko', t3, 1, dest);
      note('bell', t3, r + 24, 0.5, 4, dest);
      [0, 4, 7, 12, 16, 19, 24, 28].forEach((s, i) => note('harp', t3 + 0.1 + i * 0.05, r + s, 0.35, 1.5, dest));
      return 7.5;
    }
    case 'death': {
      const m = r - 3; // relative minor feeling, low and slow
      chord('strings', t, [m - 24, m - 17, m - 12, m - 9], 0.8, 4, dest, 1.2);
      hit('gong', t, 0.9, dest, m - 24);
      [m + 7, m + 3, m + 2, m].forEach((x, i) => note('piano', t + 0.9 + i * 0.95, x, 0.5 - i * 0.05, 3, dest));
      chord('choir', t + 1, [m - 12, m - 5, m], 0.4, 3, dest, 1.5);
      return 7;
    }
  }
}

// ---------- the director ----------
export class Music {
  e: Engine;
  on = true;
  theme: ThemePlayer | null = null;
  old: ThemePlayer[] = [];
  combat: CombatLayer;
  combatK = 0;
  combatHold = 0;
  boss = false;
  region: Region | null = null;
  regionOverride: Region | null = null;
  cand: Region | null = null;
  candT = 0;
  silentUntil = 0;
  stingUntil = 0;
  seen = new Set<string>();
  started = 0;
  constructor(e: Engine) {
    this.e = e;
    this.combat = new CombatLayer(e);
    this.started = now();
  }
  currentRegion(dark: boolean): Region {
    if (this.regionOverride) return this.regionOverride;
    if (listener.set) return inCrypt(listener.x, listener.z) ? 'crypt' : zoneAt(listener.x, listener.z);
    return dark ? 'marsh' : 'fields';
  }
  update(dt: number, combat: boolean, dark: boolean) {
    const t = now();
    // region with hysteresis: a new region must hold for a second before the music follows
    const r = this.currentRegion(dark);
    if (r !== this.cand) {
      this.cand = r;
      this.candT = 0;
    }
    this.candT += dt;
    const themeId = REGION_THEME[r];
    if ((!this.theme || (this.candT > 1 && themeId !== this.theme.th.id)) && t >= this.silentUntil) {
      this.region = r;
      const first = !this.theme;
      if (this.theme) {
        this.theme.fadeOut(t, 4);
        this.old.push(this.theme);
      }
      this.theme = new ThemePlayer(this.e, THEMES[themeId], t + (first ? 1.5 : 1.2), first ? 5 : 4);
    }
    this.old = this.old.filter((p) => t < p.goneAt + 6);
    // combat: in fast, out with a cadence after a short grace period
    if (combat) {
      this.combatHold = 2.2;
      if (this.theme && t >= this.silentUntil) this.combat.start(t, this.theme.th);
    } else this.combatHold -= dt;
    if (!combat && this.combatHold <= 0 && this.combat.on) this.combat.end(t);
    this.combatK += ((this.combat.on && !this.combat.ending ? 1 : 0) - this.combatK) * Math.min(1, dt * 1.5);
    this.combat.setBoss(this.boss && this.combat.on && !this.combat.ending, t);
    this.combat.update(t);
    if (this.theme) {
      const quiet = t < this.silentUntil ? 0 : t < this.stingUntil ? 0.25 : 1;
      this.theme.level(Math.min(quiet, 1 - this.combatK * 0.85), 0.4, t);
      this.theme.update(t);
    }
  }
  stinger(kind: Stinger) {
    const t = now() + 0.04;
    const th = this.theme?.th ?? THEMES.fields;
    // stingers sit in the region's key, major for rewards
    const pc = th.root % 12,
      r = 60 + (pc > 6 ? pc - 12 : pc);
    const len = stingerNotes(kind, t, r, this.e.bus.stinger) ?? 3;
    this.stingUntil = Math.max(this.stingUntil, t + len * 0.8);
    if (kind === 'death') {
      this.silentUntil = t + 9;
      this.combat.end(t);
    }
    if (kind === 'victory') {
      this.combat.out.gain.setTargetAtTime(0.0001, t, 0.3);
      this.combat.on = false;
      this.combat.ending = false;
      this.combat.next = 0;
    }
  }
  /** A stinger the first time a region is entered this session. */
  discover(region: string, kind: Stinger = 'discovery') {
    if (this.seen.has(region)) return false;
    this.seen.add(region);
    if (now() - this.started < 3) return false; // not for the place you load into
    this.stinger(kind);
    return true;
  }
}
