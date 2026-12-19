// The player's settings: their defaults, the values loaded from localStorage, and the first-run quality probe flag.
import type { GlintPalette } from '../fx';
import { QUALITY_PRESETS, GRAPHICS_SETTINGS } from './presets';

export const SETTINGS_STORAGE_KEY = 'emberfall-settings-v1';
export type Quality = 'high' | 'medium' | 'low' | 'custom';
export interface Settings {
  sens: number;
  invertY: boolean;
  quality: Quality;
  shafts: boolean;
  bloom: boolean;
  shadows: 'high' | 'medium';
  scale: number;
  grass: number;
  vol: number;
  mus: number;
  shake: number;
  flash: number;
  fov: number;
  hudFade: boolean;
  /** accessibility */
  sprintToggle: boolean;
  blockToggle: boolean;
  autoCentre: boolean;
  barkSize: number;
  glints: GlintPalette;
}
const storedSettings = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}') as Partial<Settings>;
export const settings: Settings = {
  sens: 1,
  invertY: false,
  quality: 'high',
  shafts: true,
  bloom: true,
  shadows: 'high',
  scale: 1,
  grass: 1,
  vol: 1,
  mus: 1,
  shake: 1,
  flash: 1,
  fov: 62,
  hudFade: true,
  sprintToggle: false,
  blockToggle: false,
  autoCentre: false,
  barkSize: 1,
  glints: 'classic',
  ...storedSettings,
};

// settings saved before presets existed: hand-tuned graphics stay as they are (Custom), no probe
const hasHandTunedGraphics =
  !storedSettings.quality &&
  GRAPHICS_SETTINGS.some((key) => key in storedSettings && storedSettings[key] !== QUALITY_PRESETS.high[key]);
if (hasHandTunedGraphics) settings.quality = 'custom';

/** True until the first-run frame-time probe has picked a preset (or the player picked one). */
export const firstRunProbe = {
  isPending: !storedSettings.quality && !hasHandTunedGraphics && !new URLSearchParams(location.search).has('win'),
};

export function usePreset(quality: Quality) {
  settings.quality = quality;
  if (quality !== 'custom') Object.assign(settings, QUALITY_PRESETS[quality]);
}
