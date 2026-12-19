// A plank jetty on posts, with stringers, cross beams, mooring posts, a lantern and a walkable collider.
import * as THREE from 'three';
import { staticBox } from '../../core/physics';
import { heightAt } from '../../world/layout';
import {
  dockBatcher,
  dockRandom,
  dockRandomRange,
  pickDockColor,
  IRON_COLOR,
  PLANK_COLORS,
  PLANK_COLORS_FEN,
  POST_COLOR,
  POST_COLOR_FEN,
  ROPE_COLOR,
} from './dock-kit';
import { WATER_LEVEL } from './state';

/** A plank jetty from (x0,z0) on the bank, running `len` metres along yaw (+Z local) out over the water. */
export function buildJetty(x0: number, z0: number, yaw: number, len: number, isFen: boolean) {
  const cosYaw = Math.cos(yaw),
    sinYaw = Math.sin(yaw);
  const fwd = { x: sinYaw, z: cosYaw },
    right = { x: cosYaw, z: -sinYaw };
  const JETTY_WIDTH = 1.7;
  const deckY = Math.max(heightAt(x0, z0) + 0.06, WATER_LEVEL + 0.5);
  const sagAt = (alongFraction: number) => (isFen ? Math.max(0, alongFraction - 0.6) * 0.22 : 0); // the fen jetty dips at its far end
  const toWorld = (localX: number, localZ: number) => ({
    x: x0 + right.x * localX + fwd.x * localZ,
    z: z0 + right.z * localX + fwd.z * localZ,
  });
  // planks across the jetty
  for (let localZ = 0.16; localZ < len; localZ += 0.31) {
    if (isFen && localZ > len * 0.4 && dockRandom() < 0.06) continue; // a missing board
    const plankPos = toWorld(dockRandomRange(-0.03, 0.03), localZ);
    const y = deckY - sagAt(localZ / len) + dockRandomRange(-0.006, 0.006);
    dockBatcher.add(
      new THREE.BoxGeometry(JETTY_WIDTH + dockRandomRange(-0.08, 0.06), 0.055, dockRandomRange(0.25, 0.29)),
      pickDockColor(isFen ? PLANK_COLORS_FEN : PLANK_COLORS),
      { x: plankPos.x, y, z: plankPos.z },
      [
        dockRandomRange(-0.01, 0.01),
        yaw + dockRandomRange(-0.03, 0.03),
        sagAt(localZ / len) ? dockRandomRange(-0.04, 0.04) : dockRandomRange(-0.008, 0.008),
      ],
    );
    if (dockRandom() < 0.5)
      for (const side of [-0.62, 0.62]) {
        const postPos = toWorld(side, localZ);
        dockBatcher.box(0.03, 0.012, 0.03, IRON_COLOR, postPos.x, y + 0.03, postPos.z);
      }
  }
  // stringers under the planks
  for (const side of [-0.62, 0.62]) {
    const stringerStart = toWorld(side, 0),
      stringerEnd = toWorld(side, len);
    dockBatcher.add(
      new THREE.BoxGeometry(0.1, 0.14, len),
      isFen ? POST_COLOR_FEN : POST_COLOR,
      {
        x: (stringerStart.x + stringerEnd.x) / 2,
        y: deckY - 0.1 - sagAt(0.8) * 0.5,
        z: (stringerStart.z + stringerEnd.z) / 2,
      },
      [-(sagAt(1) / len) * 0.6, yaw, 0],
    );
  }
  // post pairs with cross beams, a taller mooring post at each corner of the end
  const bays = Math.max(2, Math.round(len / 1.8));
  for (let i = 0; i <= bays; i++) {
    const localZ = (i / bays) * (len - 0.15) + 0.08;
    const y = deckY - sagAt(localZ / len);
    const isEnd = i === bays;
    for (const side of [-0.86, 0.86]) {
      const postPos = toWorld(side, localZ);
      const postBottom = heightAt(postPos.x, postPos.z) - 0.4,
        postTop = y + (isEnd ? 0.55 : -0.04);
      if (postTop - postBottom < 0.2) continue;
      dockBatcher.add(
        new THREE.CylinderGeometry(0.085, 0.1, postTop - postBottom, 7),
        isFen ? POST_COLOR_FEN : POST_COLOR,
        { x: postPos.x, y: (postTop + postBottom) / 2, z: postPos.z },
        [dockRandomRange(-0.03, 0.03), 0, dockRandomRange(-0.03, 0.03) + (isFen && isEnd && side > 0 ? 0.12 : 0)],
      );
      if (isEnd) {
        dockBatcher.add(new THREE.CylinderGeometry(0.1, 0.09, 0.04, 7), isFen ? POST_COLOR_FEN : POST_COLOR, {
          x: postPos.x,
          y: postTop + 0.02,
          z: postPos.z,
        });
        dockBatcher.add(new THREE.TorusGeometry(0.1, 0.022, 5, 12).rotateX(Math.PI / 2), ROPE_COLOR, {
          x: postPos.x,
          y: postTop - 0.18,
          z: postPos.z,
        });
        dockBatcher.add(new THREE.TorusGeometry(0.1, 0.022, 5, 12).rotateX(Math.PI / 2), ROPE_COLOR, {
          x: postPos.x,
          y: postTop - 0.24,
          z: postPos.z,
        });
      }
      // a band of green slime at the waterline
      if (postBottom < WATER_LEVEL)
        dockBatcher.add(new THREE.CylinderGeometry(0.105, 0.105, 0.18, 7), isFen ? 0x3e4a2e : 0x4c5a3a, {
          x: postPos.x,
          y: WATER_LEVEL + 0.02,
          z: postPos.z,
        });
    }
    const beamPos = toWorld(0, localZ);
    dockBatcher.add(
      new THREE.BoxGeometry(1.95, 0.12, 0.12),
      isFen ? POST_COLOR_FEN : POST_COLOR,
      { x: beamPos.x, y: y - 0.2, z: beamPos.z },
      [0, yaw, 0],
    );
  }
  // a lantern on the right-hand end post: a soft warm glow at dusk
  const lanternPostPos = toWorld(0.86, len - 0.07);
  const lanternY = deckY - sagAt(1) + 0.55;
  dockBatcher.add(
    new THREE.BoxGeometry(0.06, 0.06, 0.32),
    IRON_COLOR,
    { x: lanternPostPos.x - fwd.x * 0.14, y: lanternY + 0.06, z: lanternPostPos.z - fwd.z * 0.14 },
    [0, yaw, 0],
  );
  const lanternX = lanternPostPos.x - fwd.x * 0.28,
    lanternZ = lanternPostPos.z - fwd.z * 0.28;
  dockBatcher.box(0.14, 0.03, 0.14, IRON_COLOR, lanternX, lanternY - 0.08, lanternZ, yaw);
  dockBatcher.box(0.1, 0.13, 0.1, isFen ? 0x9bd8a0 : 0xffc070, lanternX, lanternY - 0.17, lanternZ, yaw, true);
  dockBatcher.box(0.15, 0.02, 0.15, IRON_COLOR, lanternX, lanternY - 0.245, lanternZ, yaw);
  dockBatcher.cone(0.1, 0.08, 4, IRON_COLOR, lanternX, lanternY - 0.03, lanternZ);
  // walk on it
  const jettyRotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const mid = toWorld(0, len / 2);
  staticBox(mid.x, deckY - 0.12 - sagAt(0.8) * 0.4, mid.z, JETTY_WIDTH / 2, 0.1, len / 2, jettyRotation);
  return { deckY, end: toWorld(0, len), toWorld };
}
