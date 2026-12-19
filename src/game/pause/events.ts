// The pause menu's input handling: changing a setting, and its buttons (resume, photo, save, key rebinding).
import { rebind, resetBindings, captureKey } from '../../core/input';
import type { GlintPalette } from '../fx';
import { enterPhoto } from '../photo';
import { saveGame } from '../save';
import { settings, firstRunProbe, usePreset, type Settings, type Quality } from './settings';
import { GRAPHICS_SETTINGS } from './presets';
import { applySettings } from './apply';
import { rerenderKeepingScroll } from './render';
import { pauseElement, pauseMenu } from './menu-state';
import { openPause, closePause } from './open-close';

/** Hook the menu's inputs and buttons up (once, at start-up). */
export function listenToPauseMenu() {
  pauseElement.addEventListener('input', onSettingInput);
  pauseElement.addEventListener('click', onMenuClick);
}

function onSettingInput(e: Event) {
  const control = e.target as HTMLInputElement | HTMLSelectElement;
  const settingKey = control.dataset.set as keyof Settings | undefined;
  if (!settingKey) return;
  if (control instanceof HTMLInputElement && control.type === 'checkbox')
    (settings as unknown as Record<string, unknown>)[settingKey] = control.checked;
  else if (settingKey === 'shadows') settings.shadows = control.value as Settings['shadows'];
  else if (settingKey === 'sprintToggle' || settingKey === 'blockToggle') settings[settingKey] = control.value === '1';
  else if (settingKey === 'glints') settings.glints = control.value as GlintPalette;
  else if (settingKey === 'quality') {
    usePreset(control.value as Quality);
    firstRunProbe.isPending = false;
  } else (settings as unknown as Record<string, unknown>)[settingKey] = parseFloat(control.value);
  // a preset fills in the graphics rows; touching one of them by hand makes it Custom
  if (settingKey === 'quality') rerenderKeepingScroll();
  else if ((GRAPHICS_SETTINGS as readonly string[]).includes(settingKey) && settings.quality !== 'custom') {
    settings.quality = 'custom';
    firstRunProbe.isPending = false;
    const qualitySelect = pauseElement.querySelector<HTMLSelectElement>('[data-set="quality"]');
    if (qualitySelect) qualitySelect.value = 'custom';
  }
  const valueLabel = control.parentElement?.querySelector('em');
  if (valueLabel && settingKey === 'fov') valueLabel.textContent = `${settings.fov}°`;
  if (valueLabel && settingKey === 'sens') valueLabel.textContent = `${settings.sens.toFixed(2)}×`;
  if (valueLabel && (settingKey === 'vol' || settingKey === 'mus' || settingKey === 'shake' || settingKey === 'flash'))
    valueLabel.textContent = `${Math.round(settings[settingKey] * 100)}%`;
  applySettings();
}

function onMenuClick(e: MouseEvent) {
  const action = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
  if (action === 'resume') closePause();
  if (action === 'photo') {
    pauseMenu.isOpen = false;
    pauseElement.classList.add('hidden');
    enterPhoto(() => openPause());
  }
  if (action === 'save') {
    saveGame();
    location.reload();
  }
  if (action === 'keys') pauseMenu.isKeyListOpen = !(e.target as HTMLElement).closest('details')?.open;
  if (action === 'rebind') {
    const keyButton = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')!;
    keyButton.textContent = 'Press a key…';
    keyButton.classList.add('wait');
    captureKey().then((code) => {
      if (code) rebind(keyButton.dataset.id!, code);
      if (pauseMenu.isOpen) rerenderKeepingScroll();
    });
  }
  if (action === 'resetkeys') {
    resetBindings();
    rerenderKeepingScroll();
  }
}
