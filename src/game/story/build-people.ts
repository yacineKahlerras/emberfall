// buildPeople(): puts every villager in the world, gives the townsfolk their daily routines,
// and hooks the story into enemy kills, boss intros and signpost reading.
import { Npc } from '../../actors/npcs';
import { setBossIntroHandler, setKillHandler } from '../../actors/enemies';
import { setReadHandler } from '../interact';
import { game } from '../state';
import { ui } from '../ui';
import { CITY } from '../../world/layout';
import { buildBrazier, nearestDoor, routine } from '../schedule';
import { onEnemyKilled } from './kills';
import { openRead } from './signposts';
import { townFolk } from './people/town-folk';
import { villagers } from './people/villagers';
import { forestFolk } from './people/forest-folk';
import { indoorFolk } from './people/indoor-folk';
import { southFolk } from './people/south-folk';
import { nightWatch } from './people/night-watch';

export function buildPeople() {
  const townsfolk: Npc[] = townFolk();
  game.npcs.push(...townsfolk, ...villagers(), ...forestFolk(), ...indoorFolk(), ...southFolk(), nightWatch());
  // daily routines: quest givers, healers and smiths never leave their spot; merchants stay open late by lantern light
  const [, , , brann, greta, odo, pip, hollis, bram] = townsfolk;
  greta.routine = routine('home', { door: nearestDoor(greta.position.x, greta.position.z) });
  pip.routine = routine('home', { door: nearestDoor(CITY.x + 4, CITY.z + 14) });
  bram.routine = routine('tavern', { slot: 0 });
  for (const n of [brann, odo, hollis]) n.lanternAtNight = true;
  for (const n of game.npcs)
    if (n.name === 'Marta the Trader' || n.name === 'Pell the Tinker' || n.name === 'Reeve Holt')
      n.lanternAtNight = true;
  buildBrazier();

  setKillHandler(onEnemyKilled);
  setBossIntroHandler((name, sub) => ui.banner(name, sub));
  setReadHandler((text, title) => openRead(text, title));
}
