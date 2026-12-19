/** The atmosphere's per-frame update: composes the light step by step and writes it to the scene. */
import * as THREE from 'three';
import { scanLightDrivenMaterials } from './light-driven-materials';
import { computeFrameLight } from './frame-light';
import { updateSkyDome, rebakeSkyLightIfSunMoved, updateSunAndMoonDiscs } from './sky';
import { updateKeyLight, updateAmbientLight } from './lights';
import { updateFog, updateGroundFog } from './fog';
import { applyCryptLook, updatePostEffects, updateGlowMaterials } from './post';
import { updateWaterMistAndSmoke, updateDistantRanges } from './followers';
import { updateFireflies } from './fireflies';

let scanTimer = 0,
  scanCount = 0;

/** Late-built glow pieces (detached props, interiors) are picked up a couple of times after start. */
function rescanLateMaterials(dt: number) {
  scanTimer += dt;
  if (scanCount < 3 && scanTimer > [3, 15, 45][scanCount]) {
    scanCount++;
    scanLightDrivenMaterials();
  }
}

/**
 * Per frame, from updateWeather (after updateCrypt). `rain` 0..1; `indoors`: the crypt owns the light.
 */
export function updateAtmosphere(dt: number, playerPos: THREE.Vector3, rain: number, indoors: boolean) {
  rescanLateMaterials(dt);
  const frame = computeFrameLight(dt, playerPos, rain);
  updateSkyDome(frame, dt);
  if (indoors) {
    applyCryptLook();
    return;
  }
  rebakeSkyLightIfSunMoved(frame);
  updateKeyLight(frame);
  updateAmbientLight(frame);
  const fog = updateFog(frame);
  updateGroundFog(frame, fog, dt);
  updateSunAndMoonDiscs(frame);
  updatePostEffects(frame);
  updateGlowMaterials(frame);
  updateWaterMistAndSmoke(fog);
  updateFireflies(frame.night, frame.cloudCover);
  updateDistantRanges(fog);
}
