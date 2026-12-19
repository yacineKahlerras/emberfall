// Per-frame gear effects: glints riding across new pieces, queued toasts, breathing gems and flickering ember seams.
import * as THREE from 'three';
import { easeInOut } from '../../core/math';
import { fx, glint, GLINT_PARRY_COLOR } from '../../game/fx';
import { ui } from '../../game/ui';
import type { KnightGear } from './knight-gear';
import type { GearState } from './types';

/** Advance glint sweeps and toasts, and animate the gear's glows. */
export function animateGear(gear: KnightGear, dt: number, state: GearState) {
  // glints riding across the new piece
  for (let i = gear.glintSweeps.length - 1; i >= 0; i--) {
    const sweep = gear.glintSweeps[i];
    if (sweep.delay > 0) {
      sweep.delay -= dt;
      if (sweep.delay <= 0) {
        sweep.rider.updateMatrixWorld(true);
        glint(
          sweep.rider.getWorldPosition(new THREE.Vector3()),
          GLINT_PARRY_COLOR,
          sweep.size,
          sweep.duration + 0.15,
          sweep.rider,
        );
      }
      continue;
    }
    if (sweep.time === 0) {
      sweep.rider.updateMatrixWorld(true);
      glint(
        sweep.rider.getWorldPosition(new THREE.Vector3()),
        GLINT_PARRY_COLOR,
        sweep.size,
        sweep.duration + 0.15,
        sweep.rider,
      );
    }
    sweep.time += dt;
    const progress = Math.min(1, sweep.time / sweep.duration),
      eased = easeInOut(progress);
    sweep.rider.position.lerpVectors(sweep.from, sweep.to, eased);
    if (Math.random() < dt * 14)
      fx.burst(sweep.rider.getWorldPosition(new THREE.Vector3()), new THREE.Color(1.6, 1.3, 0.7), 1, 0.6, 0.035, -0.5);
    if (sweep.time > sweep.duration + 0.2) {
      sweep.rider.removeFromParent();
      gear.glintSweeps.splice(i, 1);
    }
  }
  // queued toasts, spaced out so a shop purchase or a shard banner reads first
  gear.toastDelay = Math.max(-1, gear.toastDelay - dt);
  if (gear.queuedToasts.length && gear.toastDelay <= 0) {
    ui.toast(gear.queuedToasts.shift()!);
    gear.toastDelay = 2.6;
  }

  // gems breathe; the ember seams flicker like cooling metal; a new piece flares
  gear.flashAmount = Math.max(0, gear.flashAmount - dt * 0.8);
  const flare = gear.flashAmount * gear.flashAmount * 1.2;
  const breathe = 0.85 + 0.15 * Math.sin(gear.time * 2.1);
  gear.gemMaterial.emissiveIntensity = 0.9 * breathe + flare;
  const flick = 1.7 + 0.35 * Math.sin(gear.time * 5.3) * Math.sin(gear.time * 1.7 + 1) + flare;
  gear.glowMaterial.color.setScalar(flick);
  gear.capeMetalMaterial.emissive.setRGB(1, 0.8, 0.45).multiplyScalar(flare * 0.25);
  gear.shieldMetalMaterial.emissive.setRGB(1, 0.8, 0.45).multiplyScalar(flare * 0.25);
  const swordParts = gear.model.swordParts;
  if (swordParts) {
    const gemMaterial = swordParts.gem.material as THREE.MeshStandardMaterial;
    gemMaterial.emissiveIntensity = (0.8 + (state.hasEmberblade ? 0.6 : 0)) * breathe + flare;
    const edgeMaterial = swordParts.edge.material as THREE.MeshBasicMaterial;
    const hone = Math.min(4, state.honeCount);
    const base = hone >= 4 ? 0.55 : hone >= 3 ? 0.28 : 0;
    edgeMaterial.opacity = Math.min(
      1,
      (base + (state.hasEmberblade ? 0.3 : 0)) * (0.8 + 0.2 * Math.sin(gear.time * 3.1)) + flare * 0.3,
    );
  }
}
