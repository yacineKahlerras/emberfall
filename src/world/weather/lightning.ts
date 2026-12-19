import * as THREE from 'three';
import { camera } from '../../core/engine';
import { heightAt } from '../layout';
import { feel } from '../../game/fx';
import { STROKE_PATTERNS } from './lightning-strokes';
import { lightningBolt, boltUniforms, buildBolt, traceBolt } from './lightning-bolt';

/**
 * Thunderstorm lightning, all preallocated:
 * - the flash: a short flickering envelope (a main stroke and a few return strokes). atmosphere.ts adds it
 *   to the sky, the hemisphere light, the environment and the fog. Scaled by the comfort setting
 *   feel.flashScale.
 * - the bolt: one jagged ribbon mesh (main channel + two forks) off in the storm, 140-360 m away,
 *   rebuilt in place for each strike, plus a big soft glow in the cloud base above it. Additive, unfogged,
 *   so bloom catches it. About 40% of strikes are in-cloud sheet lightning: a dimmer flash and no bolt.
 * - thunder: queued at distance / 343 m/s and handed to `lightning.onThunder` (and sfx.thunder if the audio
 *   module grows one), with the distance and a loudness 0..1.
 */
export const lightning = {
  /** current flash level 0..~1.2, already scaled by feel.flashScale (read by atmosphere.ts) */
  flash: 0,
  /** debug: hold the current flash (for screenshots) */
  freeze: false,
  /** strikes so far (debug) */
  strikes: 0,
  /** Called when a strike's thunder reaches the listener: distance in metres, loudness 0..1. */
  onThunder: null as ((distance: number, loudness: number) => void) | null,
};

let strokePattern = STROKE_PATTERNS[0];
let flashTime = 99,
  flashPeak = 1,
  isBoltShowing = false;

const cameraDirection = new THREE.Vector3();
/** Is the point (x,y,z) visible from `from` over the terrain? 16 height samples (strike time only). */
function hasClearSight(from: THREE.Vector3, x: number, y: number, z: number) {
  for (let i = 1; i < 16; i++) {
    const fraction = i / 16;
    const sampleX = from.x + (x - from.x) * fraction,
      sampleZ = from.z + (z - from.z) * fraction,
      sampleY = from.y + (y - from.y) * fraction;
    if (heightAt(sampleX, sampleZ) > sampleY) return false;
  }
  return true;
}
/** Thunder on its way: fires at `time` (on the lightning clock), with the strike's distance and loudness. */
const pendingThunder: { time: number; distance: number; loudness: number }[] = Array.from({ length: 6 }, () => ({
  time: -1,
  distance: 0,
  loudness: 0,
}));
let lightningClock = 0;

/**
 * Strike now. `bolt`: draw a visible bolt (otherwise sheet lightning in the clouds).
 * Placed around `center` (the player), in front of the camera more often than not, so it is seen
 * (`inView`: well inside the view, for debugging).
 */
export function strike(center: THREE.Vector3, withBolt = Math.random() < 0.6, inView = false) {
  if (!lightningBolt.mesh) buildBolt();
  strokePattern = STROKE_PATTERNS[(Math.random() * STROKE_PATTERNS.length) | 0];
  flashTime = 0;
  lightning.strikes++;
  const bolt = lightningBolt.mesh,
    glow = lightningBolt.glow;
  let distance: number;
  if (withBolt && bolt && glow) {
    // somewhere ahead of the camera (±70 degrees) most of the time
    camera.getWorldDirection(cameraDirection);
    const ahead = Math.atan2(cameraDirection.x, cameraDirection.z);
    // a few candidates: take the first whose lower bolt isn't hidden behind a hill (fog paints hills sky-grey)
    let x = 0,
      z = 0,
      ground = 0;
    distance = 0;
    for (let tries = 0; tries < 8; tries++) {
      const angle = ahead + (Math.random() - 0.5) * (inView ? 0.9 : Math.random() < 0.75 ? 2.4 : 6.28);
      distance = 140 + Math.random() * 220;
      x = center.x + Math.sin(angle) * distance;
      z = center.z + Math.cos(angle) * distance;
      ground = Math.max(heightAt(x, z), -1);
      if (hasClearSight(camera.position, x, ground + 25, z)) break;
    }
    const top = ground + 95 + Math.random() * 35;
    traceBolt(top - ground, top - ground + 4, 3.2 + Math.random() * 1.2, (Math.random() - 0.5) * 0.4);
    bolt.position.set(x, ground, z);
    bolt.rotation.set(0, Math.atan2(center.x - x, center.z - z), 0); // its plane faces the player
    glow.position.set(x, top + 10, z);
    glow.scale.setScalar(distance * 0.9);
    flashPeak = 0.85 + Math.random() * 0.3;
    isBoltShowing = true;
  } else {
    distance = 700 + Math.random() * 2200;
    flashPeak = 0.35 + Math.random() * 0.35;
    isBoltShowing = false;
  }
  // thunder after the sound has crossed the distance
  const slot = pendingThunder.find((thunder) => thunder.time < 0) ?? pendingThunder[0];
  slot.time = lightningClock + distance / 343;
  slot.distance = distance;
  slot.loudness = THREE.MathUtils.clamp(1.15 - distance / 2600, 0.25, 1) * (isBoltShowing ? 1 : 0.7);
}

/** Per frame. Advances the flash and fires queued thunder. */
export function updateLightning(dt: number) {
  lightningClock += dt;
  for (let i = 0; i < pendingThunder.length; i++) {
    const thunder = pendingThunder[i];
    if (thunder.time >= 0 && lightningClock >= thunder.time) {
      thunder.time = -1;
      lightning.onThunder?.(thunder.distance, thunder.loudness);
    }
  }
  if (flashTime > 2) {
    lightning.flash = 0;
    return;
  }
  if (!lightning.freeze) flashTime += dt;
  let flash = 0;
  for (let i = 0; i < strokePattern.length; i++) {
    const strokeStart = strokePattern[i][0];
    if (flashTime >= strokeStart)
      flash = Math.max(flash, strokePattern[i][1] * Math.exp(-(flashTime - strokeStart) * 16));
  }
  flash *= flashPeak;
  lightning.flash = flash * feel.flashScale;
  const bolt = lightningBolt.mesh,
    glow = lightningBolt.glow;
  if (bolt && glow) {
    const isVisible = isBoltShowing && flash > 0.01;
    bolt.visible = glow.visible = isVisible;
    if (isVisible) {
      // the bolt itself stays readable at low comfort settings; only the screen-wide flash is scaled fully
      const brightness = Math.min(1, flash * 1.6) * (0.45 + 0.55 * feel.flashScale);
      boltUniforms.uA.value = brightness;
      glow.material.color.setRGB(0.5, 0.55, 0.75).multiplyScalar(brightness * 1.4);
    }
  }
}
