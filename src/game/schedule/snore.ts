// A sleeper's floating "z z": three staggered z's that drift up, grow and fade.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { textTexture } from './text-texture';

/** A floating "z z" for a sleeper: call update(visible) each frame. */
export class Snore {
  private sprites: THREE.Sprite[] = [];
  private time = Math.random() * 3;
  constructor() {
    const { tex, aspect } = textTexture('z', 'zz');
    for (let i = 0; i < 3; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }),
      );
      sprite.scale.set(0.22 * aspect, 0.22, 1);
      sprite.renderOrder = 11;
      sprite.visible = false;
      this.sprites.push(sprite);
    }
  }
  update(dt: number, at: THREE.Vector3 | null) {
    this.time += dt;
    this.sprites.forEach((sprite, i) => {
      if (!at) {
        if (sprite.parent) sprite.removeFromParent();
        return;
      }
      if (!sprite.parent) scene.add(sprite);
      // each z drifts up and sideways, growing, then fades; staggered
      const progress = (this.time * 0.42 + i / 3) % 1;
      sprite.visible = true;
      sprite.position.set(at.x + Math.sin(progress * 5 + i) * 0.12 + progress * 0.28, at.y + progress * 0.75, at.z);
      const size = 0.16 + progress * 0.2;
      const canvas = sprite.material.map!.image as HTMLCanvasElement;
      sprite.scale.set(size * (canvas.width / canvas.height), size, 1);
      sprite.material.opacity = Math.min(1, progress * 5, (1 - progress) * 2.5) * 0.9;
    });
  }
}
