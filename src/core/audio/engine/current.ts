// Which engine is current (the live one, or an offline one while rendering a test) and its clock.
import type { Engine } from './types';

export let currentEngine: Engine | null = null;
export const now = () => (currentEngine ? (currentEngine.clock ?? currentEngine.ctx.currentTime) : 0);

/** Run fn with another engine current (offline rendering for tests). */
export function withEngine<T>(engine: Engine, fn: () => T): T {
  const prev = currentEngine;
  currentEngine = engine;
  try {
    return fn();
  } finally {
    currentEngine = prev;
  }
}
export function setEngine(engine: Engine) {
  currentEngine = engine;
}
