// Shockwave rings: a flat glowing ring that races out over the ground and fades (slams, explosions).
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { heightAt } from '../../world/layout';

// ---------- Shockwave rings ----------
const rings: { mesh: THREE.Mesh; life: number; max: number; radius: number }[] = [];
export function shockwave(pos: THREE.Vector3, radius: number, color = new THREE.Color(3, 1.6, 0.6)) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.copy(pos).setY(heightAt(pos.x, pos.z) + 0.15);
  scene.add(mesh);
  rings.push({ mesh, life: 0.5, max: 0.5, radius });
}
export function updateRings(dt: number) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const ring = rings[i];
    ring.life -= dt;
    const progress = 1 - ring.life / ring.max;
    ring.mesh.scale.setScalar(0.5 + progress * ring.radius);
    (ring.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.9;
    if (ring.life <= 0) {
      scene.remove(ring.mesh);
      ring.mesh.geometry.dispose();
      (ring.mesh.material as THREE.Material).dispose();
      rings.splice(i, 1);
    }
  }
}
