/**
 * The menus that sit over the game: the compass bar, the world map (M) with fast travel between
 * shrines, and the merchant's shop. Also the places, lairs and quest target they point at.
 */
import { installUiSounds } from '../../core/audio';
import { byId } from './dom';
import { closeMap } from './map-state';
import { closeShop } from './shop';

export { places, lairs, questTarget, navOrigin, type Place } from './places';
// what has been bought lives in gearState (the knight's model reads it to show the gear)
export { bought } from '../gearState';
export { openShop } from './shop';
export { setTravelHandler } from './travel';
export { updateMenus, menuOpen } from './update';

byId('map-close').addEventListener('click', () => closeMap());
installUiSounds(); // hover / click on every button, ware, map shrine and pause row (idempotent)
byId('shop-close').addEventListener('click', closeShop);
