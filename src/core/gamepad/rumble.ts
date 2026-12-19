// Controller vibration: dual-motor rumble on the active pad.
import { padSettings } from './buttons';
import { lastDevice } from './device';
import { activePad, listGamepads } from './reading';

type Actuator = { playEffect?: (t: string, p: Record<string, number>) => Promise<unknown> };
/**
 * Dual-motor rumble on the active pad (no-op on keyboard, or where unsupported).
 * strong = low-frequency motor, weak = high-frequency motor, both 0..1.
 */
export function rumble(strong: number, weak: number, ms: number) {
  if (lastDevice() !== 'pad' || activePad() < 0 || padSettings.rumble <= 0) return;
  const gamepad = listGamepads()[activePad()];
  const actuator = (gamepad as unknown as { vibrationActuator?: Actuator } | null)?.vibrationActuator;
  const strength = padSettings.rumble;
  actuator
    ?.playEffect?.('dual-rumble', {
      startDelay: 0,
      duration: Math.max(0, Math.min(5000, ms)),
      strongMagnitude: Math.max(0, Math.min(1, strong * strength)),
      weakMagnitude: Math.max(0, Math.min(1, weak * strength)),
    })
    ?.catch?.(() => {});
}
