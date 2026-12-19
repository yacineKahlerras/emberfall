// Ambience beds and incidental sounds per biome. Continuous layers (wind, leaves, crowd murmur, crickets,
// marsh insects, lapping water, crypt room tone, rain) crossfade smoothly; incidental events (birds,
// woodpecker, anvil, dog, frogs, bubbles, crows, drips, thunder...) are placed around the listener in 3D.
import * as D from './audio/dsp';
import {
  currentEngine,
  cachedBuffer,
  listener,
  now,
  playBuffer,
  createVoice,
  randomBetween,
  pickVariant,
  attackDecayEnvelope,
  type Engine,
  type Vec,
} from './audio/engine';
import { CITY, HAMLET, LAKE, inCrypt } from '../world/layout';

export type Biome = 'town' | 'field' | 'forest' | 'marsh' | 'haunt' | 'heath';
type Sub = Biome | 'crypt' | 'lake';

const AMB_SR = 32000;
const noiseB = (kind: 'white' | 'pink' | 'brown') =>
  cachedBuffer(`amb:${kind}`, (sr) => D.noiseLoop(sr, kind.length * 7, kind, 5), AMB_SR);

interface Layer {
  g: GainNode;
  f?: BiquadFilterNode;
  level: number;
}

/** Where an incidental sound happens: around the listener at some distance. */
function around(dmin: number, dmax: number, y = 2): Vec {
  const a = Math.random() * Math.PI * 2,
    d = randomBetween(dmin, dmax);
  return { x: listener.x + Math.cos(a) * d, y: listener.y + y, z: listener.z + Math.sin(a) * d };
}

export class Ambience {
  e: Engine;
  layers: Record<string, Layer> = {};
  windT = 0;
  next: Record<string, number> = {};
  space = 'open';
  constructor(e: Engine) {
    this.e = e;
    const ctx = e.ctx;
    const loop = (b: AudioBuffer, filt?: [BiquadFilterType, number, number], rate = 1): Layer => {
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.loop = true;
      s.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = 0;
      let f: BiquadFilterNode | undefined;
      if (filt) {
        f = ctx.createBiquadFilter();
        f.type = filt[0];
        f.frequency.value = filt[1];
        f.Q.value = filt[2];
        s.connect(f).connect(g);
      } else s.connect(g);
      g.connect(e.bus.amb);
      s.start(ctx.currentTime, Math.random() * b.duration);
      return { g, f, level: 0 };
    };
    this.layers.wind = loop(noiseB('pink'), ['bandpass', 420, 0.7]);
    this.layers.windHi = loop(noiseB('white'), ['highpass', 2600, 0.5], 0.97); // leaves, grass tops
    this.layers.rumble = loop(noiseB('brown'), ['lowpass', 220, 0.5]); // the open moor's low wind / room tone
    this.layers.murmur = loop(cachedBuffer('amb:murmur', (sr) => D.murmur(sr, 21), 22050));
    this.layers.crickets = loop(cachedBuffer('amb:crickets', (sr) => D.crickets(sr, 22, 7, 6), AMB_SR));
    this.layers.insects = loop(cachedBuffer('amb:insects', (sr) => D.crickets(sr, 23, 7, 4, true), AMB_SR));
    this.layers.water = loop(noiseB('pink'), ['lowpass', 650, 0.6], 0.9);
    this.layers.moan = loop(noiseB('white'), ['bandpass', 400, 14], 0.8); // a hollow whistle of wind through stones
    // rain: a fine hiss and a soft patter, under one lowpass that muffles it underground
    const rainLP = ctx.createBiquadFilter();
    rainLP.type = 'lowpass';
    rainLP.frequency.value = 7000;
    const rg = ctx.createGain();
    rg.gain.value = 0;
    rainLP.connect(rg).connect(e.bus.amb);
    for (const [type, f, q, lvl, rate] of [
      ['highpass', 1500, 0.5, 1, 1],
      ['bandpass', 520, 0.6, 0.55, 0.93],
    ] as const) {
      const s = ctx.createBufferSource();
      s.buffer = noiseB('white');
      s.loop = true;
      s.playbackRate.value = rate;
      const fl = ctx.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const lg = ctx.createGain();
      lg.gain.value = lvl * 2.2;
      s.connect(fl).connect(lg).connect(rainLP);
      s.start(ctx.currentTime, Math.random() * 4);
    }
    this.layers.rain = { g: rg, f: rainLP, level: 0 };
    // gentle master fade-in
    e.bus.amb.gain.setValueAtTime(0.0001, now());
    e.bus.amb.gain.linearRampToValueAtTime(0.75, now() + 3);
  }

