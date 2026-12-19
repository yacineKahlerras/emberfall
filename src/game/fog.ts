/**
 * Fog of war for the world map: a coarse grid of the valley, each cell marked once the
 * player has walked near it. Saved as a compact base64 bitset (see save.ts).
 */
export const MAP_SPAN = 330; // world units from the centre to the map edge (shared with menus.ts)
export const FOG_N = 96; // cells per side (~6.9 m each)
const CELL = (MAP_SPAN * 2) / FOG_N;
const REVEAL = 58; // metres revealed around the player
const R_CELLS = Math.ceil(REVEAL / CELL);

const bits = new Uint8Array(FOG_N * FOG_N);
let version = 0; // bumps when anything new is revealed, so the map knows to repaint

const cellOf = (v: number) => Math.floor((v + MAP_SPAN) / CELL);

export function revealAround(x: number, z: number, radius = REVEAL) {
  const ci = cellOf(x),
    cj = cellOf(z);
  const rc = radius === REVEAL ? R_CELLS : Math.ceil(radius / CELL);
  if (ci < -rc || cj < -rc || ci >= FOG_N + rc || cj >= FOG_N + rc) return; // off the map (the barrow)
  const r2 = (radius / CELL) ** 2;
  let added = false;
  for (let j = Math.max(0, cj - rc); j <= Math.min(FOG_N - 1, cj + rc); j++) {
    for (let i = Math.max(0, ci - rc); i <= Math.min(FOG_N - 1, ci + rc); i++) {
      if ((i - ci) ** 2 + (j - cj) ** 2 > r2) continue;
      const k = j * FOG_N + i;
      if (!bits[k]) {
        bits[k] = 1;
        added = true;
      }
    }
  }
  if (added) version++;
}

/** Has the player been near (x, z)? `slack` in cells forgives labels that sit just past the edge. */
export function revealed(x: number, z: number, slack = 1) {
  const ci = cellOf(x),
    cj = cellOf(z);
  for (let j = cj - slack; j <= cj + slack; j++)
    for (let i = ci - slack; i <= ci + slack; i++) {
      if (i >= 0 && j >= 0 && i < FOG_N && j < FOG_N && bits[j * FOG_N + i]) return true;
    }
  return false;
}

export const fogVersion = () => version;

/** Paint the revealed cells as white pixels on an N×N canvas (the map scales and blurs it). */
export function paintMask(ctx: CanvasRenderingContext2D) {
  const img = ctx.createImageData(FOG_N, FOG_N);
  for (let k = 0; k < bits.length; k++)
    if (bits[k]) {
      img.data[k * 4] = img.data[k * 4 + 1] = img.data[k * 4 + 2] = 255;
      img.data[k * 4 + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
}

export function fogSave(): string {
  const packed = new Uint8Array(Math.ceil(bits.length / 8));
  for (let k = 0; k < bits.length; k++) if (bits[k]) packed[k >> 3] |= 1 << (k & 7);
  let s = '';
  for (const b of packed) s += String.fromCharCode(b);
  return btoa(s);
}

/** Restore from a save; an older save without fog reveals around `fallback` points instead. */
export function fogLoad(data: string | undefined, fallback: { x: number; z: number }[] = []) {
  bits.fill(0);
  if (data) {
    try {
      const s = atob(data);
      for (let k = 0; k < bits.length; k++) bits[k] = (s.charCodeAt(k >> 3) >> (k & 7)) & 1;
    } catch {
      /* corrupt: start fresh */
    }
  } else for (const p of fallback) revealAround(p.x, p.z, 90);
  version++;
}

let tick = 0;
export function updateFog(raw: number, x: number, z: number) {
  tick -= raw;
  if (tick > 0) return;
  tick = 0.4;
  revealAround(x, z);
}
