// The shell of a walk-in building: floor, walls with a door gap and windows, and a roof group that
// fades away while the player is inside. Registers the building in the interiors list.
import * as THREE from 'three';
import { hdrColor } from '../../core/batch';
import { scene } from '../../core/engine';
import { staticBox } from '../../core/physics';
import { mergeByMaterial } from '../../actors/merge';
import { interiors, type Interior } from './registry';
import { localFrame, type LocalFrame } from './frame';
import { TIMBER, TIMBER_DARK, STONE, PLANK, WALL_HEIGHT, WALL_THICKNESS } from './palette';

const DOOR_WIDTH = 1.8;
/** Height of the roof's ridge above the top of the walls. */
const ROOF_RISE = 2.3;

/** Shell: plank floor, timber-framed walls with a door gap at +Z, windows, wainscot, and a fading roof. */
export function buildShell(
  name: string,
  x: number,
  z: number,
  rot: number,
  w: number,
  d: number,
  plaster: number,
  roofColor: number,
) {
  const frame = localFrame(x, z, rot);
  const hw = w / 2,
    hd = d / 2;
  buildFloorAndWalls(frame, x, z, w, d, plaster);
  buildWindowsAndWainscot(frame, w, d);
  const { roof, roofMaterials } = buildFadingRoof(x, z, rot, w, d, plaster, roofColor);

  const interior: Interior = { name, x, z, rot, hw, hd, roof, roofMaterials, roofFade: 0, spots: {} };
  interiors.push(interior);
  return { frame, interior, chimneyTop: frame.worldPoint(-hw + 0.6, WALL_HEIGHT + ROOF_RISE + 1.0, -hd * 0.1) };
}

/** Floor on a stone footing, the four walls (each its own collider), plinth, timber frame and the open door. */
function buildFloorAndWalls(frame: LocalFrame, x: number, z: number, w: number, d: number, plaster: number) {
  const { box, solid, add } = frame;
  const hw = w / 2,
    hd = d / 2,
    door = DOOR_WIDTH;

  // floor: plank strips over a stone footing
  box(w + 0.4, 0.12, d + 0.4, STONE, 0, 0.0, 0);
  const strips = Math.round(w / 0.55);
  staticBox(x, 0.06, z, hw + 0.2, 0.06, hd + 0.2, frame.rotation);
  for (let i = 0; i < strips; i++)
    box(w / strips - 0.025, 0.06, d - 0.1, PLANK[i % PLANK.length], -hw + (i + 0.5) * (w / strips), 0.09, 0);

  // walls (each its own collider so the inside is walkable)
  solid(w + WALL_THICKNESS, WALL_HEIGHT, WALL_THICKNESS, plaster, 0, WALL_HEIGHT / 2, -hd);
  solid(WALL_THICKNESS, WALL_HEIGHT, d, plaster, -hw, WALL_HEIGHT / 2, 0);
  solid(WALL_THICKNESS, WALL_HEIGHT, d, plaster, hw, WALL_HEIGHT / 2, 0);
  const sideOfDoor = (w - door) / 2;
  for (const sx of [-1, 1])
    solid(sideOfDoor, WALL_HEIGHT, WALL_THICKNESS, plaster, sx * (door / 2 + sideOfDoor / 2), WALL_HEIGHT / 2, hd);
  box(door, WALL_HEIGHT - 2.55, WALL_THICKNESS, plaster, 0, 2.55 + (WALL_HEIGHT - 2.55) / 2, hd);

  // outside: stone plinth, timber corner posts and beams
  for (const [lx, lz, plinthW, plinthD] of [
    [0, -hd, w + 0.5, 0.45],
    [-hw, 0, 0.45, d + 0.5],
    [hw, 0, 0.45, d + 0.5],
  ] as const)
    box(plinthW, 0.55, plinthD, STONE, lx, 0.27, lz);
  for (const sx of [-1, 1]) box(sideOfDoor + 0.1, 0.55, 0.45, STONE, sx * (door / 2 + sideOfDoor / 2), 0.27, hd);
  for (const [lx, lz] of [
    [-hw, -hd],
    [hw, -hd],
    [-hw, hd],
    [hw, hd],
  ])
    box(0.26, WALL_HEIGHT + 0.1, 0.26, TIMBER, lx, WALL_HEIGHT / 2, lz);
  for (const lz of [-hd, hd]) box(w + 0.2, 0.18, WALL_THICKNESS + 0.08, TIMBER, 0, WALL_HEIGHT - 0.05, lz);
  for (const lx of [-hw, hw]) box(WALL_THICKNESS + 0.08, 0.18, d + 0.2, TIMBER, lx, WALL_HEIGHT - 0.05, 0);
  // door frame and an open door leaf swung inward
  for (const sx of [-1, 1]) box(0.16, 2.6, WALL_THICKNESS + 0.1, TIMBER, sx * (door / 2 + 0.02), 1.3, hd);
  box(door + 0.3, 0.2, WALL_THICKNESS + 0.12, TIMBER, 0, 2.6, hd);
  box(0.08, 2.4, door - 0.2, TIMBER_DARK, -door / 2 + 0.1, 1.25, hd - (door - 0.2) / 2 - 0.15);
  add(new THREE.SphereGeometry(0.05, 6, 4), 0xc9a24a, -door / 2 + 0.18, 1.2, hd - door + 0.35);
  box(1.6, 0.12, 0.8, STONE, 0, 0.06, hd + 0.5); // doorstep
}

