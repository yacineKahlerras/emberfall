// The town clock: time-of-day windows (lamps lit, camps asleep) and detecting a jump in the clock.
import { daylight } from '../../world/atmosphere';
import { game } from '../state';

// ---------- clock ----------
export const clockNow = () => daylight.time;
/** t inside the window [a, b), which may wrap through midnight. */
export const inWindow = (t: number, a: number, b: number) => (a <= b ? t >= a && t < b : t >= a || t < b);
/** Evening and night: lanterns lit, braziers burning. */
export const lampsLit = (t = daylight.time) => inWindow(t, 0.742, 0.262);
/** Deep night: camps sleep. */
export const sleepTime = (t = daylight.time) => inWindow(t, 0.79, 0.235);

let lastClockTime = -1,
  lastCheckedFrame = -1,
  hasJumped = false;
/** True on a frame where the clock jumped (setTime, loading a save): routines snap instead of walking. */
export function clockJumped() {
  if (game.time !== lastCheckedFrame) {
    lastCheckedFrame = game.time;
    const time = daylight.time;
    const change = Math.abs(time - lastClockTime);
    hasJumped = lastClockTime >= 0 && Math.min(change, 1 - change) > 0.004;
    lastClockTime = time;
  }
  return hasJumped;
}
