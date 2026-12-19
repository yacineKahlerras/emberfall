// Pushes the settings out to the game (input, audio, camera, HUD, renderer) and saves them.
import { input, access } from '../../core/input';
import { volume } from '../../core/audio';
import { feel, setGlintPalette } from '../fx';
import { barkStyle } from '../schedule';
import { cameraState } from '../camera';
import { hudFade } from '../hud';
import { renderer, composer, sun, bloom, sunShafts } from '../../core/engine';
import { setGrassDensity } from '../../core/perf';
import { settings, firstRunProbe, SETTINGS_STORAGE_KEY } from './settings';

export function applySettings() {
  input.sens = settings.sens;
  input.invertY = settings.invertY;
  volume.set(settings.vol, settings.mus);
  feel.shakeScale = settings.shake;
  feel.flashScale = settings.flash;
  cameraState.baseFov = settings.fov;
  hudFade.enabled = settings.hudFade;
  access.sprintToggle = settings.sprintToggle;
  access.blockToggle = settings.blockToggle;
  cameraState.autoCentre = settings.autoCentre;
  barkStyle.scale = settings.barkSize;
  document.body.classList.toggle('big-text', settings.barkSize > 1);
  setGlintPalette(settings.glints);
  sunShafts.enabled = settings.shafts;
  bloom.enabled = settings.bloom;
  setGrassDensity(settings.grass);
  const shadowMapSize = settings.shadows === 'high' ? 4096 : 2048;
  if (sun.shadow.mapSize.x !== shadowMapSize) {
    sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    sun.shadow.map?.dispose();
    (sun.shadow as { map: unknown }).map = null;
  }
  const pixelRatio = Math.min(window.devicePixelRatio, 2) * settings.scale;
  if (Math.abs(renderer.getPixelRatio() - pixelRatio) > 0.01) {
    renderer.setPixelRatio(pixelRatio);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  // until the first-run probe has picked a preset, don't store one (so a closed tab probes again next time)
  try {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...settings, quality: firstRunProbe.isPending ? undefined : settings.quality }),
    );
  } catch {
    /* ignore */
  }
}
