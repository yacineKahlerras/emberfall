/** Small colour helpers shared by the atmosphere's palettes and lighting steps. */
import * as THREE from 'three';

export const linearColor = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
export const hexColor = (hex: number) => new THREE.Color(hex);
export const blackColor = () => linearColor(0, 0, 0);
export const whiteColor = () => linearColor(1, 1, 1);
/** Perceived brightness of a linear colour. */
export function luminance(c: THREE.Color) {
  return c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
}
