/**
 * Emberfall's entry point. Builds the valley step by step behind the loading screen (each `bootStep` label shows
 * there), creates the player and fills the world, wires up the title screen, then starts the frame loop.
 * The per-frame work lives in src/app/, and the placing of enemies, chests and shrines in src/game/populate/.
 */
import { followSun, scene, renderer, camera, composer } from './core/engine';
import { batch } from './core/batch';
import { addSmokeSource } from './game/smoke';
import { buildTerrain, buildGrass } from './world/terrain';
import { buildNature } from './world/nature';
import { buildCamp, buildCastle } from './world/structures';
import { buildWayside } from './world/wayside';
import { buildFen } from './world/fen';
import { buildFrontier } from './world/frontier';
import { buildTown, smokeSpots } from './world/town';
import { spawnCritters } from './actors/critters';
import { spawnDog } from './actors/dog';
import { buildHorse } from './actors/horse';
import { buildFishing } from './game/fishing';
import { buildSecrets } from './game/secrets';
import { buildLandmarks } from './world/landmarks';
import { buildRest } from './game/rest';
import { buildLife } from './world/life';
import { Player } from './actors/player';
import { game } from './game/state';
import { buildPeople } from './game/story';
import { snapCamera, cameraState } from './game/camera';
import { setTravelHandler } from './game/menus';
import { bootStep, bootDone } from './core/boot';
import { populateWorld } from './game/populate';
import { connectProgressToHud } from './app/progress-display';
import { setUpStartScreen } from './app/start-screen';
import { prepareFrameLoop, frame } from './app/loop';
import { installDebugHook } from './app/debug-hook';

// ---------- Build the world ----------
await bootStep('Shaping the valley');
buildTerrain();
await bootStep('Raising Emberfall');
buildTown();
for (const spot of smokeSpots) addSmokeSource(spot, spot.y < 6);
await bootStep('Building Ravenhold Keep');
buildCamp();
buildCastle();
await bootStep('Mapping the frontier');
buildFrontier();
buildFen();
buildWayside();
buildFishing();
await bootStep('Hiding old secrets');
buildSecrets(); // before nature: trees keep clear of the spirits' stones
buildLandmarks(); // after secrets (keeps emberling spots stable), before nature (trees keep clear)
await bootStep('Planting the forests');
buildNature();
await bootStep('Growing the meadows');
buildGrass();
buildLife(); // wind, cloud shadows, leaves, pollen, dragonflies, songbirds, lake life (needs the grass ground map)
batch.build();

await bootStep('Waking the townsfolk');
createPlayerAndCompanions();

await bootStep('Rousing the dead');
populateWorld();

await bootStep('Lighting the campfires');
buildRest(); // campfire rest spots: after enemies, shrines and chests exist
pointCameraAtPlayer();
connectProgressToHud();

setUpStartScreen();
prepareFrameLoop();

// Compile every shader now, behind the loading screen, so the first real frame does not hitch.
await bootStep('Kindling the lights');
await warmUpShaders();
bootDone();
requestAnimationFrame(frame);

installDebugHook();

/** The hero, the townsfolk, the valley's animals, the dog and the horse. */
function createPlayerAndCompanions() {
  game.player = new Player();
  buildPeople();
  spawnCritters();
  spawnDog(4, 60);
  buildHorse();
}

/** Put the camera behind the player (and again after every fast travel), and aim the sun's shadows there. */
function pointCameraAtPlayer() {
  snapCamera();
  followSun(game.player.position);
  setTravelHandler(() => {
    cameraState.yaw = game.player.yaw;
    snapCamera();
  });
}

async function warmUpShaders() {
  try {
    await renderer.compileAsync(scene, camera);
    composer.render();
  } catch (err) {
    console.warn('[boot] shader warm-up skipped', err);
  }
}
