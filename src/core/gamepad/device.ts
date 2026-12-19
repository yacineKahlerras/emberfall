// Tracks which device the player last used (keyboard+mouse or gamepad) and tells listeners when it changes.
import type { Device } from './buttons';
import { clearFocus } from './menuFocus';

let device: Device = 'kbm';
const deviceListeners = new Set<(d: Device) => void>();
export const lastDevice = () => device;
export function setDevice(newDevice: Device) {
  if (newDevice === device) return;
  device = newDevice;
  document.body?.classList.toggle('pad-mode', newDevice === 'pad');
  if (newDevice === 'kbm') clearFocus();
  for (const listener of deviceListeners) listener(newDevice);
}
/** @public Kept on purpose (an unconnected feature the owner wants): knip skips @public exports. */
export function onDeviceChange(listener: (d: Device) => void) {
  deviceListeners.add(listener);
  return () => deviceListeners.delete(listener);
}
