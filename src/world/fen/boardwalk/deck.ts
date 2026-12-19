/** A walkway's deck: its height profile along the path, and where (and how far) it sags past a break. */

import { WATER_LEVEL, groundY } from '../common';
import { WalkPath } from './walk-path';
import type { WalkPoint } from './route';

/** Distance between samples of the deck height profile. */
const PROFILE_STEP = 0.5;

/** Deck height along a path: clear of the water and the mud, never steeper than a gentle ramp. */
function deckProfile(path: WalkPath, step: number) {
  const sampleCount = Math.ceil(path.totalLength / step) + 1;
  const heights: number[] = [];
  for (let i = 0; i < sampleCount; i++) {
    const point = path.pointAt(i * step);
    heights.push(Math.max(groundY(point.x, point.z) + 0.16, WATER_LEVEL + 0.42));
  }
  const maxRise = 0.05; // max rise per sample (10% grade)
  for (let i = 1; i < sampleCount; i++) heights[i] = Math.max(heights[i], heights[i - 1] - maxRise);
  for (let i = sampleCount - 2; i >= 0; i--) heights[i] = Math.max(heights[i], heights[i + 1] - maxRise);
  // smooth a little so the planks don't staircase
  return heights.map(
    (height, i) => (heights[Math.max(0, i - 1)] + height * 2 + heights[Math.min(sampleCount - 1, i + 1)]) / 4,
  );
}

export interface Deck {
  path: WalkPath;
  /** Deck height at a distance along the path (before any sag). */
  deckY: (distance: number) => number;
  /** Where the walk gives out (the path's end if it never breaks). */
  breakDistance: number;
  /** How far the deck has sunk at a distance along the path (0 before the break). */
  sag: (distance: number) => number;
}

export function createDeck(points: WalkPoint[], breakAt?: number): Deck {
  const path = new WalkPath(points);
  const profile = deckProfile(path, PROFILE_STEP);
  const deckY = (distance: number) => {
    const sample = Math.max(0, Math.min(profile.length - 1.001, distance / PROFILE_STEP)),
      i = Math.floor(sample);
    return profile[i] + (profile[i + 1] - profile[i]) * (sample - i);
  };
  const breakDistance = breakAt ?? path.totalLength;
  // sag past the break: planks dip and tilt into the water
  const sag = (distance: number) => (distance > breakDistance ? (distance - breakDistance) * 0.32 : 0);
  return { path, deckY, breakDistance, sag };
}
