// Remappable keyboard controls.
//
// Gameplay code keeps asking input for the *default* key codes ('KeyE', 'Digit1', ...).
// Remapping is a translation layer: a physical key bound to an action is reported as
// that action's default (virtual) code, and an action's default key stops working once
// the action has been moved to another key (unless that key now carries another action).

interface ActionDef {
  id: string;
  label: string;
  group: string;
  code: string;
}

/** Every remappable action, with the virtual code the game reads for it. */
const ACTIONS: readonly ActionDef[] = [
  { id: 'forward', label: 'Move forward', group: 'Movement', code: 'KeyW' },
  { id: 'back', label: 'Move back', group: 'Movement', code: 'KeyS' },
  { id: 'left', label: 'Move left', group: 'Movement', code: 'KeyA' },
  { id: 'right', label: 'Move right', group: 'Movement', code: 'KeyD' },
  { id: 'jump', label: 'Jump', group: 'Movement', code: 'Space' },
  { id: 'sprint', label: 'Sprint / gallop', group: 'Movement', code: 'ShiftLeft' },
  { id: 'roll', label: 'Dodge roll', group: 'Movement', code: 'KeyQ' },
  { id: 'attack', label: 'Attack (alt. to click)', group: 'Combat', code: 'KeyF' },
  { id: 'block', label: 'Shield (alt. to right-click)', group: 'Combat', code: 'KeyB' },
  { id: 'lock', label: 'Lock on', group: 'Combat', code: 'KeyT' },
  { id: 'ability1', label: 'Ember Bolt', group: 'Combat', code: 'Digit1' },
  { id: 'ability2', label: 'Leap Slam', group: 'Combat', code: 'Digit2' },
  { id: 'ability3', label: 'Flame Nova', group: 'Combat', code: 'Digit3' },
  { id: 'potion', label: 'Drink potion', group: 'Combat', code: 'Digit4' },
  { id: 'interact', label: 'Interact / talk', group: 'World', code: 'KeyE' },
  { id: 'map', label: 'World map', group: 'World', code: 'KeyM' },
  { id: 'whistle', label: 'Whistle for horse', group: 'World', code: 'KeyG' },
  { id: 'horseWalk', label: 'Horse: walk pace', group: 'World', code: 'KeyC' },
  { id: 'camLeft', label: 'Turn camera left', group: 'World', code: 'KeyJ' },
  { id: 'camRight', label: 'Turn camera right', group: 'World', code: 'KeyL' },
  { id: 'music', label: 'Toggle music', group: 'World', code: 'KeyN' },
  { id: 'tips', label: 'Show / hide controls', group: 'World', code: 'Slash' },
];

/** Keys that can never be bound (they belong to the browser or the menus). */
const RESERVED = new Set(['Escape', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight']);

const STORAGE_KEY = 'emberfall-keys-v1';
/** action id -> physical key code */
const boundKeyByAction: Record<string, string> = {};
for (const actionDef of ACTIONS) boundKeyByAction[actionDef.id] = actionDef.code;
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, string>;
  for (const actionDef of ACTIONS)
    if (typeof saved[actionDef.id] === 'string' && !RESERVED.has(saved[actionDef.id]))
      boundKeyByAction[actionDef.id] = saved[actionDef.id];
} catch {
  /* ignore */
}

/** physical -> virtual for bound keys; defaults that were moved away map to null (swallowed). */
let physicalToVirtual = new Map<string, string | null>();
const changeListeners = new Set<() => void>();

function rebuildTranslation() {
  physicalToVirtual = new Map();
  for (const actionDef of ACTIONS)
    if (boundKeyByAction[actionDef.id] !== actionDef.code) physicalToVirtual.set(actionDef.code, null);
  for (const actionDef of ACTIONS) physicalToVirtual.set(boundKeyByAction[actionDef.id], actionDef.code);
  try {
    const changedBindings: Record<string, string> = {};
    for (const actionDef of ACTIONS)
      if (boundKeyByAction[actionDef.id] !== actionDef.code)
        changedBindings[actionDef.id] = boundKeyByAction[actionDef.id];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(changedBindings));
  } catch {
    /* private mode */
  }
  for (const listener of changeListeners) listener();
}
rebuildTranslation();

