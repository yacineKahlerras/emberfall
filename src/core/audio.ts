// Emberfall's sound: everything is synthesized, nothing is downloaded.
//   audioDsp.ts     pure sample recipes (foley, creatures, instruments, reverb IR), rendered once and cached
//   audioEngine.ts  context, mix buses, compressor/limiter, shared convolution reverb, voice pool, 3D listener
//   music.ts        adaptive score: region themes, combat and boss layers, stingers
//   ambience.ts     biome beds and incidental sounds
//   surface.ts      what is underfoot, for footsteps
// This file is the public face: sfx, music, ambience, volume, plus footsteps, dialogue voices and 3D helpers.
import * as D from './audio/dsp';
import {
  currentEngine,
  buildEngine,
  cachedBuffer,
  duck,
  attackDecayEnvelope,
  jitter,
  listener,
  playNoise,
  now,
  pickVariant,
  playBuffer,
  prewarmBuffers,
  randomBetween,
  setEngine,
  spatialize,
  playTone,
  updateDuck,
  createVoice as mkVoice,
  withEngine,
  withPosition,
  type MixCategory,
  type Engine,
  type Vec,
  type Voice,
} from './audio/engine';
import { MusicDirector, playNote, playChord, prewarmNote, drumPrewarmJobs, type StingerKind, type Region } from './audio/music';
import { Ambience, type Biome } from './audio/ambience';
import { surfaceAt, addSurface, waterDepthAt, type Surface } from './surface';
import { windWeather } from '../world/wind'; // read-only: the weather's windy/storm levels

export type { Biome, Surface, StingerKind, Region, Vec };
export { surfaceAt, addSurface, waterDepthAt };

let ctx: AudioContext | null = null;
let musicDir: MusicDirector | null = null;
let amb: Ambience | null = null;
let musicOn = true;

/** Player volume settings, 0..1 each (the pause menu sets these). */
export const volume = {
  master: 1,
  music: 1,
  set(m: number, mu: number) {
    this.master = m;
    this.music = mu;
    applyVolume(0.08);
  },
};
function applyVolume(tau: number) {
  if (!currentEngine) return;
  const t = now();
  currentEngine.out.gain.setTargetAtTime(volume.master * volume.master, t, tau);
  currentEngine.bus.music.gain.setTargetAtTime(
    musicOn ? Math.max(0.0001, 0.8 * volume.music * volume.music) : 0.0001,
    t,
    musicOn ? tau * 3 : 0.4,
  );
  currentEngine.bus.stinger.gain.setTargetAtTime(Math.max(0.0001, 0.85 * volume.music * volume.music), t, tau);
}

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  ctx = new AudioContext({ latencyHint: 'interactive' });
  const e = buildEngine(ctx);
  setEngine(e);
  e.out.gain.value = volume.master * volume.master;
  // the score swells in
  e.bus.music.gain.setValueAtTime(0.0001, ctx.currentTime);
  e.bus.music.gain.linearRampToValueAtTime(Math.max(0.0001, 0.8 * volume.music * volume.music), ctx.currentTime + 4);
  e.bus.stinger.gain.value = 0.85 * volume.music * volume.music;
  musicDir = new MusicDirector(e);
  amb = new Ambience(e);
  warm();
}

/** Pre-render the sounds that play first and most, in idle slices. */
function warm() {
  const jobs: (() => void)[] = [];
  for (const s of ['grass', 'dirt', 'stone', 'wood', 'water', 'crypt'] as Surface[])
    for (let i = 0; i < 6; i++) jobs.push(() => stepBuf(s, i));
  for (let i = 0; i < 4; i++)
    jobs.push(
      () => whooshBuf('blade', i),
      () => whooshBuf('cloth', i),
      () => impactBuf('flesh', i, false),
      () => impactBuf('metal', i, false),
      () => coinBuf(i),
    );
  for (let i = 0; i < 3; i++)
    jobs.push(
      () => impactBuf('flesh', i, true),
      () => impactBuf('bone', i, false),
      () => impactBuf('slime', i, false),
      () => impactBuf('shield', i, false),
      () => gruntBuf('hurt', i),
    );
  for (const m of [36, 48, 57, 60, 63, 66, 69, 72, 75, 78, 84]) jobs.push(() => prewarmNote('piano', m));
  for (const m of [36, 48, 60, 72, 84])
    jobs.push(
      () => prewarmNote('harp', m),
      () => prewarmNote('lute', m),
    );
  jobs.push(...drumPrewarmJobs());
  for (let i = 0; i < 3; i++)
    jobs.push(
      () => cachedBuffer(`sfx:ring:${i}`, (sr) => D.ring(sr, i + 1)),
      () => cachedBuffer(`sfx:glint:${i}`, (sr) => D.ring(sr, i + 11, 2900)),
      () => cachedBuffer(`sfx:glintR:${i}`, (sr) => D.ring(sr, i + 21, 830)),
      () => cachedBuffer(`sfx:ash:${i}`, (sr) => D.ash(sr, i + 1)),
      () => cachedBuffer(`sfx:gulp:${i}`, (sr) => D.gulp(sr, i + 1)),
      () => cachedBuffer(`sfx:creak:${i}`, (sr) => D.creak(sr, i + 1, 0.55, 1)),
      () => impactBuf('wood', i, false),
      () => impactBuf('wood', i, true),
      () => cachedBuffer(`sfx:fire:${i}`, (sr) => D.fireWhoosh(sr, i + 1)),
      () => cachedBuffer(`sfx:bark:${i}`, (sr) => D.bark(sr, i + 1), 24000),
    );
  for (let i = 0; i < 2; i++)
    jobs.push(
      () => cachedBuffer(`sfx:slam:${i}`, (sr) => D.slam(sr, i + 1)),
      () => cachedBuffer(`sfx:boom:${i}`, (sr) => D.boom(sr, i + 1)),
      () => gruntBuf('death', i),
      () => cachedBuffer(`sfx:roar:${i}`, (sr) => D.roar(sr, i + 1), 24000),
      () => cachedBuffer(`sfx:howl:${i}`, (sr) => D.howl(sr, i + 1), 24000),
    );
  for (let i = 0; i < 4; i++)
    jobs.push(
      () => whooshBuf('heavy', i),
      () => whooshBuf('arrow', i),
    );
  jobs.push(tinkBuf, rushBuf);
  for (let i = 0; i < 4; i++)
    jobs.push(
      () => potBuf(i),
      () => splBuf(false, i),
      () => splBuf(true, i),
      () => grassBuf(i),
      () => debBuf(false, i),
      () => debBuf(true, i),
    );
  for (let i = 0; i < 6; i++) jobs.push(() => wadeBuf(i));
  for (let i = 0; i < 4; i++)
    jobs.push(
      () => strokeBuf(false, i),
      () => strokeBuf(true, i),
      () => ledgeBuf(true, i),
      () => ledgeBuf(false, i),
      () => crackleBuf(false, i),
    );
  for (let i = 0; i < 3; i++)
    jobs.push(
      () => plungeBuf(i),
      () => effortBuf(i),
      () => cawBuf(i),
      () => flapBuf(i),
      () => crackleBuf(true, i),
    );
  for (let i = 0; i < 2; i++) jobs.push(() => whinnyBuf(i));
  jobs.push(
    fireLoopBuf,
    () => crackBuf(0),
    () => crackBuf(1),
  );
  prewarmBuffers(jobs);
}

// ---------- 3D ----------
/** Call every frame with the camera position and its yaw (game/camera.ts cam.yaw: forward = (sin yaw, 0, cos yaw)). */
export function setListener(pos: Vec, yaw: number) {
  listener.x = pos.x;
  listener.y = pos.y ?? 0;
  listener.z = pos.z;
  listener.yaw = yaw;
  listener.set = true;
}
/** Play any sfx at a world position: distance attenuation, air absorption, pan relative to the camera. */
export function sfx3d<K extends keyof typeof sfx>(name: K, pos: Vec, ...args: Parameters<(typeof sfx)[K]>) {
  withPosition(pos, () => (sfx[name] as (...a: unknown[]) => void)(...args));
}

