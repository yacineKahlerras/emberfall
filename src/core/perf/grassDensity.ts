// Grass density setting: terrain.ts registers the hook that applies it; the pause menu's presets call it.

export const perfHooks = {
  grassDensity: (_k: number) => {
    /* set by terrain.ts */
  },
};
let grassDensity = 1;
export function setGrassDensity(k: number) {
  grassDensity = k;
  perfHooks.grassDensity(k);
}
export const grassDensitySetting = () => grassDensity;
