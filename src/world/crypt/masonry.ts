/** Masonry toolkit for the barrow: solid blocks, walls with arched doorways, rooms, vaulted corridors, pilasters, corner webs. */
import * as THREE from 'three';
import { staticBox } from '../../core/physics';
import { random, randomRange, TRIM, FLOOR } from './kit';
import { WALL_THICKNESS, DOORWAY_WIDTH, DOORWAY_SPRING_HEIGHT } from './plan';
import { masonryBatch, cobwebs, yawRotation, randomStoneColor } from './shared';

// ======================================================================
// Masonry helpers
// ======================================================================
/** Solid masonry block that blocks walking and the camera. */
export function addSolidBlock(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  color: number = randomStoneColor(),
  rotY = 0,
) {
  masonryBatch.box(width, height, depth, color, x, y, z, rotY);
  staticBox(x, y, z, width / 2, height / 2, depth / 2, yawRotation(rotY));
}

/**
 * A straight wall (axis-aligned) whose face may hold an arched doorway. Along X when alongX, else along Z.
 * (cx, cz) is the wall's centre line; `open` is the doorway centre along the wall in world units.
 */
export function addWall(
  alongX: boolean,
  centerX: number,
  centerZ: number,
  length: number,
  height: number,
  doorwayAt?: number,
  doorwayWidth = DOORWAY_WIDTH,
  springHeight = DOORWAY_SPRING_HEIGHT,
) {
  const baseY = -0.3;
  if (doorwayAt === undefined) {
    addSolidBlock(
      alongX ? length : WALL_THICKNESS,
      height - baseY,
      alongX ? WALL_THICKNESS : length,
      centerX,
      (height + baseY) / 2,
      centerZ,
    );
    return;
  }
  // local u runs along the wall; for walls along Z the rotation maps u to -z
  const doorwayU = alongX ? doorwayAt - centerX : -(doorwayAt - centerZ);
  const halfLength = length / 2,
    doorwayRadius = doorwayWidth / 2;
  const outline = new THREE.Shape();
  outline.moveTo(-halfLength, baseY);
  outline.lineTo(doorwayU - doorwayRadius, baseY);
  outline.lineTo(doorwayU - doorwayRadius, springHeight);
  outline.absarc(doorwayU, springHeight, doorwayRadius, Math.PI, 0, true);
  outline.lineTo(doorwayU + doorwayRadius, baseY);
  outline.lineTo(halfLength, baseY);
  outline.lineTo(halfLength, height);
  outline.lineTo(-halfLength, height);
  outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, {
    depth: WALL_THICKNESS,
    bevelEnabled: false,
    curveSegments: 18,
  }).translate(0, 0, -WALL_THICKNESS / 2);
  const rotY = alongX ? 0 : Math.PI / 2;
  masonryBatch.add(geometry, randomStoneColor(), { x: centerX, y: 0, z: centerZ }, [0, rotY, 0]);
  // colliders: the two sides and everything above the spring line
  const toWorld = (u: number): [number, number] => (alongX ? [centerX + u, centerZ] : [centerX, centerZ - u]);
  const addSideCollider = (u0: number, u1: number) => {
    const [x, z] = toWorld((u0 + u1) / 2),
      sideHalfLength = (u1 - u0) / 2;
    staticBox(
      x,
      (height + baseY) / 2,
      z,
      alongX ? sideHalfLength : WALL_THICKNESS / 2,
      (height - baseY) / 2,
      alongX ? WALL_THICKNESS / 2 : sideHalfLength,
    );
  };
  addSideCollider(-halfLength, doorwayU - doorwayRadius);
  addSideCollider(doorwayU + doorwayRadius, halfLength);
  const [lintelX, lintelZ] = toWorld(doorwayU);
  staticBox(
    lintelX,
    (height + springHeight) / 2,
    lintelZ,
    alongX ? doorwayRadius : WALL_THICKNESS / 2,
    (height - springHeight) / 2,
    alongX ? WALL_THICKNESS / 2 : doorwayRadius,
  );
  // dressed voussoirs and jambs on both faces, a threshold stone underfoot
  const voussoirCount = 9,
    archRadius = doorwayRadius + 0.24;
  for (let i = 0; i < voussoirCount; i++) {
    const angle = (Math.PI * (i + 0.5)) / voussoirCount;
    const [voussoirX, voussoirZ] = toWorld(doorwayU + Math.cos(angle) * archRadius);
    const isKeystone = i === (voussoirCount - 1) / 2;
    masonryBatch.add(
      new THREE.BoxGeometry(
        ((Math.PI * archRadius) / voussoirCount) * 0.93,
        isKeystone ? 0.62 : 0.48,
        WALL_THICKNESS + 0.18,
      ),
      isKeystone ? 0x9a9284 : TRIM,
      { x: voussoirX, y: springHeight + Math.sin(angle) * (archRadius + (isKeystone ? 0.06 : 0)), z: voussoirZ },
      [0, rotY, angle + Math.PI / 2],
    );
  }
  for (const side of [-1, 1]) {
    const [jambX, jambZ] = toWorld(doorwayU + side * (doorwayRadius + 0.2));
    masonryBatch.add(
      new THREE.BoxGeometry(0.42, springHeight + 0.3, WALL_THICKNESS + 0.16),
      TRIM,
      { x: jambX, y: (springHeight - 0.3) / 2, z: jambZ },
      [0, rotY, 0],
    );
    masonryBatch.add(
      new THREE.BoxGeometry(0.56, 0.22, WALL_THICKNESS + 0.24),
      0x8a8276,
      { x: jambX, y: springHeight, z: jambZ },
      [0, rotY, 0],
    );
  }
  masonryBatch.add(
    new THREE.BoxGeometry(doorwayWidth + 0.2, 0.1, WALL_THICKNESS + 0.3),
    0x5e5850,
    { x: lintelX, y: -0.02, z: lintelZ },
    [0, rotY, 0],
  );
}

