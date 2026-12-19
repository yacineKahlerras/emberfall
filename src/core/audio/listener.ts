// The listener (the camera) and playing any sound effect at a world position.
import type { Vec } from './engine';
import { listener, withPosition } from './engine';
import { sfx } from './sfx';

// ---------- 3D ----------
/** Call every frame with the camera position and its yaw (game/camera.ts cam.yaw: forward = (sin yaw, 0, cos yaw)). */
export function setListener(position: Vec, yaw: number) {
  listener.x = position.x;
  listener.y = position.y ?? 0;
  listener.z = position.z;
  listener.yaw = yaw;
  listener.set = true;
}
/** Play any sfx at a world position: distance attenuation, air absorption, pan relative to the camera. */
export function sfx3d<K extends keyof typeof sfx>(name: K, position: Vec, ...args: Parameters<(typeof sfx)[K]>) {
  withPosition(position, () => (sfx[name] as (...args: unknown[]) => void)(...args));
}
