// The little props every fishing spot gets: a bucket, a coil of rope, a creel, and a signpost with a carved fish.
import * as THREE from 'three';
import { dockBatcher, IRON_COLOR, POST_COLOR, POST_COLOR_FEN, ROPE_COLOR } from './dock-kit';

/** A bucket, a coil of rope and a little sign with a carved fish: the props every spot gets. */
export function buildSpotProps(x: number, y: number, z: number, yaw: number, isFen: boolean) {
  const cosYaw = Math.cos(yaw),
    sinYaw = Math.sin(yaw);
  // local (lx along the jetty's right, lz along it) -> world
  const toWorld = (lx: number, lz: number): [number, number] => [
    x + lx * cosYaw + lz * sinYaw,
    z - lx * sinYaw + lz * cosYaw,
  ];
  // bucket: a tapered stave tub with two iron hoops and a rope handle
  const [bucketX, bucketZ] = toWorld(0.55, -0.4);
  dockBatcher.cyl(0.19, 0.15, 0.32, 10, isFen ? 0x5a4a36 : 0x7a5a38, bucketX, y + 0.16, bucketZ);
  dockBatcher.cyl(0.165, 0.165, 0.02, 10, 0x2e3a40, bucketX, y + 0.29, bucketZ); // water inside
  for (const hoopHeight of [0.06, 0.25])
    dockBatcher.add(
      new THREE.TorusGeometry(0.17 + (hoopHeight - 0.06) * 0.1, 0.012, 4, 14).rotateX(Math.PI / 2),
      IRON_COLOR,
      {
        x: bucketX,
        y: y + hoopHeight,
        z: bucketZ,
      },
    );
  dockBatcher.add(
    new THREE.TorusGeometry(0.17, 0.01, 4, 12, Math.PI),
    ROPE_COLOR,
    { x: bucketX, y: y + 0.32, z: bucketZ },
    [0, yaw + 0.3, 0],
  );
  // a silver tail sticking out of the bucket
  dockBatcher.add(
    new THREE.ConeGeometry(0.05, 0.1, 4).scale(1, 1, 0.3),
    0xa8b4b8,
    { x: bucketX + 0.03, y: y + 0.36, z: bucketZ },
    [0.2, yaw, 0.3],
  );
  // coil of rope
  const [ropeX, ropeZ] = toWorld(-0.5, -0.1);
  for (let i = 0; i < 3; i++)
    dockBatcher.add(new THREE.TorusGeometry(0.16 - i * 0.03, 0.022, 5, 14).rotateX(Math.PI / 2), ROPE_COLOR, {
      x: ropeX,
      y: y + 0.025 + i * 0.03,
      z: ropeZ,
    });
  // wicker creel (basket) with a lid
  const [creelX, creelZ] = toWorld(-0.45, 0.55);
  dockBatcher.add(new THREE.BoxGeometry(0.42, 0.26, 0.28), 0xa07a44, { x: creelX, y: y + 0.13, z: creelZ }, [
    0,
    yaw + 0.2,
    0,
  ]);
  dockBatcher.add(new THREE.BoxGeometry(0.44, 0.04, 0.3), 0x8a6434, { x: creelX, y: y + 0.28, z: creelZ }, [
    0.08,
    yaw + 0.2,
    0,
  ]);
  for (const offset of [-0.13, 0, 0.13])
    dockBatcher.add(
      new THREE.BoxGeometry(0.015, 0.27, 0.29),
      0x7a5a30,
      { x: creelX + offset * Math.cos(yaw + 0.2), y: y + 0.135, z: creelZ - offset * Math.sin(yaw + 0.2) },
      [0, yaw + 0.2, 0],
    );
}

/** Signpost at the landward end: a post with a hanging board and a carved fish. */
export function buildFishSign(x: number, groundY: number, z: number, yaw: number, isFen: boolean) {
  dockBatcher.cyl(0.06, 0.075, 1.9, 7, isFen ? POST_COLOR_FEN : POST_COLOR, x, groundY + 0.95, z);
  // arm, chains, board
  const armX = Math.cos(yaw),
    armZ = -Math.sin(yaw);
  dockBatcher.add(
    new THREE.BoxGeometry(0.7, 0.07, 0.07),
    POST_COLOR,
    { x: x + armX * 0.3, y: groundY + 1.78, z: z + armZ * 0.3 },
    [0, yaw, 0],
  );
  const boardX = x + armX * 0.42,
    boardZ = z + armZ * 0.42;
  for (const offset of [-0.2, 0.2])
    dockBatcher.box(0.012, 0.16, 0.012, IRON_COLOR, boardX + armX * offset, groundY + 1.68, boardZ + armZ * offset);
  dockBatcher.add(
    new THREE.BoxGeometry(0.62, 0.34, 0.05),
    isFen ? 0x5e4c38 : 0x8a6840,
    { x: boardX, y: groundY + 1.44, z: boardZ },
    [0, yaw, 0.03],
  );
  dockBatcher.add(new THREE.BoxGeometry(0.66, 0.04, 0.06), 0x4a3424, { x: boardX, y: groundY + 1.62, z: boardZ }, [
    0,
    yaw,
    0.03,
  ]);
  // the fish: body, tail and eye, painted pale on both faces
  for (const side of [-1, 1]) {
    const faceX = Math.sin(yaw) * side * 0.03,
      faceZ = Math.cos(yaw) * side * 0.03;
    dockBatcher.add(
      new THREE.SphereGeometry(1, 10, 6).scale(0.17, 0.065, 0.01),
      0xe8dcb8,
      { x: boardX + faceX + armX * 0.03, y: groundY + 1.44, z: boardZ + faceZ + armZ * 0.03 },
      [0, yaw, 0],
    );
    dockBatcher.add(
      new THREE.ConeGeometry(0.07, 0.11, 3).scale(1, 1, 0.12).rotateZ(Math.PI / 2),
      0xe8dcb8,
      { x: boardX + faceX - armX * 0.19, y: groundY + 1.44, z: boardZ + faceZ - armZ * 0.19 },
      [0, yaw, 0],
    );
    dockBatcher.add(new THREE.SphereGeometry(0.014, 5, 4), 0x2a1a10, {
      x: boardX + faceX * 1.4 + armX * 0.13,
      y: groundY + 1.455,
      z: boardZ + faceZ * 1.4 + armZ * 0.13,
    });
  }
}
