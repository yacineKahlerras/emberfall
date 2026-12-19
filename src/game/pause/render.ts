// Builds the pause menu's HTML: buttons, every settings row, the key bindings list and the journal.
import { bindings } from '../../core/input';
import { settings } from './settings';
import { journalHtml } from './journal';
import { pauseElement, pauseMenu } from './menu-state';

function settingRow(label: string, control: string) {
  return `<label class="prow"><span>${label}</span>${control}</label>`;
}

function keyBindingsHtml() {
  return (
    `<details class="keys" ${pauseMenu.isKeyListOpen ? 'open' : ''}><summary data-act="keys">Key bindings</summary><div class="keygrid">` +
    bindings()
      .map(
        (binding) =>
          `<span>${binding.label}</span><button class="keybtn${binding.changed ? ' changed' : ''}" data-act="rebind" data-id="${binding.id}">${binding.keyLabel}</button>`,
      )
      .join('') +
    `</div><button class="pbtn" data-act="resetkeys">Reset keys</button></details>`
  );
}

export function renderPauseMenu() {
  pauseElement.innerHTML = `
    <div class="pause-card wide" style="max-height: 94vh; overflow-y: auto">
      <h2>Paused</h2>
      <button class="pbtn primary" data-act="resume">Resume</button>
      <button class="pbtn" data-act="photo">Photo mode <small>(P)</small></button>
      <div class="pause-cols"><div>
      <h3>Controls</h3>
      ${settingRow('Mouse sensitivity', `<input type="range" min="0.3" max="2.5" step="0.05" value="${settings.sens}" data-set="sens"><em>${settings.sens.toFixed(2)}×</em>`)}
      ${settingRow('Field of view', `<input type="range" min="50" max="85" step="1" value="${settings.fov}" data-set="fov"><em>${settings.fov}°</em>`)}
      ${settingRow('Invert vertical look', `<input type="checkbox" ${settings.invertY ? 'checked' : ''} data-set="invertY">`)}
      ${keyBindingsHtml()}
      <h3>Sound</h3>
      ${settingRow('Master volume', `<input type="range" min="0" max="1" step="0.05" value="${settings.vol}" data-set="vol"><em>${Math.round(settings.vol * 100)}%</em>`)}
      ${settingRow('Music volume', `<input type="range" min="0" max="1" step="0.05" value="${settings.mus}" data-set="mus"><em>${Math.round(settings.mus * 100)}%</em>`)}
      <h3>Comfort</h3>
      ${settingRow('Screen shake', `<input type="range" min="0" max="1" step="0.05" value="${settings.shake}" data-set="shake"><em>${Math.round(settings.shake * 100)}%</em>`)}
      ${settingRow('Flashes', `<input type="range" min="0" max="1" step="0.05" value="${settings.flash}" data-set="flash"><em>${Math.round(settings.flash * 100)}%</em>`)}
      ${settingRow('Fade HUD while exploring', `<input type="checkbox" ${settings.hudFade ? 'checked' : ''} data-set="hudFade">`)}
      <h3>Accessibility</h3>
      ${settingRow('Sprint', `<select data-set="sprintToggle"><option value="0" ${settings.sprintToggle ? '' : 'selected'}>Hold</option><option value="1" ${settings.sprintToggle ? 'selected' : ''}>Toggle</option></select>`)}
      ${settingRow('Block', `<select data-set="blockToggle"><option value="0" ${settings.blockToggle ? '' : 'selected'}>Hold</option><option value="1" ${settings.blockToggle ? 'selected' : ''}>Toggle</option></select>`)}
      ${settingRow('Camera re-centres behind you', `<input type="checkbox" ${settings.autoCentre ? 'checked' : ''} data-set="autoCentre">`)}
      ${settingRow(
        'Speech text size',
        `<select data-set="barkSize">${[
          [1, 'Normal'],
          [1.4, 'Large'],
          [1.8, 'Largest'],
        ]
          .map(
            ([value, label]) =>
              `<option value="${value}" ${settings.barkSize === value ? 'selected' : ''}>${label}</option>`,
          )
          .join('')}</select>`,
      )}
      ${settingRow('Attack warnings', `<select data-set="glints"><option value="classic" ${settings.glints === 'classic' ? 'selected' : ''}>Gold / red</option><option value="blueorange" ${settings.glints === 'blueorange' ? 'selected' : ''}>Blue / orange + shape</option></select>`)}
      <h3>Graphics</h3>
      ${settingRow('Quality', `<select data-set="quality">${(['high', 'medium', 'low', 'custom'] as const).map((quality) => `<option value="${quality}" ${settings.quality === quality ? 'selected' : ''}>${quality[0].toUpperCase() + quality.slice(1)}</option>`).join('')}</select>`)}
      ${settingRow('Sun shafts', `<input type="checkbox" ${settings.shafts ? 'checked' : ''} data-set="shafts">`)}
      ${settingRow('Bloom', `<input type="checkbox" ${settings.bloom ? 'checked' : ''} data-set="bloom">`)}
      ${settingRow('Shadow detail', `<select data-set="shadows"><option value="high" ${settings.shadows === 'high' ? 'selected' : ''}>High</option><option value="medium" ${settings.shadows === 'medium' ? 'selected' : ''}>Medium</option></select>`)}
      ${settingRow('Render scale', `<select data-set="scale">${[1, 0.85, 0.7].map((value) => `<option value="${value}" ${settings.scale === value ? 'selected' : ''}>${Math.round(value * 100)}%</option>`).join('')}</select>`)}
      ${settingRow('Grass density', `<select data-set="grass">${[1, 0.7, 0.45].map((value) => `<option value="${value}" ${settings.grass === value ? 'selected' : ''}>${Math.round(value * 100)}%</option>`).join('')}</select>`)}
      </div><div>${journalHtml()}</div></div>
      <div class="pause-foot">
        <button class="pbtn" data-act="save">Save &amp; return to title</button>
      </div>
    </div>`;
}

/** re-render without losing the card's scroll position */
export function rerenderKeepingScroll() {
  const card = pauseElement.querySelector('.pause-card');
  const scrollTop = card?.scrollTop ?? 0;
  renderPauseMenu();
  const newCard = pauseElement.querySelector('.pause-card');
  if (newCard) newCard.scrollTop = scrollTop;
}
