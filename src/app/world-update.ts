// Animates the living world each frame (towns, fen, smoke, fires, trees, grass, weather), moves the camera, and
// keeps the sun's shadows and the depth-of-field focus following the player.
import { camera, followSun, updateSunSprite } from '../core/engine';
import { setListener } from '../core/audio';
import { updateCulling } from '../core/cull';
import { updateSmoke } from '../game/smoke';
import { fx } from '../game/fx';
import { game } from '../game/state';
import { updateCamera, cameraState } from '../game/camera';
import { updateGrass } from '../world/terrain';
import { updateNature, focusView } from '../world/nature';
import { updateInteriors } from '../world/interiors';
import { updateFlames } from '../world/structures';
import { updateFen } from '../world/fen';
import { updateFrontier } from '../world/frontier';
import { updateTown } from '../world/town';
import { updateCrypt } from '../world/crypt';
import { updateWeather } from '../world/weather';
import { updateLandmarks } from '../world/landmarks';
import { updateLife } from '../world/life';
import { debugView } from './debug-view';

/** Towns, the frontier, the fen, the barrow and chimney smoke. */
export function updatePlaces(dt: number) {
  updateTown(dt);
  updateFrontier(dt);
  updateFen(dt, game.player.position);
  updateCrypt(dt);
  updateSmoke(dt, game.time);
}

/** Effects, nature, culling, camera, sound listener, sky, weather and wildlife; then aim the sun and focus. */
export function updateSceneryAndCamera(dt: number, realDt: number) {
  fx.update(dt);
  updateFlames(game.time);
  updateLandmarks(realDt);
  updateNature(game.time, game.player.position);
  updateInteriors(dt, game.player.position);
  updateCulling(realDt, game.player.position);
  updateGrass(game.player.position, game.player.position);
  if (!debugView.on) updateCamera(realDt);
  setListener(camera.position, cameraState.yaw);
  updateSunSprite();
  updateWeather(dt, camera.position, game.player.position);
  updateLife(realDt, camera.position, game.player.position);
  followSun(game.player.position);
  camera.updateMatrixWorld();
  focusView.value
    .copy(game.player.position)
    .setY(game.player.position.y + 1.1)
    .applyMatrix4(camera.matrixWorldInverse);
}
