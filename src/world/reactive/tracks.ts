import * as THREE from 'three';
import { sfx3d } from '../../core/audio';
import { fx } from '../../game/fx';
import { game } from '../../game/state';
import { isMounted } from '../../actors/horse';
import { heightAt } from '../layout';
import { waterRing, stampFootprint } from './decals';
import { isInWaterArea, printSoftness } from './surfaces';
import { WATER_Y, random, randomRange, clamp01 } from './shared';

/** Movers: who leaves prints and wakes. Follows each walker's steps and turns them into splashes, rings and prints. */

/** What we remember about one walker between frames. */
export interface Track {
  /** last seen feet position */
  x: number;
  z: number;
  /** distance walked since the last step */
  distanceSinceStep: number;
  /** which foot lands next (0/1 when wading, 0..3 for prints) */
  foot: number;
  /** countdown to the next idle lapping ring while standing in water */
  idleRingTimer: number;
  /** countdown to the next bow-wave ring */
  bowWaveTimer: number;
  /** frame number when last tracked (stale tracks are forgotten) */
  lastSeenFrame: number;
  /** countdown before the next wading sound may play */
  soundCooldown: number;
}
export const tracks = new Map<object, Track>();
/** Shared per-frame state, reset and read by updateReactive. */
export const trackingState = {
  frameNumber: 0,
  /** The bow wave's loudness this frame (player or ridden horse wading deep and fast), 0..1. */
  bowWaveLoudness: 0,
};
const HOOVES_A = [
    [0.22, 0.7],
    [-0.22, -0.75],
  ],
  HOOVES_B = [
    [-0.22, 0.7],
    [0.22, -0.75],
  ];
const splashPosition = new THREE.Vector3();

/** Who is moving: 0 the player, 1 the horse, 2 any other walker. */
export type MoverKind = 0 | 1 | 2;

/**
 * kind: 0 player, 1 horse, 2 other walker. pos = feet. steps: play a wading sound per stride (only for walkers
 * without foot-plant events; the player, horse and NPCs get theirs from stepSound in core/audio.ts).
 */
export function trackMover(
  key: object,
  pos: THREE.Vector3,
  kind: MoverKind,
  dt: number,
  yawHint?: number,
  playsWadingSteps = false,
) {
  let track = tracks.get(key);
  if (!track) {
    track = {
      x: pos.x,
      z: pos.z,
      distanceSinceStep: 0,
      foot: 0,
      idleRingTimer: random() * 2,
      bowWaveTimer: 0,
      lastSeenFrame: 0,
      soundCooldown: 0,
    };
    tracks.set(key, track);
  }
  track.lastSeenFrame = trackingState.frameNumber;
  const dx = pos.x - track.x,
    dz = pos.z - track.z;
  const stepLength = Math.hypot(dx, dz);
  track.x = pos.x;
  track.z = pos.z;
  if (stepLength > 3) {
    track.distanceSinceStep = 0;
    return;
  } // teleported
  track.soundCooldown -= dt;
  const groundY = heightAt(pos.x, pos.z);
  if (pos.y - groundY > 0.3) {
    track.distanceSinceStep = 0;
    return;
  } // airborne, on a deck or a bridge, or riding
  track.distanceSinceStep += stepLength;
  const speed = dt > 0 ? stepLength / dt : 0;
  const yaw = stepLength > 1e-4 ? Math.atan2(dx, dz) : (yawHint ?? 0);
  const stride = kind === 1 ? (speed > 9 ? 1.1 : 0.8) : 0.72;
  const depth = WATER_Y - groundY;
  if (depth > 0.02 && isInWaterArea(pos.x, pos.z)) {
    wadeThroughWater(track, pos, kind, dt, depth, speed, yaw, stride, playsWadingSteps);
    return;
  }
  leaveFootprints(track, pos, kind, groundY, yaw, stride);
}

