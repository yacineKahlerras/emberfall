// Ground telegraphs: the glowing disc that warns where an enemy's area attack is about to land.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { heightAt } from '../../world/layout';

// ---------- Ground telegraphs: a disc fills up behind a bright leading edge, then flashes as the attack lands ----------
const TELEGRAPH_DISC = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const TELEGRAPH_RING = new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2);
const TELEGRAPH_EDGE = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
interface Telegraph {
  group: THREE.Group;
  base: THREE.Mesh;
  ring: THREE.Mesh;
  fill: THREE.Mesh;
  edge: THREE.Mesh;
  life: number;
  max: number;
  radius: number;
}
const telegraphs: Telegraph[] = [];
const TELEGRAPH_FLASH_TIME = 0.16;
export function telegraph(pos: THREE.Vector3, radius: number, time: number, color = new THREE.Color(2.4, 0.35, 0.15)) {
  const makeMesh = (geometry: THREE.BufferGeometry, opacity: number) =>
    new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
    );
  const group = new THREE.Group();
  const base = makeMesh(TELEGRAPH_DISC, 0.12),
    ring = makeMesh(TELEGRAPH_RING, 0.7),
    fill = makeMesh(TELEGRAPH_DISC, 0.28),
    edge = makeMesh(TELEGRAPH_EDGE, 0.9);
  (edge.material as THREE.MeshBasicMaterial).color = color.clone().multiplyScalar(1.6);
  group.add(base, ring, fill, edge);
  group.position.set(pos.x, heightAt(pos.x, pos.z) + 0.12, pos.z);
  group.scale.setScalar(radius);
  fill.scale.setScalar(0.01);
  edge.scale.setScalar(0.01);
  scene.add(group);
  telegraphs.push({ group, base, ring, fill, edge, life: time, max: time, radius });
}
const setOpacity = (mesh: THREE.Mesh, value: number) => {
  (mesh.material as THREE.MeshBasicMaterial).opacity = value;
};
export function updateTelegraphs(dt: number) {
  for (let i = telegraphs.length - 1; i >= 0; i--) {
    const tele = telegraphs[i];
    tele.life -= dt;
    if (tele.life > 0) {
      const progress = 1 - tele.life / tele.max;
      const ease = 1 - (1 - progress) * (1 - progress) * 0.15; // nearly linear, eases into the edge
      tele.fill.scale.setScalar(Math.max(0.01, progress * ease));
      tele.edge.scale.setScalar(Math.max(0.01, progress * ease));
      // the outline beats faster as the moment nears
      const beat = 0.5 + 0.5 * Math.sin((tele.max - tele.life) * (8 + progress * progress * 30));
      setOpacity(tele.ring, 0.5 + beat * 0.4 * progress);
      setOpacity(tele.edge, 0.5 + progress * 0.5);
    } else {
      // the strike: the whole disc flashes and fades out
      const flash = Math.max(0, 1 + tele.life / TELEGRAPH_FLASH_TIME);
      tele.fill.scale.setScalar(1);
      tele.edge.visible = false;
      setOpacity(tele.fill, 0.3 * flash);
      setOpacity(tele.base, 0.12 * flash);
      setOpacity(tele.ring, flash);
      tele.group.scale.setScalar(tele.radius * (1 + (1 - flash) * 0.08));
    }
    if (tele.life <= -TELEGRAPH_FLASH_TIME) {
      scene.remove(tele.group);
      tele.group.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.Material).dispose();
      });
      telegraphs.splice(i, 1);
    }
  }
}
