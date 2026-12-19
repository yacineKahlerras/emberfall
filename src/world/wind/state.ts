// The wind's state on the CPU (direction, strength, gust travel, sway clock), the weather inputs that drive
// it, and the shader uniforms it is mirrored into every frame.
import * as THREE from 'three';

// ---------- wind state (CPU side, mirrored into the uniforms each frame) ----------
export const wind = {
  /** unit direction the wind blows towards (x, z) */
  dir: new THREE.Vector2(0.86, 0.5),
  /** 0..2: calm breeze ~0.5, rain squall ~1.3, windy-day gusts ~1.6, storm squalls ~2 */
  strength: 0.55,
  /** distance the gust fronts have travelled (world units) */
  travel: 0,
  /** sway clock: runs faster in strong wind */
  clock: 0,
};

/**
 * Weather inputs, written by weather.ts each frame: `windy` 0..1 (a windy day: stronger, gustier wind and
 * faster clouds), `storm` 0..1 (a thunderstorm's squalls on top of the rain).
 */
export const windWeather = { windy: 0, storm: 0 };

export const windUniforms = {
  uWind: { value: new THREE.Vector4(wind.dir.x, wind.dir.y, wind.strength, 0) },
  uWindT: { value: 0 },
  uBenders: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -1e4, 0, 0)) },
};
