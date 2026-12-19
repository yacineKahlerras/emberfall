// The column of light that rises out of an opened chest.
import * as THREE from 'three';

// a soft column of light that rises out of an opened chest: shared geometry, gradient fading upward
let beamGeometry: THREE.CylinderGeometry | null = null,
  beamTexture: THREE.CanvasTexture | null = null;

export function createChestBeam() {
  if (!beamGeometry) {
    beamGeometry = new THREE.CylinderGeometry(0.42, 0.3, 3.2, 18, 1, true).translate(0, 1.6, 0);
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 64;
    const context = canvas.getContext('2d')!;
    const gradient = context.createLinearGradient(0, 0, 0, 64);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.45)');
    gradient.addColorStop(1, 'rgba(255,255,255,1)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 4, 64);
    beamTexture = new THREE.CanvasTexture(canvas);
  }
  return new THREE.Mesh(
    beamGeometry,
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.1, 0.75, 0.32),
      alphaMap: beamTexture,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
}
