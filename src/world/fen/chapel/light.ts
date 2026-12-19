/** The cold light from the great window, pulsing faintly. */

import * as THREE from 'three';

export const chapelLight = new THREE.PointLight(0x5fd8c8, 0, 24, 1.4);
export function updateChapel(time: number) {
  chapelLight.intensity = 9 * (0.82 + 0.12 * Math.sin(time * 0.9) + 0.06 * Math.sin(time * 2.7 + 1.3));
}
