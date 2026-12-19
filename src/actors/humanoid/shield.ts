// Shields strapped to the left forearm: a painted heater shield (knights) or a round plank shield (skeletons).
import * as THREE from 'three';
import { addRim } from '../body';
import { mergeByMaterial } from '../merge';
import type { Humanoid } from './humanoid';

/** Heater shield (knights) or a round plank shield (skeletons), strapped to the left forearm. */
export function buildShield(humanoid: Humanoid, paint: number, rimColor: number, round: boolean) {
  const pivot = new THREE.Group();
  const holder = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({
    color: paint,
    roughness: round ? 0.9 : 0.55,
    metalness: round ? 0 : 0.1,
  });
  const rim = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.85, roughness: 0.35 });
  const gold = new THREE.MeshStandardMaterial({ color: round ? 0x6a5a40 : 0xd4af37, metalness: 0.9, roughness: 0.3 });
  addRim(face, 0.2);
  addRim(rim, 0.3);
  const bend = (geometry: THREE.BufferGeometry, curvature: number) => {
    const positions = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++)
      positions.setZ(i, positions.getZ(i) - curvature * positions.getX(i) * positions.getX(i));
    geometry.computeVertexNormals();
    return geometry;
  };
  // all parts are built facing +Z, point down -Y, then turned so the face looks along -Z and the point along -X
  const orient = (geometry: THREE.BufferGeometry) => geometry.rotateZ(-Math.PI / 2).rotateX(Math.PI);
  const parts: [THREE.BufferGeometry, THREE.Material][] = [];
  if (!round) {
    const heater = (halfWidth: number, top: number, bottom: number) => {
      const outline = new THREE.Shape();
      outline.moveTo(-halfWidth, top);
      outline.lineTo(halfWidth, top);
      outline.lineTo(halfWidth, top * 0.1);
      outline.quadraticCurveTo(halfWidth * 0.95, bottom * 0.55, 0, bottom);
      outline.quadraticCurveTo(-halfWidth * 0.95, bottom * 0.55, -halfWidth, top * 0.1);
      outline.closePath();
      return outline;
    };
    const extrude = (outline: THREE.Shape, depth: number) =>
      new THREE.ExtrudeGeometry(outline, {
        depth,
        bevelEnabled: true,
        bevelSize: 0.008,
        bevelThickness: 0.008,
        bevelSegments: 1,
        curveSegments: 10,
      });
    parts.push([bend(extrude(heater(0.27, 0.34, -0.42), 0.02).translate(0, 0, -0.01), 0.9), rim]);
    parts.push([bend(extrude(heater(0.245, 0.315, -0.39), 0.02).translate(0, 0, 0.012), 0.9), face]);
    // gold chevron and a sunburst boss
    const chevron = new THREE.Shape();
    chevron.moveTo(-0.245, -0.02);
    chevron.lineTo(0, 0.16);
    chevron.lineTo(0.245, -0.02);
    chevron.lineTo(0.245, -0.09);
    chevron.lineTo(0, 0.08);
    chevron.lineTo(-0.245, -0.09);
    chevron.closePath();
    parts.push([
      bend(new THREE.ExtrudeGeometry(chevron, { depth: 0.006, bevelEnabled: false }).translate(0, 0, 0.034), 0.9),
      gold,
    ]);
    const sunburst = new THREE.Shape();
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2,
        radius = i % 2 ? 0.05 : 0.095;
      if (i === 0) sunburst.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
      else sunburst.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    parts.push([
      bend(new THREE.ExtrudeGeometry(sunburst, { depth: 0.008, bevelEnabled: false }).translate(0, -0.15, 0.036), 0.9),
      gold,
    ]);
    parts.push([
      new THREE.SphereGeometry(0.04, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2)
        .rotateX(Math.PI / 2)
        .translate(0, -0.15, 0.04),
      rim,
    ]);
    for (let i = 0; i < 6; i++) {
      const x = i < 3 ? -0.2 : 0.2,
        y = [0.28, 0.08, -0.14][i % 3];
      parts.push([
        new THREE.SphereGeometry(0.012, 6, 4).translate(x * (i % 3 === 2 ? 0.75 : 1), y, 0.035 - 0.9 * x * x),
        rim,
      ]);
    }
  } else {
    parts.push([new THREE.CylinderGeometry(0.33, 0.33, 0.035, 20).rotateX(Math.PI / 2), face]);
    parts.push([new THREE.TorusGeometry(0.33, 0.02, 5, 24), rim]);
    const plank = new THREE.MeshStandardMaterial({ color: new THREE.Color(paint).multiplyScalar(0.6), roughness: 1 });
    for (const x of [-0.14, 0, 0.14]) parts.push([new THREE.BoxGeometry(0.012, 0.62 - Math.abs(x) * 0.8, 0.04), plank]);
    parts.push([
      new THREE.SphereGeometry(0.07, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(0, 0, 0.015),
      rim,
    ]);
  }
  for (const [geometry, material] of parts) {
    const mesh = new THREE.Mesh(orient(geometry), material);
    mesh.castShadow = true;
    holder.add(mesh);
  }
  mergeByMaterial(holder); // one draw call per material (rim, face, gold), not one per rivet
  holder.position.set(0, -0.17, -0.07);
  pivot.add(holder);
  humanoid.rig.elbowL.add(pivot);
  humanoid.shield = pivot;
  humanoid.shieldHolder = holder;
  humanoid.shieldParts = { holder, face, rim, gold };
  humanoid.materials.push(face);
}
