// Ambience beds and incidental sounds per biome. Continuous layers (wind, leaves, crowd murmur, crickets,
// marsh insects, lapping water, crypt room tone, rain) crossfade smoothly; incidental events (birds,
// woodpecker, anvil, dog, frogs, bubbles, crows, drips, thunder...) are placed around the listener in 3D.
// This file is the front door: each part lives in its own file next to it.
export type { Biome } from './types';
export { Ambience } from './ambience';
export { currentEngine } from '../engine';
