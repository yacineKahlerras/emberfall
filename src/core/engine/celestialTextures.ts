// Canvas-drawn textures for the sun disc and the moon disc.
import * as THREE from 'three';

// Our own sun: a small, crisp disc (about the real sun's apparent size, a bit larger
// for readability) with a faint warm corona. Small area = small bloom, so
// looking toward it no longer washes out the screen.
/** A white disc: solid out to `coreRadius` (0..1 of the texture radius), then fading to clear over `softWidth`. */
export function sunTexture(coreRadius: number, softWidth: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx2d = canvas.getContext('2d')!;
  const gradient = ctx2d.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(coreRadius, 'rgba(255,255,255,1)');
  gradient.addColorStop(Math.min(1, coreRadius + softWidth), 'rgba(255,255,255,0)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx2d.fillStyle = gradient;
  ctx2d.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// [atmosphere] the moon: a pale, softly mottled disc with a faint cool halo (hidden by day).
export function moonTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx2d = canvas.getContext('2d')!;
  ctx2d.beginPath();
  ctx2d.arc(64, 64, 52, 0, Math.PI * 2);
  ctx2d.fillStyle = '#fff';
  ctx2d.fill();
  ctx2d.save();
  ctx2d.clip();
  // maria: soft grey patches
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    const x = 30 + random() * 68,
      y = 30 + random() * 68,
      radius = 6 + random() * 16;
    const gradient = ctx2d.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(150,158,175,0.55)');
    gradient.addColorStop(1, 'rgba(150,158,175,0)');
    ctx2d.fillStyle = gradient;
    ctx2d.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  // limb darkening
  const limb = ctx2d.createRadialGradient(64, 64, 30, 64, 64, 53);
  limb.addColorStop(0, 'rgba(0,0,0,0)');
  limb.addColorStop(1, 'rgba(40,50,70,0.35)');
  ctx2d.fillStyle = limb;
  ctx2d.fillRect(0, 0, 128, 128);
  ctx2d.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
