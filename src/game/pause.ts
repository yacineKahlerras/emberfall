import { input, access, bindings, rebind, resetBindings, captureKey } from '../core/input';
import { volume } from '../core/audio';
import { feel, setGlintPalette, type GlintPalette } from './fx';
import { barkStyle } from './schedule';
import { enterPhoto, photoActive, updatePhoto } from './photo';
import { cam } from './camera';
import { hudFade } from './hud';
import { renderer, composer, sun, bloom, sunShafts } from '../core/engine';
import { game } from './state';
import { saveGame } from './save';
import { menuOpen } from './menus';
import { quest } from './story';
import { progress } from './progress';
import { secretsFound, SECRET_COUNT } from './secrets';
import { setGrassDensity, probeFrameTime } from '../core/perf';

/**
 * Pause menu with settings. Losing the mouse during play (Esc) opens it; the
 * settings persist between sessions.
 */
const KEY = 'emberfall-settings-v1';
type Quality = 'high' | 'medium' | 'low' | 'custom';
interface Settings {
  sens: number;
  invertY: boolean;
  quality: Quality;
  shafts: boolean;
  bloom: boolean;
  shadows: 'high' | 'medium';
  scale: number;
  grass: number;
  vol: number;
  mus: number;
  shake: number;
  flash: number;
  fov: number;
  hudFade: boolean;
  /** accessibility */
  sprintToggle: boolean;
  blockToggle: boolean;
  autoCentre: boolean;
  barkSize: number;
  glints: GlintPalette;
}
const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
const settings: Settings = {
  sens: 1,
  invertY: false,
  quality: 'high',
  shafts: true,
  bloom: true,
  shadows: 'high',
  scale: 1,
  grass: 1,
  vol: 1,
  mus: 1,
  shake: 1,
  flash: 1,
  fov: 62,
  hudFade: true,
  sprintToggle: false,
  blockToggle: false,
  autoCentre: false,
  barkSize: 1,
  glints: 'classic',
  ...stored,
};

/** Graphics presets: render scale, shadow map, grass density, bloom and sun shafts. */
const PRESETS: Record<
  Exclude<Quality, 'custom'>,
  Pick<Settings, 'shafts' | 'bloom' | 'shadows' | 'scale' | 'grass'>
> = {
  high: { shafts: true, bloom: true, shadows: 'high', scale: 1, grass: 1 },
  medium: { shafts: true, bloom: true, shadows: 'medium', scale: 0.85, grass: 0.7 },
  low: { shafts: false, bloom: false, shadows: 'medium', scale: 0.7, grass: 0.45 },
};
const GRAPHICS = ['shafts', 'bloom', 'shadows', 'scale', 'grass'] as const;
// settings saved before presets existed: hand-tuned graphics stay as they are (Custom), no probe
const tuned = !stored.quality && GRAPHICS.some((k) => k in stored && stored[k] !== PRESETS.high[k]);
if (tuned) settings.quality = 'custom';
let probing = !stored.quality && !tuned && !new URLSearchParams(location.search).has('win');
function usePreset(q: Quality) {
  settings.quality = q;
  if (q !== 'custom') Object.assign(settings, PRESETS[q]);
}

const el = document.getElementById('pause')!;
let open = false;
let wasLocked = false;

function apply() {
  input.sens = settings.sens;
  input.invertY = settings.invertY;
  volume.set(settings.vol, settings.mus);
  feel.shakeScale = settings.shake;
  feel.flashScale = settings.flash;
  cam.baseFov = settings.fov;
  hudFade.enabled = settings.hudFade;
  access.sprintToggle = settings.sprintToggle;
  access.blockToggle = settings.blockToggle;
  cam.autoCentre = settings.autoCentre;
  barkStyle.scale = settings.barkSize;
  document.body.classList.toggle('big-text', settings.barkSize > 1);
  setGlintPalette(settings.glints);
  sunShafts.enabled = settings.shafts;
  bloom.enabled = settings.bloom;
  setGrassDensity(settings.grass);
  const size = settings.shadows === 'high' ? 4096 : 2048;
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    sun.shadow.map?.dispose();
    (sun.shadow as { map: unknown }).map = null;
  }
  const pr = Math.min(window.devicePixelRatio, 2) * settings.scale;
  if (Math.abs(renderer.getPixelRatio() - pr) > 0.01) {
    renderer.setPixelRatio(pr);
    composer.setPixelRatio(pr);
    composer.setSize(window.innerWidth, window.innerHeight);
  }
  // until the first-run probe has picked a preset, don't store one (so a closed tab probes again next time)
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...settings, quality: probing ? undefined : settings.quality }));
  } catch {
    /* ignore */
  }
}

