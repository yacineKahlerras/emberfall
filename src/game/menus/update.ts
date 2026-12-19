// The menus' every-frame update: HUD and fog, shrine discovery, the compass, fast travel, and the
// map and shop keys.
import { input } from '../../core/input';
import { music } from '../../core/audio';
import { game } from '../state';
import { ui } from '../ui';
import { shrines } from '../interact';
import { updateFog } from '../fog';
import { updateHud } from '../hud';
import { inCrypt } from '../../world/layout';
import { compass, updateCompass } from './compass';
import { openMap } from './map';
import { closeMap, mapState } from './map-state';
import { buy, closeShop, shopState } from './shop';
import { WARES } from './shop-wares';
import { updateTravel } from './travel';

// ======================================================================
export function updateMenus(raw: number) {
  const player = game.player;
  updateHud(raw);
  if (game.mode === 'play' && !inCrypt(player.position.x, player.position.z))
    updateFog(raw, player.position.x, player.position.z);
  discoverShrines();
  if (game.mode === 'play' || game.mode === 'menu') updateCompass();
  compass.classList.toggle('hidden', game.mode === 'start');

  if (updateTravel(raw)) return;
  if (mapState.isOpen) {
    if (input.pressed('KeyM') || input.pressed('Escape') || input.pressed('Tab')) closeMap();
    return;
  }
  if (shopState.isOpen) {
    shopInput();
    return;
  }
  if (game.mode === 'play' && player.alive && (input.pressed('KeyM') || input.pressed('Tab'))) openMap();
}

/** Discover shrines by walking up to them. */
function discoverShrines() {
  const player = game.player;
  for (const shrine of shrines) {
    if (!shrine.found && Math.hypot(shrine.pos.x - player.position.x, shrine.pos.z - player.position.z) < 14) {
      shrine.found = true;
      ui.toast(`Shrine discovered: ${shrine.name}. Travel here from the map (M).`);
      music.stinger('shrine');
    }
  }
}

/** Number keys buy; Esc, E or Tab leave (but not on the frame the shop opened). */
function shopInput() {
  if (shopState.justOpened) {
    shopState.justOpened = false;
    return;
  }
  for (let i = 0; i < WARES.length; i++) if (input.pressed(`Digit${i + 1}`)) buy(i);
  if (input.pressed('Escape') || input.pressed('KeyE') || input.pressed('Tab')) closeShop();
}

export const menuOpen = () => mapState.isOpen || shopState.isOpen;
