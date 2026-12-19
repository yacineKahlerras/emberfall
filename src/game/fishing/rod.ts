// The fishing rod model: grip, blank, reel with a turning crank, and a bending tip section.
import * as THREE from 'three';

export const rod = new THREE.Group();
export const rodTipPivot = new THREE.Group();
export const rodTip = new THREE.Object3D();
export const reelHandle = new THREE.Group();
const ROD_LOW = 1.15,
  ROD_HIGH = 1.25;
{
  const cork = new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 });
  const blank = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.45, metalness: 0.05 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8b0a0, roughness: 0.35, metalness: 0.85 });
  const wrap = new THREE.MeshStandardMaterial({ color: 0x8a2a1e, roughness: 0.6 });
  const addPart = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    z: number,
    y = 0,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  addPart(rod, new THREE.CylinderGeometry(0.024, 0.02, 0.4, 8).rotateX(Math.PI / 2), cork, 0.04); // grip
  addPart(rod, new THREE.SphereGeometry(0.03, 8, 6), blank, -0.17); // butt cap
  addPart(rod, new THREE.CylinderGeometry(0.016, 0.014, ROD_LOW, 7).rotateX(Math.PI / 2), blank, 0.24 + ROD_LOW / 2);
  for (const z of [0.26, 0.7, 1.15])
    addPart(rod, new THREE.CylinderGeometry(0.019, 0.019, 0.04, 7).rotateX(Math.PI / 2), wrap, z);
  // the reel hangs under the grip: a spool between two side plates, a crank on the right
  const reel = new THREE.Group();
  reel.position.set(0, -0.07, 0.12);
  rod.add(reel);
  addPart(reel, new THREE.CylinderGeometry(0.05, 0.05, 0.045, 14).rotateZ(Math.PI / 2), metal, 0);
  addPart(
    reel,
    new THREE.CylinderGeometry(0.034, 0.034, 0.05, 10).rotateZ(Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xd8d0b8, roughness: 0.7 }),
    0,
  );
  addPart(reel, new THREE.BoxGeometry(0.012, 0.06, 0.03), metal, 0, 0.05);
  reelHandle.position.set(0.035, 0, 0);
  reel.add(reelHandle);
  addPart(reelHandle, new THREE.BoxGeometry(0.008, 0.06, 0.012), metal, 0, 0.025);
  const knob = addPart(
    reelHandle,
    new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6).rotateZ(Math.PI / 2),
    cork,
    0,
    0.055,
  );
  knob.position.x = 0.015;
  rodTipPivot.position.z = 0.24 + ROD_LOW;
  rod.add(rodTipPivot);
  addPart(rodTipPivot, new THREE.CylinderGeometry(0.006, 0.013, ROD_HIGH, 6).rotateX(Math.PI / 2), blank, ROD_HIGH / 2);
  for (const z of [0.35, 0.8, ROD_HIGH - 0.02])
    addPart(rodTipPivot, new THREE.TorusGeometry(0.012, 0.003, 4, 8), metal, z, -0.012);
  rodTip.position.z = ROD_HIGH;
  rodTipPivot.add(rodTip);
  rod.position.set(0, -0.055, 0.02);
  rod.visible = false;
}
