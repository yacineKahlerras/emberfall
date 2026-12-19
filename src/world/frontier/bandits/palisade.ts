// The stockade of sharpened logs around the camp, with binding beams and colliders.
import * as THREE from 'three';
import { batch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, rng, pick } from '../../../core/math';
import { WOOD_DARK, LOG_COLORS, yawAlong, groundHeight, yawQuaternion } from '../props';
import { campPoint, GATE_ANGLE, PALISADE_RADIUS, GATE_HALF_GAP_ANGLE } from './camp-frame';

export function buildPalisade() {
  const arcStart = GATE_ANGLE + GATE_HALF_GAP_ANGLE,
    arcEnd = GATE_ANGLE + Math.PI * 2 - GATE_HALF_GAP_ANGLE;
  const logSpacing = 0.5 / PALISADE_RADIUS;
  for (let angle = arcStart; angle <= arcEnd + 1e-6; angle += logSpacing) {
    const [x, z] = campPoint(angle + range(-0.003, 0.003), PALISADE_RADIUS + range(-0.08, 0.08));
    const radius = range(0.22, 0.28),
      height = range(4.4, 5.3);
    const base = groundHeight(x, z) - 0.6;
    const color = pick(LOG_COLORS);
    batch.add(new THREE.CylinderGeometry(radius, radius * 1.06, height, 6), color, { x, y: base + height / 2, z }, [
      range(-0.025, 0.025),
      rng() * 6,
      range(-0.025, 0.025),
    ]);
    batch.add(new THREE.ConeGeometry(radius, 0.75, 6), 0x8a6a48, { x, y: base + height + 0.37, z }, [0, rng() * 6, 0]);
  }
  // binding beams inside and colliders, chord by chord
  const chordCount = Math.ceil(((arcEnd - arcStart) * PALISADE_RADIUS) / 3);
  for (let i = 0; i < chordCount; i++) {
    const chordStartAngle = arcStart + ((arcEnd - arcStart) * i) / chordCount,
      chordEndAngle = arcStart + ((arcEnd - arcStart) * (i + 1)) / chordCount;
    const [x0, z0] = campPoint(chordStartAngle, PALISADE_RADIUS),
      [x1, z1] = campPoint(chordEndAngle, PALISADE_RADIUS);
    const midX = (x0 + x1) / 2,
      midZ = (z0 + z1) / 2,
      chordLength = Math.hypot(x1 - x0, z1 - z0);
    const chordYaw = yawAlong(x0, z0, x1, z1);
    const chordGroundY = groundHeight(midX, midZ);
    const [beamX, beamZ] = campPoint((chordStartAngle + chordEndAngle) / 2, PALISADE_RADIUS - 0.36);
    for (const beamY of [1.2, 3.3])
      batch.box(chordLength + 0.1, 0.16, 0.14, WOOD_DARK, beamX, chordGroundY + beamY, beamZ, chordYaw);
    staticBox(midX, chordGroundY + 2.2, midZ, chordLength / 2 + 0.05, 2.8, 0.38, yawQuaternion(chordYaw));
  }
}
