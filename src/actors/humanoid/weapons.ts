// The weapons a character holds: the knight's longsword (re-forged as it is honed), a mage's staff, an archer's bow.
import * as THREE from 'three';
import { addRim } from '../body';
import { forgeSword, emptyGeometry, IRON_PALETTE, RUSTY_PALETTE } from '../forge';
import { mergeByMaterial } from '../merge';
import { swapGeometry } from './geometry';
import type { Humanoid } from './humanoid';

/** Longsword: tapered diamond-section blade with a fuller, curved guard, wrapped grip, pommel. One mesh per material. */
export function buildSword(humanoid: Humanoid, rusty: boolean) {
  const swordGroup = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({
    color: rusty ? 0x8a7a6a : 0xdfe6ee,
    metalness: 0.9,
    roughness: rusty ? 0.7 : 0.2,
    flatShading: true,
  });
  const trim = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: rusty ? 0.6 : 0.3 });
  const grip = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  addRim(metal, 0.25);
  const addPart = (material: THREE.Material) => {
    const partMesh = new THREE.Mesh(emptyGeometry(), material);
    partMesh.castShadow = true;
    swordGroup.add(partMesh);
    return partMesh;
  };
  humanoid.swordParts = {
    grip: addPart(grip),
    trim: addPart(trim),
    blade: addPart(metal),
    // gems and the ember edge only appear on a honed blade (the player's)
    gem: addPart(
      new THREE.MeshStandardMaterial({
        color: 0x6a1208,
        emissive: 0xff4a12,
        emissiveIntensity: 0.9,
        metalness: 0.3,
        roughness: 0.12,
        flatShading: true,
      }),
    ),
    edge: addPart(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(2.4, 0.8, 0.2),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    ),
  };
  humanoid.swordParts.edge.castShadow = false;
  humanoid.swordParts.gem.castShadow = false;
  humanoid.blade = humanoid.swordParts.blade;
  humanoid.swordPalette = rusty ? RUSTY_PALETTE : IRON_PALETTE;
  swordGroup.add(humanoid.bladeBase, humanoid.bladeTip);
  swordGroup.position.set(0, -0.055, 0.02);
  humanoid.rig.handR.add(swordGroup);
  humanoid.sword = swordGroup;
  reforgeSword(humanoid, 0);
}

/** Re-forge the held longsword at a hone tier (0..4): new geometry in the same meshes, so x-ray twins and materials carry over. */
export function reforgeSword(humanoid: Humanoid, tier: number) {
  const parts = humanoid.swordParts;
  if (!parts) return;
  const forged = forgeSword(tier, humanoid.swordPalette);
  for (const part of ['grip', 'trim', 'blade', 'gem', 'edge'] as const) swapGeometry(parts[part], forged[part]);
  humanoid.bladeBase.position.z = 0.25;
  humanoid.bladeTip.position.z = forged.tip - 0.04;
}

/** Gnarled mage staff with a claw holding a glowing orb. Held through the fist like a sword. */
export function buildStaff(humanoid: Humanoid) {
  const staff = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.9 });
  const bone = new THREE.MeshStandardMaterial({ color: 0xd8ceb4, roughness: 0.7 });
  const shaft = new THREE.CylinderGeometry(0.02, 0.026, 1.75, 7, 6);
  const positions = shaft.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    positions.setX(i, positions.getX(i) + Math.sin(y * 7) * 0.008);
    positions.setZ(i, positions.getZ(i) + Math.cos(y * 5) * 0.008);
  }
  shaft.computeVertexNormals();
  const addPart = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.castShadow = true;
    staff.add(mesh);
    return mesh;
  };
  addPart(shaft, wood, 0.05);
  for (const y of [-0.55, 0.45, 0.78])
    addPart(new THREE.TorusGeometry(0.03, 0.009, 5, 10).rotateX(Math.PI / 2), bone, y);
  // claw prongs curling around the orb
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2;
    const prong = addPart(new THREE.ConeGeometry(0.018, 0.26, 5), bone, 1.02);
    prong.position.x = Math.cos(angle) * 0.06;
    prong.position.z = Math.sin(angle) * 0.06;
    prong.rotation.set(Math.sin(angle) * 0.5, 0, -Math.cos(angle) * 0.5);
  }
  const orbColor = new THREE.Color(humanoid.look.eyes ?? 0xff6a1a).multiplyScalar(3.2);
  humanoid.staffOrb = addPart(
    new THREE.IcosahedronGeometry(0.075, 1),
    new THREE.MeshBasicMaterial({ color: orbColor, toneMapped: false }),
    1.05,
  );
  addPart(
    new THREE.IcosahedronGeometry(0.11, 1),
    new THREE.MeshBasicMaterial({
      color: orbColor.clone().multiplyScalar(0.25),
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      toneMapped: false,
    }),
    1.05,
  ).castShadow = false;
  mergeByMaterial(staff, (mesh) => mesh === humanoid.staffOrb); // the bone rings and claw prongs: one draw call
  // staff runs through the fist: rotate so local +Y (the head) points along the grip axis (+Z)
  staff.rotation.x = Math.PI / 2;
  staff.position.set(0, -0.06, 0.0);
  humanoid.rig.handR.add(staff);
  humanoid.sword = staff;
}

/** Recurve bow in the left fist, limbs along the grip axis. */
export function buildBow(humanoid: Humanoid) {
  const bow = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 });
  const limbRadius = 0.72;
  const limbGeometry = new THREE.TorusGeometry(limbRadius, 0.02, 5, 20, 1.6).rotateZ(-0.8).translate(-limbRadius, 0, 0);
  const basis = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(-1, 0, 0),
  );
  limbGeometry.applyMatrix4(basis);
  const limbMesh = new THREE.Mesh(limbGeometry, wood);
  limbMesh.castShadow = true;
  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2a1a10 }),
  );
  const string = new THREE.Mesh(
    new THREE.CylinderGeometry(0.004, 0.004, 2 * limbRadius * Math.sin(0.8), 3).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xd8d0c0 }),
  );
  string.position.y = limbRadius * (1 - Math.cos(0.8));
  bow.add(limbMesh, grip, string);
  bow.position.set(0, -0.06, 0);
  humanoid.rig.handL.add(bow);
  humanoid.sword = bow;
}
