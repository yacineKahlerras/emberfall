/** Colour targets (data): the haunted and pine moods, moonlight, sun and moon discs, and the golden-hour reference. */
import { linearColor, hexColor, luminance } from './color-utils';

// ---------- region moods ----------
export const HAUNTED_MOOD = {
  sunColor: hexColor(0xc2c8bc),
  hemiSkyColor: hexColor(0x8a9890),
  hemiGroundColor: hexColor(0x383a2e),
  fogColor: linearColor(0.5, 0.58, 0.53),
  skyColor: linearColor(0.42, 0.48, 0.45),
  shaftColor: linearColor(0.78, 0.86, 0.82),
  gradeTint: linearColor(0.95, 1.0, 0.97),
};
export const PINES_MOOD = {
  hemiSkyColor: hexColor(0x88a6c4),
  fogColor: linearColor(0.5, 0.6, 0.6),
  gradeTint: linearColor(0.96, 0.99, 1.03),
};

// ---------- sun, moon and shafts ----------
export const MOONLIGHT_COLOR = hexColor(0x9fb6e8);
export const GOLDEN_FOG_LUMINANCE = luminance(hexColor(0xe2b48c));
export const SUN_SHAFT_COLOR = linearColor(1.0, 0.86, 0.62),
  MOON_SHAFT_COLOR = linearColor(0.55, 0.68, 1.0);
export const SUN_DISC_COLOR = linearColor(2.6, 2.1, 1.5),
  SUN_DISC_RED = linearColor(2.6, 1.25, 0.55),
  SUN_CORONA_COLOR = linearColor(0.55, 0.36, 0.2),
  SUN_CORONA_RED = linearColor(0.6, 0.22, 0.08);

// ---------- golden hour: the colours other modules' shaders were authored at ----------
export const GOLDEN_SUN_COLOR = hexColor(0xffc48a),
  GOLDEN_HEMI_COLOR = hexColor(0xa8c8ff),
  GOLDEN_FOG_COLOR = hexColor(0xe2b48c);