function row(label: string, control: string) {
  return `<label class="prow"><span>${label}</span>${control}</label>`;
}

/** The journal: what the player has done and what is left, for completionists. */
function journal() {
  const tick = (done: boolean, name: string, note = '') =>
    `<li class="${done ? 'done' : ''}"><i></i><span>${name}</span>${note ? `<em>${note}</em>` : ''}</li>`;
  const shards = [...Array(12).keys()].filter((i) => quest.shards & (1 << i)).length;
  const tale = Math.min(15, quest.stage);
  return `
      <h3>The tale</h3>
      <div class="jbar"><div style="width:${(tale / 15) * 100}%"></div></div>
      <p class="jnote">${tale >= 15 ? 'The valley is at peace.' : `Chapter ${tale + 1} of 15`} · Level ${progress.level}</p>
      <h3>Great foes</h3>
      <ul class="jlist">
        ${tick(quest.warden, 'The Stone Warden', 'Ravenhold Keep')}
        ${tick(quest.mossroot, 'Old Mossroot', 'Whispering Woods')}
        ${tick(quest.brood, 'The Broodmother', 'Thornwood')}
        ${tick(quest.chief, 'Varg Redcap', 'Redcap Hollow')}
        ${tick(quest.lich, 'The Hollow King', 'Gloamfen')}
        ${tick(quest.barrow, 'Sir Aldric', 'Barrow of Hollow Rest')}
      </ul>
      <h3>Deeds</h3>
      <ul class="jlist">
        ${tick(shards >= 12, 'Ember Shards', `${shards} / 12`)}
        ${tick(secretsFound() >= SECRET_COUNT, 'Emberlings', `${secretsFound()} / ${SECRET_COUNT}`)}
        ${tick(quest.hunt >= 6, 'Hunt board bounties', `${Math.min(quest.hunt, 6)} / 6`)}
        ${tick(quest.trials > 0, 'Trial of the Stones', quest.trials ? `cleared ${quest.trials}×` : 'Ninefold Stones')}
        ${tick(quest.elsie >= 3, 'Lost in Bramblewood', 'Wilma, Millbrook')}
        ${tick(quest.cobbFree, 'Free Cobb the Carter', 'Redcap Hollow')}
      </ul>`;
}

let keysOpen = false;
function keysHtml() {
  return (
    `<details class="keys" ${keysOpen ? 'open' : ''}><summary data-act="keys">Key bindings</summary><div class="keygrid">` +
    bindings()
      .map(
        (b) =>
          `<span>${b.label}</span><button class="keybtn${b.changed ? ' changed' : ''}" data-act="rebind" data-id="${b.id}">${b.keyLabel}</button>`,
      )
      .join('') +
    `</div><button class="pbtn" data-act="resetkeys">Reset keys</button></details>`
  );
}

