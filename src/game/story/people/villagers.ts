// Emberfall's generic villagers: random looks, walkers looping the plaza and pairs chatting,
// each with a daily routine (home, tavern or the plaza brazier of an evening).
import * as THREE from 'three';
import { Npc } from '../../../actors/npcs';
import { CITY } from '../../../world/layout';
import { nearestDoor, routine, type Role } from '../../schedule';
import { SKIN_COLORS, HAIR_COLORS, CLOTH_COLORS, GOSSIP_LINES, VILLAGER_NAMES } from './villager-data';

type NpcLook = ConstructorParameters<typeof Npc>[1];

export function villagers() {
  const randomFrom = (arr: number[]) => arr[Math.floor(Math.random() * arr.length)];
  const randomLook = (): NpcLook => {
    const isWoman = Math.random() < 0.5;
    const cloth = randomFrom(CLOTH_COLORS);
    return {
      skin: randomFrom(SKIN_COLORS),
      shirt: isWoman ? randomFrom([0xf3ead8, 0xe8dcc4, cloth]) : cloth,
      pants: randomFrom([0x3b3027, 0x4a3a2a, 0x2f3b4a, 0x5a4a3a]),
      boots: randomFrom([0x2a1f18, 0x4a3426]),
      hair: randomFrom(HAIR_COLORS),
      hairStyle: isWoman
        ? randomFrom([0, 1, 2]) === 0
          ? 'long'
          : Math.random() < 0.5
            ? 'bun'
            : 'ponytail'
        : Math.random() < 0.7
          ? 'short'
          : 'bald',
      dress: isWoman ? cloth : undefined,
      dressLength: 0.7 + Math.random() * 0.15,
      beard: !isWoman && Math.random() < 0.35 ? randomFrom(HAIR_COLORS) : undefined,
      hat: Math.random() < 0.15 ? 'straw' : undefined,
      blush: isWoman && Math.random() < 0.6,
      apron: Math.random() < 0.2 ? 0xf3ead8 : undefined,
    } as NpcLook;
  };
  let nameIndex = 0;
  const nextName = () => VILLAGER_NAMES[nameIndex++ % VILLAGER_NAMES.length];
  const talk = () => ({ lines: [GOSSIP_LINES[Math.floor(Math.random() * GOSSIP_LINES.length)]] });
  const out: Npc[] = [];
  // walkers looping around the plaza and down the streets
  for (let i = 0; i < 9; i++) {
    const startAngle = Math.random() * Math.PI * 2;
    const loopRadius = 11 + Math.random() * 3;
    const loop = Array.from({ length: 6 }, (_, step) => {
      const angle = startAngle + (step / 6) * Math.PI * 2 * (i % 2 ? 1 : -1);
      return new THREE.Vector3(CITY.x + Math.cos(angle) * loopRadius, 0, CITY.z + Math.sin(angle) * loopRadius);
    });
    if (i % 3 === 0)
      loop.splice(
        2,
        0,
        new THREE.Vector3(CITY.x + (Math.random() - 0.5) * 3, 0, CITY.z + 30),
        new THREE.Vector3(CITY.x, 0, CITY.z + 19),
      );
    const start = loop[0];
    const walker = new Npc(
      nextName(),
      randomLook(),
      start.x,
      start.z,
      0,
      talk,
      loop,
      1.3 + Math.random() * 0.5,
      i === 4 ? 0.72 : 1,
    );
    // evenings: two warm their hands at the plaza brazier, one keeps it all night, one goes for an ale, the rest go home
    const role: Role = (['fire', 'fire', 'sitter', 'home', 'home', 'tavern', 'home', 'home', 'home'] as Role[])[i];
    walker.routine = routine(role, {
      slot: i === 5 ? 1 : i,
      lantern: i === 6 || i === 8 || i === 2,
      door: nearestDoor(start.x, start.z, i % 2 ? -1 : nearestDoor(start.x, start.z)),
    });
    out.push(walker);
  }
  // pairs chatting
  // the first pair drinks at the Ember & Anvil of an evening, the third gathers at the brazier, the others go home
  const pairRoles: Role[] = ['tavern', 'home', 'fire', 'home'];
  for (const [pairIndex, [x, z, facing]] of (
    [
      [-8, -5, 0.3],
      [7, 15, 2.2],
      [-3, 26, 1.0],
      [12, -16, 4.0],
    ] as const
  ).entries()) {
    const offsetX = Math.sin(facing) * 0.75,
      offsetZ = Math.cos(facing) * 0.75;
    const first = new Npc(
      nextName(),
      randomLook(),
      CITY.x + x - offsetX,
      CITY.z + z - offsetZ,
      facing,
      talk,
      [],
      1.6,
      1,
      true,
    );
    const second = new Npc(
      nextName(),
      randomLook(),
      CITY.x + x + offsetX,
      CITY.z + z + offsetZ,
      facing + Math.PI,
      talk,
      [],
      1.6,
      1,
      true,
    );
    const role = pairRoles[pairIndex],
      door = nearestDoor(CITY.x + x, CITY.z + z);
    first.routine = routine(role, { slot: 2, door, lantern: pairIndex === 3 });
    second.routine = routine(role, {
      slot: 3,
      door: role === 'home' ? nearestDoor(CITY.x + x, CITY.z + z, door) : door,
    });
    out.push(first, second);
  }
  return out;
}
