// Photo mode's per-frame finish (after the world's grade): the filter look, vignette, focus, taking the shot, leaving.
import * as THREE from 'three';
import { composer, grade, renderer } from '../../core/engine';
import { getPadState, PAD_BUTTON } from '../../core/gamepad';
import { sfx } from '../../core/audio';
import { FILTER_LOOKS } from './settings';
import { photo } from './state';
import { bokeh } from './depth-of-field';
import { pressedKeys } from './controls';
import { flashEl } from './panel';
import { exitPhoto } from './enter-exit';

/** After the world's own grade for this frame (pause.ts calls this): filter, vignette, the shot itself, leaving. */
export function updatePhoto() {
  if (!photo.isActive) return;
  const pad = getPadState();
  const isLive = photo.framesSinceOpen > 2;
  if (
    pressedKeys.has('Escape') ||
    (isLive && pad.connected && (pad.pressed[PAD_BUTTON.B] || pad.pressed[PAD_BUTTON.START]))
  ) {
    pressedKeys.clear();
    exitPhoto();
    return;
  }

  const uniforms = grade.uniforms,
    look = FILTER_LOOKS[photo.filter];
  uniforms.uSaturation.value = look.abs ? look.sat : uniforms.uSaturation.value * look.sat;
  const tint = uniforms.uTint.value as THREE.Color;
  if (look.abs) {
    const luma = tint.r * 0.3 + tint.g * 0.55 + tint.b * 0.15;
    tint.setScalar(luma);
  }
  tint.multiply(filterTint.setRGB(...look.tint));
  renderer.toneMappingExposure *= look.exp;
  uniforms.uVignette.value = photo.vignette;
  if (bokeh && photo.isDepthOfFieldOn)
    (bokeh.uniforms as Record<string, THREE.IUniform>).focus.value = photo.focusDistance;

  if (photo.shouldShoot) {
    photo.shouldShoot = false;
    takePhoto();
  }
  pressedKeys.clear();
}
const filterTint = new THREE.Color();

function takePhoto() {
  composer.render(); // a fresh frame: the panel is HTML, so the canvas is already clean
  const url = renderer.domElement.toDataURL('image/png');
  const now = new Date(),
    pad2 = (n: number) => String(n).padStart(2, '0');
  const link = document.createElement('a');
  link.href = url;
  link.download = `emberfall-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // shutter: a soft white blink and two quick clicks
  flashEl.classList.remove('on');
  void flashEl.offsetWidth;
  flashEl.classList.add('on');
  sfx.click();
  setTimeout(() => sfx.click(), 70);
}
