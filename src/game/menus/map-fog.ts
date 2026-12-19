// The map's fog of war: unexplored land lies under blank, faintly inked parchment.
import { FOG_GRID_SIZE, paintFogMask, fogRevealVersion } from '../fog';
import { fogCanvas } from './map-dom';

// ---------- fog of war: unexplored land lies under blank, faintly inked parchment ----------
const FOG_PIXELS = 384;
let fogPaper: HTMLCanvasElement | null = null;
let fogDrawnVersion = -1;
const fogMask = document.createElement('canvas');
fogMask.width = fogMask.height = FOG_GRID_SIZE;
function paperTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = FOG_PIXELS;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    FOG_PIXELS / 2,
    FOG_PIXELS / 2,
    FOG_PIXELS * 0.1,
    FOG_PIXELS / 2,
    FOG_PIXELS / 2,
    FOG_PIXELS * 0.75,
  );
  grad.addColorStop(0, '#e2cfa2');
  grad.addColorStop(1, '#c8ad78');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FOG_PIXELS, FOG_PIXELS);
  // fibres and blotches, seeded so it looks the same every time
  let seed = 7;
  const nextRandom = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = nextRandom() < 0.5 ? 'rgba(120, 84, 40, 0.07)' : 'rgba(255, 246, 220, 0.08)';
    ctx.fillRect(nextRandom() * FOG_PIXELS, nextRandom() * FOG_PIXELS, 1 + nextRandom() * 3, 1 + nextRandom() * 1.5);
  }
  for (let i = 0; i < 26; i++) {
    const x = nextRandom() * FOG_PIXELS,
      y = nextRandom() * FOG_PIXELS,
      radius = 10 + nextRandom() * 40;
    const blotch = ctx.createRadialGradient(x, y, 0, x, y, radius);
    blotch.addColorStop(0, 'rgba(140, 100, 50, 0.08)');
    blotch.addColorStop(1, 'rgba(140, 100, 50, 0)');
    ctx.fillStyle = blotch;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  // faint hatching, as if a cartographer had only sketched the unknown
  ctx.strokeStyle = 'rgba(110, 76, 36, 0.06)';
  ctx.lineWidth = 1;
  for (let i = -FOG_PIXELS; i < FOG_PIXELS * 2; i += 7) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + FOG_PIXELS * 0.5, FOG_PIXELS);
    ctx.stroke();
  }
  return canvas;
}
export function drawFog() {
  if (fogDrawnVersion === fogRevealVersion()) return;
  fogDrawnVersion = fogRevealVersion();
  fogPaper ??= paperTexture();
  fogCanvas.width = fogCanvas.height = FOG_PIXELS;
  const ctx = fogCanvas.getContext('2d')!;
  ctx.drawImage(fogPaper, 0, 0);
  paintFogMask(fogMask.getContext('2d')!);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.filter = `blur(${(FOG_PIXELS / FOG_GRID_SIZE) * 1.4}px)`;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(fogMask, 0, 0, FOG_PIXELS, FOG_PIXELS);
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-over';
}
