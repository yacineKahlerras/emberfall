// Shared types for villagers: dialogue, seats, and where a daily routine is taking them.
import * as THREE from 'three';
import type { Npc } from './npc';

export interface Talk {
  lines: string[];
  onEnd?: () => void;
}

/** A place to sit: a bench half or a chair. yaw is the way a sitter faces; y the seat height. */
export interface Seat {
  x: number;
  z: number;
  yaw: number;
  y: number;
  taken: Npc | null;
}

/** How a scheduled villager is getting on: living their day, walking somewhere, there, or indoors out of sight. */
export type RoutineState = 'day' | 'travel' | 'at' | 'hidden';
export interface RoutineDestination {
  approachPath: THREE.Vector3[];
  spot: THREE.Vector3;
  yaw: number;
  arrival: 'hide' | 'stand' | 'sit' | 'day' | 'patrol';
  exitPath: THREE.Vector3[];
  faceTarget?: THREE.Vector3;
}

/** What a villager is doing about benches: walking their route, heading to a seat, sitting, or getting up. */
export type ActivityMode = 'route' | 'toSeat' | 'sit' | 'rise';
