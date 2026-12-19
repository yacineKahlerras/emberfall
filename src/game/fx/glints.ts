// Glints: a star flare on an enemy's weapon or eyes a beat before the blow lands, and the colour-blind palette switch.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { rng } from '../../core/math';
import { feel } from './feel';
import { GLINT_PARRY_COLOR, GLINT_DANGER_COLOR } from './palettes';
import { starTexture, warnTexture } from './glint-textures';

// ---------- Glints: a star flare on a weapon or eyes, a beat before the blow lands ----------
const starTex = starTexture();
let warnTex: THREE.CanvasTexture | null = null;
const glints = Array.from({ length: 12 }, () => {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: starTex,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      transparent: true,
    }),
  );
  sprite.renderOrder = 20;
  sprite.visible = false;
  scene.add(sprite);
  return { sprite, life: 0, max: 1, size: 1, follow: null as THREE.Object3D | null, spin: 1 };
});
/**
 * Accessibility: the enemy cue colours. 'classic' is gold (parry it) / red (get away); 'blueorange' is
 * blue / orange, safe for red-green colour blindness, and the unblockable cue becomes a warning triangle.
 * enemies.ts reads feel.glintParry / feel.glintDanger.
 */
export type GlintPalette = 'classic' | 'blueorange';
let glintPalette: GlintPalette = 'classic';
export function setGlintPalette(palette: GlintPalette) {
  glintPalette = palette;
  if (palette === 'blueorange') {
    feel.glintParry.setRGB(0.22, 0.75, 2.8);
    feel.glintDanger.setRGB(2.8, 0.85, 0.04);
  } else {
    feel.glintParry.copy(GLINT_PARRY_COLOR);
    feel.glintDanger.copy(GLINT_DANGER_COLOR);
  }
}
/** Flare a star at `pos` (or riding on `follow`): the parry cue before an enemy blow. */
export function glint(
  pos: THREE.Vector3,
  color = GLINT_PARRY_COLOR,
  size = 1.1,
  life = 0.32,
  follow: THREE.Object3D | null = null,
) {
  const slot = glints.reduce((a, b) => (a.life < b.life ? a : b));
  slot.sprite.position.copy(pos);
  slot.sprite.material.color.copy(color);
  const isWarning = glintPalette === 'blueorange' && color === feel.glintDanger;
  slot.sprite.material.map = isWarning ? (warnTex ??= warnTexture()) : starTex;
  slot.sprite.visible = true;
  slot.life = slot.max = life;
  slot.size = size;
  slot.follow = follow;
  slot.spin = isWarning ? 0 : rng() < 0.5 ? 1 : -1;
}
export function updateGlints(dt: number) {
  for (const slot of glints) {
    if (slot.life <= 0) continue;
    slot.life -= dt;
    if (slot.life <= 0) {
      slot.sprite.visible = false;
      slot.follow = null;
      continue;
    }
    const age = 1 - slot.life / slot.max;
    // snap open, hang, shrink away
    const openness = age < 0.2 ? age / 0.2 : 1 - ((age - 0.2) / 0.8) ** 2;
    slot.sprite.scale.setScalar(slot.size * (0.2 + openness * (1 + (age < 0.3 ? (0.3 - age) * 1.5 : 0))));
    slot.sprite.material.rotation = age * 1.2 * slot.spin;
    slot.sprite.material.opacity = Math.min(1, openness * 1.4) * (0.4 + 0.6 * feel.flashScale);
    if (slot.follow) slot.follow.getWorldPosition(slot.sprite.position);
  }
}
