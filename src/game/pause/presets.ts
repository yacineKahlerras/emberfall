// Graphics quality presets (High / Medium / Low) and which settings count as "graphics".
import type { Quality, Settings } from './settings';

/** Graphics presets: render scale, shadow map, grass density, bloom and sun shafts. */
export const QUALITY_PRESETS: Record<
  Exclude<Quality, 'custom'>,
  Pick<Settings, 'shafts' | 'bloom' | 'shadows' | 'scale' | 'grass'>
> = {
  high: { shafts: true, bloom: true, shadows: 'high', scale: 1, grass: 1 },
  medium: { shafts: true, bloom: true, shadows: 'medium', scale: 0.85, grass: 0.7 },
  low: { shafts: false, bloom: false, shadows: 'medium', scale: 0.7, grass: 0.45 },
};
export const GRAPHICS_SETTINGS = ['shafts', 'bloom', 'shadows', 'scale', 'grass'] as const;
