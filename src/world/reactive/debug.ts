import { grassCutAt, grassDensity } from '../terrain';
import { waterRing, stampFootprint } from './decals';
import { tracks } from './tracks';

/** Testing. */
export const reactiveDebug = {
  ring: (x: number, z: number) => waterRing(x, z, 0.2, 1.5, 1.5),
  print: (x: number, z: number, yaw = 0, hoof = false) => stampFootprint(x, z, yaw, hoof, 1, 1),
  get tracks() {
    return tracks.size;
  },
  grass: (x: number, z: number) => [grassDensity(x, z), grassCutAt(x, z)],
};