/** The virtual code a physical key produces ('' when it does nothing). */
export function translateKey(physical: string): string {
  const virtualCode = physicalToVirtual.get(physical);
  return virtualCode === undefined ? physical : (virtualCode ?? '');
}

/**
 * Bind an action to a physical key. If another action used that key, the two swap
 * keys so nothing is left unbound. Returns false for reserved keys / unknown actions.
 */
export function rebind(action: string, code: string): boolean {
  if (!(action in boundKeyByAction) || RESERVED.has(code)) return false;
  const previousKey = boundKeyByAction[action];
  for (const actionDef of ACTIONS)
    if (actionDef.id !== action && boundKeyByAction[actionDef.id] === code)
      boundKeyByAction[actionDef.id] = previousKey;
  boundKeyByAction[action] = code;
  rebuildTranslation();
  return true;
}
export function resetBindings(action?: string) {
  for (const actionDef of ACTIONS)
    if (!action || actionDef.id === action) boundKeyByAction[actionDef.id] = actionDef.code;
  // resetting one action may collide with another that took its key: swap that one back too
  if (action) {
    const resetAction = ACTIONS.find((actionDef) => actionDef.id === action)!;
    for (const actionDef of ACTIONS)
      if (actionDef.id !== action && boundKeyByAction[actionDef.id] === resetAction.code)
        boundKeyByAction[actionDef.id] = actionDef.code;
  }
  rebuildTranslation();
}
/** Current bindings for a Controls list. */
export function bindings() {
  return ACTIONS.map((actionDef) => ({
    ...actionDef,
    key: boundKeyByAction[actionDef.id],
    keyLabel: keyLabel(boundKeyByAction[actionDef.id]),
    changed: boundKeyByAction[actionDef.id] !== actionDef.code,
  }));
}
/** The physical key currently bound to the action that owns virtual code `code`. */
export function boundKey(virtualCode: string): string {
  const owner = ACTIONS.find((actionDef) => actionDef.code === virtualCode);
  return owner ? boundKeyByAction[owner.id] : virtualCode;
}
/** @public Kept on purpose (an unconnected feature the owner wants): knip skips @public exports. */
export function onBindingsChange(listener: () => void) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

/** Short human label for a KeyboardEvent.code ('KeyE' -> 'E', 'ShiftLeft' -> 'Shift'). */
export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  if (code.startsWith('Arrow')) return { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' }[code] ?? code;
  if (code.startsWith('Mouse'))
    return ['Click', 'Middle-click', 'Right-click', 'Mouse 4', 'Mouse 5'][+code.slice(5)] ?? code;
  const named: Record<string, string> = {
    Space: 'Space',
    ShiftLeft: 'Shift',
    ShiftRight: 'R-Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'R-Ctrl',
    AltLeft: 'Alt',
    AltRight: 'AltGr',
    Slash: '/',
    Backslash: '\\',
    Comma: ',',
    Period: '.',
    Semicolon: ';',
    Quote: "'",
    BracketLeft: '[',
    BracketRight: ']',
    Minus: '-',
    Equal: '=',
    Backquote: '`',
    Tab: 'Tab',
    Enter: 'Enter',
    Backspace: 'Bksp',
    CapsLock: 'Caps',
    IntlBackslash: '<',
  };
  return named[code] ?? code;
}

// ---- capture the next key press for click-to-rebind ----
let pendingCapture: ((code: string | null) => void) | null = null;
/** Resolves with the next physical key pressed (null if Escape or cancelled). That key press is not seen by the game. */
export function captureKey(): Promise<string | null> {
  pendingCapture?.(null);
  return new Promise((resolve) => {
    pendingCapture = resolve;
  });
}
/** @public Kept on purpose (an unconnected feature the owner wants): knip skips @public exports. */
export function cancelCapture() {
  pendingCapture?.(null);
  pendingCapture = null;
}
export const capturing = () => pendingCapture != null;
/** Called by input.ts on keydown; true if the press was eaten by a pending capture. */
export function feedCapture(code: string): boolean {
  if (!pendingCapture) return false;
  const resolveCapture = pendingCapture;
  pendingCapture = null;
  resolveCapture(code === 'Escape' ? null : code);
  return true;
}
