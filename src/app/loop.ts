// The frame loop: each animation frame runs one tick (gameplay, world, HUD, sound, render) in a fixed order,
// and a crash in one frame is logged once instead of stopping the game.
import * as THREE from 'three';
import { composer, grade, timeUniform } from '../core/engine';
import { input } from '../core/input';
import { feel } from '../game/fx';
import { game } from '../game/state';
import { updateSave } from '../game/save';
import { updateActors, stepPhysics } from './simulate';
import { updateDeathAndRespawn } from './respawn';
import { updateBossBar } from './boss-bar';
import { updateZoneBanners } from './zone-banners';
import { emitFireAndFountainParticles } from './fire-and-fountain';
import { updatePlaces, updateSceneryAndCamera } from './world-update';
import { updateHealthDisplay, updateHudAndMenus } from './hud-update';
import { updateMusicAndAmbience } from './soundtrack';

// ---------- Main loop ----------
let victoryCard: HTMLElement | null = null;
const isVictoryShown = () => !!victoryCard && !victoryCard.classList.contains('hidden');
let clock: THREE.Timer;

/** One bad frame must never stop the game: log it once and carry on. */
const seenErrors = new Set<string>();
/** Test windows (?win=NAME) idle at ~12 fps while unfocused, leaving the shared GPU to the one being looked at. */
const IS_TEST_WINDOW = new URLSearchParams(location.search).has('win');
let lastTickTime = 0;

/** Look up the elements and start the clock; call once before the first frame. */
export function prepareFrameLoop() {
  victoryCard = document.getElementById('victory');
  clock = new THREE.Timer();
}

export function frame(now = 0) {
  if (IS_TEST_WINDOW && !document.hasFocus() && now - lastTickTime < 80) {
    requestAnimationFrame(frame);
    return;
  }
  lastTickTime = now;
  try {
    tick();
  } catch (err) {
    const key = String((err as Error)?.stack ?? err);
    if (!seenErrors.has(key)) {
      seenErrors.add(key);
      console.error('[frame]', err);
    }
    input.endFrame();
    try {
      composer.render();
    } catch {
      /* keep looping */
    }
  }
  requestAnimationFrame(frame);
}

function tick() {
  clock.update();
  const realDt = Math.min(clock.getDelta(), 1 / 20);
  const dt = advanceGameClock(realDt);

  if (game.mode !== 'start' && game.mode !== 'menu') {
    // talking or reading holds the fight still (no free hits either way, no free stalling)
    updateActors(dt, game.mode === 'dialog' || isVictoryShown());
  }
  stepPhysics(dt);

  updateDeathAndRespawn(realDt);
  updateBossBar();
  updateZoneBanners(realDt);
  emitFireAndFountainParticles(realDt);
  updatePlaces(dt);
  updateSceneryAndCamera(dt, realDt);
  updateHealthDisplay(realDt);
  updateHudAndMenus(dt, realDt);
  updateMusicAndAmbience(realDt);
  updateSave(realDt);
  grade.uniforms.uTime.value = game.time % 100;

  input.endFrame();
  composer.render();
}

/** Turn real frame time into gameplay time (hit-stop and slow-motion) and advance the game and shader clocks. */
function advanceGameClock(realDt: number) {
  // Hit-stop: gameplay freezes for a few frames when big hits land.
  feel.hitStop -= realDt;
  feel.slowT -= realDt;
  const dt = feel.hitStop > 0 ? realDt * 0.05 : feel.slowT > 0 ? realDt * 0.4 : realDt;
  game.time += dt;
  timeUniform.value += realDt;
  return dt;
}
