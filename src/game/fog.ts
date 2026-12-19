/**
 * Fog of war for the world map: a coarse grid of the valley, each cell marked once the
 * player has walked near it. Saved as a compact base64 bitset (see save.ts).
 */
export const MAP_SPAN = 330; // world units from the centre to the map edge (shared with menus.ts)
export const FOG_GRID_SIZE = 96; // cells per side (~6.9 m each)
const CELL_SIZE = (MAP_SPAN * 2) / FOG_GRID_SIZE;
const REVEAL_RADIUS = 58; // metres revealed around the player
const REVEAL_RADIUS_CELLS = Math.ceil(REVEAL_RADIUS / CELL_SIZE);

const visitedCells = new Uint8Array(FOG_GRID_SIZE * FOG_GRID_SIZE);
let revealVersion = 0; // bumps when anything new is revealed, so the map knows to repaint

const cellIndexOf = (coord: number) => Math.floor((coord + MAP_SPAN) / CELL_SIZE);

export function revealAround(x: number, z: number, radius = REVEAL_RADIUS) {
  const centerCol = cellIndexOf(x),
    centerRow = cellIndexOf(z);
  const radiusCells = radius === REVEAL_RADIUS ? REVEAL_RADIUS_CELLS : Math.ceil(radius / CELL_SIZE);
  if (
    centerCol < -radiusCells ||
    centerRow < -radiusCells ||
    centerCol >= FOG_GRID_SIZE + radiusCells ||
    centerRow >= FOG_GRID_SIZE + radiusCells
  )
    return; // off the map (the barrow)
  const radiusCellsSq = (radius / CELL_SIZE) ** 2;
  let hasNewCells = false;
  for (let j = Math.max(0, centerRow - radiusCells); j <= Math.min(FOG_GRID_SIZE - 1, centerRow + radiusCells); j++) {
    for (let i = Math.max(0, centerCol - radiusCells); i <= Math.min(FOG_GRID_SIZE - 1, centerCol + radiusCells); i++) {
      if ((i - centerCol) ** 2 + (j - centerRow) ** 2 > radiusCellsSq) continue;
      const cellIndex = j * FOG_GRID_SIZE + i;
      if (!visitedCells[cellIndex]) {
        visitedCells[cellIndex] = 1;
        hasNewCells = true;
      }
    }
  }
  if (hasNewCells) revealVersion++;
}

/** Has the player been near (x, z)? `slack` in cells forgives labels that sit just past the edge. */
export function isRevealed(x: number, z: number, slack = 1) {
  const centerCol = cellIndexOf(x),
    centerRow = cellIndexOf(z);
  for (let j = centerRow - slack; j <= centerRow + slack; j++)
    for (let i = centerCol - slack; i <= centerCol + slack; i++) {
      if (i >= 0 && j >= 0 && i < FOG_GRID_SIZE && j < FOG_GRID_SIZE && visitedCells[j * FOG_GRID_SIZE + i])
        return true;
    }
  return false;
}

export const fogRevealVersion = () => revealVersion;

/** Paint the revealed cells as white pixels on an N×N canvas (the map scales and blurs it). */
export function paintFogMask(ctx: CanvasRenderingContext2D) {
  const image = ctx.createImageData(FOG_GRID_SIZE, FOG_GRID_SIZE);
  for (let cellIndex = 0; cellIndex < visitedCells.length; cellIndex++)
    if (visitedCells[cellIndex]) {
      image.data[cellIndex * 4] = image.data[cellIndex * 4 + 1] = image.data[cellIndex * 4 + 2] = 255;
      image.data[cellIndex * 4 + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
}

export function fogSave(): string {
  const packed = new Uint8Array(Math.ceil(visitedCells.length / 8));
  for (let cellIndex = 0; cellIndex < visitedCells.length; cellIndex++)
    if (visitedCells[cellIndex]) packed[cellIndex >> 3] |= 1 << (cellIndex & 7);
  let binary = '';
  for (const byte of packed) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Restore from a save; an older save without fog reveals around `fallback` points instead. */
export function fogLoad(data: string | undefined, fallback: { x: number; z: number }[] = []) {
  visitedCells.fill(0);
  if (data) {
    try {
      const binary = atob(data);
      for (let cellIndex = 0; cellIndex < visitedCells.length; cellIndex++)
        visitedCells[cellIndex] = (binary.charCodeAt(cellIndex >> 3) >> (cellIndex & 7)) & 1;
    } catch {
      /* corrupt: start fresh */
    }
  } else for (const point of fallback) revealAround(point.x, point.z, 90);
  revealVersion++;
}

let revealTimer = 0;
export function updateFog(realDt: number, x: number, z: number) {
  revealTimer -= realDt;
  if (revealTimer > 0) return;
  revealTimer = 0.4;
  revealAround(x, z);
}