  private set(name: string, level: number, tau = 1.6) {
    const L = this.layers[name];
    if (Math.abs(L.level - level) < 0.0005) return;
    L.level = level;
    L.g.gain.setTargetAtTime(level, now(), tau);
  }

  /** windy, storm 0..1: the weather (a windy day, a thunderstorm) raising the wind bed and its gusts. */
  update(
    dt: number,
    biome: Biome,
    altitude: number,
    rain: number,
    muffled: boolean,
    indoors: number,
    windy = 0,
    storm = 0,
  ) {
    const t = now();
    const crypt = listener.set ? inCrypt(listener.x, listener.z) : muffled && biome === 'haunt';
    const lake = listener.set && Math.hypot(listener.x - LAKE.x, listener.z - LAKE.z) < LAKE.r + 14;
    const sub: Sub = crypt ? 'crypt' : lake && biome === 'field' ? 'lake' : biome;
    const hamlet = listener.set && Math.hypot(listener.x - HAMLET.x, listener.z - HAMLET.z) < HAMLET.r + 10;
    const cityD = listener.set ? Math.hypot(listener.x - CITY.x, listener.z - CITY.z) : 0;
    const slowTick = Math.floor((this.windT + dt) * 5) !== Math.floor(this.windT * 5);
    this.windT += dt;
    const w = this.windT;
    if (!slowTick && this.started) return this.events(t, sub, hamlet, rain, indoors);
    this.started = true;
    const gust = 0.55 + 0.45 * Math.sin(w * 0.23) * Math.sin(w * 0.071 + 1.3) + 0.12 * Math.sin(w * 0.9);
    const open = { town: 0.45, field: 1, forest: 0.6, marsh: 0.8, haunt: 0.9, heath: 1.4, crypt: 0, lake: 1 }[sub];
    const high = 1 + Math.min(Math.max(altitude, 0), 30) / 20;
    const inside = Math.max(0, Math.min(1, indoors));
    const out = 1 - inside * 0.75;
    // continuous beds
    const wx = 1 + 1.5 * windy + 0.8 * storm,
      rough = Math.min(1, windy + storm * 0.7);
    this.set('wind', (0.05 + 0.12 * gust) * open * high * out * wx, 0.8);
    this.layers.wind.f!.frequency.setTargetAtTime(280 + gust * 420 + rough * 220 * gust, t, 0.8);
    const leaves =
      sub === 'forest'
        ? 0.05 + 0.07 * gust
        : sub === 'field' || sub === 'heath' || sub === 'lake'
          ? 0.012 + 0.03 * gust
          : sub === 'town'
            ? 0.008
            : 0.01 * gust;
    this.set(
      'windHi',
      (leaves + (sub === 'crypt' ? 0 : (0.025 * windy + 0.03 * storm) * gust * Math.min(1.4, open + 0.4))) * out,
      0.6,
    );
    this.set(
      'rumble',
      (sub === 'crypt' ? 0.16 : sub === 'heath' ? 0.18 * gust : sub === 'haunt' ? 0.12 : 0.03) *
        (sub === 'crypt' ? 1 : out),
    );
    this.set(
      'murmur',
      sub === 'town' ? (hamlet ? 0.08 : 0.22 * Math.max(0.25, 1 - cityD / 60)) * (1 - inside * 0.6) : 0,
      2,
    );
    this.set(
      'crickets',
      (sub === 'field' || sub === 'lake'
        ? 0.11
        : sub === 'heath'
          ? 0.06
          : sub === 'town' && hamlet
            ? 0.06
            : sub === 'forest'
              ? 0.03
              : 0) *
        out *
        (1 - rain * 0.8),
      2.5,
    );
    this.set('insects', (sub === 'marsh' ? 0.13 : sub === 'haunt' ? 0.03 : 0) * out * (1 - rain * 0.7), 2.5);
    this.set(
      'water',
      lake ? 0.22 * (0.6 + 0.4 * Math.sin(w * 0.7) * Math.sin(w * 0.43 + 2)) * out : sub === 'marsh' ? 0.05 : 0,
      0.5,
    );
    this.set('moan', (sub === 'haunt' ? 0.05 : sub === 'crypt' ? 0.025 : 0) * (0.5 + 0.5 * gust), 1.2);
    this.layers.moan.f!.frequency.setTargetAtTime(330 + 200 * Math.sin(w * 0.11) + 90 * gust, t, 1.2);
    // rain (weather.ts sets the intensity)
    this.set('rain', rain * (0.035 + 0.025 * rain) * (muffled ? 0.35 : 1 - inside * 0.4), 0.5);
    this.layers.rain.f!.frequency.setTargetAtTime(muffled ? 650 : inside > 0.5 ? 2200 : 7000, t, 0.3);
    if (rain > 0.85 && t > (this.next.thunder ?? 0)) {
      if (this.next.thunder) this.thunder(t + 0.05, muffled);
      this.next.thunder = t + 30 + Math.random() * 45;
    }
    if (rain < 0.85) this.next.thunder = Math.max(this.next.thunder ?? 0, t + 8 + Math.random() * 12);
    // the space: the crypt is a big stone echo, houses are small and dry, outdoors is airy
    const space = crypt ? 'crypt' : inside > 0.5 ? 'room' : 'open';
    if (space !== this.space) {
      this.space = space;
      const e = this.e;
      e.wet.gain.setTargetAtTime(space === 'crypt' ? 1.25 : space === 'room' ? 0.3 : 0.55, t, 0.8);
      e.wetTone.frequency.setTargetAtTime(space === 'crypt' ? 4200 : space === 'room' ? 3500 : 6000, t, 0.8);
    }
    this.e.ambTone.frequency.setTargetAtTime(inside > 0.5 ? 900 : 20000, t, 0.5);
    this.events(t, sub, hamlet, rain, indoors);
  }
  started = false;
  events(t: number, sub: Sub, hamlet: boolean, rain: number, indoors: number) {
    const inside = Math.max(0, Math.min(1, indoors));
    // incidental events: [name, mean interval s] per place
    const quietRain = 1 + rain * 2;
    const ev: [string, number, () => void][] = [];
    const birdsy =
      sub === 'forest' ? 2.2 : sub === 'field' || sub === 'lake' ? 4 : sub === 'town' ? 6 : sub === 'heath' ? 9 : 0;
    if (birdsy) ev.push(['bird', birdsy * quietRain, () => this.bird(sub)]);
    if (sub === 'forest') {
      ev.push(['woodpecker', 26, () => this.woodpecker()], ['creak', 18, () => this.creak()]);
    }
    if (sub === 'town' && !inside) {
      ev.push(['anvil', hamlet ? 60 : 16, () => this.anvil()], ['dog', 28, () => this.dog()]);
    }
    if (sub === 'heath') ev.push(['hawk', 35, () => this.hawk()]);
    if (sub === 'lake') ev.push(['lap', 1.6, () => this.lap()], ['fish', 22, () => this.fishJump()]);
    if (sub === 'marsh')
      ev.push(['frog', 1.3, () => this.frog()], ['bubble', 3.5, () => this.bubbles()], ['crow', 40, () => this.crow()]);
    if (sub === 'haunt') ev.push(['crow', 16, () => this.crow()], ['toll', 75, () => this.toll()]);
    if (sub === 'crypt') ev.push(['drip', 2.4, () => this.drip()], ['grind', 45, () => this.grind()]);
    const active = new Set(ev.map((x) => x[0]));
    for (const [name, mean, fn] of ev) {
      const nx = this.next[name];
      if (nx === undefined) {
        this.next[name] = t + Math.random() * mean;
        continue;
      }
      if (t > nx) {
        fn();
        this.next[name] = t + mean * (0.35 + Math.random() * 1.3);
      }
    }
    for (const k of Object.keys(this.next)) if (k !== 'thunder' && !active.has(k)) delete this.next[k];
  }

