// The title screen's Begin / Continue / New game buttons, and what happens when play starts.
import { input } from '../core/input';
import { initAudio, stepSound, installUiSounds } from '../core/audio';
import { footEvents } from '../actors/humanoid';
import { restoreHunt } from '../game/hunts';
import { game } from '../game/state';
import { ui } from '../game/ui';
import { snapCamera, cameraState } from '../game/camera';
import { hasSave, loadGame, clearSave } from '../game/save';
import { announceStartingZone } from './zone-banners';

// ---------- Start screen ----------
export function setUpStartScreen() {
  const playButton = document.getElementById('play') as HTMLButtonElement;
  const newGameButton = document.getElementById('newgame') as HTMLButtonElement;
  const hasSavedGame = hasSave();
  playButton.textContent = hasSavedGame ? 'Continue' : 'Begin';
  newGameButton.classList.toggle('hidden', !hasSavedGame);
  newGameButton.addEventListener('click', () => {
    clearSave();
    start(false);
  });
  function start(shouldContinue = hasSavedGame) {
    if (game.mode !== 'start') return;
    if (shouldContinue && loadGame()) {
      cameraState.yaw = game.player.yaw;
      snapCamera();
      restoreHunt();
    }
    initAudio();
    installUiSounds();
    footEvents.onStep = stepSound;
    ui.hideStart();
    ui.showHud(true);
    ui.swordName(game.player.swordName, false);
    input.enabled = true;
    input.requestLock();
    game.mode = 'play';
    announceStartingZone();
  }
  playButton.addEventListener('click', () => start());
  addEventListener('keydown', (e) => {
    if (e.code === 'Enter' && game.mode === 'start') start();
  });
  document.getElementById('victory-close')!.addEventListener('click', () => {
    ui.victory(false);
    input.requestLock();
  });
}
