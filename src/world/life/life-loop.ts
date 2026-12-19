/** Builds every life system once, and steps them (with the wind and the lake) every frame. */
import * as THREE from 'three';
import { game } from '../../game/state';
import { LAKE, inCrypt } from '../layout';
import { updateLake } from '../lake';
import { weather } from '../weather';
import { wind, updateWind } from '../wind';
import { cameraCenterUniform } from './ground-sampling';
import { leafMesh, buildLeaves } from './leaves';
import { moteDriftUniform, pollenMotes, buildPollenMotes } from './pollen';
import { dragonflies, buildDragonflies } from './dragonflies';
import { birdMesh, buildBirds } from './bird-mesh';
import { updateBirds } from './birds';
import { updateGrassBenders } from './grass-benders';

export function buildLife() {
  buildLeaves();
  buildPollenMotes();
  buildDragonflies();
  buildBirds();
}

export const lifeToggles = { leaves: true, motes: true, dragonflies: true, birds: true, clouds: true };

/** Per frame, after updateWeather (reads weather.rain). cameraPos: the camera position; player: the player's feet. */
export function updateLife(dt: number, cameraPos: THREE.Vector3, player: THREE.Vector3) {
  const isIndoors = inCrypt(player.x, player.z);
  updateWind(dt, weather.rain, isIndoors);
  cameraCenterUniform.value.set(cameraPos.x, cameraPos.z);
  moteDriftUniform.value.x += wind.dir.x * wind.strength * 1.1 * dt;
  moteDriftUniform.value.y += wind.dir.y * wind.strength * 1.1 * dt;
  moteDriftUniform.value.set(moteDriftUniform.value.x % 4000, moteDriftUniform.value.y % 4000);
  if (pollenMotes) {
    pollenMotes.visible = lifeToggles.motes && !isIndoors && weather.rain < 0.95;
    (pollenMotes.material as THREE.ShaderMaterial).uniforms.uRain.value = weather.rain;
  }
  if (leafMesh) leafMesh.visible = lifeToggles.leaves && !isIndoors;
  if (dragonflies)
    dragonflies.visible =
      lifeToggles.dragonflies &&
      weather.rain < 0.3 &&
      Math.hypot(cameraPos.x - LAKE.x, cameraPos.z - LAKE.z) < LAKE.r + 55;
  if (birdMesh) birdMesh.visible = lifeToggles.birds && !isIndoors;
  if (game.player) updateGrassBenders(player);
  updateLake(dt, player, isIndoors ? 0 : weather.rain);
  if (lifeToggles.birds && !isIndoors) updateBirds(dt, player);
}