/** Wading: splashes and a ring every stride, a bow wave when deep and fast, lapping rings when standing still. */
function wadeThroughWater(
  track: Track,
  pos: THREE.Vector3,
  kind: MoverKind,
  dt: number,
  depth: number,
  speed: number,
  yaw: number,
  stride: number,
  playsWadingSteps: boolean,
) {
  if (depth > (kind === 1 ? 1.9 : 1.4)) {
    track.distanceSinceStep = 0;
    return;
  } // in over the head: nothing breaks the surface
  // ---- wading ----
  const deepness = Math.min(1, depth / 0.8);
  if (track.distanceSinceStep >= stride) {
    track.distanceSinceStep = 0;
    track.foot ^= 1;
    const side = (track.foot ? 1 : -1) * (kind === 1 ? 0.3 : 0.14);
    const footX = pos.x + Math.cos(yaw) * side,
      footZ = pos.z - Math.sin(yaw) * side;
    splashPosition.set(footX, WATER_Y + 0.02, footZ);
    const splashCount = 3 + Math.round(deepness * 3 + Math.min(4, speed * 0.5)) + (kind === 1 ? 3 : 0);
    for (let i = 0; i < splashCount; i++) fx.splash(splashPosition);
    if (speed > 4) for (let i = 0; i < 2 + kind; i++) fx.water(splashPosition);
    waterRing(footX, footZ, 0.12, kind === 1 ? 1.5 : 1.05 + deepness * 0.3, 1.3 + deepness * 0.4);
    if (playsWadingSteps && track.soundCooldown <= 0 && pos.distanceToSquared(game.player.position) < 200) {
      track.soundCooldown = 0.22;
      sfx3d('wade', pos, depth, 0.45 + Math.min(0.5, speed * 0.07));
    }
  }
  // a bow wave pushing ahead when wading deep and fast
  track.bowWaveTimer -= dt;
  // ...and its sound, for you (on foot or riding)
  if (kind !== 2 && (kind === 0) !== isMounted())
    trackingState.bowWaveLoudness = Math.max(
      trackingState.bowWaveLoudness,
      clamp01((depth - 0.22) / 0.4) * clamp01((speed - 1.6) / (kind === 1 ? 6 : 3.5)),
    );
  if (depth > 0.28 && speed > 2.2 && track.bowWaveTimer <= 0) {
    track.bowWaveTimer = 0.1;
    const ahead = kind === 1 ? 1.1 : 0.42;
    const bowX = pos.x + Math.sin(yaw) * ahead,
      bowZ = pos.z + Math.cos(yaw) * ahead;
    waterRing(bowX, bowZ, 0.25, (kind === 1 ? 1.4 : 0.9) + speed * 0.05, 0.7, yaw, 0.45);
    splashPosition.set(bowX, WATER_Y + 0.04, bowZ);
    for (let i = 0; i < 2; i++) fx.splash(splashPosition);
  }
  // standing still: the water lapping round the legs now and then
  if (speed < 0.3) {
    track.idleRingTimer -= dt;
    if (track.idleRingTimer <= 0) {
      track.idleRingTimer = randomRange(1.2, 2.2);
      waterRing(pos.x, pos.z, kind === 1 ? 0.5 : 0.3, kind === 1 ? 1.8 : 1.2, 2.2);
    }
  }
}

/** Footprints on soft ground (player and horse only): alternating boots, or a front and diagonal hind hoof. */
function leaveFootprints(
  track: Track,
  pos: THREE.Vector3,
  kind: MoverKind,
  groundY: number,
  yaw: number,
  stride: number,
) {
  // ---- footprints on soft ground (player and horse) ----
  if (kind === 2 || track.distanceSinceStep < stride) return;
  track.distanceSinceStep = 0;
  const softness = printSoftness(pos.x, pos.z, groundY);
  if (softness <= 0) return;
  track.foot = (track.foot + 1) % 4;
  if (kind === 0) {
    const side = (track.foot & 1 ? 1 : -1) * 0.12;
    stampFootprint(
      pos.x + Math.cos(yaw) * side,
      pos.z - Math.sin(yaw) * side,
      yaw + (track.foot & 1 ? 0.08 : -0.08),
      false,
      track.foot & 1 ? 1 : -1,
      softness,
    );
  } else {
    // a front hoof and the diagonal hind hoof land close together
    for (const [lateral, along] of track.foot & 1 ? HOOVES_A : HOOVES_B) {
      const x = pos.x + Math.cos(yaw) * lateral + Math.sin(yaw) * along,
        z = pos.z - Math.sin(yaw) * lateral + Math.cos(yaw) * along;
      stampFootprint(x, z, yaw, true, 1, softness);
    }
  }
}
