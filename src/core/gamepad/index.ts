// Gamepad device layer (standard mapping): stick shaping, button edges, rumble,
// last-used-device tracking and d-pad focus navigation for HTML menus.
// input.ts turns this into the virtual key codes gameplay reads.
export { type Device, PAD_BUTTON, BTN_GLYPH, padSettings } from './buttons';
export { lastDevice, setDevice, onDeviceChange } from './device';
export { type Stick, type PadState, shape, readPad, getPadState } from './reading';
export { rumble } from './rumble';
export { openPanel, padFocused } from './menuFocus';
export { menuNav, resetNav } from './menuNav';
