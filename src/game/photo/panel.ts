// The photo mode side panel: its HTML, the shutter flash, and helpers that keep its rows in step with the settings.
import { daylight } from '../../world/atmosphere';
import { FILTERS, POSES, type Filter, type PoseName } from './settings';
import { photo, beforePhoto } from './state';
import { restoreModel } from './model-snapshot';

// ---------------------------------------------------------------- the panel
export const panelEl = document.createElement('div');
panelEl.id = 'photo-ui';
panelEl.className = 'hidden';
export const flashEl = document.createElement('div');
flashEl.id = 'photo-flash';
document.body.append(panelEl, flashEl);

export const panelRow = (label: string, control: string) =>
  `<label class="prow"><span>${label}</span>${control}</label>`;
export function renderPanel() {
  panelEl.classList.toggle('collapsed', !photo.isPanelOpen);
  panelEl.innerHTML = `
    <button class="ph-tab" data-ph="panel" title="Show / hide panel (H · Y)">${photo.isPanelOpen ? '›' : '‹ Photo'}</button>
    <div class="ph-body">
      <h2>Photo mode</h2>
      <h3>Lens</h3>
      ${panelRow('Field of view', `<input type="range" min="30" max="90" step="1" value="${Math.round(photo.fov)}" data-ph="fov"><em>${Math.round(photo.fov)}°</em>`)}
      ${panelRow('Depth of field', `<input type="checkbox" ${photo.isDepthOfFieldOn ? 'checked' : ''} data-ph="dof">`)}
      ${panelRow('Focus distance', `<input type="range" min="1" max="60" step="0.5" value="${photo.focusDistance}" data-ph="focus" ${photo.isDepthOfFieldOn ? '' : 'disabled'}><em>${photo.focusDistance.toFixed(1)} m</em>`)}
      ${panelRow('Tilt', `<input type="range" min="-35" max="35" step="1" value="${Math.round((photo.roll * 180) / Math.PI)}" data-ph="roll"><em>${Math.round((photo.roll * 180) / Math.PI)}°</em>`)}
      <h3>Look</h3>
      <div class="ph-filters">${FILTERS.map((filter) => `<button class="ph-chip${photo.filter === filter ? ' on' : ''}" data-ph="filter" data-v="${filter}">${filter}</button>`).join('')}</div>
      ${panelRow('Vignette', `<input type="range" min="0" max="1.2" step="0.02" value="${photo.vignette}" data-ph="vignette"><em>${Math.round((photo.vignette / 1.2) * 100)}%</em>`)}
      ${panelRow('Time of day', `<input type="range" min="0" max="1" step="0.002" value="${daylight.time.toFixed(3)}" data-ph="time"><em>${formatClock(daylight.time)}</em>`)}
      <h3>The knight</h3>
      ${panelRow('Pose', `<select data-ph="pose">${POSES.map((pose) => `<option value="${pose}" ${photo.pose === pose ? 'selected' : ''}>${pose[0].toUpperCase() + pose.slice(1)}</option>`).join('')}</select>`)}
      ${panelRow('Hide player', `<input type="checkbox" ${photo.isPlayerHidden ? 'checked' : ''} data-ph="hide">`)}
      <button class="pbtn primary" data-ph="shoot">Take photo</button>
      <button class="pbtn" data-ph="exit">Leave photo mode</button>
      <p class="ph-help">Drag to orbit · Wheel zoom · WASD fly · Q/E down/up · Z/C tilt · Shift faster · R reset · Space photo · H panel · Esc leave</p>
    </div>`;
}
export function formatClock(dayFraction: number) {
  const minutes = Math.round(dayFraction * 24 * 60) % (24 * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
export function syncPanelRow(key: string) {
  const control = panelEl.querySelector<HTMLInputElement>(`[data-ph="${key}"]`);
  if (!control) return;
  const valueLabel = control.parentElement?.querySelector('em');
  if (key === 'fov') {
    control.value = String(Math.round(photo.fov));
    if (valueLabel) valueLabel.textContent = `${Math.round(photo.fov)}°`;
  }
  if (key === 'roll') {
    const degrees = Math.round((photo.roll * 180) / Math.PI);
    control.value = String(degrees);
    if (valueLabel) valueLabel.textContent = `${degrees}°`;
  }
}

export function togglePanel() {
  photo.isPanelOpen = !photo.isPanelOpen;
  renderPanel();
}
export function setFilter(filter: Filter) {
  photo.filter = filter;
  for (const chip of panelEl.querySelectorAll<HTMLElement>('.ph-chip'))
    chip.classList.toggle('on', chip.dataset.v === filter);
}
export function setPose(pose: PoseName) {
  photo.pose = pose;
  if (pose === 'as is' && beforePhoto.isPosed) restoreModel();
  const select = panelEl.querySelector<HTMLSelectElement>('[data-ph="pose"]');
  if (select && select.value !== pose) select.value = pose;
}