/** A room: floor, four walls (doorways where asked; `skip` leaves a side open), ceiling slab with ribs. */
export function addRoomShell(
  bounds: { x0: number; x1: number; z0: number; z1: number; h: number },
  doors: { n?: number; s?: number; skipN?: boolean; skipS?: boolean },
) {
  const centerX = (bounds.x0 + bounds.x1) / 2,
    centerZ = (bounds.z0 + bounds.z1) / 2,
    width = bounds.x1 - bounds.x0,
    depth = bounds.z1 - bounds.z0;
  masonryBatch.box(width + 0.02, 0.3, depth + 0.02, FLOOR, centerX, -0.15, centerZ);
  addWall(false, bounds.x0 - WALL_THICKNESS / 2, centerZ, depth + 2 * WALL_THICKNESS, bounds.h);
  addWall(false, bounds.x1 + WALL_THICKNESS / 2, centerZ, depth + 2 * WALL_THICKNESS, bounds.h);
  if (!doors.skipN)
    addWall(true, centerX, bounds.z0 - WALL_THICKNESS / 2, width + 2 * WALL_THICKNESS, bounds.h, doors.n);
  if (!doors.skipS)
    addWall(true, centerX, bounds.z1 + WALL_THICKNESS / 2, width + 2 * WALL_THICKNESS, bounds.h, doors.s);
  masonryBatch.box(
    width + 2 * WALL_THICKNESS,
    0.6,
    depth + 2 * WALL_THICKNESS,
    0x5a554d,
    centerX,
    bounds.h + 0.3,
    centerZ,
  );
  staticBox(centerX, bounds.h + 0.3, centerZ, width / 2 + WALL_THICKNESS, 0.3, depth / 2 + WALL_THICKNESS);
  // base course (broken by the doorways) and cornice around the walls
  for (const x of [bounds.x0 + 0.12, bounds.x1 - 0.12]) {
    masonryBatch.box(0.24, 0.42, depth, TRIM, x, 0.21, centerZ);
    masonryBatch.box(0.34, 0.28, depth, TRIM, x, bounds.h - 0.5, centerZ);
  }
  for (const [z, door, skip] of [
    [bounds.z0 + 0.12, doors.n, doors.skipN],
    [bounds.z1 - 0.12, doors.s, doors.skipS],
  ] as const) {
    if (skip) continue;
    masonryBatch.box(width, 0.28, 0.34, TRIM, centerX, bounds.h - 0.5, z);
    if (door === undefined) {
      masonryBatch.box(width, 0.42, 0.24, TRIM, centerX, 0.21, z);
      continue;
    }
    for (const [from, to] of [
      [bounds.x0, door - DOORWAY_WIDTH / 2 - 0.45],
      [door + DOORWAY_WIDTH / 2 + 0.45, bounds.x1],
    ])
      if (to - from > 0.1) masonryBatch.box(to - from, 0.42, 0.24, TRIM, (from + to) / 2, 0.21, z);
  }
}