  // ---------- incidentals ----------
  /** Songbirds of three kinds: a repeating thrush phrase, a two-note "fee-bee", a fast warbling trill. */
  bird(sub: Sub) {
    const v = createVoice({ cat: 'amb', pos: around(10, 35, 6), send: 0.35, gain: randomBetween(0.5, 1) });
    if (!v) return;
    const ctx = v.engine.ctx,
      t0 = now() + 0.02;
    const kind = pickVariant('birdkind', sub === 'forest' ? 3 : 2);
    const o = ctx.createOscillator();
    o.type = 'sine';
    const g = v.addNode(ctx.createGain());
    g.gain.value = 0;
    o.connect(g).connect(v.out);
    let t = t0;
    const sing = (f0: number, f1: number, len: number, a: number) => {
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + len);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a, t + len * 0.2);
      g.gain.linearRampToValueAtTime(0, t + len);
      t += len;
    };
    if (kind === 0) {
      // thrush: a short phrase, sung twice
      const n = 3 + Math.floor(Math.random() * 3),
        ph = Array.from({ length: n }, () => [randomBetween(2200, 4200), randomBetween(0.06, 0.12)] as const);
      for (let rep = 0; rep < 2; rep++) {
        for (const [f, len] of ph) {
          sing(f, f * randomBetween(0.8, 1.3), len, 0.05);
          t += 0.025;
        }
        t += randomBetween(0.2, 0.4);
      }
    } else if (kind === 1) {
      // fee-bee
      const f = randomBetween(3600, 4200);
      sing(f, f * 0.98, 0.28, 0.04);
      t += 0.06;
      sing(f * 0.86, f * 0.84, 0.32, 0.035);
    } else {
      // warbler trill
      const n = 10 + Math.floor(Math.random() * 12),
        base = randomBetween(3000, 5000);
      for (let i = 0; i < n; i++) sing(base * randomBetween(0.85, 1.2), base * randomBetween(0.85, 1.2), 0.05, 0.03);
    }
    o.start(t0);
    o.stop(t + 0.05);
    v.trackSource(o, t + 0.05);
  }
  woodpecker() {
    const v = createVoice({ cat: 'amb', pos: around(15, 40, 5), send: 0.45 });
    if (!v) return;
    const b = cachedBuffer('amb:knock', (sr) => D.impact(sr, 'wood', 77, false));
    const n = 10 + Math.floor(Math.random() * 10),
      rate = randomBetween(14, 19),
      p = randomBetween(1.6, 2.2);
    for (let i = 0; i < n; i++)
      playBuffer(v, b, { t: now() + i / rate, rate: p, gain: 0.32 * (1 - (i / n) * 0.5), dur: 0.05 });
  }
  creak() {
    const v = createVoice({ cat: 'amb', pos: around(8, 25, 6), send: 0.4, gain: 0.22 });
    if (v)
      playBuffer(
        v,
        cachedBuffer(`amb:creak:${pickVariant('creak', 3)}`, (sr) =>
          D.creak(sr, 40 + pickVariant('creakS', 3), 1.1, 0.7),
        ),
        { rate: randomBetween(0.7, 1) },
      );
  }
  anvil() {
    const v = createVoice({
      cat: 'amb',
      pos: { x: CITY.x + randomBetween(-20, 20), y: 2, z: CITY.z + randomBetween(-20, 20) },
      send: 0.5,
      gain: 0.32,
    });
    if (!v) return;
    const n = 2 + Math.floor(Math.random() * 3),
      p = randomBetween(1.4, 1.6);
    for (let i = 0; i < n; i++)
      playBuffer(
        v,
        cachedBuffer(`sfx:metal:${i % 3}:0`, (sr) => D.impact(sr, 'metal', i % 3, false)),
        { t: now() + i * randomBetween(0.55, 0.7), rate: p * randomBetween(0.99, 1.01), gain: i === n - 1 ? 0.7 : 1 },
      );
  }
  dog() {
    const v = createVoice({ cat: 'amb', pos: around(25, 50, 1), send: 0.4, gain: 0.35 });
    if (!v) return;
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++)
      playBuffer(
        v,
        cachedBuffer(`sfx:bark:${i % 3}`, (sr) => D.bark(sr, (i % 3) + 1), 24000),
        { t: now() + i * randomBetween(0.25, 0.4), rate: randomBetween(0.95, 1.05) },
      );
  }
  hawk() {
    const v = createVoice({ cat: 'amb', pos: around(30, 55, 25), send: 0.6, gain: 0.5 });
    if (!v) return;
    const ctx = v.engine.ctx,
      t = now() + 0.02,
      o = ctx.createOscillator(),
      g = v.addNode(ctx.createGain());
    o.type = 'sawtooth';
    const lp = v.addNode(ctx.createBiquadFilter());
    lp.type = 'bandpass';
    lp.frequency.value = 2600;
    lp.Q.value = 3;
    o.frequency.setValueAtTime(2900, t);
    o.frequency.exponentialRampToValueAtTime(1700, t + 1.1);
    attackDecayEnvelope(g.gain, t, 0.08, 0.08, 1.1);
    o.connect(lp).connect(g).connect(v.out);
    o.start(t);
    o.stop(t + 1.3);
    v.trackSource(o, t + 1.3);
  }
  lap() {
    const v = createVoice({ cat: 'amb', pos: around(4, 14, 0), send: 0.2, gain: randomBetween(0.08, 0.18) });
    if (v)
      playBuffer(
        v,
        cachedBuffer(`amb:lap:${pickVariant('lap', 4)}`, (sr) =>
          D.footstep(sr, 'water', 50 + (sr % 7) + Math.floor(Math.random() * 99)),
        ),
        { rate: randomBetween(0.5, 0.75), filter: { type: 'lowpass', f: 1500 } },
      );
  }
  fishJump() {
    const v = createVoice({ cat: 'amb', pos: around(10, 25, 0), send: 0.35, gain: 0.3 });
    if (v)
      playBuffer(
        v,
        cachedBuffer('amb:fish', (sr) => D.footstep(sr, 'water', 9)),
        { rate: randomBetween(0.85, 1.1) },
      );
  }
  frog() {
    const v = createVoice({ cat: 'amb', pos: around(5, 25, 0), send: 0.25, gain: randomBetween(0.25, 0.5) });
    if (!v) return;
    const ctx = v.engine.ctx,
      t = now() + 0.02,
      f = randomBetween(85, 160),
      pulses = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < pulses; i++) {
      const s = t + i * randomBetween(0.09, 0.12);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 1.2, s);
      o.frequency.exponentialRampToValueAtTime(f, s + 0.07);
      const bp = v.addNode(ctx.createBiquadFilter());
      bp.type = 'bandpass';
      bp.frequency.value = randomBetween(450, 650);
      bp.Q.value = 3;
      const g = v.addNode(ctx.createGain());
      attackDecayEnvelope(g.gain, s, 0.25, 0.01, 0.07);
      o.connect(bp).connect(g).connect(v.out);
      o.start(s);
      o.stop(s + 0.12);
      v.trackSource(o, s + 0.12);
    }
  }
  bubbles() {
    const v = createVoice({ cat: 'amb', pos: around(3, 15, 0), send: 0.2, gain: 0.2 });
    if (!v) return;
    const ctx = v.engine.ctx,
      n = 1 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const s = now() + i * randomBetween(0.05, 0.25),
        f = randomBetween(180, 420);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, s);
      o.frequency.exponentialRampToValueAtTime(f * 1.8, s + 0.05);
      const g = v.addNode(ctx.createGain());
      attackDecayEnvelope(g.gain, s, 0.3, 0.003, 0.05);
      o.connect(g).connect(v.out);
      o.start(s);
      o.stop(s + 0.08);
      v.trackSource(o, s + 0.08);
    }
  }
  crow() {
    const v = createVoice({ cat: 'amb', pos: around(20, 45, 12), send: 0.5, gain: 0.3 });
    if (!v) return;
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++)
      playBuffer(
        v,
        cachedBuffer(`amb:caw:${i % 3}`, (sr) => D.caw(sr, (i % 3) + 1), 24000),
        { t: now() + i * randomBetween(0.4, 0.55), rate: randomBetween(0.93, 1.05) },
      );
  }
  toll() {
    const v = createVoice({ cat: 'amb', pos: around(50, 65, 10), send: 1.2, gain: 0.5 });
    if (v)
      playBuffer(
        v,
        cachedBuffer('bell:42', (sr) => D.bell(sr, D.mtof(42), 15, 5), 32000),
        { rate: randomBetween(0.98, 1.02) },
      );
  }
  drip() {
    const v = createVoice({ cat: 'amb', pos: around(3, 18, 3), send: 1.1, gain: randomBetween(0.12, 0.25) });
    if (!v) return;
    const ctx = v.engine.ctx,
      s = now() + 0.02,
      f = randomBetween(900, 1800);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, s);
    o.frequency.exponentialRampToValueAtTime(f * 2.1, s + 0.04);
    const g = v.addNode(ctx.createGain());
    attackDecayEnvelope(g.gain, s, 0.5, 0.002, 0.06);
    o.connect(g).connect(v.out);
    o.start(s);
    o.stop(s + 0.1);
    v.trackSource(o, s + 0.1);
  }
  grind() {
    const v = createVoice({ cat: 'amb', pos: around(20, 40, 0), send: 1, gain: 0.25 });
    if (v)
      playBuffer(
        v,
        cachedBuffer('amb:grind', (sr) => D.creak(sr, 91, 2.2, 0.25)),
        { rate: randomBetween(0.5, 0.65), filter: { type: 'lowpass', f: 900 } },
      );
  }
  /** Distant thunder: a slow-swelling low rumble with softer after-rolls. */
  thunder(t: number, muffled: boolean) {
    const v = createVoice({ cat: 'amb', pan: Math.random() * 1.2 - 0.6, send: 0.6 });
    if (!v) return;
    const ctx = v.engine.ctx,
      s = ctx.createBufferSource();
    s.buffer = noiseB('brown');
    s.loop = true;
    s.playbackRate.value = 0.6;
    const lp = v.addNode(ctx.createBiquadFilter());
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(muffled ? 120 : 260, t);
    lp.frequency.exponentialRampToValueAtTime(70, t + 5);
    lp.Q.value = 0.8;
    const g = v.addNode(ctx.createGain());
    const peak = (muffled ? 0.25 : 0.6) * (0.7 + Math.random() * 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.6);
    g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 1.6);
    g.gain.exponentialRampToValueAtTime(peak * 0.7, t + 2.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 5.5);
    s.connect(lp).connect(g).connect(v.out);
    s.start(t, Math.random() * 3);
    s.stop(t + 5.6);
    v.trackSource(s, t + 5.6);
  }
}

export { currentEngine };
