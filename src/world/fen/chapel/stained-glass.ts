/** Stained glass for an arched opening: glowing panes in a lead grid, an arch head with a roundel. */

import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { rand, randRange, randomPick } from '../common';
import { framePoint, frameToWorld, type Frame } from './arches';
import { FLOOR_Y } from './layout';
import { GLASS_AMBER, GLASS_COLORS, IRON, ROUNDEL_GOLD } from './palette';

/** The pointed arch head above the spring line, in one piece of glass, with a roundel. */
function archHead(frame: Frame, centerX: number, width: number, spring: number, radius: number, glow: number) {
  const outline = new THREE.Shape();
  const archHeight = Math.sqrt(radius * radius - (radius - width / 2) ** 2),
    arcEnd = Math.atan2(archHeight, radius - width / 2);
  outline.moveTo(centerX - width / 2, spring);
  outline.lineTo(centerX + width / 2, spring);
  outline.absarc(centerX + width / 2 - radius, spring, radius, 0, arcEnd, false);
  outline.absarc(centerX - width / 2 + radius, spring, radius, Math.PI - arcEnd, Math.PI, false);
  const head = new THREE.ExtrudeGeometry(outline, { depth: 0.02, bevelEnabled: false, curveSegments: 8 }).translate(
    0,
    0,
    -0.01,
  );
  batch.add(
    head,
    hdrColor(randomPick(GLASS_COLORS), glow * 0.85),
    { x: frame.x, y: FLOOR_Y, z: frame.z },
    [0, frame.rot, 0],
    undefined,
    true,
  );
  batch.box(width, 0.04, 0.06, IRON, ...framePoint(frame, centerX, spring), frame.rot);
  const roundelRadius = Math.min(width * 0.22, archHeight * 0.32);
  const [roundelX, roundelZ] = frameToWorld(frame, centerX);
  batch.add(
    new THREE.TorusGeometry(roundelRadius, 0.03, 4, 16),
    IRON,
    { x: roundelX, y: FLOOR_Y + spring + archHeight * 0.45, z: roundelZ },
    [0, frame.rot, 0],
  );
  batch.add(
    new THREE.CylinderGeometry(roundelRadius * 0.8, roundelRadius * 0.8, 0.03, 14).rotateX(Math.PI / 2),
    hdrColor(ROUNDEL_GOLD, glow * 0.9),
    { x: roundelX, y: FLOOR_Y + spring + archHeight * 0.45, z: roundelZ },
    [0, frame.rot, 0],
    undefined,
    true,
  );
}

/**
 * Stained glass inside an opening: coloured panes in a lead grid, the arch head in one piece with a
 * roundel. `lossChance` is the chance a pane is gone; `glassTop` cuts the glass off (shattered above).
 */
export function stainedGlass(
  frame: Frame,
  centerX: number,
  width: number,
  sill: number,
  spring: number,
  radius: number,
  glow: number,
  lossChance: number,
  glassTop = Infinity,
) {
  const columns = width > 2 ? 3 : 2,
    rows = Math.max(2, Math.round((spring - sill) / 0.75));
  const paneWidth = width / columns,
    paneHeight = (spring - sill) / rows;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const y = sill + (j + 0.5) * paneHeight;
      if (y + paneHeight / 2 > glassTop + 0.01 || rand() < lossChance) continue;
      const [x, z] = frameToWorld(frame, centerX - width / 2 + (i + 0.5) * paneWidth);
      batch.box(
        paneWidth,
        paneHeight,
        0.02,
        hdrColor(rand() < 0.08 ? GLASS_AMBER : randomPick(GLASS_COLORS), glow * randRange(0.75, 1.15)),
        x,
        FLOOR_Y + y,
        z,
        frame.rot,
        true,
      );
    }
  // lead
  for (let i = 1; i < columns; i++) {
    const [x, z] = frameToWorld(frame, centerX - width / 2 + i * paneWidth);
    const top = Math.min(spring, glassTop);
    batch.box(0.035, top - sill, 0.06, IRON, x, FLOOR_Y + (sill + top) / 2, z, frame.rot);
  }
  for (let j = 1; j < rows; j++) {
    if (sill + j * paneHeight > glassTop) break;
    const [x, z] = frameToWorld(frame, centerX);
    batch.box(width, 0.035, 0.06, IRON, x, FLOOR_Y + sill + j * paneHeight, z, frame.rot);
  }
  if (glassTop < spring + 0.5 || rand() < lossChance * 0.5) return;
  // the arch head
  archHead(frame, centerX, width, spring, radius, glow);
}
