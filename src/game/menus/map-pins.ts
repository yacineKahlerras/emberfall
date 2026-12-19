// The world map's markers: places, regions, lairs, shrines (click to travel), the quest, your horse and you.
import { game } from '../state';
import { quest } from '../story';
import { horse, ride, HORSE_NAME } from '../../actors/horse';
import { inCrypt, ZONE_NAMES, FOREST_W, FOREST_E, FOREST_S, PINES_W, MARSH } from '../../world/layout';
import { mausoleumDoor } from '../../world/fen/graveyard';
import { shrines } from '../interact';
import { isRevealed } from '../fog';
import { mapPins, mapHint } from './map-dom';
import { toMap } from './map-terrain';
import { justDragged } from './map-view';
import { declutterMap } from './map-declutter';
import { places, lairs, questTarget } from './places';
import { travel } from './travel';

function areEnemiesNear() {
  const playerPosition = game.player.position;
  return game.enemies.some((e) => e.engaged && e.position.distanceTo(playerPosition) < 35);
}

export function drawMapPins() {
  mapPins.innerHTML = '';
  const add = (x: number, z: number, cls: string, html: string, title = '') => {
    const [left, top] = toMap(x, z);
    const el = document.createElement('div');
    el.className = `mpin ${cls}`;
    // labels keep a fixed size on screen while the map zooms
    el.style.left = `${left}%`;
    el.style.top = `${top}%`;
    el.innerHTML = html;
    if (title) el.title = title;
    mapPins.appendChild(el);
    return el;
  };
  // a place with a boss lair on it lifts its name above the lair's marker
  // towns are common knowledge; everything else must be found first
  const isKnown = (x: number, z: number, slack = 2) => isRevealed(x, z, slack);
  for (const place of places) {
    if (place.kind !== 'town' && !isKnown(place.x, place.z)) continue;
    const isCrowded = lairs.some((lair) => lair.alive() && Math.hypot(lair.pos.x - place.x, lair.pos.z - place.z) < 26);
    add(place.x, place.z, `label ${place.kind}${isCrowded ? ' above' : ''}`, `<i></i><span>${place.name}</span>`);
  }
  const region = (x: number, z: number, cls: string, name: string) => {
    if (isKnown(x, z, 4)) add(x, z, `label region${cls}`, `<span>${name}</span>`);
  };
  for (const [zone, at] of [
    ['forestW', FOREST_W],
    ['forestE', FOREST_E],
  ] as const)
    region(at.x, at.z, '', ZONE_NAMES[zone][0]);
  region(MARSH.x + 18, MARSH.z - 22, '', ZONE_NAMES.marsh[0]);
  region(FOREST_S.x + 6, FOREST_S.z + 16, ' small', 'Bramblewood');
  region(PINES_W.x, PINES_W.z, ' small', 'The Dark Pines');
  for (const lair of lairs)
    if (lair.alive() && isKnown(lair.pos.x, lair.pos.z)) add(lair.pos.x, lair.pos.z, 'boss', '<i></i>', lair.name);
  const isDanger = areEnemiesNear();
  const shardsFound = [...Array(12).keys()].filter((i) => quest.shards & (1 << i)).length;
  mapHint.innerHTML =
    (isDanger ? '<b class="warn">Enemies are near: you cannot travel now</b>' : 'Click a discovered shrine to travel') +
    ` · Scroll to zoom, drag to pan · <b>M</b> / <b>Esc</b> close · Ember Shards <b>${shardsFound}/12</b>`;
  for (const shrine of shrines) {
    if (!shrine.found && !isKnown(shrine.pos.x, shrine.pos.z)) continue;
    const el = add(
      shrine.pos.x,
      shrine.pos.z,
      `shrine${shrine.found ? '' : ' unknown'}${shrine.found && isDanger ? ' blocked' : ''}`,
      `<i></i><span>${shrine.found ? shrine.name : '?'}</span>`,
    );
    if (shrine.found && !isDanger) {
      el.setAttribute('role', 'button');
      el.addEventListener('click', () => {
        if (!justDragged()) travel(shrine);
      });
    }
  }
  if (questTarget.pos) add(questTarget.pos.x, questTarget.pos.z, 'quest', '<i></i>');
  if (horse && !ride.isRiding)
    add(horse.position.x, horse.position.z, 'horse', '<i></i>', `${HORSE_NAME} (G to whistle)`);
  const player = game.player;
  // underground in the barrow: show the player at its door
  const isUnderground = inCrypt(player.position.x, player.position.z);
  const playerPin = add(
    isUnderground ? mausoleumDoor.pos.x : player.position.x,
    isUnderground ? mausoleumDoor.pos.z : player.position.z,
    'me',
    '<b class="cone"></b><em class="ring"></em><i><svg viewBox="0 0 24 24"><path d="M12 2 L20 21 L12 16.5 L4 21 Z"/></svg></i>',
  );
  (playerPin.querySelector('i') as HTMLElement).style.transform = `rotate(${Math.PI - player.yaw}rad)`;
  (playerPin.querySelector('.cone') as HTMLElement).style.transform = `rotate(${Math.PI - game.cameraYaw}rad)`;
  declutterMap();
}