/** Glowing windows in every wall, and the dark wood wainscot inside. */
function buildWindowsAndWainscot(frame: LocalFrame, w: number, d: number) {
  const { box } = frame;
  const hw = w / 2,
    hd = d / 2,
    door = DOOR_WIDTH;
  const sideOfDoor = (w - door) / 2;

  // windows: deep frames, glowing panes, shutters outside
  const addWindow = (lx: number, lz: number, alongX: boolean) => {
    const ry = alongX ? 0 : Math.PI / 2;
    box(1.0, 1.1, WALL_THICKNESS + 0.06, hdrColor(0xffc070, 1.3), lx, 1.75, lz, true, ry);
    box(1.2, 0.12, WALL_THICKNESS + 0.2, TIMBER, lx, 1.15, lz, false, ry);
    box(1.2, 0.12, WALL_THICKNESS + 0.14, TIMBER, lx, 2.35, lz, false, ry);
    box(0.08, 1.1, WALL_THICKNESS + 0.1, TIMBER, lx, 1.75, lz, false, ry);
    box(1.0, 0.07, WALL_THICKNESS + 0.1, TIMBER, lx, 1.75, lz, false, ry);
  };
  addWindow(-hw * 0.5, -hd, true);
  addWindow(hw * 0.5, -hd, true);
  addWindow(-hw, hd * 0.35, false);
  addWindow(hw, hd * 0.35, false);
  addWindow(-(door / 2 + sideOfDoor / 2), hd, true);
  addWindow(door / 2 + sideOfDoor / 2, hd, true);

  // inside: dark wood wainscot and a skirting beam along the walls
  const inset = WALL_THICKNESS / 2 + 0.03;
  box(w - 0.4, 1.0, 0.05, TIMBER_DARK, 0, 0.6, -hd + inset);
  box(0.05, 1.0, d - 0.4, TIMBER_DARK, -hw + inset, 0.6, 0);
  box(0.05, 1.0, d - 0.4, TIMBER_DARK, hw - inset, 0.6, 0);
  for (const sx of [-1, 1])
    box(sideOfDoor - 0.2, 1.0, 0.05, TIMBER_DARK, sx * (door / 2 + sideOfDoor / 2), 0.6, hd - inset);
}

// --- roof group: pitched roof, gables, ceiling beams, chimney (fades when inside) ---
function buildFadingRoof(x: number, z: number, rot: number, w: number, d: number, plaster: number, roofColor: number) {
  const hw = w / 2,
    hd = d / 2;
  const roof = new THREE.Group();
  roof.position.set(x, 0, z);
  roof.rotation.y = rot;
  const roofMaterial = new THREE.MeshStandardMaterial({ color: roofColor, flatShading: true, roughness: 0.85 });
  const plasterMaterial = new THREE.MeshStandardMaterial({ color: plaster, roughness: 0.95 });
  const timberMaterial = new THREE.MeshStandardMaterial({ color: TIMBER, roughness: 0.9 });
  const roofMaterials = [roofMaterial, plasterMaterial, timberMaterial];
  const rise = ROOF_RISE,
    run = hw + 0.55;
  const slope = Math.hypot(run, rise),
    pitch = Math.atan2(rise, run);
  for (const sx of [-1, 1]) {
    const roofSide = new THREE.Mesh(new THREE.BoxGeometry(slope + 0.1, 0.22, d + 1.0), roofMaterial);
    roofSide.position.set((sx * run) / 2, WALL_HEIGHT + rise / 2 + 0.05, 0);
    roofSide.rotation.z = -sx * pitch;
    roof.add(roofSide);
    // tile courses
    for (let i = 1; i < 6; i++) {
      const t = i / 6;
      const course = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, d + 1.0), timberMaterial);
      course.position.set(sx * run * (1 - t), WALL_HEIGHT + 0.17 + rise * t, 0);
      roof.add(course);
    }
  }
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, d + 1.1), timberMaterial);
  ridge.position.set(0, WALL_HEIGHT + rise + 0.12, 0);
  roof.add(ridge);
  const gableShape = new THREE.Shape([
    new THREE.Vector2(-hw - 0.15, 0),
    new THREE.Vector2(hw + 0.15, 0),
    new THREE.Vector2(0, rise),
  ]);
  for (const lz of [-hd, hd]) {
    const gable = new THREE.Mesh(
      new THREE.ExtrudeGeometry(gableShape, { depth: WALL_THICKNESS, bevelEnabled: false }).translate(
        0,
        0,
        -WALL_THICKNESS / 2,
      ),
      plasterMaterial,
    );
    gable.position.set(0, WALL_HEIGHT, lz);
    roof.add(gable);
    const kingPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, rise, WALL_THICKNESS + 0.06), timberMaterial);
    kingPost.position.set(0, WALL_HEIGHT + rise / 2, lz);
    roof.add(kingPost);
  }
  // ceiling beams and a chimney
  for (let i = -2; i <= 2; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, 0.2), timberMaterial);
    beam.position.set(0, WALL_HEIGHT - 0.2, (i / 2.5) * hd);
    roof.add(beam);
  }
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 2.2, 0.9),
    new THREE.MeshStandardMaterial({ color: STONE, flatShading: true }),
  );
  chimney.position.set(-hw + 0.6, WALL_HEIGHT + rise - 0.2, -hd * 0.1);
  roof.add(chimney);
  roofMaterials.push(chimney.material as THREE.MeshStandardMaterial);
  roof.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  mergeByMaterial(roof); // one draw call per material (they fade as one when you step inside)
  scene.add(roof);
  return { roof, roofMaterials };
}
