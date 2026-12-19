// The quest marker over a villager's head: a spinning, bobbing diamond, gold for new and blue for turn-in.
import * as THREE from 'three';
import { game } from '../../game/state';
import type { Npc } from './npc';

export function updateQuestMarker(npc: Npc, dt: number) {
  npc.marker.visible = npc.markerKind !== 'none';
  if (npc.marker.visible) {
    npc.marker.position.copy(npc.position);
    npc.marker.position.y += 2.6 + Math.sin(game.time * 3) * 0.12;
    npc.marker.rotation.y += dt * 2;
    const markerColor = (npc.marker.material as THREE.MeshBasicMaterial).color;
    if (npc.markerKind === 'new') markerColor.setRGB(4, 2.6, 0.6);
    else markerColor.setRGB(1.2, 2.6, 4);
  }
}
