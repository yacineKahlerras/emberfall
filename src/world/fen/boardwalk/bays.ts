/**
 * The timber frame under a walkway, bay by bay: posts (some carrying a rail), header beams,
 * stringers, a rope strung between rail posts, and the walkable deck colliders.
 */

import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox, staticCylinder } from '../../../core/physics';
import { beamGeometry, groundY, ignoreCam, randRange } from '../common';
import type { Deck } from './deck';
import { BEAM_COLOR, POST_COLOR, ROPE_COLOR } from './palette';
import { WALK_WIDTH } from './route';
import type { WalkPath } from './walk-path';

type PathPoint = ReturnType<WalkPath['pointAt']>;

/** One post pair's place along the walk. */
interface BayStation {
  index: number;
  point: PathPoint;
  /** Deck height here, sag included. */
  y: number;
  normalX: number;
  normalZ: number;
  isBroken: boolean;
}

/** A post each side; on the rail side every other bay the post rises to carry a rail cap. */
function buildPostPair(station: BayStation, railSide: number) {
  const { index, point, y, normalX, normalZ, isBroken } = station;
  for (const side of [-1, 1]) {
    const postX = point.x + normalX * side * 0.98,
      postZ = point.z + normalZ * side * 0.98;
    const ground = groundY(postX, postZ);
    const hasRail = side === railSide && index % 2 === 0 && !isBroken && index > 0;
    const top = y + (hasRail ? 0.95 : -0.02) + (isBroken && side < 0 ? 0.4 : 0);
    const bottom = ground - 0.4;
    if (top - bottom < 0.2) continue;
    const tilt: [number, number, number] = [randRange(-0.05, 0.05), 0, randRange(-0.05, 0.05)];
    batch.add(
      new THREE.CylinderGeometry(0.075, 0.095, top - bottom, 6),
      POST_COLOR,
      { x: postX, y: (top + bottom) / 2, z: postZ },
      tilt,
    );
    if (hasRail) {
      batch.add(new THREE.CylinderGeometry(0.1, 0.085, 0.06, 6), BEAM_COLOR, { x: postX, y: top + 0.03, z: postZ });
      ignoreCam(staticCylinder(postX, y + 0.5, postZ, 0.5, 0.1));
    }
  }
}

function buildHeaderBeam({ point, y, normalX, normalZ, isBroken }: BayStation) {
  const left = new THREE.Vector3(point.x - normalX * 1.05, y - 0.19, point.z - normalZ * 1.05),
    right = new THREE.Vector3(point.x + normalX * 1.05, y - 0.19, point.z + normalZ * 1.05);
  const header = beamGeometry(left, right, 0.16, 0.16);
  if (!isBroken) batch.add(header.geometry, BEAM_COLOR, header.position, header.rotation);
}

function buildStringers(
  { point, y, normalX, normalZ }: BayStation,
  distance: number,
  next: PathPoint,
  nextY: number,
  breakDistance: number,
) {
  for (const offset of [-0.7, 0.7]) {
    if (distance > breakDistance && offset < 0) continue;
    const start = new THREE.Vector3(point.x + normalX * offset, y - 0.11, point.z + normalZ * offset),
      end = new THREE.Vector3(next.x + normalX * offset, nextY - 0.11, next.z + normalZ * offset);
    const stringer = beamGeometry(start, end, 0.13, 0.12);
    batch.add(stringer.geometry, BEAM_COLOR, stringer.position, stringer.rotation);
  }
}

/** A rope sagging from this bay's rail post to the one two bays on. */
function buildRope({ point, y, normalX, normalZ }: BayStation, farPoint: PathPoint, farY: number, railSide: number) {
  const side = railSide;
  const start = new THREE.Vector3(point.x + normalX * side * 0.98, y + 0.85, point.z + normalZ * side * 0.98);
  const end = new THREE.Vector3(
    farPoint.x - farPoint.tangentZ * side * 0.98,
    farY + 0.85,
    farPoint.z + farPoint.tangentX * side * 0.98,
  );
  const middle = start
    .clone()
    .lerp(end, 0.5)
    .add(new THREE.Vector3(0, -0.22, 0));
  for (const [from, to] of [
    [start, middle],
    [middle, end],
  ]) {
    const rope = beamGeometry(from, to, 0.035, 0.035);
    batch.add(rope.geometry, ROPE_COLOR, rope.position, rope.rotation);
  }
}

function buildDeckCollider({ point, y }: BayStation, next: PathPoint, nextY: number) {
  const length = Math.hypot(next.x - point.x, next.z - point.z);
  const rotation = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(0, Math.atan2(-point.tangentZ, point.tangentX), Math.atan2(nextY - y, length), 'YXZ'),
  );
  staticBox(
    (point.x + next.x) / 2,
    (y + nextY) / 2 - 0.1,
    (point.z + next.z) / 2,
    length / 2 + 0.06,
    0.1,
    WALK_WIDTH / 2,
    rotation,
  );
}

// bays between post pairs: stringers, headers, posts, the odd rail with a sagging rope; colliders follow the deck
export function buildBays({ path, deckY, breakDistance, sag }: Deck) {
  const bayCount = Math.max(1, Math.round(path.totalLength / 2.4));
  const bayLength = path.totalLength / bayCount;
  let railSide = 1;
  for (let index = 0; index <= bayCount; index++) {
    const distance = index * bayLength;
    const point = path.pointAt(distance),
      y = deckY(distance) - sag(distance);
    const station: BayStation = {
      index,
      point,
      y,
      normalX: -point.tangentZ,
      normalZ: point.tangentX,
      isBroken: distance > breakDistance + 1.5,
    };
    buildPostPair(station, railSide);
    if (index % 3 === 1) railSide = -railSide;
    // header beam across under the deck
    buildHeaderBeam(station);
    if (index === bayCount) break;
    const next = path.pointAt(distance + bayLength),
      nextY = deckY(distance + bayLength) - sag(distance + bayLength);
    // stringers under the planks
    buildStringers(station, distance, next, nextY, breakDistance);
    // a rope strung between the rail posts on one side
    if (index % 2 === 0 && index + 2 <= bayCount && distance + 2 * bayLength < breakDistance)
      buildRope(station, path.pointAt(distance + 2 * bayLength), deckY(distance + 2 * bayLength), railSide);
    // walkable deck
    if (distance + bayLength <= breakDistance + 0.3) buildDeckCollider(station, next, nextY);
  }
}
