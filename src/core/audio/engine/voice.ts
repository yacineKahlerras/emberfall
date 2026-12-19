// Voices: one playing sound and its nodes, cleaned up when it ends, with per-category voice stealing.
import type { MixCategory, Vec, Engine } from './types';
import { now, currentEngine } from './current';
import { pendingPosition, spatialize } from './positional';

const VOICE_LIMITS: Record<MixCategory, number> = { sfx: 34, ui: 8, voice: 4, music: 90, stinger: 40, amb: 26 };
// ---------- voices ----------
export interface VoiceOptions {
  category?: MixCategory;
  gain?: number;
  position?: Vec | null;
  pan?: number;
  send?: number;
  startTime?: number;
  destination?: AudioNode;
}
export class Voice {
  out: GainNode;
  nodes: AudioNode[] = [];
  activeSources = 0;
  endTime = 0;
  startTime: number;
  isDead = false;
  category: MixCategory;
  engine: Engine;
  constructor(engine: Engine, options: VoiceOptions) {
    this.engine = engine;
    this.category = options.category ?? 'sfx';
    const ctx = engine.ctx;
    this.startTime = options.startTime ?? now();
    this.out = ctx.createGain();
    this.out.gain.value = options.gain ?? 1;
    let tail: AudioNode = this.out;
    let send = options.send ?? 0;
    const position = options.position === undefined ? pendingPosition : options.position;
    let pan = options.pan ?? 0;
    if (position) {
      const spatial = spatialize(position);
      this.out.gain.value *= spatial.gain;
      pan = spatial.pan;
      send *= 1 + spatial.d / 25; // far things are wetter
      if (spatial.cutoff < 17000) {
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = spatial.cutoff;
        lowpass.Q.value = 0.5;
        tail.connect(lowpass);
        tail = lowpass;
        this.nodes.push(lowpass);
      }
    }
    if (pan) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      tail.connect(panner);
      tail = panner;
      this.nodes.push(panner);
    }
    tail.connect(options.destination ?? engine.bus[this.category]);
    if (send > 0.001) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = Math.min(1.5, send);
      tail.connect(sendGain).connect(engine.reverbIn);
      this.nodes.push(sendGain);
    }
    this.nodes.push(this.out);
    engine.voices.push(this);
  }
  /** Register a source so the voice cleans itself up when the last source ends. */
  trackSource(source: AudioScheduledSourceNode, stopAt: number) {
    this.activeSources++;
    this.endTime = Math.max(this.endTime, stopAt);
    this.nodes.push(source);
    source.onended = () => {
      if (--this.activeSources <= 0) this.free();
    };
  }
  /** Start a source (at `offset` seconds into its buffer, if given), stop it at stopAt, and track it. */
  playSource(source: AudioScheduledSourceNode, startAt: number, stopAt: number, offset?: number) {
    if (offset === undefined) source.start(startAt);
    else (source as AudioBufferSourceNode).start(startAt, offset);
    source.stop(stopAt);
    this.trackSource(source, stopAt);
  }
  addNode<T extends AudioNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }
  free() {
    if (this.isDead) return;
    this.isDead = true;
    for (const node of this.nodes) {
      try {
        node.disconnect();
      } catch {
        /* already */
      }
    }
    this.nodes.length = 0;
    const voices = this.engine.voices,
      i = voices.indexOf(this);
    if (i >= 0) voices.splice(i, 1);
  }
  /** Fade out fast and stop (voice stealing). */
  kill(fade = 0.03) {
    const t = this.engine.clock ?? this.engine.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + fade);
    for (const node of this.nodes)
      if (node instanceof AudioScheduledSourceNode) {
        try {
          node.stop(t + fade + 0.01);
        } catch {
          /* not started */
        }
      }
    // if a source never started, onended never fires: free after the fade regardless
    setTimeout(() => this.free(), (fade + 0.1) * 1000 + Math.max(0, this.startTime - t) * 1000);
  }
}

/** Make a voice, stealing the oldest one of its category if the category is full. Null if inaudible. */
export function createVoice(options: VoiceOptions = {}): Voice | null {
  if (!currentEngine) return null;
  const position = options.position === undefined ? pendingPosition : options.position;
  if (position && spatialize(position).gain < 0.015) return null;
  const category = options.category ?? 'sfx';
  let node = 0,
    oldest: Voice | null = null;
  for (const voice of currentEngine.voices)
    if (voice.category === category && !voice.isDead && voice.activeSources > 0) {
      node++;
      if (!oldest || voice.startTime < oldest.startTime) oldest = voice;
    }
  // (offline renders schedule everything before playing, so nothing has ended yet: no stealing there)
  if (node >= VOICE_LIMITS[category] && oldest && currentEngine.clock === null) {
    oldest.kill();
    const i = currentEngine.voices.indexOf(oldest);
    if (i >= 0) currentEngine.voices.splice(i, 1);
  }
  return new Voice(currentEngine, options);
}
