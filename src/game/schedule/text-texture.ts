// Paints a line of text onto a canvas texture: a parchment speech bubble with a tail, or a sleeper's "z".
// Cached by style and text, so each distinct line is painted once.
import * as THREE from 'three';

// ---------- speech bubbles ----------
const textureCache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();
export function textTexture(text: string, style: 'bubble' | 'zz') {
  const key = style + text;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const font = style === 'zz' ? 'italic 700 56px Georgia, serif' : '600 34px Georgia, "Times New Roman", serif';
  ctx.font = font;
  const textWidth = Math.ceil(ctx.measureText(text).width);
  const padX = style === 'zz' ? 8 : 26,
    boxHeight = style === 'zz' ? 72 : 76;
  canvas.width = textWidth + padX * 2;
  canvas.height = boxHeight + (style === 'bubble' ? 16 : 0);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (style === 'bubble') {
    const width = canvas.width,
      cornerRadius = 22;
    ctx.fillStyle = 'rgba(246, 236, 212, 0.94)';
    ctx.strokeStyle = 'rgba(70, 48, 30, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cornerRadius, 2);
    ctx.lineTo(width - cornerRadius, 2);
    ctx.quadraticCurveTo(width - 2, 2, width - 2, cornerRadius);
    ctx.lineTo(width - 2, boxHeight - cornerRadius);
    ctx.quadraticCurveTo(width - 2, boxHeight - 2, width - cornerRadius, boxHeight - 2);
    ctx.lineTo(width / 2 + 12, boxHeight - 2);
    ctx.lineTo(width / 2, boxHeight + 13);
    ctx.lineTo(width / 2 - 10, boxHeight - 2);
    ctx.lineTo(cornerRadius, boxHeight - 2);
    ctx.quadraticCurveTo(2, boxHeight - 2, 2, boxHeight - cornerRadius);
    ctx.lineTo(2, cornerRadius);
    ctx.quadraticCurveTo(2, 2, cornerRadius, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a2616';
    ctx.fillText(text, width / 2, boxHeight / 2 + 1);
  } else {
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(20, 24, 40, 0.55)';
    ctx.strokeText(text, canvas.width / 2, boxHeight / 2);
    ctx.fillStyle = '#e8eeff';
    ctx.fillText(text, canvas.width / 2, boxHeight / 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const out = { tex, aspect: canvas.width / canvas.height };
  textureCache.set(key, out);
  return out;
}
