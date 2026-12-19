// Places villagers sit: the benches round the fountain and the log by the plaza brazier.
import { FIRE_LOG } from '../../game/schedule';
import { CITY, heightAt } from '../../world/layout';
import { Seat } from './types';

export const seats: Seat[] = [];
/** Register a bench (two places side by side) for villagers to rest on. rotY as passed to town.ts bench(). */
export function addBench(x: number, z: number, rotY: number, y = 0.56) {
  for (const sx of [-0.42, 0.42])
    seats.push({ x: x + Math.cos(rotY) * sx, z: z - Math.sin(rotY) * sx, yaw: rotY, y, taken: null });
}
// the four benches round the fountain (same placement as town.ts)
for (let i = 0; i < 4; i++) {
  const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
  addBench(
    CITY.x + Math.cos(angle) * 9.5,
    CITY.z + Math.sin(angle) * 9.5,
    Math.atan2(Math.cos(angle), Math.sin(angle)) + Math.PI,
  );
}

/** The log by the plaza brazier: the night's fire-sitter keeps it. */
export const fireSeat: Seat = {
  x: FIRE_LOG.x + Math.sin(FIRE_LOG.yaw) * 0.06,
  z: FIRE_LOG.z,
  yaw: FIRE_LOG.yaw,
  y: heightAt(FIRE_LOG.x, FIRE_LOG.z) + 0.42,
  taken: null,
};
seats.push(fireSeat);
