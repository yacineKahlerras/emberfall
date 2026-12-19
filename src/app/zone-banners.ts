// Tracks which named zone the player is in, and shows its banner (and tells the music) when they cross into a new one.
import { ui } from '../game/ui';
import { game } from '../game/state';
import { music } from '../core/audio';
import { inCrypt } from '../world/crypt';
import { ZONE_NAMES, zoneAt, type Zone } from '../world/layout';

let lastZone: Zone = 'city';
let zoneCheckTimer = 0;

/** The zone the player was last seen in (updated twice a second during play). */
export const currentZone = () => lastZone;

/** On starting play: remember where the player stands, and name the place unless it's open fields or the barrow. */
export function announceStartingZone() {
  const startPosition = game.player.position;
  lastZone = zoneAt(startPosition.x, startPosition.z);
  if (!inCrypt(startPosition.x, startPosition.z) && lastZone !== 'fields') ui.banner(...ZONE_NAMES[lastZone]);
}

// zone banners
export function updateZoneBanners(realDt: number) {
  zoneCheckTimer -= realDt;
  if (zoneCheckTimer <= 0 && game.mode === 'play') {
    zoneCheckTimer = 0.5;
    const zone = zoneAt(game.player.position.x, game.player.position.z);
    if (zone !== lastZone) {
      lastZone = zone;
      if (zone !== 'fields') ui.banner(...ZONE_NAMES[zone]);
      music.discover(zone);
    }
  }
}