function render() {
  el.innerHTML = `
    <div class="pause-card wide" style="max-height: 94vh; overflow-y: auto">
      <h2>Paused</h2>
      <button class="pbtn primary" data-act="resume">Resume</button>
      <button class="pbtn" data-act="photo">Photo mode <small>(P)</small></button>
      <div class="pause-cols"><div>
      <h3>Controls</h3>
      ${row('Mouse sensitivity', `<input type="range" min="0.3" max="2.5" step="0.05" value="${settings.sens}" data-set="sens"><em>${settings.sens.toFixed(2)}×</em>`)}
      ${row('Field of view', `<input type="range" min="50" max="85" step="1" value="${settings.fov}" data-set="fov"><em>${settings.fov}°</em>`)}
      ${row('Invert vertical look', `<input type="checkbox" ${settings.invertY ? 'checked' : ''} data-set="invertY">`)}
      ${keysHtml()}
      <h3>Sound</h3>
      ${row('Master volume', `<input type="range" min="0" max="1" step="0.05" value="${settings.vol}" data-set="vol"><em>${Math.round(settings.vol * 100)}%</em>`)}
      ${row('Music volume', `<input type="range" min="0" max="1" step="0.05" value="${settings.mus}" data-set="mus"><em>${Math.round(settings.mus * 100)}%</em>`)}
      <h3>Comfort</h3>
      ${row('Screen shake', `<input type="range" min="0" max="1" step="0.05" value="${settings.shake}" data-set="shake"><em>${Math.round(settings.shake * 100)}%</em>`)}
      ${row('Flashes', `<input type="range" min="0" max="1" step="0.05" value="${settings.flash}" data-set="flash"><em>${Math.round(settings.flash * 100)}%</em>`)}
      ${row('Fade HUD while exploring', `<input type="checkbox" ${settings.hudFade ? 'checked' : ''} data-set="hudFade">`)}
      <h3>Accessibility</h3>
      ${row('Sprint', `<select data-set="sprintToggle"><option value="0" ${settings.sprintToggle ? '' : 'selected'}>Hold</option><option value="1" ${settings.sprintToggle ? 'selected' : ''}>Toggle</option></select>`)}
      ${row('Block', `<select data-set="blockToggle"><option value="0" ${settings.blockToggle ? '' : 'selected'}>Hold</option><option value="1" ${settings.blockToggle ? 'selected' : ''}>Toggle</option></select>`)}
      ${row('Camera re-centres behind you', `<input type="checkbox" ${settings.autoCentre ? 'checked' : ''} data-set="autoCentre">`)}
      ${row(
        'Speech text size',
        `<select data-set="barkSize">${[
          [1, 'Normal'],
          [1.4, 'Large'],
          [1.8, 'Largest'],
        ]
          .map(([v, l]) => `<option value="${v}" ${settings.barkSize === v ? 'selected' : ''}>${l}</option>`)
          .join('')}</select>`,
      )}
      ${row('Attack warnings', `<select data-set="glints"><option value="classic" ${settings.glints === 'classic' ? 'selected' : ''}>Gold / red</option><option value="blueorange" ${settings.glints === 'blueorange' ? 'selected' : ''}>Blue / orange + shape</option></select>`)}
      <h3>Graphics</h3>
      ${row('Quality', `<select data-set="quality">${(['high', 'medium', 'low', 'custom'] as const).map((q) => `<option value="${q}" ${settings.quality === q ? 'selected' : ''}>${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select>`)}
      ${row('Sun shafts', `<input type="checkbox" ${settings.shafts ? 'checked' : ''} data-set="shafts">`)}
      ${row('Bloom', `<input type="checkbox" ${settings.bloom ? 'checked' : ''} data-set="bloom">`)}
      ${row('Shadow detail', `<select data-set="shadows"><option value="high" ${settings.shadows === 'high' ? 'selected' : ''}>High</option><option value="medium" ${settings.shadows === 'medium' ? 'selected' : ''}>Medium</option></select>`)}
      ${row('Render scale', `<select data-set="scale">${[1, 0.85, 0.7].map((s) => `<option value="${s}" ${settings.scale === s ? 'selected' : ''}>${Math.round(s * 100)}%</option>`).join('')}</select>`)}
      ${row('Grass density', `<select data-set="grass">${[1, 0.7, 0.45].map((s) => `<option value="${s}" ${settings.grass === s ? 'selected' : ''}>${Math.round(s * 100)}%</option>`).join('')}</select>`)}
      </div><div>${journal()}</div></div>
      <div class="pause-foot">
        <button class="pbtn" data-act="save">Save &amp; return to title</button>
      </div>
    </div>`;
}

el.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement | HTMLSelectElement;
  const k = t.dataset.set as keyof Settings | undefined;
  if (!k) return;
  if (t instanceof HTMLInputElement && t.type === 'checkbox')
    (settings as unknown as Record<string, unknown>)[k] = t.checked;
  else if (k === 'shadows') settings.shadows = t.value as Settings['shadows'];
  else if (k === 'sprintToggle' || k === 'blockToggle') settings[k] = t.value === '1';
  else if (k === 'glints') settings.glints = t.value as GlintPalette;
  else if (k === 'quality') {
    usePreset(t.value as Quality);
    probing = false;
  } else (settings as unknown as Record<string, unknown>)[k] = parseFloat(t.value);
  // a preset fills in the graphics rows; touching one of them by hand makes it Custom
  if (k === 'quality') rerenderKeeping();
  else if ((GRAPHICS as readonly string[]).includes(k) && settings.quality !== 'custom') {
    settings.quality = 'custom';
    probing = false;
    const q = el.querySelector<HTMLSelectElement>('[data-set="quality"]');
    if (q) q.value = 'custom';
  }
  const em = t.parentElement?.querySelector('em');
  if (em && k === 'fov') em.textContent = `${settings.fov}°`;
  if (em && k === 'sens') em.textContent = `${settings.sens.toFixed(2)}×`;
  if (em && (k === 'vol' || k === 'mus' || k === 'shake' || k === 'flash'))
    em.textContent = `${Math.round(settings[k] * 100)}%`;
  apply();
});
el.addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'resume') closePause();
  if (act === 'photo') {
    open = false;
    el.classList.add('hidden');
    enterPhoto(() => openPause());
  }
  if (act === 'save') {
    saveGame();
    location.reload();
  }
  if (act === 'keys') keysOpen = !(e.target as HTMLElement).closest('details')?.open;
  if (act === 'rebind') {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')!;
    btn.textContent = 'Press a key…';
    btn.classList.add('wait');
    captureKey().then((code) => {
      if (code) rebind(btn.dataset.id!, code);
      if (open) rerenderKeeping();
    });
  }
  if (act === 'resetkeys') {
    resetBindings();
    rerenderKeeping();
  }
});

/** re-render without losing the card's scroll position */
function rerenderKeeping() {
  const card = el.querySelector('.pause-card');
  const top = card?.scrollTop ?? 0;
  render();
  const c2 = el.querySelector('.pause-card');
  if (c2) c2.scrollTop = top;
}

export function openPause() {
  if (open) return;
  open = true;
  render();
  el.classList.remove('hidden');
  game.mode = 'menu';
}
export function closePause() {
  if (!open) return;
  open = false;
  el.classList.add('hidden');
  if (game.mode === 'menu') game.mode = 'play';
  input.requestLock();
}
export const pauseOpen = () => open;

export function updatePause() {
  // photo mode owns the frame (its Esc / B leads back here or to play)
  if (photoActive()) {
    updatePhoto();
    wasLocked = input.locked;
    return;
  }
  // Esc frees the mouse (the browser eats the key itself): treat that as "pause"
  const victory = !document.getElementById('victory')?.classList.contains('hidden');
  if (wasLocked && !input.locked && game.mode === 'play' && !menuOpen() && !victory && input.lastDevice !== 'pad')
    openPause();
  else if (open && input.pressed('Escape')) closePause();
  else if (!open && game.mode === 'play' && input.pressed('Escape') && !menuOpen()) {
    document.exitPointerLock?.();
    openPause();
  } else if (!open && game.mode === 'play' && input.pressed('KeyP') && !menuOpen() && !victory)
    enterPhoto(() => {
      game.mode = 'play';
      input.requestLock();
    });
  wasLocked = input.locked;
}

apply();

// First run: pick a preset from a short frame-time probe (and keep it). Test windows (?win=...) never
// probe: they are throttled while unfocused and share these settings with the real game.
if (probing) {
  probeFrameTime((ms) => {
    probing = false;
    if (settings.quality !== 'high') {
      apply();
      return;
    } // the player already chose
    usePreset(ms < 21 ? 'high' : ms < 32 ? 'medium' : 'low');
    apply();
  });
}
