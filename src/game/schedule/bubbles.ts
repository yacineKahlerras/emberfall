// Speech bubbles ("barks"): a short line over someone's head that pops in, follows them and fades.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { game } from '../state';
import { textTexture } from './text-texture';
import { lifeTick } from './tick-state';

/** ---- a11y hook (pause menu): speech-bubble size; bigger bubbles also stay up a little longer. */
export const barkStyle = { scale: 1 };
interface Bubble {
  sprite: THREE.Sprite;
  follow: THREE.Object3D;
  y: number;
  life: number;
  max: number;
  width: number;
  height: number;
}
const bubbles: Bubble[] = [];
/** A short line of speech over someone's head (world space; faces the camera). */
export function bark(follow: THREE.Object3D, text: string, y = 2.25, life = 3.2) {
  for (const bubble of bubbles) if (bubble.follow === follow) bubble.life = Math.min(bubble.life, 0.2); // replace their last line
  const { tex, aspect } = textTexture(text, 'bubble');
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
  );
  sprite.renderOrder = 12;
  const height = 0.46 * barkStyle.scale; // ---- a11y hook
  life *= 1 + (barkStyle.scale - 1) * 0.6;
  sprite.center.set(0.5, 0);
  scene.add(sprite);
  bubbles.push({ sprite, follow, y, life, max: life, width: height * aspect, height });
  lifeTick.frame = -1;
}
let lastBarkTime = -99;
/** Global pacing so barks never pile up: true if someone may speak now. */
export function mayBark(gap = 4) {
  if (game.time - lastBarkTime < gap) return false;
  lastBarkTime = game.time;
  return true;
}

/** Move every bubble with its speaker, pop it in, fade it out, and drop the finished ones. */
export function updateBubbles(dt: number) {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const bubble = bubbles[i];
    bubble.life -= dt;
    const age = bubble.max - bubble.life;
    if (bubble.life <= 0 || !bubble.follow.parent) {
      scene.remove(bubble.sprite);
      bubbles.splice(i, 1);
      continue;
    }
    bubble.follow.getWorldPosition(bubble.sprite.position);
    bubble.sprite.position.y += bubble.y + Math.min(1, age * 4) * 0.12;
    const opacity = Math.min(1, age * 5, bubble.life * 2.5);
    bubble.sprite.material.opacity = opacity;
    const pop = age < 0.25 ? 0.75 + (age / 0.25) * 0.25 : 1;
    bubble.sprite.scale.set(bubble.width * pop, bubble.height * pop, 1);
  }
}
