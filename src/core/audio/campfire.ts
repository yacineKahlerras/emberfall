// Campfires: the nearest one crackles quietly as a looping voice that follows the listener, with now and then a pop.
import type { Vec, Voice } from './engine';
import { currentEngine, listener, now, createVoice, spatialize, withPosition, randomBetween } from './engine';
import { worldSounds } from './sfx/world';
import { fireLoopSample } from './sfx/samples';

// ---------- campfires ----------
let campfires: Vec[] = [];
let fireLoop: {
    voice: Voice;
    gain: GainNode;
    lowpass: BiquadFilterNode;
    panner: StereoPannerNode;
    source: AudioBufferSourceNode;
  } | null = null,
  fireReleaseAt = 0,
  nextPopTime = 0;
/** Where the campfires burn (ground-level flames): each crackles quietly when you are near. Call once when the world is built. */
export function setCampfires(spots: Vec[]) {
  campfires = spots.map((spot) => ({ x: spot.x, y: spot.y, z: spot.z }));
}
/** The nearest campfire's burning, as one looping voice that follows the listener; plus now and then a pop. */
export function updateCampfire(indoors: number) {
  if (!currentEngine || !listener.set) return;
  const time = now();
  if (fireLoop && fireLoop.voice.isDead) fireLoop = null;
  let best: Vec | null = null,
    bestDistance = 22;
  for (const spot of campfires) {
    const distance = Math.hypot(spot.x - listener.x, spot.z - listener.z);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = spot;
    }
  }
  if (!best || indoors > 0.5) {
    if (fireLoop) {
      if (!fireReleaseAt) {
        fireReleaseAt = time + 2;
        fireLoop.gain.gain.setTargetAtTime(0.0001, time, 0.4);
      } else if (time > fireReleaseAt) {
        try {
          fireLoop.source.stop(time + 0.05);
        } catch {
          /* stopped */
        }
        fireLoop = null;
        fireReleaseAt = 0;
      }
    }
    return;
  }
  fireReleaseAt = 0;
  if (!fireLoop) {
    const voice = createVoice({ category: 'amb', gain: 1, send: 0.06, position: null });
    if (!voice) return;
    const ctx = voice.engine.ctx,
      gain = voice.addNode(ctx.createGain()),
      lowpass = voice.addNode(ctx.createBiquadFilter()),
      panner = voice.addNode(ctx.createStereoPanner()),
      source = ctx.createBufferSource();
    gain.gain.value = 0.0001;
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 6000;
    lowpass.Q.value = 0.5;
    source.buffer = fireLoopSample();
    source.loop = true;
    source.connect(lowpass).connect(gain).connect(panner).connect(voice.out);
    source.start(time, Math.random() * 5);
    voice.trackSource(source, time + 3600);
    fireLoop = { voice, gain, lowpass, panner, source };
  }
  const spatial = spatialize(best);
  fireLoop.gain.gain.setTargetAtTime(0.0001 + 0.12 * spatial.gain * spatial.gain, time, 0.25); // falls off faster than a one-shot: a small fire
  fireLoop.lowpass.frequency.setTargetAtTime(Math.min(9000, spatial.cutoff), time, 0.25);
  fireLoop.panner.pan.setTargetAtTime(spatial.pan, time, 0.15);
  if (bestDistance < 12 && time > nextPopTime) {
    if (nextPopTime > 0 && time - nextPopTime < 10) withPosition(best, () => worldSounds.crackle(Math.random() < 0.15));
    nextPopTime = time + randomBetween(2.5, 7);
  }
}
