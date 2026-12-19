// Gear colours, the bones gear is skinned to, and the names and lines shown when new gear is fitted.
import * as THREE from 'three';
import type { GearBoneName } from './types';

/** The bones that carry body gear. */
export const GEAR_BONES: GearBoneName[] = ['torso', 'hips', 'armR', 'armL', 'head', 'plume'];

export const STEEL_COLOR = 0xa7b0bb,
  GOLD_COLOR = 0xd4af37,
  BLACKENED_STEEL_COLOR = 0x3a3842,
  LEATHER_COLOR = 0x5a3a22,
  CREAM_COLOR = 0xd6c6a0;
export const EMBER_GLOW = new THREE.Color(1, 0.42, 0.12);
export const LANTERN_GLOW = new THREE.Color(1, 0.6, 0.22);
export const CAPE_BLUE_COLOR = 0x2c4a8a,
  CAPE_WARDEN_RED = 0x7a1c16;

export const ARMOR_NAMES = ['Padded Gambeson', 'Blued Steel Plate', 'Gilded Plate'];
export const HONE_LINES = [
  '',
  'Honed +1: a gem now sits in the pommel',
  'Honed +2: a longer blade, a swept guard, gold in the fuller',
  'Honed +3: a leaf-shaped blade with ember-set quillons',
  'Honed +4: masterwork. The edge smoulders with ember light',
];

/** How many of the level `steps` the value has reached (0 = none). */
export const countTiersReached = (value: number, steps: number[]) => steps.filter((step) => value >= step).length;
