// Hooks set by other modules: what happens when the player reads a sign or prays at a shrine.
import type * as THREE from 'three';

export const interactHandlers = {
  onRead: null as ((text: string, title?: string) => void) | null,
  onShrine: null as ((pos: THREE.Vector3) => void) | null,
};

/** @public Kept on purpose (an unconnected feature the owner wants): knip skips @public exports. */
export function setShrineHandler(fn: (pos: THREE.Vector3) => void) {
  interactHandlers.onShrine = fn;
}
export function setReadHandler(fn: (text: string, title?: string) => void) {
  interactHandlers.onRead = fn;
}
export const readText = (text: string, title?: string) => interactHandlers.onRead?.(text, title);
