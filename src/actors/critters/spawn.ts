// Where the animals, flocks and butterflies live: populating the world once at start.
import { rng } from '../../core/math';
import { spawnButterflies } from './butterflies';
import { Critter } from './critter';
import { Flock } from './flock';
import { critters, flocks } from './registry';
import { Species } from './species';

export function spawnCritters() {
  const addGroup = (kind: Species, count: number, home: { x: number; z: number; r: number }) => {
    for (let i = 0; i < count; i++) {
      const angle = rng() * Math.PI * 2,
        radius = Math.sqrt(rng()) * home.r;
      critters.push(new Critter(kind, home.x + Math.cos(angle) * radius, home.z + Math.sin(angle) * radius, home));
    }
  };
  addGroup('chicken', 6, { x: -10, z: 66, r: 5 }); // by the hay cart
  addGroup('chicken', 5, { x: 30, z: 82, r: 6 }); // near the fields
  addGroup('sheep', 9, { x: -42, z: 87, r: 10 }); // pasture
  addGroup('cow', 3, { x: -42, z: 87, r: 8 });
  addGroup('deer', 5, { x: -80, z: 30, r: 14 }); // edge of the western woods
  addGroup('deer', 4, { x: 75, z: -30, r: 14 });
  flocks.push(new Flock(0, 55, 7, 30, 28, 0.12));
  flocks.push(new Flock(-95, -10, 9, 40, 34, -0.09));
  flocks.push(new Flock(0, -122, 6, 22, 38, 0.15));
  flocks.push(new Flock(-10, 62, 9, 18, 18, -0.16)); // swallows low over the town
  flocks.push(new Flock(92, 45, 6, 20, 16, 0.11)); // over the lake
  flocks.push(new Flock(40, 90, 8, 24, 20, 0.13)); // over the fields

  // more life in and around town
  addGroup('cat', 3, { x: 0, z: 55, r: 28 });
  addGroup('pigeon', 14, { x: 2, z: 58, r: 9 }); // pecking around the fountain square
  addGroup('chicken', 4, { x: 22, z: 40, r: 4 });
  addGroup('pig', 4, { x: -48, z: 70, r: 5 });
  addGroup('goat', 4, { x: -34, z: 98, r: 7 });
  addGroup('horse', 2, { x: 30, z: 27, r: 5 }); // grazing east of Brann's camp (Bramble stands by the camp)
  addGroup('horse', 2, { x: -30, z: 80, r: 6 });
  addGroup('rabbit', 6, { x: 45, z: 110, r: 18 });
  addGroup('rabbit', 5, { x: -60, z: 40, r: 15 });
  addGroup('duck', 7, { x: 92, z: 45, r: 14 }); // swimming on the lake
  addGroup('deer', 4, { x: -110, z: -40, r: 16 });
  // the woods: squirrels darting between trunks, foxes on the prowl
  for (const [x, z] of [
    [-90, -5],
    [-120, 10],
    [-75, -35],
    [-105, -50],
    [-130, -15],
    [-85, 25],
    [95, -60],
    [120, -85],
    [85, -90],
    [115, -50],
  ])
    addGroup('squirrel', 3, { x, z, r: 9 });
  addGroup('fox', 2, { x: -95, z: 15, r: 22 });
  addGroup('fox', 2, { x: -120, z: -45, r: 20 });
  addGroup('fox', 2, { x: 100, z: -55, r: 18 });
  // the wider lands: Millbrook's livestock, game in the far woods and on the heath
  addGroup('chicken', 6, { x: 14, z: 182, r: 6 });
  addGroup('sheep', 8, { x: -14, z: 200, r: 10 });
  addGroup('cow', 3, { x: 26, z: 202, r: 8 });
  addGroup('goat', 3, { x: -6, z: 172, r: 5 });
  addGroup('cat', 2, { x: 6, z: 188, r: 14 });
  addGroup('deer', 5, { x: -92, z: 150, r: 16 }); // southern wood
  addGroup('deer', 4, { x: -200, z: 20, r: 18 }); // western pines
  addGroup('deer', 4, { x: 200, z: 40, r: 20 }); // east heath
  addGroup('rabbit', 6, { x: 160, z: -40, r: 20 });
  addGroup('rabbit', 5, { x: -60, z: 170, r: 16 });
  addGroup('fox', 2, { x: -210, z: 70, r: 20 });
  addGroup('squirrel', 3, { x: -100, z: 115, r: 9 });
  addGroup('squirrel', 3, { x: -215, z: 35, r: 9 });
  flocks.push(new Flock(6, 188, 7, 26, 22, 0.12)); // swallows over Millbrook
  flocks.push(new Flock(-230, -40, 5, 30, 40, -0.1)); // crows circling the Old Watch
  flocks.push(new Flock(220, 0, 6, 34, 30, 0.08)); // over the heath
  spawnButterflies();
}