// ---------- cached sample banks ----------
const stepBuf = (s: Surface, i: number) => cachedBuffer(`sfx:step:${s}:${i}`, (sr) => D.footstep(sr, s, i + 1));
const whooshBuf = (k: 'blade' | 'cloth' | 'heavy' | 'arrow', i: number) =>
  cachedBuffer(`sfx:whoosh:${k}:${i}`, (sr) => D.whoosh(sr, k, i + 1));
const impactBuf = (m: D.Material, i: number, heavy: boolean) =>
  cachedBuffer(`sfx:${m}:${i}:${heavy ? 1 : 0}`, (sr) => D.impact(sr, m, i, heavy));
const coinBuf = (i: number) => cachedBuffer(`sfx:coin:${i}`, (sr) => D.coin(sr, i + 1));
const gruntBuf = (k: 'hurt' | 'death', i: number) => cachedBuffer(`sfx:${k}:${i}`, (sr) => D.grunt(sr, i + 1, k));
const tinkBuf = () => cachedBuffer('sfx:tink', (sr) => D.tink(sr, 2093, 1)); // C7, pitched by rate
const potBuf = (i: number) => cachedBuffer(`sfx:pot:${i}`, (sr) => D.pottery(sr, i + 1));
const splBuf = (barrel: boolean, i: number) =>
  cachedBuffer(`sfx:spl:${barrel ? 'b' : 'c'}:${i}`, (sr) => D.splinter(sr, i + 1, barrel));
const debBuf = (clay: boolean, i: number) =>
  cachedBuffer(`sfx:deb:${clay ? 'c' : 'w'}:${i}`, (sr) => D.debrisTick(sr, i + 1, clay));
const grassBuf = (i: number) => cachedBuffer(`sfx:grass:${i}`, (sr) => D.grassSwish(sr, i + 1));
const wadeBuf = (i: number) => cachedBuffer(`sfx:wade:${i}`, (sr) => D.wade(sr, i + 1));
const rushBuf = () => cachedBuffer('sfx:rush', (sr) => D.rushLoop(sr, 1, 3));
const strokeBuf = (kick: boolean, i: number) =>
  cachedBuffer(`sfx:stroke:${kick ? 'k' : 'p'}:${i}`, (sr) => D.swimStroke(sr, i + 1, kick));
const plungeBuf = (i: number) => cachedBuffer(`sfx:plunge:${i}`, (sr) => D.plunge(sr, i + 1));
const ledgeBuf = (stone: boolean, i: number) =>
  cachedBuffer(`sfx:ledge:${stone ? 's' : 'w'}:${i}`, (sr) => D.ledgeGrab(sr, i + 1, stone));
const effortBuf = (i: number) => cachedBuffer(`sfx:effort:${i}`, (sr) => D.effort(sr, i + 1), 24000);
const cawBuf = (i: number) => cachedBuffer(`amb:caw:${i}`, (sr) => D.caw(sr, i + 1), 24000); // shared with the ambience crows
const flapBuf = (i: number) => cachedBuffer(`sfx:flaps:${i}`, (sr) => D.wingFlaps(sr, i + 1, 6 + i));
const whinnyBuf = (i: number) => cachedBuffer(`sfx:whinny:${i}`, (sr) => D.whinny(sr, i + 1), 24000);
const snortBuf = (i: number) => cachedBuffer(`sfx:snort:${i}`, (sr) => D.snort(sr, i + 1));
const crackleBuf = (big: boolean, i: number) =>
  cachedBuffer(`sfx:crackle:${big ? 'b' : 's'}:${i}`, (sr) => D.fireCrackle(sr, i + 1, big));
const crackBuf = (i: number) => cachedBuffer(`sfx:tcrack:${i}`, (sr) => D.thunderCrack(sr, i + 1));
const brownLoop = () => cachedBuffer('amb:brown', (sr) => D.noiseLoop(sr, 'brown'.length * 7, 'brown', 5), 32000); // the ambience's own brown bed
const fireLoopBuf = () => cachedBuffer('amb:fireLoop', (sr) => D.fireLoop(sr, 1, 6), 32000);
const noiseW = () => cachedBuffer('noise:white', (sr) => D.noiseLoop(sr, 3, 'white', 2));
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

interface PlayOpts {
  gain?: number;
  rate?: number;
  send?: number;
  cat?: MixCategory;
  delay?: number;
  filter?: { type: BiquadFilterType; f: number; q?: number };
  dur?: number;
  pan?: number;
}
/** One-shot of a cached buffer, with its own voice. */
function play(b: AudioBuffer, o: PlayOpts = {}) {
  const v = mkVoice({ cat: o.cat ?? 'sfx', gain: o.gain ?? 1, send: o.send ?? 0.12, pan: o.pan });
  if (v) playBuffer(v, b, { t: now() + (o.delay ?? 0), rate: o.rate ?? 1, filter: o.filter, dur: o.dur });
  return v;
}
/** A fresh variant each call (never the same twice in a row), with pitch and level jitter. */
function variant(
  name: string,
  n: number,
  get: (i: number) => AudioBuffer,
  o: PlayOpts & { pj?: number; gj?: number } = {},
) {
  const i = pickVariant(name, n);
  return play(get(i), { ...o, rate: (o.rate ?? 1) * jitter(o.pj ?? 0.05), gain: (o.gain ?? 1) * jitter(o.gj ?? 0.12) });
}
/** A short live voice for oscillator/noise one-offs. */
const V = (gain = 1, send = 0.12, cat: MixCategory = 'sfx') => mkVoice({ cat, gain, send });

let coinStreak = 0,
  coinT = 0,
  lastSurface: Surface = 'grass',
  alertT = -9,
  glintT = -9;
let debrisT = -9,
  grassT = -9,
  grassTire = 0,
  doorT = -9,
  readyT = -9;
/** Rate limiting: true if `last` was less than `gap` seconds ago (a clock that went backwards, as in offline renders, never counts). */
const recent = (t: number, last: number, gap: number) => t >= last && t - last < gap;
const sinceStart = () => now();

/** A note on the stinger bus (sfx that are little bits of music). */
const mnote = (inst: Parameters<typeof playNote>[0], delay: number, midi: number, vel: number, dur = 1) => {
  if (currentEngine) playNote(inst, now() + delay, midi, vel, dur, currentEngine.bus.stinger);
};

