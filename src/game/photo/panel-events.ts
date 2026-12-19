// Wires the photo panel's sliders, checkboxes, chips and buttons to the photo settings.
import { setTimeOfDay } from '../../world/atmosphere';
import type { Filter, PoseName } from './settings';
import { photo } from './state';
import { setDepthOfField } from './depth-of-field';
import { panelEl, renderPanel, formatClock, togglePanel, setFilter, setPose } from './panel';
import { exitPhoto } from './enter-exit';

panelEl.addEventListener('input', (event) => {
  const target = event.target as HTMLInputElement;
  const setting = target.dataset.ph;
  const valueLabel = target.parentElement?.querySelector('em');
  if (setting === 'fov') {
    photo.fov = +target.value;
    if (valueLabel) valueLabel.textContent = `${photo.fov}°`;
  }
  if (setting === 'focus') {
    photo.focusDistance = +target.value;
    if (valueLabel) valueLabel.textContent = `${photo.focusDistance.toFixed(1)} m`;
  }
  if (setting === 'roll') {
    photo.roll = (+target.value * Math.PI) / 180;
    if (valueLabel) valueLabel.textContent = `${target.value}°`;
  }
  if (setting === 'vignette') {
    photo.vignette = +target.value;
    if (valueLabel) valueLabel.textContent = `${Math.round((photo.vignette / 1.2) * 100)}%`;
  }
  if (setting === 'time') {
    setTimeOfDay(+target.value);
    if (valueLabel) valueLabel.textContent = formatClock(+target.value);
  }
  if (setting === 'dof') {
    photo.isDepthOfFieldOn = target.checked;
    setDepthOfField(photo.isDepthOfFieldOn);
    renderPanel();
  }
  if (setting === 'hide') photo.isPlayerHidden = target.checked;
  if (setting === 'pose') setPose(target.value as PoseName);
});
panelEl.addEventListener('change', (event) => {
  const target = event.target as HTMLElement;
  if (target.tagName !== 'SELECT') target.blur();
});
panelEl.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>('[data-ph]');
  const setting = button?.dataset.ph;
  if (!setting || button.tagName === 'INPUT' || button.tagName === 'SELECT') return;
  if (setting === 'panel') togglePanel();
  if (setting === 'filter') setFilter(button.dataset.v as Filter);
  if (setting === 'shoot') photo.shouldShoot = true;
  if (setting === 'exit') exitPhoto();
  button.blur();
});
