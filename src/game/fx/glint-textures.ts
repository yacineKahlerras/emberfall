// Canvas-drawn textures for the glint cues: the four-ray star (parry it) and the warning triangle (get away).
import * as THREE from 'three';

export function starTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 26);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  // four long thin rays, two short diagonal ones
  ctx.globalCompositeOperation = 'lighter';
  const drawRay = (angle: number, length: number, halfWidth: number) => {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(angle);
    const rayGradient = ctx.createLinearGradient(0, -length, 0, length);
    rayGradient.addColorStop(0, 'rgba(255,255,255,0)');
    rayGradient.addColorStop(0.5, 'rgba(255,255,255,1)');
    rayGradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rayGradient;
    ctx.beginPath();
    ctx.moveTo(0, -length);
    ctx.lineTo(halfWidth, 0);
    ctx.lineTo(0, length);
    ctx.lineTo(-halfWidth, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawRay(0, 62, 4);
  drawRay(Math.PI / 2, 62, 4);
  drawRay(Math.PI / 4, 30, 3);
  drawRay(-Math.PI / 4, 30, 3);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
/** Colour-blind palette shape cue for "get away": a bold warning triangle with a bang, so it never reads as the parry star. */
export function warnTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(64, 70, 0, 64, 70, 40);
  gradient.addColorStop(0, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'white';
  ctx.fillStyle = 'white';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(64, 14);
  ctx.lineTo(116, 106);
  ctx.lineTo(12, 106);
  ctx.closePath();
  ctx.stroke();
  ctx.fillRect(58, 44, 12, 36);
  ctx.beginPath();
  ctx.arc(64, 92, 7, 0, Math.PI * 2);
  ctx.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