export const sfx = {
  /** Sword swing; pitch varies per combo hit (callers pass 1, 1.1, 1.2...). Low pitch = heavy swing. */
  swoosh: (pitch = 1) => {
    if (pitch < 0.75) variant('whooshH', 4, (i) => whooshBuf('heavy', i), { rate: pitch * 1.3, gain: 0.4, send: 0.1 });
    else variant('whooshB', 4, (i) => whooshBuf('blade', i), { rate: pitch, gain: 0.3, send: 0.08, pj: 0.04 });
  },
  /** A blow on flesh (default material). */
  hit: (heavy = false) => sfx.impact('flesh', heavy),
  /** Material-aware impact: flesh, bone (skeletons), metal (armour, wraiths), slime, wood (crates, treants), shield. */
  impact: (mat: D.Material, heavy = false) => {
    const n = mat === 'flesh' || mat === 'metal' ? 4 : 3;
    variant(
      `imp:${mat}:${heavy}`,
      n,
      (i) => impactBuf(mat, i, heavy && (mat === 'flesh' || mat === 'metal' || mat === 'wood')),
      {
        gain: (heavy ? 0.95 : 0.75) * (mat === 'metal' ? 0.7 : 1),
        send: mat === 'metal' ? 0.25 : 0.1,
        pj: 0.07,
        rate: heavy ? 0.9 : 1,
      },
    );
    // weight under the strike for flesh and wood
    if (heavy && (mat === 'flesh' || mat === 'wood')) {
      const v = V(0.5, 0);
      if (v) playTone(v, 'sine', 90, 38, 0.18, 0.7);
    }
    if (heavy) duck(0.25, 0.25);
  },
  clang: () => sfx.impact('metal'),
  hurt: () => {
    variant('hurt', 3, (i) => gruntBuf('hurt', i), { gain: 0.45, send: 0.05, pj: 0.06 });
    variant('hurtBody', 4, (i) => impactBuf('flesh', i, false), { gain: 0.6, rate: 0.75 });
  },
  squish: () => sfx.impact('slime'),
  slam: () => {
    variant('slam', 2, (i) => cachedBuffer(`sfx:slam:${i}`, (sr) => D.slam(sr, i + 1)), {
      gain: 1,
      send: 0.3,
      pj: 0.06,
    });
    duck(0.5, 0.6);
  },
  /** Dodge roll: a cloth whoosh, then the body meeting the ground. */
  roll: () => {
    variant('roll', 4, (i) => whooshBuf('cloth', i), { gain: 0.3, send: 0.05 });
    variant('rollLand', 6, (i) => stepBuf(lastSurface, i), { gain: 0.35, rate: 0.7, delay: 0.32 });
  },
  break: () => {
    sfx.impact('wood', true);
    variant('breakDeb', 2, (i) => cachedBuffer(`sfx:slam:${i}`, (sr) => D.slam(sr, i + 1)), { gain: 0.25, rate: 1.8 });
  },
  /** A crate (or a barrel) smashed: the crunch of the box, fibres splintering, planks or staves clattering down. */
  splinter: (barrel = false) => {
    variant(`spl:${barrel}`, 4, (i) => splBuf(barrel, i), { gain: barrel ? 0.75 : 0.7, send: 0.14, pj: 0.06, gj: 0.1 });
    const v = V(0.4, 0);
    if (v) playTone(v, 'sine', barrel ? 85 : 105, 42, 0.14, 0.6);
    duck(0.2, 0.25);
  },
  /** A clay pot shattering: a hollow knock, bright ceramic clinks and a scatter of shards. */
  shatter: () => {
    variant('pot', 4, potBuf, { gain: 0.55, send: 0.16, pj: 0.05, gj: 0.1 });
    const v = V(0.25, 0);
    if (v) playTone(v, 'sine', 150, 75, 0.06, 0.5);
  },
  /** One piece of debris landing (clay: a potsherd). Meant to be rare and quiet; rate-limited. */
  debris: (clay = false) => {
    const t = now();
    if (recent(t, debrisT, 0.09)) return;
    debrisT = t;
    variant(`deb:${clay}`, 4, (i) => debBuf(clay, i), { gain: clay ? 0.07 : 0.09, send: 0.04, pj: 0.12, gj: 0.3 });
  },
  /** A sword sweeping through standing grass. k 0..1: how much was cut. Tires off when it repeats swing after swing. */
  grassCut: (k = 1) => {
    const t = now(),
      gap = t < grassT ? 9 : t - grassT;
    if (gap < 0.08) return;
    grassTire = Math.max(0, grassTire - gap * 0.5) + 0.25; // a long run of swings settles back to a whisper
    grassT = t;
    const tire = 1 - 0.45 * Math.min(1, Math.max(0, grassTire - 0.25));
    variant('grass', 4, grassBuf, {
      gain: 0.085 * (0.55 + 0.45 * Math.min(1, k)) * tire,
      rate: 0.95,
      pj: 0.08,
      gj: 0.15,
      send: 0.04,
      filter: { type: 'lowpass', f: 5200 + Math.random() * 1500 },
    });
  },
  /** One stride through water. depth in metres (0..~1.4); weight as for footsteps. */
  wade: (depth = 0.3, weight = 0.6) => {
    const d = Math.min(1, Math.max(0, depth / 0.8)),
      w = Math.max(0.1, Math.min(1.5, weight));
    variant('wade', 6, wadeBuf, {
      gain: (0.085 + 0.08 * d) * (0.45 + 0.55 * w),
      rate: (1.12 - 0.25 * d) * (w > 1.2 ? 0.82 : 1),
      pj: 0.07,
      gj: 0.15,
      send: 0.06,
      filter: { type: 'lowpass', f: 5500 - 2600 * d },
    });
    // ankle deep: still some of the foot meeting the bottom
    if (d < 0.4)
      variant('step:water', 6, (i) => stepBuf('water', i), {
        gain: 0.14 * (0.45 + 0.55 * Math.min(w, 1.2)) * (1 - d * 2.2),
        pj: 0.06,
      });
  },
  /**
   * One swimming stroke. kick=false: the arms' pull, a soft draw of water; kick=true: the lighter swish of the legs.
   * k 0..1: effort (idle treading ~0.3, swimming ~0.75, fast 1).
   */
  swimStroke: (kick = false, k = 0.75) => {
    const e = 0.55 + 0.45 * Math.min(1, Math.max(0, k));
    variant(`stroke:${kick}`, 4, (i) => strokeBuf(kick, i), {
      gain: (kick ? 0.08 : 0.105) * e,
      rate: (kick ? 1.05 : 0.97) * (1.06 - 0.1 * e),
      pj: 0.06,
      gj: 0.15,
      send: 0.05,
      filter: { type: 'lowpass', f: 3200 + 3000 * e },
    });
  },
  /** Falling or jumping into deep water. k 0..1: impact speed (0 = slipping in, 1 = a long drop). */
  plunge: (k = 0.5) => {
    const w = Math.min(1, Math.max(0, k));
    variant('plunge', 3, plungeBuf, {
      gain: 0.15 + 0.21 * w,
      rate: 1.12 - 0.22 * w,
      pj: 0.04,
      gj: 0.08,
      send: 0.08 + 0.06 * w,
      filter: { type: 'lowpass', f: 3800 + 5000 * w },
    });
    if (w > 0.45) {
      const v = V(0.3 * w, 0);
      if (v) playTone(v, 'sine', 95, 42, 0.2, 0.6);
    }
    if (w > 0.6) duck(0.2 * w, 0.4);
  },
  /** Setting off up a ledge: a short rustle of cloth and kit (pair with ledgeGrab when the hands land). */
  mantle: () => variant('mantle', 4, (i) => whooshBuf('cloth', i), { gain: 0.14, rate: 1.25, send: 0.03 }),
  /** Hands landing on a ledge: a slap and a scrape on the edge (stone, or planks for 'wood'), and a short effort breath as he hauls up. */
  ledgeGrab: (surface?: Surface) => {
    const stone = surface !== 'wood';
    variant(`ledge:${stone}`, 4, (i) => ledgeBuf(stone, i), {
      gain: 0.24,
      pj: 0.05,
      gj: 0.12,
      send: stone ? 0.08 : 0.05,
    });
    variant('effort', 3, effortBuf, {
      cat: 'voice',
      gain: 0.11,
      delay: 0.05,
      pj: 0.04,
      gj: 0.12,
      send: 0.03,
      filter: { type: 'lowpass', f: 3800 },
    });
  },
  /** A crow's call (n caws in a run). Meant for sfx3d at the bird. */
  caw: (n = 1) => {
    for (let i = 0; i < Math.max(1, n); i++)
      variant('caw', 3, cawBuf, {
        gain: 0.3 * (i ? 0.85 : 1),
        delay: i * randomBetween(0.38, 0.52),
        rate: randomBetween(0.94, 1.04),
        pj: 0,
        send: 0.35,
      });
  },
  /** A crow (or `birds` of them) bursting off a perch: wing-beats, and a couple of alarmed caws. Meant for sfx3d. */
  crowFlush: (birds = 1) => {
    const n = Math.max(1, Math.min(3, birds));
    for (let i = 0; i < n; i++)
      variant('flaps', 3, flapBuf, {
        gain: 0.15 * (i ? 0.7 : 1),
        delay: i ? randomBetween(0.05, 0.35) : 0,
        pj: 0.08,
        gj: 0.15,
        send: 0.12,
        filter: { type: 'lowpass', f: 5000 },
      });
    const c = 1 + (Math.random() < 0.6 ? 1 : 0);
    for (let i = 0; i < c; i++)
      variant('caw', 3, cawBuf, {
        gain: 0.2 * (i ? 0.8 : 1),
        delay: randomBetween(0.12, 0.25) + i * randomBetween(0.35, 0.5),
        rate: randomBetween(1.0, 1.1),
        pj: 0,
        send: 0.3,
      });
  },
  /** A horse's short whinny, then a breath: refusing, startled, impatient. */
  whinny: () => {
    variant('whinny', 2, whinnyBuf, { gain: 0.3, send: 0.25, pj: 0.04, gj: 0.08 });
    variant('snort', 3, snortBuf, { gain: 0.22, delay: 0.85 + Math.random() * 0.15 });
  },
  /** A campfire crackle: sap popping, a log settling (big: a log shifting, with a soft fwump). Meant for sfx3d at the fire. */
  crackle: (big = false) => {
    variant(`crackle:${big}`, big ? 3 : 4, (i) => crackleBuf(big, i), {
      gain: big ? 0.19 : 0.18,
      pj: 0.08,
      gj: 0.2,
      send: 0.12,
    });
  },
  /**
   * Thunder from a lightning strike, timed by the caller to arrive after the flash (world/lightning.ts).
   * distance in metres (~140 near to ~3000 in-cloud), loudness 0..1. Near: a sharp tearing crack, then a
   * heavy rumble; far: a low, slow, long roll. Heard dull and far underground (ambience.rainMuffled).
   */
  thunder: (distance = 800, loudness = 0.7) => {
    if (!currentEngine || !Number.isFinite(distance) || !Number.isFinite(loudness)) return;
    const k = Math.min(1, Math.max(0, loudness)),
      near = Math.min(1, Math.max(0, 1 - (distance - 150) / 900));
    const muffled = ambience.rainMuffled,
      t = now() + 0.02,
      pan = randomBetween(-0.6, 0.6);
    // the crack, for strikes close enough to hear the channel tear
    if (near > 0.2) {
      const v = mkVoice({ cat: 'amb', gain: (muffled ? 0.2 : 0.5) * k * near, pan, send: 0.5, pos: null });
      if (v)
        playBuffer(v, crackBuf(pickVariant('tcrack', 2)), {
          t,
          rate: jitter(0.06) * (0.85 + 0.15 * near),
          filter: { type: 'lowpass', f: muffled ? 500 : 1500 + 9000 * near * near },
        });
    }
    // the rumble: brown noise under a closing lowpass, rolling in a few swells
    const v = mkVoice({ cat: 'amb', pan: pan * 0.6, send: 0.6, pos: null });
    if (!v) return;
    const c = v.engine.ctx,
      s = c.createBufferSource();
    s.buffer = brownLoop();
    s.loop = true;
    s.playbackRate.value = 0.55 + 0.15 * near;
    const len = 4 + 4.5 * (1 - near) + randomBetween(0, 1.5),
      att = 0.08 + 0.9 * (1 - near) + randomBetween(0, 0.3);
    const lp = v.addNode(c.createBiquadFilter());
    lp.type = 'lowpass';
    lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(muffled ? 110 : 140 + 380 * near, t);
    lp.frequency.exponentialRampToValueAtTime(muffled ? 60 : 65 + 20 * near, t + len);
    const g = v.addNode(c.createGain()),
      peak = (muffled ? 0.25 : 0.42 + 0.3 * near) * (0.45 + 0.55 * k);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + att);
    // the rolls: each a fresh swell a little lower than the last
    let at = t + att,
      lvl = peak;
    const rolls = 2 + Math.floor(Math.random() * 3 + (1 - near) * 1.5);
    for (let i = 0; i < rolls && at < t + len - 1; i++) {
      const dip = at + randomBetween(0.3, 0.8),
        up = dip + randomBetween(0.3, 0.9);
      lvl *= randomBetween(0.6, 0.85);
      g.gain.exponentialRampToValueAtTime(lvl * randomBetween(0.3, 0.5), dip);
      g.gain.exponentialRampToValueAtTime(lvl, Math.min(up, t + len - 0.6));
      at = up;
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(lp).connect(g).connect(v.out);
    s.start(t, Math.random() * 4);
    s.stop(t + len + 0.1);
    v.trackSource(s, t + len + 0.1);
    if (near > 0.5 && !muffled) duck(0.3 * near * k, 0.8);
  },
  /** An ability ready again: a soft two-note glassy chime, a little higher for each slot. */
  ready: (slot = 0) => {
    const t = now();
    if (recent(t, readyT, 0.12)) return;
    readyT = t;
    const up = [0, 2, 4][Math.abs(slot) % 3];
    play(tinkBuf(), { cat: 'ui', gain: 0.06, rate: Math.pow(2, (up - 5) / 12) * jitter(0.004), send: 0.35 });
    play(tinkBuf(), {
      cat: 'ui',
      gain: 0.048,
      rate: Math.pow(2, (up + 2) / 12) * jitter(0.004),
      delay: 0.075,
      send: 0.4,
    });
    const v = V(0.03, 0.3, 'ui');
    if (v) playNoise(v, noiseW(), 'highpass', 5500, 9000, 0.22, 0.5, 0.7, 0, 0.05);
  },
  /** An Ember Shard taken: an airy rising swell under the shrine stinger (play music.stinger('shrine') with it). */
  shard: () => {
    const v = V(0.16, 0.6);
    if (v) playNoise(v, noiseW(), 'bandpass', 700, 5000, 0.6, 0.6, 1.2, 0, 0.3);
    for (let i = 0; i < 4; i++)
      play(tinkBuf(), { gain: 0.07, rate: Math.pow(2, (PENTA[4 + i] - 12) / 12), delay: 0.35 + i * 0.09, send: 0.6 });
  },
  /** A soft notification (new task, discovery of a minor thing). */
  chime: () => {
    mnote('bell', 0, 88, 0.35, 2);
    mnote('bell', 0.14, 95, 0.3, 2);
    mnote('harp', 0.02, 76, 0.3);
    mnote('harp', 0.16, 83, 0.3);
  },
  /** Dialogue blip with the default voice. Prefer voice(seed) per speaker. */
  talk: (seed: number | string = 'villager') => voice(seed, 0.5),
  /** A small reward flourish (skill ready, reward granted). */
  upgrade: () => {
    [72, 76, 79, 84, 88].forEach((m, i) => mnote('harp', i * 0.06, m, 0.35 + i * 0.04, 1.2));
    mnote('bell', 0.3, 96, 0.3, 2);
  },
  heal: () => {
    [67, 72, 76, 79].forEach((m, i) => mnote('harp', i * 0.09, m, 0.3, 1.5));
    for (let i = 0; i < 4; i++)
      play(tinkBuf(), {
        cat: 'sfx',
        gain: 0.12,
        rate: Math.pow(2, (PENTA[3 + Math.floor(Math.random() * 6)] - 12) / 12),
        delay: 0.3 + i * 0.08 + Math.random() * 0.05,
        send: 0.5,
      });
    if (currentEngine) playChord('warm', now(), [60, 67, 76], 0.3, 1, currentEngine.bus.stinger, 0.3);
  },
  fire: () =>
    variant('fire', 3, (i) => cachedBuffer(`sfx:fire:${i}`, (sr) => D.fireWhoosh(sr, i + 1)), {
      gain: 0.42,
      send: 0.2,
    }),
  boom: () => {
    variant('boom', 2, (i) => cachedBuffer(`sfx:boom:${i}`, (sr) => D.boom(sr, i + 1)), {
      gain: 1,
      send: 0.35,
      pj: 0.08,
    });
    duck(0.6, 0.8);
  },
  block: () => {
    variant('block', 3, (i) => impactBuf('shield', i, false), { gain: 0.85, send: 0.15 });
  },
  parry: () => {
    variant('parry', 3, (i) => cachedBuffer(`sfx:ring:${i}`, (sr) => D.ring(sr, i + 1)), {
      gain: 0.6,
      send: 0.45,
      pj: 0.03,
    });
    variant('parryBody', 3, (i) => impactBuf('shield', i, false), { gain: 0.5, rate: 1.2 });
    const v = V(0.14, 0.7);
    if (v) playNoise(v, noiseW(), 'highpass', 5000, 9000, 0.25, 1, 0.7, 0.02, 0.005);
    duck(0.3, 0.4);
  },
  /** Charging a heavy attack: k 0..1. A rising, tightening hum. */
  charge: (k: number) => {
    const v = V(0.5, 0.2);
    if (!v) return;
    const f = 220 * Math.pow(2, k * 1.5);
    playTone(v, 'sine', f, f * 1.02, 0.16, 0.08 + k * 0.08, 0, 0.02);
    playTone(v, 'triangle', f * 1.5, f * 1.52, 0.14, 0.03 + k * 0.05, 0.01, 0.02);
  },
  arrow: () => variant('arrow', 4, (i) => whooshBuf('arrow', i), { gain: 0.5, send: 0.1, pj: 0.08 }),
  bark: () => {
    variant('bark', 3, (i) => cachedBuffer(`sfx:bark:${i}`, (sr) => D.bark(sr, i + 1), 24000), {
      gain: 0.55,
      send: 0.2,
      pj: 0.06,
    });
    if (Math.random() < 0.4)
      variant('bark', 3, (i) => cachedBuffer(`sfx:bark:${i}`, (sr) => D.bark(sr, i + 1), 24000), {
        gain: 0.45,
        send: 0.2,
        delay: 0.22 + Math.random() * 0.1,
      });
  },
  howl: () =>
    variant('howl', 2, (i) => cachedBuffer(`sfx:howl:${i}`, (sr) => D.howl(sr, i + 1), 24000), {
      gain: 0.32,
      send: 0.8,
      pj: 0.05,
    }),
  roar: () => {
    variant('roar', 2, (i) => cachedBuffer(`sfx:roar:${i}`, (sr) => D.roar(sr, i + 1), 24000), {
      gain: 0.75,
      send: 0.4,
      pj: 0.06,
    });
    duck(0.45, 1.2);
  },
  hiss: () => {
    const v = V(0.35, 0.15);
    if (!v) return;
    playNoise(v, noiseW(), 'highpass', randomBetween(2600, 3400), randomBetween(4500, 6000), 0.4, 0.7, 0.6, 0, 0.04);
    playNoise(v, noiseW(), 'bandpass', 2000, 1200, 0.3, 0.3, 2, 0.02, 0.02);
  },
  /** Opening a chest: the lid creaks, the latch knocks, then the treasure jingle. */
  chest: () => {
    variant('lid', 3, (i) => cachedBuffer(`sfx:creak:${i}`, (sr) => D.creak(sr, i + 1, 0.55, 1)), {
      gain: 0.35,
      send: 0.15,
    });
    variant('latch', 3, (i) => impactBuf('wood', i, false), { gain: 0.45, rate: 1.6 });
    setTimeout(() => musicDir?.stinger('chest'), 280);
  },
  /** Picking up an item, targeting: a bright little pluck. */
  pick: () => {
    mnote('harp', 0, 84 + [0, 2, 4, 7][pickVariant('pick', 4)], 0.45, 0.6);
    const v = V(0.2, 0.05);
    if (v) playTone(v, 'sine', 900, 1500, 0.05, 0.3, 0, 0.002);
  },
  heartbeat: () => {
    const v = V(0.9, 0, 'ui');
    if (!v) return;
    playTone(v, 'sine', 62, 42, 0.13, 0.55, 0, 0.008);
    playTone(v, 'sine', 58, 40, 0.15, 0.4, 0.2, 0.008);
  },
  /** A coin: quick successions climb a pentatonic scale. */
  coin: () => {
    const t = sinceStart();
    coinStreak = t - coinT < 0.45 ? Math.min(coinStreak + 1, PENTA.length - 1) : 0;
    coinT = t;
    variant('coin', 4, coinBuf, { gain: 0.45, rate: Math.pow(2, PENTA[coinStreak] / 12), pj: 0.012, send: 0.15 });
  },
  /** Potion: the cork, three gulps, a sparkle as it takes. */
  drink: () => {
    const v = V(0.4, 0.05);
    if (v) {
      playTone(v, 'sine', 600, 1400, 0.04, 0.6, 0, 0.001);
      playNoise(v, noiseW(), 'highpass', 3000, 2000, 0.03, 0.4, 0.7, 0, 0.001);
    }
    const g = [0.28, 0.58, 0.9];
    g.forEach((d, i) =>
      variant('gulp', 3, (k) => cachedBuffer(`sfx:gulp:${k}`, (sr) => D.gulp(sr, k + 1)), {
        gain: 0.38 - i * 0.04,
        delay: d,
        pj: 0.08,
      }),
    );
    for (let i = 0; i < 5; i++)
      play(tinkBuf(), {
        gain: 0.1,
        rate: Math.pow(2, (PENTA[2 + Math.floor(Math.random() * 7)] - 12) / 12),
        delay: 1.15 + i * 0.07,
        send: 0.6,
      });
  },
  levelUp: () => {
    musicDir?.stinger('levelUp');
    const v = V(0.2, 0.6);
    if (v) playNoise(v, noiseW(), 'bandpass', 800, 6000, 0.6, 0.6, 1.2, 0, 0.3);
  },
  /** Buying: coins on the counter and the shop bell. */
  shop: () => {
    variant('coin', 4, coinBuf, { gain: 0.35, rate: 0.9 });
    variant('coin', 4, coinBuf, { gain: 0.3, rate: 1.05, delay: 0.07 });
    play(tinkBuf(), { gain: 0.25, rate: 0.75, delay: 0.15, send: 0.4 });
    play(tinkBuf(), { gain: 0.2, rate: 1.0, delay: 0.26, send: 0.4 });
  },
  warp: () => {
    const v = V(0.35, 0.7);
    if (v) {
      playNoise(v, noiseW(), 'bandpass', 300, 4000, 1, 0.7, 1.4, 0, 0.5);
      playTone(v, 'sine', 200, 1200, 0.9, 0.12, 0, 0.3);
    }
    [60, 67, 72, 76, 79, 84, 88, 91].forEach((m, i) => mnote('harp', 0.1 + i * 0.07, m, 0.3, 1.5));
    mnote('bell', 0.7, 84, 0.35, 3);
  },
  /** Someone falls: a dying groan and the body hitting the ground. Player death also wants music.stinger('death'). */
  death: () => {
    variant('death', 2, (i) => gruntBuf('death', i), { gain: 0.35, send: 0.15, pj: 0.06 });
    variant('fall', 6, (i) => stepBuf('dirt', i), { gain: 0.35, rate: 0.55, delay: 0.5 });
  },
  /** One hoof striking the ground. k scales loudness (0..1); surface defaults to what is under the listener. */
  hoof: (k = 1, surface?: Surface) => {
    const s = surface ?? (listener.set ? surfaceAt(listener.x, listener.z) : 'dirt');
    variant(`hoof:${s}`, 6, (i) => stepBuf(s, i), { gain: 0.55 * k, rate: 0.72, pj: 0.06, send: 0.04 });
    if (s === 'stone' || s === 'dirt' || s === 'wood')
      variant('clop', 3, (i) => impactBuf('bone', i, false), { gain: 0.12 * k, rate: 0.55 });
  },
  /** The player whistles for the horse: two fluted notes. */
  whistle: () => {
    const v = V(0.35, 0.3);
    if (!v) return;
    const c = v.engine.ctx,
      t = now(),
      o = c.createOscillator(),
      g = v.addNode(c.createGain());
    o.type = 'sine';
    o.frequency.setValueAtTime(1500, t);
    o.frequency.exponentialRampToValueAtTime(2300, t + 0.14);
    o.frequency.setValueAtTime(2250, t + 0.2);
    o.frequency.exponentialRampToValueAtTime(1350, t + 0.5);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.03);
    g.gain.linearRampToValueAtTime(0.05, t + 0.17);
    g.gain.linearRampToValueAtTime(0.3, t + 0.22);
    g.gain.linearRampToValueAtTime(0, t + 0.52);
    o.connect(g).connect(v.out);
    o.start(t);
    o.stop(t + 0.55);
    v.trackSource(o, t + 0.55);
    playNoise(v, noiseW(), 'bandpass', 2000, 1800, 0.45, 0.04, 2, 0, 0.03);
  },
  snort: () =>
    variant('snort', 3, (i) => cachedBuffer(`sfx:snort:${i}`, (sr) => D.snort(sr, i + 1)), { gain: 0.4, send: 0.1 }),
  neigh: () => {
    variant('neigh', 2, (i) => cachedBuffer(`sfx:neigh:${i}`, (sr) => D.neigh(sr, i + 1), 24000), {
      gain: 0.45,
      send: 0.3,
      pj: 0.05,
    });
    variant('snort', 3, (i) => cachedBuffer(`sfx:snort:${i}`, (sr) => D.snort(sr, i + 1)), { gain: 0.3, delay: 1.05 });
  },
  // Fishing: the rod whips, line sings off the reel, the bobber plops down; a bite, the reel's click, a snapped line
  cast: () => {
    variant('whooshB', 4, (i) => whooshBuf('blade', i), { gain: 0.4, rate: 0.85 });
    const v = V(0.06, 0.2);
    if (v) playTone(v, 'sine', 2400, 1300, 0.5, 0.5, 0.08, 0.02);
  },
  plop: () => {
    variant('plop', 6, (i) => stepBuf('water', i), { gain: 0.45, rate: 1.35, send: 0.2 });
    const v = V(0.25, 0.1);
    if (v) playTone(v, 'sine', 480, 900, 0.05, 0.5, 0.01, 0.002);
  },
  bite: () => {
    variant('bite', 6, (i) => stepBuf('water', i), { gain: 0.5, rate: 0.85, send: 0.2 });
    variant('bite2', 6, (i) => stepBuf('water', i), { gain: 0.5, rate: 1.1, delay: 0.08 });
  },
  reel: (k = 1) => {
    const v = V(0.35 * k, 0);
    if (!v) return;
    const f = randomBetween(3000, 3500);
    playTone(v, 'square', f, f * 0.85, 0.012, 0.25, 0, 0.001);
    playNoise(v, noiseW(), 'highpass', 5000, 6000, 0.015, 0.4, 1.5, 0, 0.001);
  },
  snap: () => {
    mnote('pizz', 0, 96, 0.8, 0.3);
    variant('snap', 4, (i) => whooshBuf('arrow', i), { gain: 0.35, rate: 1.4 });
    const v = V(0.3, 0.05);
    if (v) playNoise(v, noiseW(), 'highpass', 5000, 1500, 0.08, 0.8, 1.5, 0, 0.001);
  },
  /** Attack telegraph: gold = a bright "shing" (blockable); red = a harsher, lower warning (unblockable). */
  glint: (red = false) => {
    const t = now();
    if (t - glintT < 0.06) return;
    glintT = t;
    if (!red) {
      variant('glint', 3, (i) => cachedBuffer(`sfx:glint:${i}`, (sr) => D.ring(sr, i + 11, 2900)), {
        gain: 0.45,
        send: 0.35,
        pj: 0.04,
        dur: 0.6,
      });
      const v = V(0.18, 0.2);
      if (v) playNoise(v, noiseW(), 'highpass', 3500, 9000, 0.14, 0.9, 0.8, 0, 0.03);
    } else {
      variant('glintR', 3, (i) => cachedBuffer(`sfx:glintR:${i}`, (sr) => D.ring(sr, i + 21, 830)), {
        gain: 0.5,
        send: 0.3,
        pj: 0.03,
        dur: 0.7,
      });
      const v = V(0.22, 0.2);
      if (v) {
        // a tritone, beating against itself
        playTone(v, 'sawtooth', 370, 360, 0.4, 0.12, 0, 0.01);
        playTone(v, 'sawtooth', 523, 510, 0.4, 0.1, 0, 0.01);
        playNoise(v, noiseW(), 'bandpass', 900, 2600, 0.2, 0.6, 1.5, 0, 0.02);
      }
    }
  },
  /** A corpse crumbling to embers and ash. */
  dissolve: () =>
    variant('ash', 3, (i) => cachedBuffer(`sfx:ash:${i}`, (sr) => D.ash(sr, i + 1)), {
      gain: 0.2,
      send: 0.2,
      pj: 0.08,
    }),
  /** An enemy notices you. Rate-limited so a pack noticing at once is one cue, not a chord of them. */
  alert: () => {
    const t = now();
    if (t - alertT < 1.5) return;
    alertT = t;
    const up = [
      [69, 74],
      [69, 75],
      [68, 73],
    ][pickVariant('alert', 3)];
    mnote('pizz', 0, up[0], 0.3, 0.2);
    mnote('pizz', 0.11, up[1], 0.34, 0.3);
    const v = V(0.2, 0.15);
    if (v) playNoise(v, noiseW(), 'bandpass', 1800, 3200, 0.12, 0.5, 2, 0.11, 0.005);
  },
  // ----- movement -----
  jump: () => {
    variant('jump', 4, (i) => whooshBuf('cloth', i), { gain: 0.18, rate: 1.4 });
    const v = V(0.12, 0);
    if (v) playNoise(v, noiseW(), 'bandpass', 1100, 700, 0.12, 0.5, 1.2, 0, 0.01); // a little exhale
  },
  /** Landing from a jump or fall. weight 0..1+ (fall speed). */
  land: (weight = 0.6, surface?: Surface) => {
    const s = surface ?? lastSurface;
    const w = Math.min(1.5, weight);
    variant(`land:${s}`, 6, (i) => stepBuf(s, i), { gain: 0.35 + 0.35 * w, rate: 0.85 - 0.15 * w });
    variant(`land2:${s}`, 6, (i) => stepBuf(s, i), { gain: 0.25 + 0.25 * w, rate: 0.9, delay: 0.03 });
    if (w > 0.8) {
      const v = V(0.4 * w, 0);
      if (v) playTone(v, 'sine', 110, 45, 0.15, 0.6);
    }
  },
  /**
   * A wooden door: the latch, the hinge creaking, the leaf knocking against its frame. open=false is the door
   * swinging shut behind you (a shorter creak, then a firmer thud). Rate-limited so a doorway dither is one sound.
   */
  door: (open = true) => {
    const t = now();
    if (recent(t, doorT, 1.2)) return;
    doorT = t;
    variant('latch', 3, (i) => impactBuf('wood', i, false), { gain: 0.1, rate: 2.6, dur: 0.08, send: 0.1 });
    variant('door', 3, (i) => cachedBuffer(`sfx:door:${i}`, (sr) => D.creak(sr, i + 5, 0.9, 0.8)), {
      gain: 0.17,
      send: 0.22,
      rate: open ? 1 : 0.92,
      delay: 0.04,
      dur: open ? undefined : 0.58,
    });
    const at = open ? 0.07 : 0.6;
    variant('doorThud', 3, (i) => impactBuf('wood', i, false), {
      gain: open ? 0.12 : 0.26,
      rate: 0.62,
      delay: at,
      send: 0.18,
    });
    if (!open) {
      const v = V(0.22, 0);
      if (v) playTone(v, 'sine', 95, 45, 0.14, 0.6, at);
    }
  },
  // ----- UI -----
  /** Pointer over a button: a barely-there tick. */
  hover: () => {
    const v = V(0.12, 0, 'ui');
    if (v) {
      playTone(v, 'sine', randomBetween(2300, 2500), 2000, 0.03, 0.6, 0, 0.002);
    }
  },
  /** Button press: a soft wooden "tock" with a touch of chime. */
  click: () => {
    variant('click', 3, (i) => impactBuf('wood', i, false), { cat: 'ui', gain: 0.25, rate: 2.2, dur: 0.12, send: 0 });
    play(tinkBuf(), { cat: 'ui', gain: 0.05, rate: 0.84 * jitter(0.01), dur: 0.25, send: 0.1 });
  },
  /** A panel opens (map, shop, journal): paper swish up and a rising fifth. */
  open: () => {
    const v = V(0.12, 0.05, 'ui');
    if (v) playNoise(v, noiseW(), 'bandpass', 700, 2600, 0.16, 0.8, 1, 0, 0.05);
    mnote('harp', 0.03, 72, 0.25, 0.8);
    mnote('harp', 0.1, 79, 0.25, 0.8);
  },
  close: () => {
    const v = V(0.1, 0.05, 'ui');
    if (v) playNoise(v, noiseW(), 'bandpass', 2400, 700, 0.15, 0.8, 1, 0, 0.03);
    mnote('harp', 0.02, 79, 0.2, 0.8);
    mnote('harp', 0.09, 72, 0.2, 0.8);
  },
  /** Not allowed / can't afford. */
  error: () => {
    const v = V(0.12, 0.02, 'ui');
    if (v) {
      playTone(v, 'triangle', 220, 200, 0.09, 0.6, 0, 0.004);
      playTone(v, 'triangle', 185, 170, 0.12, 0.5, 0.09, 0.004);
    }
  },
};

