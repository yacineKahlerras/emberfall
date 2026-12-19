// Ducking: pulling music and ambience down for a moment under dialogue and big hits.
// ---------- ducking ----------
import { currentEngine, now } from './current';

/** Pull music and ambience down for a moment (dialogue, big hits). Depth 0..1. */
export function duck(depth: number, hold: number) {
  if (!currentEngine) return;
  const time = now();
  currentEngine.duckDepth = time > currentEngine.duckUntil ? depth : Math.max(depth, currentEngine.duckDepth);
  currentEngine.duckUntil = Math.max(currentEngine.duckUntil, time + hold);
}
let lastDuckLevel = 1;
/** Called every frame: applies the current duck to the buses. */
export function updateDuck() {
  if (!currentEngine) return;
  const time = now();
  if (time > currentEngine.duckUntil) currentEngine.duckDepth = 0;
  const level = 1 - currentEngine.duckDepth;
  if (level === lastDuckLevel) return;
  lastDuckLevel = level;
  currentEngine.musicDuck.gain.setTargetAtTime(0.35 + 0.65 * level, time, currentEngine.duckDepth > 0 ? 0.05 : 0.6);
  currentEngine.ambDuck.gain.setTargetAtTime(0.5 + 0.5 * level, time, currentEngine.duckDepth > 0 ? 0.05 : 0.6);
}
