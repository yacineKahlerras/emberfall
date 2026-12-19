// Watchman Aldric, Emberfall's night watchman.
import { pick } from '../../../core/math';
import { Npc } from '../../../actors/npcs';
import { CITY } from '../../../world/layout';
import { nearestDoor, routine } from '../../schedule';

/** The night watchman: indoors by day, walks a lantern round the plaza and the north street all night. */
export function nightWatch() {
  const door = nearestDoor(CITY.x + 4, CITY.z - 24);
  const watchman = new Npc(
    'Watchman Aldric',
    {
      skin: 0xc58c6a,
      shirt: 0x3a4a6a,
      pants: 0x3b3027,
      boots: 0x2a1f18,
      hair: 0x5a5a5a,
      beard: 0x7a7a7a,
      hood: 0x2c3a52,
      cape: 0x2c3a52,
      belt: 0x6a4a2a,
      sword: 'iron',
    },
    CITY.x + 4,
    CITY.z - 20,
    0,
    () => ({
      lines: [
        pick([
          'Night watch. Somebody has to keep the lanterns honest.',
          'Quiet tonight. I prefer them quiet. Off you go, and mind the dark.',
          "Ten years I've walked this round. The fountain's the only one who never sleeps.",
        ]),
      ],
    }),
    [],
    1.35,
  );
  watchman.routine = routine('watch', { lantern: true, door });
  return watchman;
}