// ---------- footsteps ----------
/**
 * One foot plant. weight: ~0.3 tiptoe/walk, 0.6 jog, 1 sprint/armoured, >1 heavy creature. Pass pos for
 * NPCs and creatures (attenuated and panned); omit it for the player.
 */
export function footstep(surface: Surface, weight = 0.6, pos?: Vec) {
  if (!pos) lastSurface = surface;
  const w = Math.max(0.1, weight);
  const o = {
    gain: (surface === 'stone' || surface === 'crypt' ? 0.3 : 0.22) * (0.45 + 0.55 * Math.min(w, 1.4)),
    rate: (1.08 - 0.12 * Math.min(w, 1.5)) * (w > 1.2 ? 0.8 : 1),
    pj: 0.06,
    gj: 0.15,
    send: surface === 'crypt' ? 0.35 : surface === 'stone' || surface === 'wood' ? 0.1 : 0.04,
  };
  withPosition(pos ?? null, () => variant(`step:${surface}`, 6, (i) => stepBuf(surface, i), o));
  // armour and gear jingle on heavier steps, now and then
  if (w > 0.85 && Math.random() < 0.3)
    withPosition(pos ?? null, () => variant('jingle', 4, coinBuf, { gain: 0.03, rate: 0.6 }));
}

/**
 * Handler for the animation foot-plant events (actors/humanoid.ts footEvents.onStep): picks the surface under
 * the foot, then a footstep (player centred, others positioned) or a hoof. Wire with footEvents.onStep = stepSound.
 */
