// The world map's page elements (looked up once).
import { byId } from '../ui';

// ======================================================================
// World map (M): painted from the terrain, with fast travel between shrines
// ======================================================================
export const mapEl = byId('worldmap');
export const mapCanvas = byId('map-canvas') as HTMLCanvasElement;
export const mapPins = byId('map-pins');
export const mapHint = byId('map-hint');
export const mapWrap = mapEl.querySelector('.map-wrap') as HTMLElement;
export const mapInner = mapEl.querySelector('.map-inner') as HTMLElement;
export const fogCanvas = byId('map-fog') as HTMLCanvasElement;
