// A soft additive glow sprite (fireball halos, shrine lights).
import * as THREE from 'three';
import { glowTexture } from '../../core/engine';

// ---------- Glow sprites (fireball halos) ----------
export function glowSprite(color: THREE.Color, size: number) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      transparent: true,
    }),
  );
  sprite.scale.setScalar(size);
  return sprite;
}
