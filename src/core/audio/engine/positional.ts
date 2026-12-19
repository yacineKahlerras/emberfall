import type { Vec } from './types';

// The listener (camera) and positional sound: distance gain, stereo pan and air absorption.
// ---------- listener and positional sound ----------
export const listener = { x: 0, y: 0, z: 0, yaw: Math.PI, set: false };
/** Pending position for the next voices (set by sfx3d around a call). */
export let pendingPosition: Vec | null = null;
export function withPosition<T>(position: Vec | null | undefined, fn: () => T): T {
  const prev = pendingPosition;
  pendingPosition = position ?? null;
  try {
    return fn();
  } finally {
    pendingPosition = prev;
  }
}
export const MAX_HEARING_DISTANCE = 70;
/** Distance gain, stereo pan and air-absorption cutoff for a world position, relative to the listener. */
export function spatialize(position: Vec) {
  const dx = position.x - listener.x,
    dz = position.z - listener.z,
    dy = (position.y ?? listener.y) - listener.y;
  const distance = Math.hypot(dx, dy, dz);
  const refDistance = 5;
  let gain = distance <= refDistance ? 1 : refDistance / (refDistance + 1.15 * (distance - refDistance));
  gain *= 1 - smoothstep(MAX_HEARING_DISTANCE * 0.6, MAX_HEARING_DISTANCE, distance);
  // camera forward is (sin yaw, cos yaw), right is (-cos yaw, sin yaw) (see game/camera.ts)
  const rightX = -Math.cos(listener.yaw),
    rightZ = Math.sin(listener.yaw),
    forwardX = Math.sin(listener.yaw),
    forwardZ = Math.cos(listener.yaw);
  const flatDistance = Math.hypot(dx, dz) || 1;
  const side = (dx * rightX + dz * rightZ) / flatDistance,
    front = (dx * forwardX + dz * forwardZ) / flatDistance;
  const pan = Math.max(-1, Math.min(1, side * 0.85 * smoothstep(0.5, 3, distance)));
  const behind = front < 0 ? -front : 0;
  const cutoff = Math.max(1200, 19000 * Math.exp(-distance / 32) * (1 - behind * 0.35));
  return { d: distance, gain, pan, cutoff };
}
function smoothstep(a: number, buffer: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (buffer - a)));
  return t * t * (3 - 2 * t);
}