export function stepSound(pos: Vec, weight: number, who: 'player' | 'npc' | 'horse' | 'dog') {
  const s = surfaceAt(pos.x, pos.z, pos.y);
  if (s === 'water' && who !== 'dog') {
    // wading: the one source of water steps for walkers with foot events (world/reactive.ts only draws the splash)
    const depth = waterDepthAt(pos.x, pos.z),
      at = who === 'player' ? null : { x: pos.x, y: pos.y, z: pos.z };
    if (who === 'player') lastSurface = s;
    withPosition(at, () => sfx.wade(depth, who === 'horse' ? 1.3 * Math.min(1, weight) + 0.3 : weight));
    return;
  }
  if (who === 'player') footstep(s, weight);
  else if (who === 'horse') withPosition({ x: pos.x, y: pos.y, z: pos.z }, () => sfx.hoof(Math.min(1, weight), s));
  else if (who === 'dog')
    withPosition({ x: pos.x, y: pos.y, z: pos.z }, () =>
      variant(`paw:${s}`, 6, (i) => stepBuf(s, i), { gain: 0.25 * weight, rate: 1.5, pj: 0.08 }),
    );
  else footstep(s, weight, { x: pos.x, y: pos.y, z: pos.z });
}

// ---------- bow wave ----------
let rush: { v: Voice; g: GainNode; lp: BiquadFilterNode; s: AudioBufferSourceNode } | null = null,
  rushK = -1,
  rushOff = 0;
