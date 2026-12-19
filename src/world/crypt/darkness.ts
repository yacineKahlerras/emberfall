/** The crypt's darkness: while the player is inside, the sun, sky light, environment and fog are swapped for the crypt's, and the overworld is hidden. */
import * as THREE from 'three';
import { hideOutside } from '../../core/perf';
import { scene, sun } from '../../core/engine';
import { game } from '../../game/state';
import { CRYPT, inCrypt } from '../layout';
import { cryptRoot } from './shared';

// ======================================================================
// Darkness: swap the outdoor light for the crypt's while the player is inside
// ======================================================================
/** The lighting settings the darkness swaps: hemisphere light, environment and fog. */
interface Lighting {
  hemiIntensity: number;
  hemiSkyColor: THREE.Color;
  hemiGroundColor: THREE.Color;
  environmentIntensity: number;
  fogColor: THREE.Color;
  fogNear: number;
  fogFar: number;
}
export const darkness = {
  isInside: false,
  /** The outdoor lighting captured at build time, restored on leaving. */
  outdoor: null as null | (Lighting & { sunIntensity: number }),
  hemiLight: null as THREE.HemisphereLight | null,
};
const CRYPT_LIGHTING: Lighting = {
  hemiIntensity: 0.26,
  hemiSkyColor: new THREE.Color(0x6a7890),
  hemiGroundColor: new THREE.Color(0x2a2018),
  environmentIntensity: 0.05,
  fogColor: new THREE.Color(0x080706),
  fogNear: 3,
  fogFar: 34,
};

/** Blend the scene lighting from outdoor (0) to crypt darkness (1). */
function applyDarkness(insideAmount: number) {
  const outdoor = darkness.outdoor!,
    fog = scene.fog as THREE.Fog | null;
  sun.intensity = outdoor.sunIntensity * (1 - insideAmount);
  if (darkness.hemiLight) {
    darkness.hemiLight.intensity =
      outdoor.hemiIntensity + (CRYPT_LIGHTING.hemiIntensity - outdoor.hemiIntensity) * insideAmount;
    darkness.hemiLight.color.lerpColors(outdoor.hemiSkyColor, CRYPT_LIGHTING.hemiSkyColor, insideAmount);
    darkness.hemiLight.groundColor.lerpColors(outdoor.hemiGroundColor, CRYPT_LIGHTING.hemiGroundColor, insideAmount);
  }
  scene.environmentIntensity =
    outdoor.environmentIntensity + (CRYPT_LIGHTING.environmentIntensity - outdoor.environmentIntensity) * insideAmount;
  if (fog) {
    fog.color.lerpColors(outdoor.fogColor, CRYPT_LIGHTING.fogColor, insideAmount);
    fog.near = outdoor.fogNear + (CRYPT_LIGHTING.fogNear - outdoor.fogNear) * insideAmount;
    fog.far = outdoor.fogFar + (CRYPT_LIGHTING.fogFar - outdoor.fogFar) * insideAmount;
  }
}

/** Check whether the player is inside; on a change (or when forced) swap the lighting and hide or show the overworld. */
export function refreshInside(force = false) {
  const playerPosition = game.player?.position;
  if (!playerPosition || !darkness.outdoor) return;
  const isNowInside = inCrypt(playerPosition.x, playerPosition.z);
  if (isNowInside === darkness.isInside && !force) return;
  darkness.isInside = isNowInside;
  cryptRoot.visible = isNowInside;
  applyDarkness(isNowInside ? 1 : 0);
  // the barrow is fully enclosed: stop drawing the overworld (terrain, grass, trees, town...) meanwhile
  hideOutside(isNowInside ? CRYPT_BOX : null, [cryptRoot]);
}
const CRYPT_BOX = new THREE.Box3(
  new THREE.Vector3(CRYPT.x0 - 2, -50, CRYPT.z0 - 2),
  new THREE.Vector3(CRYPT.x1 + 2, 100, CRYPT.z1 + 2),
);

/** Remember the outdoor lighting (sun, hemisphere light, environment, fog) to restore on leaving. */
export function captureOutdoorLighting() {
  darkness.hemiLight =
    (scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight) ?? null;
  const fog = scene.fog as THREE.Fog | null;
  darkness.outdoor = {
    sunIntensity: sun.intensity,
    hemiIntensity: darkness.hemiLight?.intensity ?? 0,
    hemiSkyColor: darkness.hemiLight?.color.clone() ?? new THREE.Color(),
    hemiGroundColor: darkness.hemiLight?.groundColor.clone() ?? new THREE.Color(),
    environmentIntensity: scene.environmentIntensity,
    fogColor: fog?.color.clone() ?? new THREE.Color(),
    fogNear: fog?.near ?? 90,
    fogFar: fog?.far ?? 360,
  };
}