/** Barrel vault over a corridor running along Z (with transverse ribs), resting on its side walls. */
export function addVaultedCorridor(
  bounds: { x0: number; x1: number; z0: number; z1: number; spring: number },
  inset = 0,
  wallRibs = true,
) {
  const centerX = (bounds.x0 + bounds.x1) / 2,
    centerZ = (bounds.z0 + bounds.z1) / 2,
    depth = bounds.z1 - bounds.z0,
    radius = (bounds.x1 - bounds.x0) / 2;
  masonryBatch.box(bounds.x1 - bounds.x0 + 0.02 + 2 * inset, 0.3, depth + 0.02, FLOOR, centerX, -0.15, centerZ);
  for (const x of [bounds.x0 - inset - WALL_THICKNESS / 2, bounds.x1 + inset + WALL_THICKNESS / 2])
    addWall(false, x, centerZ, depth, bounds.spring + 0.4);
  const segmentCount = 7,
    segmentAngle = Math.PI / segmentCount;
  for (let i = 0; i < segmentCount; i++) {
    const angle = Math.PI - (i + 0.5) * segmentAngle;
    const ribRadius = radius + 0.22,
      chord = 2 * (radius + 0.45) * Math.sin(segmentAngle / 2) + 0.06;
    const x = centerX + Math.cos(angle) * ribRadius,
      y = bounds.spring + Math.sin(angle) * ribRadius;
    masonryBatch.add(new THREE.BoxGeometry(chord, 0.44, depth), randomStoneColor(), { x, y, z: centerZ }, [
      0,
      0,
      angle + Math.PI / 2,
    ]);
    staticBox(
      x,
      y,
      centerZ,
      chord / 2,
      0.22,
      depth / 2,
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, angle + Math.PI / 2)),
    );
  }
  // over the vault: a flat cap so no light leaks
  masonryBatch.box(
    bounds.x1 - bounds.x0 + 2 * (WALL_THICKNESS + inset),
    0.4,
    depth,
    0x4a463f,
    centerX,
    bounds.spring + radius + 0.75,
    centerZ,
  );
  for (let z = bounds.z1 - 1.5; z > bounds.z0 + 0.5; z -= 3) {
    for (let i = 0; i < segmentCount; i++) {
      const angle = Math.PI - (i + 0.5) * segmentAngle,
        ribRadius = radius - 0.05;
      masonryBatch.add(
        new THREE.BoxGeometry(2 * (radius + 0.1) * Math.sin(segmentAngle / 2) + 0.04, 0.3, 0.42),
        TRIM,
        { x: centerX + Math.cos(angle) * ribRadius, y: bounds.spring + Math.sin(angle) * ribRadius, z },
        [0, 0, angle + Math.PI / 2],
      );
    }
    if (wallRibs)
      for (const x of [bounds.x0 + 0.12, bounds.x1 - 0.12])
        masonryBatch.box(0.3, bounds.spring, 0.5, TRIM, x, bounds.spring / 2, z);
  }
}

/** Pilasters along a wall face (x fixed, running along z), from the floor to the cornice. */
export function addPilastersAlongZ(x: number, normalX: number, zs: number[], height: number) {
  for (const z of zs) {
    addSolidBlock(0.36, height, 0.9, x + normalX * 0.18, height / 2, z, TRIM);
    masonryBatch.box(0.5, 0.35, 1.05, 0x8a8276, x + normalX * 0.25, 0.4, z);
  }
}

/** Webs in the upper corners of a room. */
export function addCornerWebs(bounds: { x0: number; x1: number; z0: number; z1: number }, y: number) {
  for (const [x, z, inwardX, inwardZ] of [
    [bounds.x0, bounds.z0, 1, 1],
    [bounds.x1, bounds.z0, -1, 1],
    [bounds.x0, bounds.z1, 1, -1],
    [bounds.x1, bounds.z1, -1, -1],
  ] as const) {
    if (random() < 0.25) continue;
    const corner = new THREE.Vector3(x + inwardX * 0.05, y, z + inwardZ * 0.05);
    cobwebs.corner(
      corner,
      new THREE.Vector3(inwardX, -0.35, 0).normalize(),
      new THREE.Vector3(0, -0.35, inwardZ).normalize(),
      randomRange(1.0, 1.8),
      randomRange(1.0, 1.8),
    );
    cobwebs.corner(
      corner,
      new THREE.Vector3(inwardX, 0, inwardZ * 0.15).normalize(),
      new THREE.Vector3(0, -1, 0),
      randomRange(0.8, 1.4),
      randomRange(0.9, 1.5),
    );
  }
}
