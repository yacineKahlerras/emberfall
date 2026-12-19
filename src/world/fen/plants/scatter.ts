/** Where the marsh plants go: reed beds on the waterline, sedge on the banks, lilies and duckweed on open water. */

import * as THREE from 'three';
import { MARSH, roadDistance } from '../../layout';
import { WATER_LEVEL, groundY, isBlocked, rand, randRange } from '../common';

/** Instance transforms (and per-instance tints) for each plant mesh. */
export interface PlantPlacements {
  reeds: THREE.Matrix4[];
  sedges: THREE.Matrix4[];
  pads: THREE.Matrix4[];
  flowers: THREE.Matrix4[];
  duckweed: THREE.Matrix4[];
  padTints: THREE.Color[];
  flowerTints: THREE.Color[];
  duckweedTints: THREE.Color[];
}

// scratch objects reused while composing the instance matrices
const matrix = new THREE.Matrix4(),
  rotation = new THREE.Quaternion(),
  euler = new THREE.Euler();

/** A random spot in (or just around) the fen. */
const randomSpotInFen = () => {
  const angle = rand() * Math.PI * 2,
    distance = Math.sqrt(rand()) * MARSH.r * 1.15;
  return [MARSH.x + Math.cos(angle) * distance, MARSH.z + Math.sin(angle) * distance] as const;
};
const isFreeSpot = (x: number, z: number, pad: number) => !isBlocked(x, z, pad) && roadDistance(x, z) > 3.5;

// reed beds: clusters of clumps on the waterline
function scatterReedBeds({ reeds }: PlantPlacements) {
  for (let attempt = 0; attempt < 900 && reeds.length < 360; attempt++) {
    const [bedX, bedZ] = randomSpotInFen();
    const groundHeight = groundY(bedX, bedZ);
    if (groundHeight < WATER_LEVEL - 0.55 || groundHeight > WATER_LEVEL + 0.3 || !isFreeSpot(bedX, bedZ, 0.8)) continue;
    const clumpCount = 3 + Math.floor(rand() * 6);
    for (let i = 0; i < clumpCount; i++) {
      const x = bedX + randRange(-2.2, 2.2),
        z = bedZ + randRange(-2.2, 2.2),
        y = groundY(x, z);
      if (y < WATER_LEVEL - 0.7 || y > WATER_LEVEL + 0.45 || !isFreeSpot(x, z, 0.6)) continue;
      euler.set(randRange(-0.08, 0.08), rand() * 6.28, randRange(-0.08, 0.08), 'YXZ');
      const scale = randRange(0.75, 1.25);
      matrix.compose(
        new THREE.Vector3(x, y, z),
        rotation.setFromEuler(euler),
        new THREE.Vector3(scale, scale * randRange(0.85, 1.2), scale),
      );
      reeds.push(matrix.clone());
    }
  }
}

// sedge tufts on the mud banks
function scatterSedges({ sedges }: PlantPlacements) {
  for (let attempt = 0; attempt < 1400 && sedges.length < 420; attempt++) {
    const [x, z] = randomSpotInFen();
    const groundHeight = groundY(x, z);
    if (groundHeight < WATER_LEVEL - 0.05 || groundHeight > WATER_LEVEL + 1.4 || !isFreeSpot(x, z, 0.4)) continue;
    const scale = randRange(0.7, 1.4);
    matrix.compose(
      new THREE.Vector3(x, groundHeight, z),
      rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
      new THREE.Vector3(scale, scale, scale),
    );
    sedges.push(matrix.clone());
  }
}

/** A colony of lily pads around (colonyX, colonyZ), a few in flower. */
function addLilyColony({ pads, padTints, flowers, flowerTints }: PlantPlacements, colonyX: number, colonyZ: number) {
  const padCount = 4 + Math.floor(rand() * 10);
  for (let i = 0; i < padCount; i++) {
    const angle = rand() * 6.28,
      distance = Math.sqrt(rand()) * 2.0;
    const x = colonyX + Math.cos(angle) * distance,
      z = colonyZ + Math.sin(angle) * distance;
    if (WATER_LEVEL - groundY(x, z) < 0.12 || !isFreeSpot(x, z, 1.2)) continue;
    const scale = randRange(0.6, 1.5);
    matrix.compose(
      new THREE.Vector3(x, WATER_LEVEL + 0.025 + rand() * 0.006, z),
      rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
      new THREE.Vector3(scale, 1, scale),
    );
    pads.push(matrix.clone());
    const brightness = randRange(0.75, 1.15);
    padTints.push(new THREE.Color(brightness * randRange(0.9, 1.15), brightness, brightness * randRange(0.8, 1.0)));
    if (rand() < 0.07) {
      matrix.compose(
        new THREE.Vector3(x + randRange(-0.08, 0.08), WATER_LEVEL + 0.035, z + randRange(-0.08, 0.08)),
        rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
        new THREE.Vector3(1, 1, 1).multiplyScalar(randRange(0.8, 1.3)),
      );
      flowers.push(matrix.clone());
      flowerTints.push(new THREE.Color(rand() < 0.5 ? 0xf4f1ea : 0xe9c6d2));
    }
  }
}

/** Up to three duckweed rafts drifting near (colonyX, colonyZ). */
function addDuckweedRafts({ duckweed, duckweedTints }: PlantPlacements, colonyX: number, colonyZ: number) {
  for (let i = 0; i < 3; i++) {
    const x = colonyX + randRange(-4, 4),
      z = colonyZ + randRange(-4, 4);
    if (WATER_LEVEL - groundY(x, z) < 0.08 || !isFreeSpot(x, z, 1.2)) continue;
    matrix.compose(
      new THREE.Vector3(x, WATER_LEVEL + 0.02, z),
      rotation.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * 6.28),
      new THREE.Vector3(randRange(0.5, 2.2), 1, randRange(0.5, 1.6)),
    );
    duckweed.push(matrix.clone());
    const brightness = randRange(0.8, 1.15);
    duckweedTints.push(new THREE.Color(brightness, brightness, brightness * randRange(0.7, 1.0)));
  }
}

// lily pad colonies and duckweed rafts on open water
function scatterOpenWater(placements: PlantPlacements) {
  for (let attempt = 0; attempt < 700 && placements.pads.length < 420; attempt++) {
    const [colonyX, colonyZ] = randomSpotInFen();
    const depth = WATER_LEVEL - groundY(colonyX, colonyZ);
    if (depth < 0.2 || !isFreeSpot(colonyX, colonyZ, 1.6)) continue;
    addLilyColony(placements, colonyX, colonyZ);
    if (rand() < 0.6) addDuckweedRafts(placements, colonyX, colonyZ);
  }
}

export function scatterPlants(): PlantPlacements {
  const placements: PlantPlacements = {
    reeds: [],
    sedges: [],
    pads: [],
    flowers: [],
    duckweed: [],
    padTints: [],
    flowerTints: [],
    duckweedTints: [],
  };
  scatterReedBeds(placements);
  scatterSedges(placements);
  scatterOpenWater(placements);
  return placements;
}