/**
 * Water rushing round the player's legs while wading deep and fast. Call every frame with k 0..1 (0 = none):
 * one looping voice that swells, brightens and fades with k, and is released after a moment of silence.
 */
export function bowWave(k: number) {
  if (!currentEngine) return;
  const t = now();
  if (rush && rush.v.isDead) {
    rush = null;
    rushK = -1;
  }
  k = Math.max(0, Math.min(1, k));
  if (k > 0.01) {
    rushOff = 0;
    if (!rush) {
      const v = mkVoice({ cat: 'sfx', gain: 1, send: 0.05, pos: null });
      if (!v) return;
      const c = v.engine.ctx,
        g = v.addNode(c.createGain()),
        lp = v.addNode(c.createBiquadFilter()),
        s = c.createBufferSource();
      g.gain.value = 0.0001;
      lp.type = 'lowpass';
      lp.frequency.value = 800;
      lp.Q.value = 0.6;
      s.buffer = rushBuf();
      s.loop = true;
      s.connect(lp).connect(g).connect(v.out);
      s.start(t, Math.random() * 2.5);
      v.trackSource(s, t + 3600);
      rush = { v, g, lp, s };
    }
  } else if (rush) {
    if (!rushOff) rushOff = t + 1.5;
    else if (t > rushOff) {
      try {
        rush.s.stop(t + 0.05);
      } catch {
        /* stopped */
      }
      rush = null;
      rushK = -1;
      rushOff = 0;
      return;
    }
  }
  if (!rush || Math.abs(k - rushK) < 0.01) return;
  rush.g.gain.setTargetAtTime(0.0001 + k * k * 0.14, t, k > rushK ? 0.12 : 0.3);
  rush.lp.frequency.setTargetAtTime(700 + 2800 * k, t, 0.2);
  rushK = k;
}

