// Keyboard + mouse state, with pointer lock for camera control.

const down = new Set<string>();
const pressedThisFrame = new Set<string>();
const releasedThisFrame = new Set<string>();
let mouseDX = 0, mouseDY = 0, wheel = 0;
let dragging = false;

export const input = {
  locked: false,
  enabled: false,
  /** mouse-look settings (pause menu) */
  sens: 1,
  invertY: false,
  isDown: (code: string) => down.has(code),
  /** True only on the frame the key/button went down. */
  pressed: (code: string) => pressedThisFrame.has(code),
  /** True only on the frame the key/button went up. */
  released: (code: string) => releasedThisFrame.has(code),
  consumeMouse() {
    const r = { dx: mouseDX * input.sens, dy: mouseDY * input.sens * (input.invertY ? -1 : 1), wheel };
    mouseDX = mouseDY = wheel = 0;
    return r;
  },
  endFrame() { pressedThisFrame.clear(); releasedThisFrame.clear(); },
  requestLock() {
    const el = document.querySelector('canvas');
    if (el && !input.locked) el.requestPointerLock?.()?.catch?.(() => {});
  },
};

addEventListener('keydown', (e) => {
  if (!down.has(e.code)) pressedThisFrame.add(e.code);
  down.add(e.code);
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'AltLeft'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => { down.delete(e.code); releasedThisFrame.add(e.code); });
addEventListener('blur', () => down.clear());

addEventListener('mousedown', (e) => {
  if (!input.enabled) return;
  const code = `Mouse${e.button}`;
  if (!input.locked && (e.target as HTMLElement).tagName === 'CANVAS') {
    // First click grabs the mouse; without pointer lock, dragging still turns the camera.
    input.requestLock();
    dragging = true;
  }
  pressedThisFrame.add(code);
  down.add(code);
});
addEventListener('mouseup', (e) => { down.delete(`Mouse${e.button}`); releasedThisFrame.add(`Mouse${e.button}`); dragging = false; });
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (input.locked || dragging) {
    mouseDX += e.movementX;
    mouseDY += e.movementY;
  }
});
addEventListener('wheel', (e) => { wheel += Math.sign(e.deltaY); }, { passive: true });
document.addEventListener('pointerlockchange', () => {
  input.locked = document.pointerLockElement != null;
});
