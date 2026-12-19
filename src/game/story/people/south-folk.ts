// The people of the south: Millbrook's folk, the wayside traders and hermit, Elsie and Wilma,
// Reeve Holt, Brother Osric, and Cobb in the Redcaps' cage.
import * as THREE from 'three';
import { pick } from '../../../core/math';
import { Npc } from '../../../actors/npcs';
import { HAMLET } from '../../../world/layout';
import { frontierSpots } from '../../../world/frontier';
import { WAYSIDE } from '../../../world/wayside';
import { openShop } from '../../menus';
import { REEVE_POSITION, OSRIC_POSITION } from '../places';
import { ELSIE_POSITION, elsieTalk, wilmaTalk } from '../elsie';
import { reeveTalk, osricTalk, cobbTalk, fennTalk } from '../talk/south-quest-givers';

// ---------- Folk of the south ----------
export function southFolk() {
  const groundPoint = (x: number, z: number) => new THREE.Vector3(x, 0, z);
  const hamletWalkSpots = frontierSpots.villagers;
  return [
    new Npc(
      'Marta the Trader',
      {
        skin: 0xe8b896,
        shirt: 0x6a3a5a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x3a2a1a,
        hairStyle: 'bun',
        dress: 0x6a3a5a,
        dressLength: 0.8,
        apron: 0xe8dcc0,
        belt: 0xd4af37,
      },
      frontierSpots.merchant.x,
      frontierSpots.merchant.z,
      frontierSpots.merchantYaw,
      () => ({
        lines: [
          pick([
            'Potions, steel and stitching. Whatever keeps you breathing, I sell.',
            "Since the Redcaps took the road, nobody comes to buy. You're a sight for sore eyes.",
          ]),
        ],
        onEnd: () => openShop('Marta the Trader'),
      }),
    ),
    new Npc(
      'Old Fenn',
      {
        skin: 0xc8a080,
        shirt: 0x5a4a38,
        pants: 0x3b3027,
        boots: 0x2a1f18,
        hair: 0xd8d8d0,
        beard: 0xd8d8d0,
        hood: 0x4a3e30,
        cape: 0x4a3e30,
      },
      WAYSIDE.hermit.x + 1.6,
      WAYSIDE.hermit.z + 1.6,
      Math.PI + 0.8,
      fennTalk,
    ),
    new Npc(
      'Pell the Tinker',
      {
        skin: 0xe0ac8a,
        shirt: 0x8a5a2a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x8a4a20,
        hat: 'cap',
        hatColor: 0x3a5a3a,
        apron: 0x6a4a2a,
        belt: 0xd4af37,
      },
      WAYSIDE.waystation.x - 1.2,
      WAYSIDE.waystation.z + 2.4,
      0.4,
      () => ({
        lines: [
          pick([
            "Road's long and the heath is longer. Best stock up while you can.",
            "Pell's the name, pots and potions the game. Mostly potions.",
          ]),
        ],
        onEnd: () => openShop('Pell the Tinker'),
      }),
    ),
    new Npc(
      'Elsie',
      {
        skin: 0xf4d4bc,
        shirt: 0x6a8a3a,
        pants: 0x5a4a3a,
        boots: 0x3a2a1e,
        hair: 0xc8501a,
        hairStyle: 'ponytail',
        dress: 0x6a8a3a,
        dressLength: 0.6,
        blush: true,
      },
      ELSIE_POSITION.x,
      ELSIE_POSITION.z,
      0.5,
      elsieTalk,
      [],
      1.6,
      0.68,
    ),
    new Npc(
      'Cobb the Carter',
      {
        skin: 0xc58c6a,
        shirt: 0x8a6a3a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x6a4a2a,
        beard: 0x6a4a2a,
        hairStyle: 'short',
      },
      frontierSpots.prisoner.x,
      frontierSpots.prisoner.z,
      Math.PI,
      cobbTalk,
    ),
    new Npc(
      'Hamlet Child',
      {
        skin: 0xf0c8a8,
        shirt: 0x3a7aa0,
        pants: 0x5a4a3a,
        boots: 0x3a2a1e,
        hair: 0xe8c070,
        hairStyle: 'spiky',
        blush: true,
      },
      hamletWalkSpots[0].x,
      hamletWalkSpots[0].z,
      0,
      () => ({
        lines: [
          pick([
            'Are you here to fight the Redcaps? Can I watch? From really far away?',
            "Brother Osric says the fen lights are souls. I think they're just big fireflies.",
          ]),
        ],
      }),
      hamletWalkSpots.slice(0, 5).map((spot) => spot.clone()),
      3.2,
      0.7,
    ),
    new Npc(
      'Reeve Holt',
      {
        skin: 0xc58c6a,
        shirt: 0x5a6a3a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x8a8a8a,
        beard: 0x8a8a8a,
        hat: 'cap',
        hatColor: 0x3a4a2a,
        belt: 0x6a4a2a,
      },
      REEVE_POSITION.x,
      REEVE_POSITION.z,
      Math.PI,
      reeveTalk,
    ),
    new Npc(
      'Brother Osric',
      {
        skin: 0xe0ac8a,
        shirt: 0x4a3a2a,
        pants: 0x3a2a1e,
        boots: 0x2a1f18,
        hair: 0x6a6a6a,
        hairStyle: 'bald',
        hood: 0x3a2a1e,
        dress: 0x4a3a2a,
        dressLength: 0.95,
        belt: 0x8a6a3a,
      },
      OSRIC_POSITION.x,
      OSRIC_POSITION.z,
      -Math.PI / 2,
      osricTalk,
    ),
    new Npc(
      'Wilma',
      {
        skin: 0xf0c8a8,
        shirt: 0xd8b56a,
        pants: 0x5a4a3a,
        boots: 0x3a2a1e,
        hair: 0xc07030,
        hairStyle: 'bun',
        dress: 0x8a3a2a,
        dressLength: 0.75,
        apron: 0xf3ead8,
        blush: true,
      },
      HAMLET.x - 6,
      HAMLET.z + 4,
      0,
      wilmaTalk,
      hamletWalkSpots.length > 6
        ? [hamletWalkSpots[5], hamletWalkSpots[6], hamletWalkSpots[7], hamletWalkSpots[1]].map((spot) => spot.clone())
        : [groundPoint(HAMLET.x - 6, HAMLET.z + 4), groundPoint(HAMLET.x + 2, HAMLET.z + 8)],
    ),
    new Npc(
      'Tobias',
      {
        skin: 0xc58c6a,
        shirt: 0x7a5a3a,
        pants: 0x4a4a3a,
        boots: 0x3a2a1e,
        hair: 0x2a1a10,
        hat: 'straw',
        beard: 0x2a1a10,
      },
      HAMLET.x + 9,
      HAMLET.z + 9,
      Math.PI,
      () => ({
        lines: [
          pick([
            "Wheat's good this year. If the bandits don't burn it.",
            'Lights in the fen at night. Blue ones. My nan said never follow them.',
          ]),
        ],
      }),
      [
        groundPoint(HAMLET.x + 9, HAMLET.z + 9),
        groundPoint(HAMLET.x + 14, HAMLET.z - 2),
        groundPoint(HAMLET.x + 4, HAMLET.z - 10),
      ],
    ),
  ];
}
