// Zooming (mouse wheel, toward the cursor; double-click) and drag-to-pan on the world map.
import { mapWrap, mapInner } from './map-dom';

// ---------- zoom (wheel, toward the cursor) and drag to pan ----------
export const mapView = { zoom: 1, x: 0, y: 0 };
const MAX_ZOOM = 2.6;
export function applyView() {
  const width = mapWrap.clientWidth;
  mapView.x = Math.min(0, Math.max(width - width * mapView.zoom, mapView.x));
  mapView.y = Math.min(0, Math.max(width - width * mapView.zoom, mapView.y));
  mapInner.style.transform = `translate(${mapView.x}px, ${mapView.y}px) scale(${mapView.zoom})`;
  mapInner.style.setProperty('--iz', String(1 / mapView.zoom));
  mapWrap.classList.toggle('zoomed', mapView.zoom > 1.01);
}
function zoomAt(mouseX: number, mouseY: number, zoom: number) {
  zoom = Math.min(MAX_ZOOM, Math.max(1, zoom));
  // keep the point under the cursor fixed
  mapView.x = mouseX - ((mouseX - mapView.x) / mapView.zoom) * zoom;
  mapView.y = mouseY - ((mouseY - mapView.y) / mapView.zoom) * zoom;
  mapView.zoom = zoom;
  applyView();
}
mapWrap.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const rect = mapWrap.getBoundingClientRect();
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, mapView.zoom * Math.pow(1.0018, -e.deltaY));
  },
  { passive: false },
);
let drag: { x: number; y: number; startViewX: number; startViewY: number; moved: number } | null = null;
mapWrap.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  drag = { x: e.clientX, y: e.clientY, startViewX: mapView.x, startViewY: mapView.y, moved: 0 };
});
addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
  if (drag.moved > 4 && mapView.zoom > 1.01) {
    mapWrap.classList.add('dragging');
    mapView.x = drag.startViewX + dx;
    mapView.y = drag.startViewY + dy;
    applyView();
  }
});
addEventListener('pointerup', () => {
  // let the click that ends a drag know it was a drag
  if (drag && drag.moved > 4) {
    wasDragged = true;
    setTimeout(() => (wasDragged = false), 0);
  }
  drag = null;
  mapWrap.classList.remove('dragging');
});
let wasDragged = false;
/** True during the click that ends a drag (so it doesn't count as clicking a shrine). */
export const justDragged = () => wasDragged;
mapWrap.addEventListener('dblclick', (e) => {
  const rect = mapWrap.getBoundingClientRect();
  zoomAt(e.clientX - rect.left, e.clientY - rect.top, mapView.zoom > 1.5 ? 1 : 2.2);
});
