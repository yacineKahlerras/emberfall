// Photo mode's own input from physical keys, mouse drag and wheel, captured while photo mode is open.
import '../../core/input'; // its listeners must be registered before ours, as when this was one file
import { photo } from './state';

// ---------------------------------------------------------------- input of our own (physical keys)
export const heldKeys = new Set<string>();
export const pressedKeys = new Set<string>();
let dragPointer: { x: number; y: number } | null = null;
/** Mouse drag and wheel since the camera last read them (camera-flight.ts reads and clears them). */
export const pointerInput = { dragDeltaX: 0, dragDeltaY: 0, wheelSteps: 0 };
const FLY_KEYS = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyZ',
  'KeyC',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyH',
  'KeyR',
  'Escape',
];
addEventListener(
  'keydown',
  (event) => {
    if (!photo.isActive) return;
    const target = event.target as HTMLElement;
    if (target && target.tagName === 'SELECT') return;
    if (!event.repeat) pressedKeys.add(event.code);
    heldKeys.add(event.code);
    if (FLY_KEYS.includes(event.code)) event.preventDefault();
  },
  true,
);
addEventListener(
  'keyup',
  (event) => {
    heldKeys.delete(event.code);
  },
  true,
);
addEventListener('blur', () => {
  heldKeys.clear();
  dragPointer = null;
});
// the canvas: drag to orbit. Captured before input.ts so a click never grabs the pointer here.
addEventListener(
  'mousedown',
  (event) => {
    if (!photo.isActive || (event.target as HTMLElement).tagName !== 'CANVAS') return;
    event.stopPropagation();
    dragPointer = { x: event.clientX, y: event.clientY };
    (document.activeElement as HTMLElement | null)?.blur?.();
  },
  true,
);
addEventListener('mousemove', (event) => {
  if (!photo.isActive || !dragPointer) return;
  pointerInput.dragDeltaX += event.clientX - dragPointer.x;
  pointerInput.dragDeltaY += event.clientY - dragPointer.y;
  dragPointer.x = event.clientX;
  dragPointer.y = event.clientY;
});
addEventListener('mouseup', () => {
  dragPointer = null;
});
addEventListener(
  'wheel',
  (event) => {
    if (!photo.isActive || (event.target as HTMLElement).tagName !== 'CANVAS') return;
    pointerInput.wheelSteps += Math.sign(event.deltaY);
  },
  { passive: true },
);
