// Opening the world map (M / Tab): paint it on first use, reset the zoom, draw the fog and the markers.
import { sfx } from '../../core/audio';
import { game } from '../state';
import { mapEl } from './map-dom';
import { drawFog } from './map-fog';
import { drawMapPins } from './map-pins';
import { mapState } from './map-state';
import { bakeMap, mapTerrain } from './map-terrain';
import { applyView, mapView } from './map-view';

export function openMap() {
  if (!mapTerrain.isBaked) bakeMap();
  mapState.isOpen = true;
  game.mode = 'menu';
  mapEl.classList.remove('hidden');
  mapEl.classList.remove('opening');
  void mapEl.offsetWidth;
  mapEl.classList.add('opening');
  document.exitPointerLock?.();
  drawFog();
  mapView.zoom = 1;
  mapView.x = mapView.y = 0;
  applyView();
  drawMapPins();
  sfx.open();
}
