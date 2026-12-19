// The people of the woods: Edda the woodcutter, Wynn the herbalist, Sister Aveline at the glade
// shrine, and Garrick the hunter with his wolf-hunt side quest.
import { sfx, music } from '../../../core/audio';
import { Npc, type Talk } from '../../../actors/npcs';
import { POI } from '../../../world/layout';
import { rewards } from '../../interact';
import { ui } from '../../ui';
import { quest, WOLVES_NEEDED } from '../quest';

// ---------- Folk of the woods ----------
const garrickTalk = (): Talk => {
  if (quest.wolves < 0)
    return {
      lines: [
        "Easy, knight. Garrick, hunter. I track what lives in Thornwood, and lately it's tracking me.",
        'Wolves. Bigger than they should be, eyes like coals. And past the thorns, the Broodmother spins her nest.',
        `Thin the pack for me: ${WOLVES_NEEDED} wolves. I'll make it worth your while.`,
      ],
      onEnd: () => {
        quest.wolves = 0;
        ui.toast('Side quest: Wolf Hunt');
        sfx.chime();
      },
    };
  if (quest.wolves < WOLVES_NEEDED)
    return {
      lines: [
        `${WOLVES_NEEDED - quest.wolves} more. They den in the Whispering Woods and roam Thornwood. Listen for the howls.`,
      ],
    };
  if (quest.wolves === WOLVES_NEEDED)
    return {
      lines: ["Ha! That's the pack broken. Take this: my grandfather's amulet. Wolf-heart, they called it."],
      onEnd: () => {
        quest.wolves = 99;
        rewards.vitality(20)();
        music.stinger('quest');
      },
    };
  return {
    lines: quest.brood
      ? ['The Broodmother, dead? I can sleep in a tree again.']
      : ["Stay off the webs. If they catch you, you'll move like you're wading through honey."],
  };
};

export function forestFolk() {
  return [
    new Npc(
      'Edda the Woodcutter',
      {
        skin: 0xc58c6a,
        shirt: 0x7a3a2a,
        pants: 0x4a3a2a,
        boots: 0x3a2a1e,
        hair: 0xc07030,
        hairStyle: 'ponytail',
        apron: 0x5a4a3a,
        forearm: 0xc58c6a,
      },
      POI.woodcutter.x + 2,
      POI.woodcutter.z,
      -Math.PI / 2,
      () => ({
        lines: quest.mossroot
          ? ['The old oak is quiet now. The birds came back the same morning.']
          : [
              'Careful in there. Deep in the woods stands Old Mossroot, the oldest tree there is.',
              'Lately it walks. Roots tear up the ground where it steps. Chopped wood for thirty years and never once saw a tree swing back.',
            ],
      }),
    ),
    new Npc(
      'Wynn the Herbalist',
      {
        skin: 0xf0c8a8,
        shirt: 0x3f7a4a,
        pants: 0x4a5a3a,
        boots: 0x3a2a1e,
        hair: 0xe8e8e8,
        hairStyle: 'long',
        hood: 0x2f5a3a,
        dress: 0x3f7a4a,
        dressLength: 0.85,
        blush: true,
      },
      POI.herbalist.x,
      POI.herbalist.z + 2,
      Math.PI,
      () => ({
        lines: [
          'Moonleaf glows under the pines. Pick it and press it to a wound. Faster than any potion of mine.',
          'Glowcaps work too, if you can stand the taste.',
        ],
      }),
    ),
    new Npc(
      'Garrick the Hunter',
      {
        skin: 0x9a6a4a,
        shirt: 0x5a4a2a,
        pants: 0x3b3027,
        boots: 0x2a1f18,
        hair: 0x2a1a10,
        beard: 0x2a1a10,
        hood: 0x4a5a3a,
        cape: 0x4a5a3a,
        sword: 'iron',
      },
      POI.hunter.x + 1,
      POI.hunter.z,
      Math.PI / 2,
      garrickTalk,
    ),
    new Npc(
      'Sister Aveline',
      {
        skin: 0xe0ac8a,
        shirt: 0xe9e2f5,
        pants: 0xb8a8d8,
        boots: 0x6a5a8a,
        hair: 0x2a1a10,
        hairStyle: 'bun',
        dress: 0xd8d0e8,
        dressLength: 0.9,
        belt: 0xd4af37,
      },
      POI.glade.x + 3,
      POI.glade.z - 1,
      -Math.PI / 2,
      () => ({
        lines: [
          'The old shrines still answer prayers. Kneel, and your blade will burn brighter for a while.',
          'There is another in Thornwood, if you can reach it.',
        ],
      }),
    ),
  ];
}
