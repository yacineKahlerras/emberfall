// Colours of the Old Watch's weathered stone, trim, shadowed openings and ivy.
import { pick } from '../../../core/math';

export const STONE_COLORS = [0x8a857b, 0x938d82, 0x7f7a71, 0x8c887f];
export const TRIM = 0x9a948a,
  DARK = 0x1e1a18,
  IVY_COLORS = [0x3d6b2e, 0x4a7a35, 0x355e28];
export const pickStoneColor = () => pick(STONE_COLORS);