// ---------- dialogue voices ----------
const hash = (s: string | number) => {
  if (typeof s === 'number') return s >>> 0;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const VOWELS: [number, number][] = [
  [730, 1090],
  [530, 1840],
  [300, 2200],
  [570, 840],
  [440, 1020],
  [660, 1700],
];
/**
 * A dialogue syllable: soft voiced babble with a stable pitch and timbre per speaker (seed: name or number).
 * intensity 0..1: calm to excited/shouting (higher, louder, brighter). Call every few revealed characters.
 */
export function voice(seed: number | string, intensity = 0.5) {
  if (!currentEngine) return;
  const h = hash(seed),
    r1 = (h & 0xff) / 255,
    r2 = ((h >> 8) & 0xff) / 255,
    r3 = ((h >> 16) & 0xff) / 255;
  const deep = r1 < 0.5;
  const f0 = (deep ? 95 + r2 * 60 : 175 + r2 * 90) * (1 + intensity * 0.18) * jitter(0.05);
  const fscale = (deep ? 1 : 1.15) * (0.94 + r3 * 0.12);
  const v = mkVoice({ cat: 'voice', gain: 0.32 + intensity * 0.12, send: 0.08 });
  if (!v) return;
  const c = v.engine.ctx,
    t = now(),
    len = randomBetween(0.06, 0.11);
  const o = c.createOscillator();
  o.type = 'sawtooth';
  const contour = Math.random() < 0.5 ? 1.06 : 0.94;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.linearRampToValueAtTime(f0 * contour, t + len);
  const [a, b] = VOWELS[pickVariant(`vow:${h}`, VOWELS.length)];
  const g = v.addNode(c.createGain());
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1, t + 0.012);
  g.gain.setValueAtTime(1, t + len - 0.03);
  g.gain.linearRampToValueAtTime(0, t + len);
  const lp = v.addNode(c.createBiquadFilter());
  lp.type = 'lowpass';
  lp.frequency.value = 2400 + intensity * 1500;
  for (const [f, q, lvl] of [
    [a * fscale, 6, 1],
    [b * fscale, 9, 0.55],
  ]) {
    const bp = v.addNode(c.createBiquadFilter());
    bp.type = 'bandpass';
    bp.frequency.value = f;
    bp.Q.value = q;
    const bg = v.addNode(c.createGain());
    bg.gain.value = lvl * 1.6;
    o.connect(bp).connect(bg).connect(g);
  }
  g.connect(lp).connect(v.out);
  o.start(t);
  o.stop(t + len + 0.02);
  v.trackSource(o, t + len + 0.02);
  if (Math.random() < 0.35)
    playNoise(
      v,
      cachedBuffer('noise:white', (sr) => D.noiseLoop(sr, 3, 'white', 2)),
      'bandpass',
      4500,
      3500,
      0.02,
      0.08,
      2,
      0,
      0.002,
    ); // a consonant
  duck(0.35, 0.5);
}

// ---------- music ----------
export const music = {
  get on() {
    return musicOn;
  },
  toggle() {
    musicOn = !musicOn;
    applyVolume(0.4);
    return musicOn;
  },
  /** Call every frame. `combat`: enemies are fighting you; `dark`: haunted places (used if no listener is set). */
  update(dt: number, combat: boolean, dark: boolean) {
    if (!currentEngine || !musicDir) return;
    updateDuck();
    musicDir.update(dt, combat, dark);
  },
  /** True while a boss is engaged: the heavier combat layer. */
  setBoss(on: boolean) {
    if (musicDir) musicDir.boss = on;
  },
  /** Force a region (otherwise it follows the listener position). Pass null to release. */
  setRegion(r: Region | null) {
    if (musicDir) musicDir.regionOverride = r;
  },
  /** Short musical cue: discovery, shrine, levelUp, quest, chest, victory, death, secret, rest (waking by a campfire). */
  stinger(kind: StingerKind) {
    musicDir?.stinger(kind);
  },
  /** Plays the discovery stinger the first time a place is entered this session. */
  discover(place: string, kind: StingerKind = 'discovery') {
    return musicDir?.discover(place, kind) ?? false;
  },
};

