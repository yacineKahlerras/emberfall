// Grass benders: up to 6 actors whose feet the grass and small plants part around.
import { windUniforms } from './state';

/** Set grass benders: xyz = feet, w = radius. Unused slots are parked far below the world. */
export function setBender(slot: number, x: number, y: number, z: number, radius: number) {
  windUniforms.uBenders.value[slot].set(x, y, z, radius);
}
export function clearBender(slot: number) {
  windUniforms.uBenders.value[slot].set(0, -1e4, 0, 0);
}