// ---------- ambience ----------
export const ambience = {
  /** Rain intensity 0..1, set by the weather each frame. */
  rain: 0,
  /** True while the player is underground: rain and thunder are heard dull and far. */
  rainMuffled: false,
  /** 0..1 how far inside a house the player is (outdoors gets muffled, the room gets dry). */
  indoors: 0,
  update(dt: number, biome: Biome, altitude: number) {
    if (
      !currentEngine ||
      !amb ||
      !Number.isFinite(dt) ||
      !Number.isFinite(altitude) ||
      !Number.isFinite(this.rain) ||
      !Number.isFinite(this.indoors)
    )
      return;
    // the wind bed follows the weather (world/wind.ts, written by weather.ts each frame)
    const windy = Number.isFinite(windWeather.windy) ? windWeather.windy : 0,
      storm = Number.isFinite(windWeather.storm) ? windWeather.storm : 0;
    amb.update(dt, biome, altitude, this.rain, this.rainMuffled, this.indoors, windy, storm);
    updateCampfire(this.indoors);
  },
};

// ---------- campfires ----------
let campfires: Vec[] = [];
let fireV: { v: Voice; g: GainNode; lp: BiquadFilterNode; pan: StereoPannerNode; s: AudioBufferSourceNode } | null =
    null,
  fireOff = 0,
  popT = 0;
/** Where the campfires burn (ground-level flames): each crackles quietly when you are near. Call once when the world is built. */
export function setCampfires(spots: Vec[]) {
  campfires = spots.map((p) => ({ x: p.x, y: p.y, z: p.z }));
}
/** The nearest campfire's burning, as one looping voice that follows the listener; plus now and then a pop. */
function updateCampfire(indoors: number) {
  if (!currentEngine || !listener.set) return;
  const t = now();
  if (fireV && fireV.v.isDead) fireV = null;
  let best: Vec | null = null,
    bd = 22;
  for (const p of campfires) {
    const d = Math.hypot(p.x - listener.x, p.z - listener.z);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (!best || indoors > 0.5) {
    if (fireV) {
      if (!fireOff) {
        fireOff = t + 2;
        fireV.g.gain.setTargetAtTime(0.0001, t, 0.4);
      } else if (t > fireOff) {
        try {
          fireV.s.stop(t + 0.05);
        } catch {
          /* stopped */
        }
        fireV = null;
        fireOff = 0;
      }
    }
    return;
  }
  fireOff = 0;
  if (!fireV) {
    const v = mkVoice({ cat: 'amb', gain: 1, send: 0.06, pos: null });
    if (!v) return;
    const c = v.engine.ctx,
      g = v.addNode(c.createGain()),
      lp = v.addNode(c.createBiquadFilter()),
      pan = v.addNode(c.createStereoPanner()),
      s = c.createBufferSource();
    g.gain.value = 0.0001;
    lp.type = 'lowpass';
    lp.frequency.value = 6000;
    lp.Q.value = 0.5;
    s.buffer = fireLoopBuf();
    s.loop = true;
    s.connect(lp).connect(g).connect(pan).connect(v.out);
    s.start(t, Math.random() * 5);
    v.trackSource(s, t + 3600);
    fireV = { v, g, lp, pan, s };
  }
  const sp = spatialize(best);
  fireV.g.gain.setTargetAtTime(0.0001 + 0.12 * sp.gain * sp.gain, t, 0.25); // falls off faster than a one-shot: a small fire
  fireV.lp.frequency.setTargetAtTime(Math.min(9000, sp.cutoff), t, 0.25);
  fireV.pan.pan.setTargetAtTime(sp.pan, t, 0.15);
  if (bd < 12 && t > popT) {
    if (popT > 0 && t - popT < 10) withPosition(best, () => sfx.crackle(Math.random() < 0.15));
    popT = t + randomBetween(2.5, 7);
  }
}

// ---------- UI wiring ----------
let uiInstalled = false;
/** Hover/click sounds for every button-like element, by event delegation. Call once. */
export function installUiSounds(root: Document | HTMLElement = document) {
  if (uiInstalled) return;
  uiInstalled = true;
  const sel = 'button, .btn, .pbtn, [data-act], [role="button"], .slot, .map-site';
  let last: Element | null = null;
  root.addEventListener('pointerover', (e) => {
    const el = (e.target as Element | null)?.closest?.(sel) ?? null;
    if (el && el !== last && !(el as HTMLButtonElement).disabled) sfx.hover();
    last = el;
  });
  root.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest?.(sel);
      if (el && !(el as HTMLButtonElement).disabled) sfx.click();
    },
    true,
  );
}

// ---------- offline rendering, for checking levels without ears ----------
export interface RenderStats {
  env: number[];
  peak: number;
  rms: number;
  maxRms1s: number;
  clipped: number;
  silentFrac: number;
  seconds: number;
  peakDb: number;
  rmsDb: number;
}
/**
 * Render a script into an OfflineAudioContext through the full mix chain and measure it.
 * script(api) runs once at t=0; tick(t, api) runs every 50 ms of virtual time (schedule music/sfx there).
 */
export async function renderOffline(
  seconds: number,
  script: (api: OfflineApi) => void,
  tick?: (t: number, api: OfflineApi) => void,
  raw = false,
): Promise<RenderStats & { nan: number }> {
  const oc = new OfflineAudioContext(2, Math.ceil(48000 * seconds), 48000);
  const e = buildEngine(oc);
  if (raw) {
    e.mix.disconnect();
    e.mix.connect(oc.destination);
  }
  e.clock = 0;
  e.bus.music.gain.value = 0.8;
  e.bus.stinger.gain.value = 0.85;
  const api: OfflineApi = withEngine(e, () => ({
    e,
    music: new MusicDirector(e),
    amb: new Ambience(e),
    sfx,
    footstep,
    voice,
    at: (t: number, fn: () => void) => {
      const c = e.clock;
      e.clock = t;
      fn();
      e.clock = c;
    },
  }));
  withEngine(e, () => {
    script(api);
    if (tick)
      for (let t = 0; t < seconds; t += 0.05) {
        e.clock = t;
        tick(t, api);
      }
  });
  const out = await oc.startRendering();
  const L = out.getChannelData(0),
    R = out.getChannelData(1),
    sr = out.sampleRate;
  let peak = 0,
    sum = 0,
    clipped = 0,
    silent = 0,
    maxW = 0,
    w = 0,
    nan = 0;
  for (let i = 0; i < L.length; i++)
    if (!Number.isFinite(L[i]) || !Number.isFinite(R[i])) {
      nan++;
      L[i] = R[i] = 0;
    }
  const env: number[] = [];
  for (let i = 0; i < L.length; i++) {
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
    if (a < 0.0005) silent++;
    const s = (L[i] * L[i] + R[i] * R[i]) / 2;
    sum += s;
    w += s;
    if ((i + 1) % sr === 0) {
      maxW = Math.max(maxW, Math.sqrt(w / sr));
      env.push(Math.round(10 * Math.log10(Math.max(1e-12, w / sr))));
      w = 0;
    }
  }
  const rms = Math.sqrt(sum / L.length);
  const db = (x: number) => +(20 * Math.log10(Math.max(1e-9, x))).toFixed(1);
  return {
    nan,
    env,
    peak: +peak.toFixed(4),
    rms: +rms.toFixed(4),
    maxRms1s: +maxW.toFixed(4),
    clipped,
    silentFrac: +(silent / L.length).toFixed(3),
    seconds,
    peakDb: db(peak),
    rmsDb: db(rms),
  };
}
export interface OfflineApi {
  e: Engine;
  music: MusicDirector;
  amb: Ambience;
  sfx: typeof sfx;
  footstep: typeof footstep;
  voice: typeof voice;
  at: (t: number, fn: () => void) => void;
}

// keep unused helper imports referenced for tree-shaking clarity
void attackDecayEnvelope;
export type { Voice };
