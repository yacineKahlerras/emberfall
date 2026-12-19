import * as THREE from 'three';
import { angleDelta, clamp, damp, lerp } from '../core/math';
import { buildBody, addRim, type Rig } from './body';
import { forgeSword, emptyGeometry, IRON, RUSTY, type SwordPalette } from './forge';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mergeByMaterial, paletteAttrs, paletteMaterial } from './merge';

/** Give a mesh new geometry (disposing the old) and keep its x-ray silhouette twin in step. */
export function swapGeometry(mesh: THREE.Mesh, g: THREE.BufferGeometry) {
  const old = mesh.geometry;
  mesh.geometry = g;
  for (const c of mesh.children) if (c.userData.xray) (c as THREE.Mesh).geometry = g;
  mesh.visible = g.attributes.position.count > 0;
  if (old !== g && !old.userData.keep) old.dispose();
}

/** Who planted a foot (for footstep sounds). */
export type StepWho = 'player' | 'npc' | 'horse' | 'dog';
/**
 * Foot-plant events. Assign onStep to hear every footfall: pos is the world position of the
 * foot on the ground (a shared scratch vector: copy it if you keep it), weight 0..1 how hard it
 * landed (soft walk ~0.3, run ~0.7, landing from a jump up to 1+). The player always fires;
 * NPCs, the dog and the horse only within ~20 m of the player.
 */
export const footEvents = { onStep: null as null | ((pos: THREE.Vector3, weight: number, who: StepWho) => void) };
if (import.meta.env.DEV) (window as unknown as { footEvents: typeof footEvents }).footEvents = footEvents; // debug: hook steps from the console
export function emitStep(pos: THREE.Vector3, weight: number, who: StepWho) {
  footEvents.onStep?.(pos, weight, who);
}

/** A gentle prevailing breeze (world XZ direction) with slow gusts: capes, plumes and tails lean in it. */
export const wind = { x: 0.8, z: 0.6, strength: 1 };
export function windGust(t: number) {
  return (
    wind.strength *
    (0.45 + 0.35 * Math.sin(t * 0.37) * Math.sin(t * 0.13 + 1.7) + 0.2 * Math.sin(t * 1.9 + Math.sin(t * 0.7) * 2))
  );
}

export interface Look {
  skin: number;
  shirt: number;
  pants: number;
  boots: number;
  hair?: number;
  helmet?: number;
  plume?: number;
  armor?: number;
  cape?: number;
  beard?: number;
  apron?: number;
  eyes?: number; // emissive eye color (skeletons, golem)
  sword?: 'iron' | 'rusty' | 'none' | 'staff' | 'bow';
  shield?: number; // heater shield on the left forearm (paint color)
  shieldRim?: number;
  bony?: boolean; // skeleton: thin limbs
  bulky?: boolean; // golem: thick limbs
  treant?: boolean; // walking tree (boss)
  hood?: number;
  hairStyle?: 'short' | 'long' | 'bun' | 'ponytail' | 'spiky' | 'bald';
  dress?: number;
  dressLength?: number;
  tunic?: boolean;
  sleeves?: number;
  forearm?: number;
  belt?: number;
  eyeColor?: number;
  blush?: boolean;
  hat?: 'straw' | 'cap';
  hatColor?: number;
}

/** Upper-body + stance pose used by idle and attack animations. Angles in radians. */
export interface Pose {
  sx: number;
  sy: number;
  sz: number; // right shoulder (Euler YXZ)
  el: number;
  wr: number;
  wt: number; // right elbow, wrist pitch, wrist twist
  lx: number;
  ly: number;
  lz: number;
  lel: number; // left arm
  ty: number;
  tp: number;
  tr: number; // upper body yaw / pitch / roll
  hy: number; // pelvis yaw (legs follow it)
  crouch: number; // metres the hips drop (negative = rise up / hop)
  stance: number; // 0..1 feet split into a fighting stance, left foot forward
}

const ZERO: Pose = {
  sx: 0,
  sy: 0,
  sz: 0,
  el: 0,
  wr: 0,
  wt: 0,
  lx: 0,
  ly: 0,
  lz: 0,
  lel: 0,
  ty: 0,
  tp: 0,
  tr: 0,
  hy: 0,
  crouch: 0,
  stance: 0,
};
/** Sword-ready guard: blade angled up and forward, knees soft, left foot leading. */
export const IDLE_POSE: Pose = {
  ...ZERO,
  sx: -0.32,
  sz: -0.12,
  el: -1.15,
  wr: 0.5,
  lx: -0.15,
  lz: 0.22,
  lel: -0.55,
  ty: 0.12,
  tp: 0.05,
  hy: 0.25,
  crouch: 0.07,
  stance: 0.8,
};

type Ease = 'io' | 'in' | 'out' | 'lin';
type Key = { t: number; p: Partial<Pose>; e?: Ease };
const EASE: Record<Ease, (t: number) => number> = {
  io: (t) => t * t * (3 - 2 * t),
  in: (t) => t * t * t, // accelerate into the strike
  out: (t) => 1 - (1 - t) ** 3, // decelerate through the follow-through
  lin: (t) => t,
};

/**
 * Sword swings as keyframes: anticipation, a fast strike, follow-through and
 * recovery. The whole body takes part: hips and shoulders twist, the knees
 * load, the free arm counter-balances.
 */
export type SwingName =
  | 'slashR'
  | 'slashL'
  | 'overhead'
  | 'slam'
  | 'sweep'
  | 'thrust'
  | 'spin'
  | 'rising'
  | 'charge'
  | 'whirl'
  | 'cast'
  | 'nova'
  | 'leap'
  | 'drink'
  | 'throwR'
  | 'bow'
  | 'staff'
  | 'staffSlam'
  | 'bash'
  | 'lunge'
  | 'roar'
  | 'grab'
  | 'mantle';
export const SWINGS: Record<SwingName, Key[]> = {
  // Lunging stab: draw the blade back along the hip, drive the right shoulder through
  thrust: [
    { t: 0, p: {} },
    {
      t: 0.3,
      e: 'io',
      p: {
        sx: -0.35,
        sy: 0.15,
        sz: -0.25,
        el: -1.9,
        wr: 1.75,
        wt: 0.1,
        ty: -0.75,
        tp: 0.05,
        hy: -0.35,
        crouch: 0.12,
        stance: 1,
        lx: -1.1,
        ly: 0.2,
        lz: 0.15,
        lel: -0.5,
      },
    },
    {
      t: 0.42,
      e: 'in',
      p: {
        sx: -1.5,
        sy: 0.05,
        sz: 0,
        el: -0.05,
        wr: 1.5,
        wt: 0,
        ty: 0.45,
        tp: 0.22,
        hy: 0.25,
        crouch: 0.24,
        lx: 0.55,
        ly: 0,
        lz: 0.5,
        lel: -0.35,
      },
    },
    { t: 0.62, e: 'out', p: { sx: -1.45, el: -0.1, ty: 0.4, tp: 0.2, crouch: 0.22 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Arm held out flat while the body whips a full turn (the player spins the root)
  spin: [
    { t: 0, p: {} },
    {
      t: 0.22,
      e: 'io',
      p: {
        sx: -1.45,
        sy: -1.35,
        sz: 0,
        el: -0.35,
        wr: 1.55,
        wt: 0.2,
        ty: -0.95,
        tp: 0.05,
        hy: -0.4,
        crouch: 0.16,
        stance: 0.6,
        lx: -0.5,
        ly: 0,
        lz: 0.9,
        lel: -0.4,
      },
    },
    { t: 0.4, e: 'in', p: { sx: -1.5, sy: -0.45, el: -0.08, wr: 1.55, wt: 0, ty: -0.2, hy: 0, crouch: 0.2, lz: 1.2 } },
    { t: 0.75, e: 'lin', p: { sx: -1.5, sy: -0.25, el: -0.1, ty: 0.05, crouch: 0.2 } },
    { t: 0.86, e: 'out', p: { sx: -1.2, sy: 1.0, el: -0.3, ty: 0.65, hy: 0.3, crouch: 0.14, lz: 0.4 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Uppercut: blade drags low on the left, rips upward as the body springs off the ground
  rising: [
    { t: 0, p: {} },
    {
      t: 0.26,
      e: 'io',
      p: {
        sx: -0.25,
        sy: 1.0,
        sz: 0.1,
        el: -0.4,
        wr: 1.75,
        wt: -0.4,
        ty: 0.75,
        tp: 0.35,
        hy: 0.35,
        crouch: 0.27,
        stance: 1,
        lx: -0.4,
        ly: 0,
        lz: 0.6,
        lel: -0.6,
      },
    },
    {
      t: 0.4,
      e: 'in',
      p: {
        sx: -2.85,
        sy: 0.1,
        sz: 0,
        el: -0.15,
        wr: 0.85,
        wt: 0,
        ty: -0.25,
        tp: -0.28,
        hy: -0.15,
        crouch: -0.2,
        lx: 0.4,
        lz: 0.5,
        lel: -0.3,
      },
    },
    { t: 0.62, e: 'out', p: { sx: -2.95, el: -0.3, tp: -0.3, crouch: -0.12 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Held while charging: blade low behind, weight sunk, free hand reaching forward
  charge: [
    {
      t: 0,
      p: {
        sx: 0.55,
        sy: -0.55,
        sz: -0.2,
        el: -0.35,
        wr: 1.25,
        wt: 0.3,
        ty: -0.95,
        tp: 0.28,
        tr: 0.05,
        hy: -0.45,
        crouch: 0.24,
        stance: 1,
        lx: -1.05,
        ly: 0.2,
        lz: 0.25,
        lel: -0.55,
      },
    },
  ],
  // Charged release: arm out flat for several turns
  whirl: [
    {
      t: 0,
      p: {
        sx: -1.45,
        sy: -0.5,
        sz: 0,
        el: -0.1,
        wr: 1.55,
        wt: 0,
        ty: -0.1,
        tp: 0.1,
        hy: 0,
        crouch: 0.22,
        stance: 0.7,
        lx: -0.6,
        ly: 0,
        lz: 1.25,
        lel: -0.3,
      },
    },
    { t: 0.85, e: 'lin', p: { sx: -1.5, sy: -0.4, crouch: 0.25 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Fireball: left palm pulled to the chest, then thrust at the target
  cast: [
    { t: 0, p: {} },
    {
      t: 0.35,
      e: 'io',
      p: {
        lx: -0.9,
        ly: -0.6,
        lz: -0.3,
        lel: -2.1,
        ty: -0.55,
        tp: 0.05,
        hy: -0.2,
        sx: 0.25,
        sy: 0,
        sz: -0.35,
        el: -0.5,
        wr: 0.6,
        crouch: 0.12,
        stance: 1,
      },
    },
    { t: 0.48, e: 'in', p: { lx: -1.6, ly: -0.25, lz: 0.05, lel: -0.05, ty: 0.55, tp: 0.15, hy: 0.25, crouch: 0.17 } },
    { t: 0.7, e: 'out', p: { lx: -1.5, lel: -0.15, ty: 0.5 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Drinking a flask: left hand to the lips, head tipped back, then wipe down
  drink: [
    { t: 0, p: {} },
    {
      t: 0.3,
      e: 'io',
      p: {
        lx: -2.05,
        ly: -0.75,
        lz: -0.35,
        lel: -2.35,
        tp: -0.08,
        ty: 0.15,
        hy: 0.1,
        sx: -0.1,
        sz: -0.2,
        el: -0.9,
        wr: 0.4,
        crouch: 0.04,
        stance: 0.4,
      },
    },
    { t: 0.5, e: 'io', p: { lx: -2.5, ly: -0.6, lz: -0.3, lel: -2.2, tp: -0.32 } },
    { t: 0.85, e: 'lin', p: { lx: -2.55, lel: -2.15, tp: -0.36 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Flame nova: gather overhead, then fling both arms out and down
  nova: [
    { t: 0, p: {} },
    {
      t: 0.4,
      e: 'io',
      p: {
        sx: -2.7,
        sy: 0.3,
        sz: 0.2,
        el: -1.1,
        wr: 0.6,
        lx: -2.7,
        ly: -0.3,
        lz: -0.2,
        lel: -1.1,
        tp: -0.25,
        ty: 0,
        hy: 0,
        crouch: -0.06,
        stance: 0.4,
      },
    },
    {
      t: 0.5,
      e: 'in',
      p: {
        sx: -0.5,
        sy: 0,
        sz: -1.15,
        el: -0.15,
        wr: 1.3,
        lx: -0.5,
        ly: 0,
        lz: 1.15,
        lel: -0.15,
        tp: 0.4,
        crouch: 0.36,
      },
    },
    { t: 0.8, e: 'out', p: { tp: 0.35, crouch: 0.32 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Leap slam: blade high in the air, then plunged into the ground
  leap: [
    { t: 0, p: { sx: -1.2, el: -1.4, tp: 0.2, crouch: 0.25, lx: -0.8, lel: -0.8 } },
    {
      t: 0.15,
      e: 'out',
      p: {
        sx: -3.0,
        sy: 0,
        sz: 0,
        el: -0.8,
        wr: 0.7,
        tp: -0.35,
        crouch: -0.05,
        lx: -2.9,
        lz: 0.2,
        lel: -0.7,
        ty: 0,
        hy: 0,
        stance: 0.5,
      },
    },
    { t: 0.7, e: 'io', p: { sx: -3.1, el: -0.6, tp: -0.3 } },
    { t: 0.8, e: 'in', p: { sx: -0.35, el: -0.05, wr: 1.65, tp: 0.65, crouch: 0.4, lx: -0.5, lel: -0.2 } },
    { t: 1, e: 'io', p: { sx: -0.4, wr: 1.6, tp: 0.55, crouch: 0.35 } },
  ],
  // Overarm throw (skeletons hurling bones)
  throwR: [
    { t: 0, p: {} },
    {
      t: 0.55,
      e: 'io',
      p: {
        sx: -2.7,
        sy: -0.4,
        sz: -0.2,
        el: -1.9,
        wr: 0.4,
        ty: -0.75,
        tp: -0.12,
        hy: -0.3,
        crouch: 0.08,
        stance: 1,
        lx: -1.3,
        ly: -0.2,
        lz: 0.2,
        lel: -0.3,
      },
    },
    {
      t: 0.7,
      e: 'in',
      p: {
        sx: -0.9,
        sy: 0.2,
        el: -0.15,
        wr: 0.9,
        ty: 0.55,
        tp: 0.25,
        hy: 0.25,
        crouch: 0.15,
        lx: 0.4,
        lz: 0.4,
        lel: -0.4,
      },
    },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Archer: side-on stance, bow arm straight, string hand pulled back to the cheek
  bow: [
    { t: 0, p: {} },
    {
      t: 0.25,
      e: 'io',
      p: {
        lx: -1.5,
        ly: -0.95,
        lz: 0,
        lel: -0.05,
        sx: -1.45,
        sy: -0.7,
        sz: 0,
        el: -1.5,
        wr: 0,
        ty: 0.95,
        tp: 0.02,
        hy: 0.6,
        crouch: 0.08,
        stance: 1,
      },
    },
    { t: 0.8, e: 'io', p: { sx: -1.5, sy: -1.15, el: -2.3 } },
    { t: 0.84, e: 'out', p: { sx: -1.2, sy: -1.6, el: -0.7 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Mage: staff lifted overhead, then thrust at the target
  staff: [
    { t: 0, p: {} },
    {
      t: 0.6,
      e: 'io',
      p: {
        sx: -2.75,
        sy: 0.15,
        sz: 0.1,
        el: -0.4,
        wr: -0.3,
        lx: -2.2,
        ly: -0.3,
        lz: -0.3,
        lel: -0.9,
        tp: -0.25,
        ty: -0.2,
        crouch: -0.03,
        stance: 0.6,
      },
    },
    {
      t: 0.72,
      e: 'in',
      p: { sx: -1.4, sy: 0, el: -0.15, wr: 0.6, lx: -1.2, lel: -0.6, tp: 0.25, ty: 0.15, crouch: 0.14 },
    },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Mage: staff butt slammed into the ground (fire circle)
  staffSlam: [
    { t: 0, p: {} },
    {
      t: 0.55,
      e: 'io',
      p: { sx: -2.4, sy: 0, el: -1.3, wr: 0.4, lx: -2.2, lel: -1.2, tp: -0.3, crouch: -0.06, stance: 0.4 },
    },
    { t: 0.68, e: 'in', p: { sx: -0.75, el: -0.9, wr: 0.9, lx: -0.8, lel: -0.9, tp: 0.45, crouch: 0.3 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Shield bash: shoulder into it
  bash: [
    { t: 0, p: {} },
    {
      t: 0.4,
      e: 'io',
      p: {
        lx: -0.9,
        ly: -1.1,
        lz: 1.3,
        lel: -1.5,
        ty: -0.6,
        tp: 0.05,
        hy: -0.3,
        crouch: 0.16,
        stance: 1,
        sx: 0.3,
        el: -0.8,
      },
    },
    { t: 0.55, e: 'in', p: { lx: -0.6, ly: -1.3, lz: 1.35, lel: -1.35, ty: 0.55, tp: 0.25, hy: 0.2, crouch: 0.2 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Skeleton lunge: long stab with a hop
  lunge: [
    { t: 0, p: {} },
    {
      t: 0.45,
      e: 'io',
      p: {
        sx: -0.3,
        sy: 0.2,
        sz: -0.3,
        el: -2.0,
        wr: 1.8,
        ty: -0.8,
        tp: 0.0,
        hy: -0.4,
        crouch: 0.22,
        stance: 1,
        lx: -0.9,
        lz: 0.3,
        lel: -0.6,
      },
    },
    {
      t: 0.58,
      e: 'in',
      p: {
        sx: -1.55,
        sy: 0,
        sz: 0,
        el: 0,
        wr: 1.5,
        ty: 0.5,
        tp: 0.3,
        hy: 0.3,
        crouch: 0.3,
        lx: 0.7,
        lz: 0.5,
        lel: -0.2,
      },
    },
    { t: 0.8, e: 'out', p: { crouch: 0.26 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Bosses: chest out, arms flung wide, head back
  roar: [
    { t: 0, p: {} },
    {
      t: 0.25,
      e: 'io',
      p: { sx: -0.6, sy: 0, sz: -0.4, el: -1.4, lx: -0.6, lz: 0.4, lel: -1.4, tp: 0.35, crouch: 0.22 },
    },
    { t: 0.4, e: 'out', p: { sx: -1.2, sz: -1.1, el: -0.5, lx: -1.2, lz: 1.1, lel: -0.5, tp: -0.4, crouch: -0.04 } },
    { t: 0.85, e: 'io', p: { sx: -1.25, sz: -1.15, lx: -1.25, lz: 1.15, tp: -0.42 } },
    { t: 1, e: 'io', p: { ...ZERO } },
  ],
  // Boss grab / double-hand smash in front
  grab: [
    { t: 0, p: {} },
    {
      t: 0.5,
      e: 'io',
      p: {
        sx: -1.9,
        sy: -0.6,
        sz: -0.5,
        el: -0.6,
        lx: -1.9,
        ly: 0.6,
        lz: 0.5,
        lel: -0.6,
        tp: -0.2,
        ty: 0,
        crouch: 0.05,
        stance: 0.8,
      },
    },
    {
      t: 0.65,
      e: 'in',
      p: { sx: -1.2, sy: 0.4, sz: 0, el: -0.2, lx: -1.2, ly: -0.4, lz: 0, lel: -0.2, tp: 0.5, crouch: 0.25 },
    },
    { t: 1, e: 'io', p: { ...ZERO } },
  ],
  // Diagonal cut from high right to low left
  slashR: [
    { t: 0, p: {} },
    {
      t: 0.26,
      e: 'io',
      p: {
        sx: -2.1,
        sy: -1.55,
        sz: 0,
        el: -0.55,
        wr: 1.2,
        wt: 0.25,
        ty: -0.85,
        tp: -0.06,
        hy: -0.3,
        crouch: 0.08,
        stance: 1,
        lx: -1.0,
        ly: -0.5,
        lz: -0.3,
        lel: -0.9,
      },
    },
    { t: 0.36, e: 'in', p: { sx: -1.85, sy: -0.4, el: -0.2, wr: 1.35, wt: 0.1, ty: -0.3, hy: -0.1, crouch: 0.11 } },
    {
      t: 0.5,
      e: 'out',
      p: {
        sx: -1.15,
        sy: 1.35,
        el: -0.15,
        wr: 1.45,
        wt: -0.25,
        ty: 0.8,
        tp: 0.16,
        hy: 0.32,
        crouch: 0.15,
        lx: 0.25,
        ly: 0,
        lz: 0.6,
        lel: -0.3,
      },
    },
    {
      t: 0.72,
      e: 'io',
      p: { sx: -1.0, sy: 1.15, el: -0.4, wr: 1.2, wt: -0.1, ty: 0.6, tp: 0.1, hy: 0.22, crouch: 0.1 },
    },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Rising backhand from low left to high right
  slashL: [
    { t: 0, p: {} },
    {
      t: 0.24,
      e: 'io',
      p: {
        sx: -1.1,
        sy: 1.5,
        sz: 0,
        el: -0.9,
        wr: 1.4,
        wt: -0.3,
        ty: 0.85,
        tp: 0.12,
        hy: 0.3,
        crouch: 0.13,
        stance: 1,
        lx: -0.3,
        ly: 0,
        lz: 0.5,
        lel: -0.5,
      },
    },
    { t: 0.36, e: 'in', p: { sx: -1.5, sy: 0.4, el: -0.3, wr: 1.4, wt: -0.1, ty: 0.3, hy: 0.1, crouch: 0.1 } },
    {
      t: 0.5,
      e: 'out',
      p: {
        sx: -2.05,
        sy: -1.45,
        el: -0.1,
        wr: 1.3,
        wt: 0.3,
        ty: -0.8,
        tp: -0.06,
        hy: -0.3,
        crouch: 0.05,
        lx: -0.9,
        ly: -0.3,
        lz: -0.2,
        lel: -1.0,
      },
    },
    { t: 0.72, e: 'io', p: { sx: -1.8, sy: -1.2, el: -0.35, wr: 1.2, wt: 0.1, ty: -0.55, hy: -0.2, crouch: 0.07 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Heavy finisher: crouch, spring up with both hands high, crash down
  overhead: [
    { t: 0, p: {} },
    {
      t: 0.12,
      e: 'io',
      p: {
        sx: -1.0,
        sy: 0,
        sz: 0,
        el: -1.2,
        wr: 0.8,
        wt: 0,
        tp: 0.18,
        crouch: 0.17,
        stance: 1,
        lx: -0.9,
        ly: 0,
        lz: 0.1,
        lel: -1.0,
        ty: -0.2,
        hy: -0.1,
      },
    },
    {
      t: 0.36,
      e: 'out',
      p: {
        sx: -3.05,
        sy: 0.1,
        el: -0.7,
        wr: 0.85,
        tp: -0.32,
        crouch: -0.16,
        lx: -3.0,
        lz: 0.25,
        lel: -0.6,
        ty: 0,
        hy: 0,
      },
    },
    { t: 0.45, e: 'io', p: { sx: -3.12, el: -0.55, tp: -0.38, crouch: -0.18 } },
    {
      t: 0.53,
      e: 'in',
      p: { sx: -0.5, sy: 0, el: -0.1, wr: 1.5, tp: 0.58, crouch: 0.32, lx: -0.55, lz: 0, lel: -0.15 },
    },
    { t: 0.78, e: 'io', p: { sx: -0.55, wr: 1.45, tp: 0.5, crouch: 0.28 } },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Mantling a ledge: both hands reach up and plant on the edge, the body is hauled up over them, the arms
  // lock out pushing down, then the knight straightens up on top
  mantle: [
    {
      t: 0,
      p: {
        sx: -2.45,
        sy: 0,
        sz: -0.22,
        el: -0.4,
        wr: 0.25,
        wt: 0,
        lx: -2.45,
        ly: 0,
        lz: 0.22,
        lel: -0.4,
        ty: 0,
        tp: 0.2,
        tr: 0,
        hy: 0,
        crouch: 0.04,
        stance: 0,
      },
    },
    { t: 0.28, e: 'out', p: { sx: -1.7, sz: -0.32, el: -1.25, lx: -1.7, lz: 0.32, lel: -1.25, tp: 0.6, crouch: 0.22 } },
    {
      t: 0.62,
      e: 'io',
      p: { sx: -0.3, sz: -0.4, el: -0.2, wr: 0.6, lx: -0.3, lz: 0.4, lel: -0.2, tp: 0.5, crouch: 0.3 },
    },
    { t: 1, e: 'io', p: { ...IDLE_POSE } },
  ],
  // Golem: both fists up then down
  slam: [
    { t: 0, p: { sx: -1, lx: -1, el: -0.3, lel: -0.3, tp: 0, stance: 0.6 } },
    { t: 0.6, e: 'io', p: { sx: -3.0, lx: -3.0, sz: -0.3, lz: 0.3, el: -0.4, lel: -0.4, tp: -0.35, crouch: -0.04 } },
    { t: 0.75, e: 'in', p: { sx: -0.6, lx: -0.6, sz: 0, lz: 0, el: 0, lel: 0, tp: 0.55, crouch: 0.2 } },
    { t: 1, e: 'io', p: { ...ZERO } },
  ],
  sweep: [
    { t: 0, p: { sx: -1.4, sy: -1.2, lx: -1.4, ly: -1.2, ty: -0.8, stance: 0.6 } },
    { t: 0.55, e: 'io', p: { sx: -1.5, sy: -1.6, lx: -1.5, ly: -1.6, ty: -1.1, hy: -0.3, crouch: 0.08 } },
    { t: 0.8, e: 'in', p: { sx: -1.5, sy: 1.4, lx: -1.5, ly: 1.4, ty: 1.2, hy: 0.35, crouch: 0.14 } },
    { t: 1, e: 'io', p: { ...ZERO } },
  ],
};

export function samplePose(keys: Key[], t: number, base: Pose): Pose {
  // Fill each key from the previous one so partial keys work.
  let prev: Pose = { ...base, ...keys[0].p };
  if (t <= keys[0].t) return prev;
  for (let i = 1; i < keys.length; i++) {
    const next: Pose = { ...prev, ...keys[i].p };
    if (t <= keys[i].t) {
      const k = EASE[keys[i].e ?? 'io']((t - keys[i - 1].t) / (keys[i].t - keys[i - 1].t));
      const out = { ...prev };
      for (const key of Object.keys(out) as (keyof Pose)[]) out[key] = lerp(prev[key], next[key], k);
      return out;
    }
    prev = next;
  }
  return prev;
}

export interface AnimState {
  speed: number; // horizontal speed m/s
  grounded: boolean;
  action?: Pose | null; // attack pose override
  actionWeight?: number;
  roll?: number; // 0..1 progress, undefined when not rolling
  hurt?: number; // 0..1 flinch strength
  dead?: number; // seconds since death
  talk?: number; // >0 while talking: gestures
  combat?: boolean; // sword raised stance vs relaxed
  look?: number; // head yaw toward something interesting (radians, model space)
  block?: number; // 0..1 shield raised
  seated?: number; // 0..1 sitting astride a horse (root placed on the saddle)
  // --- optional life details (all default off, so existing callers are unchanged) ---
  lookPitch?: number; // head pitch toward the look target (+ = down)
  land?: number; // 0..1 landing squash: knees soak up the fall
  hurtDir?: number; // model-space angle the blow came from (0 front, +PI/2 the left/+X side): flinch away from it
  limp?: number; // 0..1 badly hurt: clutch the ribs, favour a leg
  fidget?: boolean; // allowed to break into idle fidgets after standing a while
  wave?: number; // 0..1 wave hello
  sit?: number; // 0..1 sitting on a bench or chair
  sitY?: number; // seat height above the root, metres (default 0.56)
  speak?: number; // 0..1 lips moving
  nod?: number; // extra head nod (+ = down), e.g. a listener agreeing
  sprint?: number; // 0..1 extra forward lean when sprinting
  // --- swimming (all optional) ---
  swim?: number; // 0..1 blend into the swimming body: pitched forward in the water, arms and legs stroking
  stroke?: number; // 0..1 breaststroke phase: 0 glide, ~0.3 outsweep, ~0.5 hands under the chin, ~0.65 kick, 0.8 reach
  swimMove?: number; // 0 treading water on the spot .. 1 stroking forward
}

const SWIM_ARM: { t: number; sx: number; sz: number; el: number }[] = [
  { t: 0, sx: -2.35, sz: -0.12, el: -0.1 }, // glide: arms reaching out ahead
  { t: 0.3, sx: -1.75, sz: -1.05, el: -0.5 }, // outsweep: hands part wide
  { t: 0.48, sx: -0.95, sz: -0.4, el: -2.05 }, // insweep: elbows in, hands under the chest
  { t: 0.62, sx: -1.45, sz: -0.12, el: -1.75 }, // hands together under the chin
  { t: 0.8, sx: -2.35, sz: -0.12, el: -0.1 }, // shoot forward
  { t: 1, sx: -2.35, sz: -0.12, el: -0.1 },
];
const SWIM_LEG: { t: number; x: number; z: number; k: number; f: number }[] = [
  { t: 0, x: 0.12, z: 0.05, k: 0.12, f: 0.7 }, // legs long and together, toes pointed
  { t: 0.42, x: 0.1, z: 0.07, k: 0.25, f: 0.6 },
  { t: 0.6, x: -0.6, z: 0.32, k: 1.95, f: -0.35 }, // heels drawn up, knees out
  { t: 0.72, x: 0.0, z: 0.55, k: 0.45, f: 0.2 }, // the whip kick: feet sweep out and back
  { t: 0.86, x: 0.15, z: 0.04, k: 0.1, f: 0.75 }, // and snap together
  { t: 1, x: 0.12, z: 0.05, k: 0.12, f: 0.7 },
];
function sampleKeys<T extends { t: number }>(keys: T[], u: number, out: Record<string, number>) {
  let i = 1;
  while (i < keys.length - 1 && u > keys[i].t) i++;
  const a = keys[i - 1] as unknown as Record<string, number>,
    b = keys[i] as unknown as Record<string, number>;
  const k = EASE.io(clamp((u - a.t) / (b.t - a.t), 0, 1));
  for (const key in a) if (key !== 't') out[key] = lerp(a[key], b[key], k);
  return out;
}
const _arm: Record<string, number> = {},
  _leg: Record<string, number> = {};

/** Per-character gait personality. */
export interface GaitStyle {
  stoop: number;
  swing: number;
  bounce: number;
  cadence: number;
}

/** Idle fidget keys: partial poses over the base pose, plus head yaw / pitch / roll. */
type FKey = { t: number; p: Partial<Pose>; hy?: number; hp?: number; hr?: number };
const FIDGETS: Record<'look' | 'shoulders' | 'stretch' | 'sword' | 'shift', FKey[]> = {
  // a slow look around, the shoulders following the head
  look: [
    { t: 0, p: {} },
    { t: 0.16, p: { ty: 0.14 }, hy: 0.9, hp: 0.04 },
    { t: 0.4, p: { ty: 0.16 }, hy: 0.95, hp: -0.06 },
    { t: 0.6, p: { ty: -0.14 }, hy: -0.85, hp: 0 },
    { t: 0.84, p: { ty: -0.15 }, hy: -0.9, hp: 0.08 },
    { t: 1, p: {} },
  ],
  // shrug and roll the shoulders, a crick of the neck
  shoulders: [
    { t: 0, p: {} },
    { t: 0.22, p: { crouch: -0.03, sz: -0.32, lz: 0.42, tp: -0.07, sx: 0.1, lx: 0.1 }, hr: 0.22, hp: -0.05 },
    { t: 0.45, p: { crouch: 0.012, sz: -0.06, lz: 0.08, tp: 0.07, sx: -0.15, lx: -0.15 }, hr: -0.28, hp: 0.12 },
    { t: 0.68, p: { crouch: -0.02, sz: -0.26, lz: 0.36, tp: -0.03 }, hr: 0.12 },
    { t: 1, p: {} },
  ],
  // arms up over the head, back arched, up on the toes
  stretch: [
    { t: 0, p: {} },
    {
      t: 0.3,
      p: {
        sx: -2.85,
        sy: 0.1,
        sz: 0.18,
        el: -0.55,
        wr: 0.3,
        lx: -2.85,
        ly: -0.1,
        lz: -0.18,
        lel: -0.55,
        tp: -0.2,
        ty: 0,
        hy: 0,
        crouch: -0.045,
        stance: 0.25,
      },
      hp: -0.35,
    },
    {
      t: 0.62,
      p: {
        sx: -2.95,
        sz: 0.1,
        el: -0.35,
        lx: -2.95,
        lz: -0.1,
        lel: -0.35,
        tp: -0.24,
        ty: 0,
        hy: 0,
        crouch: -0.05,
        stance: 0.25,
      },
      hp: -0.42,
      hr: 0.1,
    },
    { t: 1, p: {} },
  ],
  // lift the blade to eye level, turn it to catch the light, check the edge
  sword: [
    { t: 0, p: {} },
    {
      t: 0.24,
      p: { sx: -1.0, sy: 0.55, sz: -0.05, el: -1.95, wr: 1.55, wt: 0, ty: 0.05, tp: 0.02 },
      hy: -0.3,
      hp: -0.12,
    },
    { t: 0.5, p: { sx: -1.05, sy: 0.6, el: -1.95, wr: 1.5, wt: 1.1 }, hy: -0.32, hp: -0.18, hr: 0.12 },
    { t: 0.72, p: { sx: -1.0, sy: 0.55, el: -1.9, wr: 1.6, wt: -0.6 }, hy: -0.28, hp: -0.1 },
    { t: 1, p: {} },
  ],
  // shift the weight, swap the lead foot
  shift: [
    { t: 0, p: {} },
    { t: 0.3, p: { hy: -0.15, ty: -0.12, tr: 0.05, crouch: 0.02 }, hr: -0.08 },
    { t: 0.75, p: { hy: -0.18, ty: -0.1, tr: 0.06, crouch: 0.015 }, hy: 0.3 },
    { t: 1, p: {} },
  ],
};
const FIDGET_LEN = { look: 3.6, shoulders: 2.4, stretch: 3.2, sword: 3.4, shift: 3.0 };
const POSE_KEYS = Object.keys(ZERO) as (keyof Pose)[];
const MOUTH_Y = 0.11;

/** Riding seat: pelvis just above the saddle, thighs forward and out round the barrel, heels down. */
const SEAT = { hip: 0.09, thigh: -0.82, spread: 0.7, knee: 1.4, shinIn: 0.6, foot: -0.5 };

const THIGH = 0.42,
  SHIN = 0.4,
  ANKLE = 0.081,
  REST_HIP = 0.9;

export class Humanoid {
  root = new THREE.Group();
  readonly rig: Rig;
  shield: THREE.Group | null = null;
  private shieldMesh: THREE.Group | null = null;
  staffOrb: THREE.Mesh | null = null;
  private blockW = 0;
  sword: THREE.Group | null = null;
  blade: THREE.Mesh | null = null;
  /** The longsword's merged parts (grip, gold trim, blade, gems, ember edge), when it has one. */
  swordParts: Record<'grip' | 'trim' | 'blade' | 'gem' | 'edge', THREE.Mesh> | null = null;
  private swordPalette: SwordPalette = IRON;
  bladeTip = new THREE.Object3D();
  bladeBase = new THREE.Object3D();
  materials: THREE.MeshStandardMaterial[] = [];
  private cape: THREE.Group | null = null;
  /** The cape's spring pivot (its cloth is the first child), for gear that rides on it. */
  get capePivot() {
    return this.cape;
  }
  /** The shield's face-holder and its paint / rim / gold materials (knights). */
  shieldParts: {
    holder: THREE.Group;
    face: THREE.MeshStandardMaterial;
    rim: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
  } | null = null;
  private glowMat: THREE.MeshBasicMaterial | null = null;
  private phase = Math.random();
  private pose: Pose = { ...IDLE_POSE };
  private t = Math.random() * 10;
  private spd = 0;
  private hipY = REST_HIP;
  private lastYaw = 0;
  private turn = 0;
  private headYaw = 0;
  private glance = 0;
  private glanceT = 2;
  private blinkT = 1 + Math.random() * 3;
  /** Called at the end of update() when a foot plants: 0 right, 1 left; weight 0..1. */
  stepHook: ((foot: 0 | 1, weight: number) => void) | null = null;
  style: GaitStyle = { stoop: 0, swing: 1, bounce: 1, cadence: 1 };
  private planted = [true, true];
  private stepW = [0, 0];
  private prevSp = 0;
  private acc = 0;
  private lean = 0;
  private leanV = 0;
  private exert = 0;
  private breathT = Math.random() * 10;
  private headPitch = 0;
  private fid: { keys: FKey[]; t: number; dur: number } | null = null;
  private fidT = 5 + Math.random() * 5;
  private fidLast = '';
  private fidH = [0, 0, 0];
  private capeV = 0;
  private capeZ = 0;
  private capeZV = 0;
  private plumeX = 0;
  private plumeXV = 0;
  private plumeZ = 0;
  private plumeZV = 0;
  private swayX = 0;
  private swayV = 0;
  private prevHip = REST_HIP;
  private mouthOpen = 0;
  private speakT = 0;
  private waveT = 0;
  private stowed = false;
  private swimBob = 0;

  constructor(
    public look: Look,
    public scale = 1,
  ) {
    const L = look;
    const wide = L.bulky ? 1.45 : L.bony ? 0.85 : 1;
    const B = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
      const b = new THREE.Bone();
      b.position.set(x, y, z);
      parent.add(b);
      return b;
    };
    const body = B(this.root, 0, REST_HIP, 0);
    const hips = B(body);
    const torso = B(hips);
    const neck = B(torso, 0, 0.6, 0);
    const head = B(neck, 0, 0.06, 0);
    const eyes = B(head, 0, 0.215, 0.17);
    const mouth = B(head, 0, MOUTH_Y, 0.17);
    const plume = B(head, 0, 0.46, -0.06);
    const armR = B(torso, -0.27 * wide, 0.53, 0);
    const armL = B(torso, 0.27 * wide, 0.53, 0);
    armR.rotation.order = armL.rotation.order = 'YXZ';
    const elbowR = B(armR, 0, -0.34, 0),
      elbowL = B(armL, 0, -0.34, 0);
    const handR = B(elbowR, 0, -0.33, 0),
      handL = B(elbowL, 0, -0.33, 0);
    const legR = B(hips, -0.1 * wide, 0, 0),
      legL = B(hips, 0.1 * wide, 0, 0);
    const kneeR = B(legR, 0, -THIGH, 0),
      kneeL = B(legL, 0, -THIGH, 0);
    const footR = B(kneeR, 0, -SHIN, 0),
      footL = B(kneeL, 0, -SHIN, 0);
    this.rig = {
      root: this.root,
      body,
      hips,
      torso,
      neck,
      head,
      eyes,
      mouth,
      plume,
      armR,
      armL,
      elbowR,
      elbowL,
      handR,
      handL,
      legR,
      legL,
      kneeR,
      kneeL,
      footR,
      footL,
    };

    const built = buildBody(L, this.rig);
    this.materials = built.materials;
    this.cape = built.cape;
    this.glowMat = built.glow;
    for (const m of this.materials) {
      m.userData.baseE = 0x000000;
      m.userData.baseI = 0;
    }

    if (L.sword === 'iron' || L.sword === 'rusty') this.buildSword(L.sword === 'rusty');
    else if (L.sword === 'staff') this.buildStaff();
    else if (L.sword === 'bow') this.buildBow();
    if (L.shield !== undefined) this.buildShield(L.shield, L.shieldRim ?? 0x9aa4b0, !!L.bony);
    this.root.scale.setScalar(scale);
  }

  /**
   * Silhouette that shows through anything standing between the camera and this character.
   * Each mesh gets a child twin drawn only where it is hidden (depth test inverted). The stencil keeps
   * the silhouette off the character's own visible pixels and stops overlapping parts stacking up.
   */
  enableXray(color = new THREE.Color(1.0, 0.7, 0.36), opacity = 0.42) {
    const xmat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      depthFunc: THREE.GreaterDepth,
      fog: false,
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: THREE.EqualStencilFunc,
      stencilFail: THREE.KeepStencilOp,
      stencilZFail: THREE.KeepStencilOp,
      stencilZPass: THREE.IncrementStencilOp,
    });
    const meshes: THREE.Mesh[] = [];
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !Array.isArray(m.material) && !m.userData.xray) meshes.push(m);
    });
    for (const m of meshes) {
      const mat = m.material as THREE.Material;
      if ((mat as THREE.MeshBasicMaterial).transparent || (mat as THREE.Material).blending === THREE.AdditiveBlending)
        continue; // glows, trails
      // the character's own pixels mark the stencil so the silhouette never draws over them
      mat.stencilWrite = true;
      mat.stencilRef = 1;
      mat.stencilFunc = THREE.AlwaysStencilFunc;
      mat.stencilZPass = THREE.ReplaceStencilOp;
      let twin: THREE.Mesh;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = m as THREE.SkinnedMesh;
        const t = new THREE.SkinnedMesh(sm.geometry, xmat);
        t.bindMode = sm.bindMode;
        t.bind(sm.skeleton, sm.bindMatrix);
        twin = t;
      } else twin = new THREE.Mesh(m.geometry, xmat);
      twin.userData.xray = true;
      twin.renderOrder = 20;
      twin.frustumCulled = false;
      twin.castShadow = twin.receiveShadow = false;
      m.add(twin);
    }
  }

  /**
   * Skin and metal in ONE skinned draw call (a per-vertex palette material keeps both looks), for NPCs and
   * enemies. Not for the knight: gear.ts rebuilds and player.ts re-tints the metal mesh on its own. Hit flashes
   * and fades still work: the palette material takes the matte and metal materials' place in `materials`.
   */
  mergeSkin() {
    const [matte, metal] = this.materials;
    if (!matte || !metal || matte.transparent || metal.transparent || matte.flatShading) return;
    const parts = this.root.children.filter(
      (c) =>
        (c as THREE.SkinnedMesh).isSkinnedMesh &&
        ((c as THREE.SkinnedMesh).material === matte || (c as THREE.SkinnedMesh).material === metal),
    ) as THREE.SkinnedMesh[];
    if (parts.length < 2) return;
    const pal = paletteMaterial(THREE.FrontSide, false);
    pal.userData.baseE = 0x000000;
    pal.userData.baseI = 0;
    const geo = mergeGeometries(
      parts.map((m) => paletteAttrs(m.geometry.clone(), m.material as THREE.MeshStandardMaterial, true)),
    )!;
    const mesh = new THREE.SkinnedMesh(geo, pal);
    mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    mesh.bind(parts[0].skeleton, parts[0].bindMatrix);
    mesh.boundingSphere = parts[0].boundingSphere!.clone();
    for (const m of parts) {
      this.root.remove(m);
      m.geometry.dispose();
    }
    this.materials = [pal, ...this.materials.slice(2)];
  }

  /** Longsword: tapered diamond-section blade with a fuller, curved guard, wrapped grip, pommel. One mesh per material. */
  private buildSword(rusty: boolean) {
    const s = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({
      color: rusty ? 0x8a7a6a : 0xdfe6ee,
      metalness: 0.9,
      roughness: rusty ? 0.7 : 0.2,
      flatShading: true,
    });
    const trim = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.85, roughness: rusty ? 0.6 : 0.3 });
    const grip = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    addRim(metal, 0.25);
    const mesh = (mat: THREE.Material) => {
      const m = new THREE.Mesh(emptyGeometry(), mat);
      m.castShadow = true;
      s.add(m);
      return m;
    };
    this.swordParts = {
      grip: mesh(grip),
      trim: mesh(trim),
      blade: mesh(metal),
      // gems and the ember edge only appear on a honed blade (the player's)
      gem: mesh(
        new THREE.MeshStandardMaterial({
          color: 0x6a1208,
          emissive: 0xff4a12,
          emissiveIntensity: 0.9,
          metalness: 0.3,
          roughness: 0.12,
          flatShading: true,
        }),
      ),
      edge: mesh(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(2.4, 0.8, 0.2),
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      ),
    };
    this.swordParts.edge.castShadow = false;
    this.swordParts.gem.castShadow = false;
    this.blade = this.swordParts.blade;
    this.swordPalette = rusty ? RUSTY : IRON;
    s.add(this.bladeBase, this.bladeTip);
    s.position.set(0, -0.055, 0.02);
    this.rig.handR.add(s);
    this.sword = s;
    this.reforgeSword(0);
  }

  /** Re-forge the held longsword at a hone tier (0..4): new geometry in the same meshes, so x-ray twins and materials carry over. */
  reforgeSword(tier: number) {
    const parts = this.swordParts;
    if (!parts) return;
    const f = forgeSword(tier, this.swordPalette);
    for (const k of ['grip', 'trim', 'blade', 'gem', 'edge'] as const) swapGeometry(parts[k], f[k]);
    this.bladeBase.position.z = 0.25;
    this.bladeTip.position.z = f.tip - 0.04;
  }

  /** Gnarled mage staff with a claw holding a glowing orb. Held through the fist like a sword. */
  private buildStaff() {
    const s = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.9 });
    const bone = new THREE.MeshStandardMaterial({ color: 0xd8ceb4, roughness: 0.7 });
    const shaft = new THREE.CylinderGeometry(0.02, 0.026, 1.75, 7, 6);
    const pos = shaft.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setX(i, pos.getX(i) + Math.sin(y * 7) * 0.008);
      pos.setZ(i, pos.getZ(i) + Math.cos(y * 5) * 0.008);
    }
    shaft.computeVertexNormals();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, y: number) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.y = y;
      mesh.castShadow = true;
      s.add(mesh);
      return mesh;
    };
    add(shaft, wood, 0.05);
    for (const y of [-0.55, 0.45, 0.78]) add(new THREE.TorusGeometry(0.03, 0.009, 5, 10).rotateX(Math.PI / 2), bone, y);
    // claw prongs curling around the orb
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const p = add(new THREE.ConeGeometry(0.018, 0.26, 5), bone, 1.02);
      p.position.x = Math.cos(a) * 0.06;
      p.position.z = Math.sin(a) * 0.06;
      p.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    }
    const orbColor = new THREE.Color(this.look.eyes ?? 0xff6a1a).multiplyScalar(3.2);
    this.staffOrb = add(
      new THREE.IcosahedronGeometry(0.075, 1),
      new THREE.MeshBasicMaterial({ color: orbColor, toneMapped: false }),
      1.05,
    );
    add(
      new THREE.IcosahedronGeometry(0.11, 1),
      new THREE.MeshBasicMaterial({
        color: orbColor.clone().multiplyScalar(0.25),
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        toneMapped: false,
      }),
      1.05,
    ).castShadow = false;
    mergeByMaterial(s, (m) => m === this.staffOrb); // the bone rings and claw prongs: one draw call
    // staff runs through the fist: rotate so local +Y (the head) points along the grip axis (+Z)
    s.rotation.x = Math.PI / 2;
    s.position.set(0, -0.06, 0.0);
    this.rig.handR.add(s);
    this.sword = s;
  }

  /** Recurve bow in the left fist, limbs along the grip axis. */
  private buildBow() {
    const s = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 });
    const R = 0.72;
    const arc = new THREE.TorusGeometry(R, 0.02, 5, 20, 1.6).rotateZ(-0.8).translate(-R, 0, 0);
    const basis = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(-1, 0, 0),
    );
    arc.applyMatrix4(basis);
    const limb = new THREE.Mesh(arc, wood);
    limb.castShadow = true;
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.14, 6).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x2a1a10 }),
    );
    const string = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 2 * R * Math.sin(0.8), 3).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xd8d0c0 }),
    );
    string.position.y = R * (1 - Math.cos(0.8));
    s.add(limb, grip, string);
    s.position.set(0, -0.06, 0);
    this.rig.handL.add(s);
    this.sword = s;
  }

  /** Heater shield (knights) or a round plank shield (skeletons), strapped to the left forearm. */
  private buildShield(paint: number, rimColor: number, round: boolean) {
    const pivot = new THREE.Group();
    const holder = new THREE.Group();
    const face = new THREE.MeshStandardMaterial({
      color: paint,
      roughness: round ? 0.9 : 0.55,
      metalness: round ? 0 : 0.1,
    });
    const rim = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.85, roughness: 0.35 });
    const gold = new THREE.MeshStandardMaterial({ color: round ? 0x6a5a40 : 0xd4af37, metalness: 0.9, roughness: 0.3 });
    addRim(face, 0.2);
    addRim(rim, 0.3);
    const bend = (g: THREE.BufferGeometry, k: number) => {
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getX(i) * p.getX(i));
      g.computeVertexNormals();
      return g;
    };
    // all parts are built facing +Z, point down -Y, then turned so the face looks along -Z and the point along -X
    const orient = (g: THREE.BufferGeometry) => g.rotateZ(-Math.PI / 2).rotateX(Math.PI);
    const parts: [THREE.BufferGeometry, THREE.Material][] = [];
    if (!round) {
      const heater = (w: number, top: number, bottom: number) => {
        const sh = new THREE.Shape();
        sh.moveTo(-w, top);
        sh.lineTo(w, top);
        sh.lineTo(w, top * 0.1);
        sh.quadraticCurveTo(w * 0.95, bottom * 0.55, 0, bottom);
        sh.quadraticCurveTo(-w * 0.95, bottom * 0.55, -w, top * 0.1);
        sh.closePath();
        return sh;
      };
      const ext = (sh: THREE.Shape, depth: number) =>
        new THREE.ExtrudeGeometry(sh, {
          depth,
          bevelEnabled: true,
          bevelSize: 0.008,
          bevelThickness: 0.008,
          bevelSegments: 1,
          curveSegments: 10,
        });
      parts.push([bend(ext(heater(0.27, 0.34, -0.42), 0.02).translate(0, 0, -0.01), 0.9), rim]);
      parts.push([bend(ext(heater(0.245, 0.315, -0.39), 0.02).translate(0, 0, 0.012), 0.9), face]);
      // gold chevron and a sunburst boss
      const chev = new THREE.Shape();
      chev.moveTo(-0.245, -0.02);
      chev.lineTo(0, 0.16);
      chev.lineTo(0.245, -0.02);
      chev.lineTo(0.245, -0.09);
      chev.lineTo(0, 0.08);
      chev.lineTo(-0.245, -0.09);
      chev.closePath();
      parts.push([
        bend(new THREE.ExtrudeGeometry(chev, { depth: 0.006, bevelEnabled: false }).translate(0, 0, 0.034), 0.9),
        gold,
      ]);
      const sun = new THREE.Shape();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2,
          r = i % 2 ? 0.05 : 0.095;
        if (i === 0) sun.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else sun.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      parts.push([
        bend(new THREE.ExtrudeGeometry(sun, { depth: 0.008, bevelEnabled: false }).translate(0, -0.15, 0.036), 0.9),
        gold,
      ]);
      parts.push([
        new THREE.SphereGeometry(0.04, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2)
          .rotateX(Math.PI / 2)
          .translate(0, -0.15, 0.04),
        rim,
      ]);
      for (let i = 0; i < 6; i++) {
        const x = i < 3 ? -0.2 : 0.2,
          y = [0.28, 0.08, -0.14][i % 3];
        parts.push([
          new THREE.SphereGeometry(0.012, 6, 4).translate(x * (i % 3 === 2 ? 0.75 : 1), y, 0.035 - 0.9 * x * x),
          rim,
        ]);
      }
    } else {
      parts.push([new THREE.CylinderGeometry(0.33, 0.33, 0.035, 20).rotateX(Math.PI / 2), face]);
      parts.push([new THREE.TorusGeometry(0.33, 0.02, 5, 24), rim]);
      const plank = new THREE.MeshStandardMaterial({ color: new THREE.Color(paint).multiplyScalar(0.6), roughness: 1 });
      for (const x of [-0.14, 0, 0.14])
        parts.push([new THREE.BoxGeometry(0.012, 0.62 - Math.abs(x) * 0.8, 0.04), plank]);
      parts.push([
        new THREE.SphereGeometry(0.07, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2)
          .rotateX(Math.PI / 2)
          .translate(0, 0, 0.015),
        rim,
      ]);
    }
    for (const [g, m] of parts) {
      const mesh = new THREE.Mesh(orient(g), m);
      mesh.castShadow = true;
      holder.add(mesh);
    }
    mergeByMaterial(holder); // one draw call per material (rim, face, gold), not one per rivet
    holder.position.set(0, -0.17, -0.07);
    pivot.add(holder);
    this.rig.elbowL.add(pivot);
    this.shield = pivot;
    this.shieldMesh = holder;
    this.shieldParts = { holder, face, rim, gold };
    this.materials.push(face);
  }

  get head() {
    return this.rig.head;
  }

  /**
   * Sling the longsword across the back (along the baldric, hilt over the right shoulder) or put it back in the
   * hand. Swimming stows it. Only for the knight's longsword; staffs and bows stay put.
   */
  stowSword(on: boolean) {
    if (!this.sword || !this.swordParts || on === this.stowed) return;
    this.stowed = on;
    if (on) {
      this.rig.torso.add(this.sword);
      this.sword.position.set(-0.17, 0.5, -0.27);
      this.sword.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(0.42, -0.9, -0.08).normalize(),
      );
    } else {
      this.rig.handR.add(this.sword);
      this.sword.position.set(0, -0.055, 0.02);
      this.sword.rotation.set(0, 0, 0);
    }
  }
  get swordStowed() {
    return this.stowed;
  }

  /** Spectral look: translucent and softly glowing (wraiths). */
  ghostly(color: number, opacity = 0.55) {
    for (const m of this.materials) {
      m.transparent = true;
      m.opacity = opacity;
      m.depthWrite = false;
      m.userData.baseE = new THREE.Color(color);
      m.userData.baseI = 0.8;
      m.emissive.set(color);
      m.emissiveIntensity = 0.8;
    }
    this.root.traverse((o) => {
      o.castShadow = false;
    });
  }

  /** Dim or light up glowing eyes/runes (dormant golem). */
  setGlow(k: number) {
    this.glowMat?.color.setScalar(3.5 * k);
  }

  /** Flash every part (white when hit, red when charging an attack). */
  flash(color: number, amount: number) {
    for (const m of this.materials) {
      if (amount > 0) {
        m.emissive.set(color);
        m.emissiveIntensity = amount;
      } else {
        m.emissive.set(m.userData.baseE);
        m.emissiveIntensity = m.userData.baseI;
      }
    }
  }

  /** Two-bone leg IK in the walking plane: place the ankle at (z forward, y up) relative to the hip. */
  private legIK(leg: THREE.Bone, knee: THREE.Bone, foot: THREE.Bone, z: number, y: number, pitch: number) {
    const d = clamp(Math.hypot(z, y), 0.2, THIGH + SHIN - 1e-4);
    const alpha = Math.atan2(z, -y);
    const beta = Math.acos(clamp((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d), -1, 1));
    const bend = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN), -1, 1));
    leg.rotation.set(-(alpha + beta), 0, 0);
    knee.rotation.x = bend;
    foot.rotation.x = pitch - leg.rotation.x - bend;
  }

  /** Blend the whole body toward the swimming pose by w (after the land pose is built, so it overrides it). */
  private swimPose(w: number, u: number, m: number, dt: number) {
    const r = this.rig;
    const L = (a: number, b: number) => lerp(a, b, w);
    sampleKeys(SWIM_ARM, u, _arm);
    sampleKeys(SWIM_LEG, u, _leg);
    // treading water: forearms sculling side to side in front, an easy alternating eggbeater kick
    const tt = this.t * 3.1;
    const tread = { sx: -0.95 + Math.sin(tt) * 0.12, sz: -0.55 + Math.sin(tt) * 0.3, el: -0.95 };
    const arm = { sx: lerp(tread.sx, _arm.sx, m), sz: lerp(tread.sz, _arm.sz, m), el: lerp(tread.el, _arm.el, m) };
    // the chest lifts to breathe as the hands sweep in, and lies flat again in the glide
    const lift = Math.sin(clamp((u - 0.25) / 0.45, 0, 1) * Math.PI);
    const pitch = lerp(0.28, 0.86 - lift * 0.24, m);
    this.swimBob = lerp(this.swimBob, (lift * 0.07 - 0.02) * m, damp(8, dt));
    r.body.position.set(
      L(r.body.position.x, 0),
      L(r.body.position.y, REST_HIP + this.swimBob),
      L(r.body.position.z, -0.15 * m),
    );
    r.body.rotation.set(
      L(r.body.rotation.x, pitch),
      r.body.rotation.y * (1 - w),
      r.body.rotation.z * (1 - w) + Math.sin(this.t * 1.3) * 0.03 * w,
    );
    r.hips.rotation.set(L(r.hips.rotation.x, 0), r.hips.rotation.y * (1 - w), r.hips.rotation.z * (1 - w));
    r.torso.rotation.set(
      L(r.torso.rotation.x, 0.04 - lift * 0.08 * m),
      r.torso.rotation.y * (1 - w),
      r.torso.rotation.z * (1 - w),
    );
    // head up, eyes on where you're going: undo the body's pitch
    r.neck.rotation.x = L(r.neck.rotation.x, -pitch * 0.5);
    r.head.rotation.x = L(r.head.rotation.x, -pitch * 0.45 + 0.05);
    r.armR.rotation.set(L(r.armR.rotation.x, arm.sx), L(r.armR.rotation.y, 0), L(r.armR.rotation.z, arm.sz));
    r.armL.rotation.set(L(r.armL.rotation.x, arm.sx), L(r.armL.rotation.y, 0), L(r.armL.rotation.z, -arm.sz));
    r.elbowR.rotation.x = L(r.elbowR.rotation.x, arm.el);
    r.elbowL.rotation.x = L(r.elbowL.rotation.x, arm.el);
    r.handR.rotation.set(L(r.handR.rotation.x, 0.15), L(r.handR.rotation.y, 0), 0);
    const legs = [
      [r.legR, r.kneeR, r.footR, -1, 0],
      [r.legL, r.kneeL, r.footL, 1, Math.PI],
    ] as const;
    for (const [leg, knee, foot, sd, off] of legs) {
      const e = Math.sin(this.t * 4.2 + off);
      const lx = lerp(-0.45 + e * 0.3, _leg.x, m),
        lz = lerp(0.22, _leg.z, m),
        kn = lerp(1.1 + e * 0.45, _leg.k, m),
        fp = lerp(0.1, _leg.f, m);
      leg.rotation.set(L(leg.rotation.x, lx), leg.rotation.y * (1 - w), L(leg.rotation.z, sd * lz));
      knee.rotation.x = L(knee.rotation.x, kn);
      foot.rotation.x = L(foot.rotation.x, fp);
    }
    this.hipY = r.body.position.y;
  }

  /** Pick and play an idle fidget (look around, roll shoulders, stretch, check the blade, shift weight). */
  private pickFidget() {
    const armed = this.look.sword === 'iron' || this.look.sword === 'rusty';
    const names = (
      ['look', 'shoulders', 'stretch', 'shift', ...(armed ? ['sword', 'sword'] : [])] as (keyof typeof FIDGETS)[]
    ).filter((n) => n !== this.fidLast);
    const n = names[Math.floor(Math.random() * names.length)];
    this.fidLast = n;
    this.fid = { keys: FIDGETS[n], t: 0, dur: FIDGET_LEN[n] * (0.9 + Math.random() * 0.25) };
  }

  /** Fidget pose at progress u over the base pose (missing channels = base); head offsets into fidH. */
  private sampleFidget(keys: FKey[], u: number, base: Pose): Pose {
    let i = 1;
    while (i < keys.length - 1 && u > keys[i].t) i++;
    const a = keys[i - 1],
      b = keys[i];
    const k = EASE.io(clamp((u - a.t) / (b.t - a.t), 0, 1));
    const out = { ...base };
    for (const key of POSE_KEYS) out[key] = lerp(a.p[key] ?? base[key], b.p[key] ?? base[key], k);
    this.fidH[0] = lerp(a.hy ?? 0, b.hy ?? 0, k);
    this.fidH[1] = lerp(a.hp ?? 0, b.hp ?? 0, k);
    this.fidH[2] = lerp(a.hr ?? 0, b.hr ?? 0, k);
    return out;
  }

  update(dt: number, s: AnimState) {
    const r = this.rig;
    this.t += dt;
    // during attacks the body lunges as one piece: don't break into a run cycle
    const actW = s.action && s.actionWeight ? s.actionWeight : 0;
    const sp = (this.spd = lerp(this.spd, (s.speed / this.scale) * (1 - actW * 0.8), damp(10, dt)));
    const gw = clamp(sp / 0.7, 0, 1); // how much we're walking vs standing
    const run = clamp((sp - 3.2) / 4, 0, 1);
    const st = this.style;
    const limp = s.limp ?? 0;
    const sitK = s.dead === undefined && s.roll === undefined ? (s.sit ?? 0) : 0;
    // acceleration (smoothed speed): drives the start / stop lean and the cape's inertia
    this.acc = lerp(this.acc, (sp - this.prevSp) / Math.max(dt, 1e-4), damp(14, dt));
    this.prevSp = sp;
    // out of breath after a run: deeper, faster breathing that slowly calms
    this.exert = clamp(this.exert + (run > 0.5 ? dt * 0.09 : -dt * 0.045), 0, 1);

    // --- Gait timing: stride length matches speed, so planted feet never slide ---
    // Runners don't take faster tiny steps: cadence stays ~3 steps/s and the extra
    // distance is covered in the air, so shorten ground contact instead.
    let T = lerp(0.74, 0.62, clamp((sp - 1.5) / 7.5, 0, 1)) / st.cadence;
    let duty = lerp(0.58, 0.32, clamp((sp - 1.5) / 4, 0, 1)); // fraction of the cycle a foot is on the ground
    const rMax = 0.4 + run * 0.16;
    if ((sp * duty * T) / 2 > rMax) duty = Math.max(0.2, (2 * rMax) / (sp * T));
    let R = (sp * duty * T) / 2; // half the distance a foot travels while planted
    if (R > rMax) {
      T *= rMax / R;
      R = rMax;
    }
    if (sp > 0.03) this.phase = (this.phase + dt / T) % 1;

    // turning lean
    const yawNow = this.root.rotation.y;
    this.turn = lerp(this.turn, clamp(angleDelta(this.lastYaw, yawNow) / Math.max(dt, 1e-4), -5, 5), damp(6, dt));
    this.lastYaw = yawNow;

    // feet along the gait cycle (index 0 = right, 1 = left half a cycle later)
    const feet = [0, 0.5].map((off) => {
      const p = (this.phase + off) % 1;
      if (p < duty) {
        const u = p / duty;
        const toe = Math.max(0, (u - 0.7) / 0.3) * 0.45 * gw; // heel peels off at the end of the step
        return { z: R * (1 - 2 * u), lift: toe * 0.1, pitch: toe, planted: true };
      }
      const u = (p - duty) / (1 - duty);
      const e = u * u * (3 - 2 * u);
      const liftH = (0.1 + run * 0.32) * Math.min(1, sp / 0.9);
      // running: the heel kicks up early, then the knee drives forward
      const lu = Math.pow(u, lerp(1, 0.65, run));
      return {
        z: -R + 2 * R * e,
        lift: Math.sin(Math.PI * lu) * liftH,
        pitch: lerp(0.5 + run * 0.4, -0.25, Math.min(1, u * 1.3)) * gw,
        planted: false,
      };
    });
    const swingN = R > 0.01 ? (feet[1].z - feet[0].z) / (2 * R) : 0; // +1 when the left foot is forward
    // foot plants: queued, fired once the bones are posed
    const canStep =
      this.stepHook &&
      s.grounded &&
      gw > 0.35 &&
      s.roll === undefined &&
      s.dead === undefined &&
      (s.seated ?? 0) < 0.5 &&
      sitK < 0.5;
    for (let i = 0; i < 2; i++) {
      this.stepW[i] = canStep && feet[i].planted && !this.planted[i] ? clamp(0.22 + sp * 0.085, 0.22, 1) : 0;
      this.planted[i] = feet[i].planted;
    }

    // --- Upper-body target pose ---
    const armAmp = lerp(0.42, 0.95, run) * gw * st.swing;
    const relaxed: Pose = {
      ...ZERO,
      sx: -swingN * armAmp + 0.05 - run * 0.15,
      sz: -0.12 - run * 0.06,
      el: -0.2 - run * 1.2 - Math.max(0, swingN) * 0.35 * gw,
      wr: 0.15,
      lx: swingN * armAmp + 0.05 - run * 0.15,
      lz: 0.12 + run * 0.06,
      lel: -0.2 - run * 1.2 - Math.max(0, -swingN) * 0.35 * gw,
      ty: swingN * (0.12 + run * 0.08) * gw,
      tp: 0.03 + run * 0.17 + gw * 0.04 + st.stoop + (s.sprint ?? 0) * 0.1,
      hy: -swingN * (0.16 + run * 0.06) * gw,
      crouch: run * 0.04,
    };
    const armed = this.look.sword === 'iron' || this.look.sword === 'rusty' || this.look.sword === 'staff';
    const blade = this.look.sword === 'iron' || this.look.sword === 'rusty';
    if (blade && !s.combat) {
      // at ease: the blade carried low, tip angled to the ground, the sword arm swinging less
      relaxed.sx = -swingN * armAmp * 0.45 + 0.02 - run * 0.2;
      relaxed.el = -0.32 - run * 1.1;
      relaxed.wr = 0.55 - run * 0.2;
      relaxed.sz = -0.18;
    }
    let target: Pose = relaxed;
    if (s.combat && armed) {
      // walking: keep the guard; running: the sword arm pumps with the stride, blade forward and up
      target = {
        ...IDLE_POSE,
        sx: lerp(IDLE_POSE.sx - swingN * armAmp * 0.3, relaxed.sx * 0.75 - 0.25, run),
        sy: lerp(IDLE_POSE.sy, 0.1, run),
        sz: lerp(IDLE_POSE.sz, -0.2, run),
        el: lerp(IDLE_POSE.el, -1.3, run),
        wr: lerp(IDLE_POSE.wr, 0.95, run),
        lx: relaxed.lx,
        lz: relaxed.lz,
        lel: relaxed.lel,
        ty: lerp(IDLE_POSE.ty, relaxed.ty, gw),
        hy: lerp(IDLE_POSE.hy, relaxed.hy, gw),
        tp: IDLE_POSE.tp + run * 0.17 + (s.sprint ?? 0) * 0.1,
        crouch: lerp(IDLE_POSE.crouch * (1 - gw * 0.6), relaxed.crouch, run),
        stance: IDLE_POSE.stance * (1 - gw),
      };
    }
    // shield raised: forearm across the chest, shoulder turned in
    const blockK = s.block ?? 0;
    if (blockK > 0) {
      const b = blockK;
      target = {
        ...target,
        lx: lerp(target.lx, 0.0, b),
        ly: lerp(target.ly, -1.15, b),
        lz: lerp(target.lz, 1.4, b),
        lel: lerp(target.lel, -1.6, b),
        ty: lerp(target.ty, 0.3, b),
        tp: lerp(target.tp, 0.12, b),
        crouch: lerp(target.crouch, 0.13, b),
        stance: lerp(target.stance, 1, b * (1 - gw)),
        sx: lerp(target.sx, -0.6, b),
        sz: lerp(target.sz, -0.35, b),
        el: lerp(target.el, -1.3, b),
        wr: lerp(target.wr, 0.9, b),
      };
    }
    let nod = s.nod ?? 0;
    if (s.talk) {
      // expressive conversation: both hands gesture, head nods
      target = {
        ...target,
        lx: -0.7 + Math.sin(this.t * 2.6) * 0.3,
        ly: -0.3,
        lz: 0.3,
        lel: -1.1 + Math.sin(this.t * 3.1) * 0.25,
        tp: target.tp + Math.sin(this.t * 1.3) * 0.04,
        ty: Math.sin(this.t * 0.9) * 0.1,
      };
      if (!this.sword)
        target = {
          ...target,
          sx: -0.45 + Math.sin(this.t * 2.1 + 1.3) * 0.3,
          sy: 0.25,
          sz: -0.3,
          el: -1.2 + Math.sin(this.t * 2.7) * 0.2,
        };
      nod += Math.sin(this.t * 4.2) * 0.06;
    }
    // sitting: hands resting on the thighs (talkers keep gesturing)
    if (sitK > 0) {
      const k = sitK * (s.talk ? 0.35 : 1);
      target = {
        ...target,
        sx: lerp(target.sx, -0.85, k),
        sy: lerp(target.sy, 0.2, k),
        sz: lerp(target.sz, -0.05, k),
        el: lerp(target.el, -0.75, k),
        lx: lerp(target.lx, -0.85, sitK),
        ly: lerp(target.ly, -0.2, sitK),
        lz: lerp(target.lz, 0.05, sitK),
        lel: lerp(target.lel, -0.75, sitK),
        tp: lerp(target.tp, 0.06 + st.stoop, sitK),
        hy: target.hy * (1 - sitK),
        crouch: target.crouch * (1 - sitK),
        stance: target.stance * (1 - sitK),
      };
    }
    // a wave hello: the free hand up, the forearm swaying
    const waveK = s.wave ?? 0;
    if (waveK > 0) {
      this.waveT += dt;
      const osc = Math.sin(this.waveT * 11);
      if (this.sword)
        target = {
          ...target,
          lx: lerp(target.lx, -2.65, waveK),
          ly: lerp(target.ly, -0.1, waveK),
          lz: lerp(target.lz, 0.35 - osc * 0.22, waveK),
          lel: lerp(target.lel, -0.55 + osc * 0.3, waveK),
          tr: target.tr + 0.05 * waveK,
        };
      else
        target = {
          ...target,
          sx: lerp(target.sx, -2.65, waveK),
          sy: lerp(target.sy, 0.1, waveK),
          sz: lerp(target.sz, -0.35 + osc * 0.22, waveK),
          el: lerp(target.el, -0.55 + osc * 0.3, waveK),
          wr: lerp(target.wr, 0, waveK),
          tr: target.tr - 0.05 * waveK,
        };
    } else this.waveT = 0;
    // badly hurt: the free hand clutches the ribs, shoulders hunched
    if (limp > 0) {
      const k = limp * (1 - actW) * (1 - blockK) * (1 - waveK);
      target = {
        ...target,
        lx: lerp(target.lx, -0.5, k),
        ly: lerp(target.ly, -0.55, k),
        lz: lerp(target.lz, -0.12, k),
        lel: lerp(target.lel, -1.8, k),
        tp: target.tp + 0.13 * limp,
        tr: target.tr + 0.06 * limp,
        crouch: target.crouch + 0.02 * limp,
      };
      nod += 0.1 * limp * (1 - gw * 0.5);
    }

    // --- Idle fidgets: after standing still a while, do something small and human ---
    const idleOk =
      !!s.fidget &&
      gw < 0.05 &&
      !actW &&
      !s.talk &&
      !blockK &&
      !s.hurt &&
      !waveK &&
      s.grounded &&
      s.dead === undefined &&
      s.roll === undefined;
    this.fidH[0] = this.fidH[1] = this.fidH[2] = 0;
    if (!idleOk) {
      this.fid = null;
      this.fidT = Math.max(this.fidT, 4 + Math.random() * 3);
    } else if (this.fid) {
      this.fid.t += dt;
      const u = this.fid.t / this.fid.dur;
      if (u >= 1) {
        this.fid = null;
        this.fidT = 5 + Math.random() * 7;
      } else target = this.sampleFidget(this.fid.keys, u, target);
    } else if ((this.fidT -= dt) <= 0) this.pickFidget();

    // --- Action overrides ---
    if (s.action && s.actionWeight) {
      const w = s.actionWeight;
      const blended = { ...target };
      for (const key of POSE_KEYS) blended[key] = lerp(target[key], s.action[key], w);
      target = blended;
    }
    if (s.hurt) {
      const h = s.hurt;
      if (s.hurtDir === undefined) {
        target = {
          ...target,
          tp: target.tp - 0.45 * h,
          ty: target.ty + 0.25 * h,
          crouch: target.crouch + 0.06 * h,
          lz: target.lz + 0.4 * h,
          sz: target.sz - 0.4 * h,
        };
        nod -= 0.3 * h;
      } else {
        // flinch away from where the blow came from: rock back from the front, pitch forward from behind,
        // twist and roll away from a side hit; the arms fly out for balance
        const f = Math.cos(s.hurtDir),
          sd = Math.sin(s.hurtDir);
        target = {
          ...target,
          tp: target.tp - (f > 0 ? 0.5 : 0.32) * f * h,
          ty: target.ty + 0.4 * sd * h,
          tr: target.tr + 0.28 * sd * h,
          crouch: target.crouch + 0.08 * h,
          lz: target.lz + 0.45 * h,
          sz: target.sz - 0.45 * h,
          lx: target.lx + 0.25 * h,
          sx: target.sx + 0.2 * h,
        };
        nod -= 0.3 * f * h;
        this.fidH[2] += 0.25 * sd * h;
      }
    }
    if (s.land) target.crouch += 0.26 * s.land; // the knees soak up the landing (target is always a fresh object here)

    // --- Smooth toward the target ---
    const P = this.pose;
    const follow = s.action && s.actionWeight ? damp(32, dt) : s.land ? damp(26, dt) : damp(12, dt);
    for (const key of POSE_KEYS) P[key] = lerp(P[key], target[key], follow);

    // start / stop lean: the chest leans into a start, and on stopping momentum carries it forward
    // past upright before it settles back (an underdamped spring)
    const grounded = s.grounded && s.roll === undefined && s.dead === undefined;
    const leanWant = grounded
      ? clamp(this.acc > 0 ? this.acc * 0.016 : -this.acc * 0.024, 0, 0.2) * (1 - actW) * (1 - sitK)
      : 0;
    this.leanV += ((leanWant - this.lean) * 95 - this.leanV * 10) * dt;
    this.lean += this.leanV * dt;

    this.breathT += dt * (2.1 + this.exert * 3.2 + limp * 1.2);
    const breathe = Math.sin(this.breathT) * (0.018 + this.exert * 0.03 + limp * 0.015);
    r.armR.rotation.set(P.sx, P.sy, P.sz - breathe * 0.4);
    r.elbowR.rotation.x = P.el;
    // a staff is held upright at rest, and swung like a weapon in actions
    const staffBias = this.look.sword === 'staff' ? -1.3 * (1 - actW) : 0;
    r.handR.rotation.set(P.wr + staffBias, P.wt, 0);
    // the hips' bob makes a carried blade and shield bounce a little and settle
    const hipVel = (this.hipY - this.prevHip) / Math.max(dt, 1e-4);
    this.prevHip = this.hipY;
    this.swayV += (-this.swayX * 160 - this.swayV * 9 - clamp(hipVel, -3, 3) * 2.2) * dt;
    this.swayX = clamp(this.swayX + this.swayV * dt, -0.2, 0.2);
    if (blade && this.sword && !this.stowed) this.sword.rotation.x = this.swayX * (1 - actW) * (1 - blockK);
    if (this.shield && this.shieldMesh) {
      this.blockW = lerp(this.blockW, blockK, damp(16, dt));
      // carried flat against the forearm, point down; turned to face forward when blocking
      this.shield.rotation.y = lerp(-Math.PI / 2, 0, this.blockW);
      this.shield.rotation.z = this.swayX * 0.5 * (1 - this.blockW);
      this.shieldMesh.rotation.z = (Math.PI / 2) * (1 - this.blockW);
    }
    r.armL.rotation.set(P.lx + breathe * 0.5, P.ly, P.lz + breathe * 0.4);
    r.elbowL.rotation.x = P.lel;
    r.handL.rotation.set(0.2, 0, 0);

    // pelvis: twist with the stride, drop on the swinging side
    const hipRoll = Math.sin(this.phase * Math.PI * 4) * 0.04 * gw * (1 - run * 0.5);
    r.hips.rotation.set(0, P.hy, hipRoll);
    // head: steady gaze (counter the torso twist), glances, looking at people and things
    if (s.look !== undefined) this.glance = clamp(s.look, -1.25, 1.25);
    else if ((this.glanceT -= dt) < 0) {
      this.glanceT = 2 + Math.random() * 4;
      this.glance = s.combat || gw > 0.5 ? 0 : (Math.random() - 0.5) * 1.0;
    }
    this.headYaw = lerp(this.headYaw, this.glance, damp(4, dt));
    this.headPitch = lerp(this.headPitch, clamp(s.lookPitch ?? 0, -0.5, 0.45), damp(4, dt));
    // the chest turns a little with a big look, so the head isn't doing it all
    const chestLook = this.headYaw * 0.22 * (1 - actW) * (1 - blockK);
    r.torso.rotation.set(P.tp + breathe + this.lean, P.ty - P.hy + chestLook, P.tr - hipRoll * 0.7);

    // blinking (now and then a double blink)
    if ((this.blinkT -= dt) < 0) this.blinkT = Math.random() < 0.15 ? 0.3 : 2 + Math.random() * 4;
    r.eyes.scale.y = this.blinkT < 0.13 ? 0.12 : 1;
    // lips: syllable-like flapping in bursts with little pauses
    let open = 0;
    const speak = s.speak ?? 0;
    if (speak > 0) {
      this.speakT += dt;
      const burst = Math.sin(this.speakT * 2.7) + Math.sin(this.speakT * 1.1 + 2) * 0.6;
      open = burst > -0.5 ? speak * (0.35 + 0.65 * Math.abs(Math.sin(this.speakT * 9.5))) : 0;
      nod += speak * Math.sin(this.speakT * 2.3) * 0.035;
    }
    this.mouthOpen = lerp(this.mouthOpen, open, damp(30, dt));
    r.mouth.position.y = MOUTH_Y - this.mouthOpen * 0.02;

    const fh = this.fidH;
    r.neck.rotation.set(
      -P.tp * 0.45 + nod * 0.5 + this.headPitch * 0.4 - st.stoop * 0.5 + fh[1] * 0.4,
      (this.headYaw + fh[0]) * 0.32 - P.ty * 0.45 - chestLook * 0.5,
      fh[2] * 0.4,
    );
    r.head.rotation.set(
      -P.tp * 0.25 + nod + this.headPitch * 0.6 - st.stoop * 0.3 + fh[1] * 0.6,
      (this.headYaw + fh[0]) * 0.48,
      fh[2] * 0.6 - P.tr * 0.5,
    );

    // --- Legs & hips ---
    const body = r.body;
    if (s.dead !== undefined) {
      const d = Math.min(1, s.dead * 1.6);
      body.rotation.set((-Math.PI / 2) * (d * d), 0, 0);
      body.position.set(0, lerp(REST_HIP, 0.22, d), 0);
      r.legR.rotation.set(lerp(r.legR.rotation.x, 0.2, d), 0, 0);
      r.legL.rotation.set(lerp(r.legL.rotation.x, -0.2, d), 0, 0);
      r.kneeR.rotation.x = r.kneeL.rotation.x = lerp(r.kneeR.rotation.x, 0.1, d);
      r.armR.rotation.set(-2.6 * d, 0, -0.5);
      r.armL.rotation.set(-2.4 * d, 0, 0.5);
      this.hipY = body.position.y;
    } else if (s.roll !== undefined) {
      const k = s.roll;
      body.rotation.set(k * Math.PI * 2, 0, 0);
      body.position.set(0, REST_HIP - Math.sin(k * Math.PI) * 0.45, 0);
      for (const [leg, knee, foot] of [
        [r.legR, r.kneeR, r.footR],
        [r.legL, r.kneeL, r.footL],
      ] as const) {
        leg.rotation.set(-1.4, 0, 0);
        knee.rotation.x = 2.2;
        foot.rotation.x = 0.3;
      }
      r.armR.rotation.set(-1.2, 0, 0);
      r.armL.rotation.set(-1.2, 0, 0);
      r.elbowR.rotation.x = r.elbowL.rotation.x = -1.5;
      r.torso.rotation.x = 0.6;
      this.hipY = body.position.y;
    } else {
      const stance = P.stance * (1 - gw);
      const idleZ = [-0.03 - 0.17 * stance, 0.03 + 0.2 * stance];
      const sway = Math.sin(this.t * 0.8) * 0.012 * (1 - gw); // idle weight shift
      // hips sit as high as the planted feet allow: this creates the natural bob
      const lmax = THIGH + SHIN - 0.012;
      let hip = REST_HIP - 0.018 - Math.max(0, P.crouch) - run * 0.05;
      const fz = [0, 0],
        fl = [0, 0],
        fp = [0, 0];
      for (let i = 0; i < 2; i++) {
        fz[i] = lerp(idleZ[i], feet[i].z, gw);
        fl[i] = feet[i].lift * gw;
        fp[i] = feet[i].pitch;
        if (s.grounded && (feet[i].planted || gw < 1)) {
          hip = Math.min(hip, Math.sqrt(Math.max(0, lmax * lmax - fz[i] * fz[i])) + ANKLE + fl[i]);
        }
      }
      hip += Math.max(0, -P.crouch); // hop
      // a springier or heavier gait: some people dip further between steps
      if (st.bounce > 1) hip -= (st.bounce - 1) * 0.025 * (0.5 + 0.5 * Math.cos(this.phase * Math.PI * 4)) * gw;
      // limping: the body sags onto the good leg while the hurt (right) one is down
      if (limp > 0 && feet[0].planted) hip -= limp * 0.045 * gw;
      // flight phase: both feet off the ground, the body floats up between strides
      const fl1 = Math.max(0, ((this.phase % 0.5) - duty) / (0.5 - duty));
      if (duty < 0.5) hip += run * 0.07 * Math.sin(Math.PI * Math.min(1, fl1));
      this.hipY = lerp(this.hipY, hip, damp(s.land ? 30 : 22, dt));
      body.position.set(sway, this.hipY, 0);
      const lean =
        clamp(-this.turn * sp * 0.025, -0.22, 0.22) + (limp > 0 ? limp * gw * (feet[0].planted ? 0.07 : -0.02) : 0);
      body.rotation.set(0, 0, lean);

      const legs = [
        [r.legR, r.kneeR, r.footR],
        [r.legL, r.kneeL, r.footL],
      ] as const;
      for (let i = 0; i < 2; i++) {
        const [leg, knee, foot] = legs[i];
        if (!s.grounded) {
          // tucked jump pose
          const air = i === 0 ? [0.2, -0.55] : [-0.22, -0.68];
          this.legIK(leg, knee, foot, air[0], air[1], 0.3);
        } else {
          // compensate for the pelvis twist so feet stay pointing along the path
          this.legIK(leg, knee, foot, fz[i], -this.hipY + ANKLE + fl[i], fp[i]);
          leg.rotation.y = -P.hy * 0.8;
        }
      }
    }

    // swimming: the body lies forward in the water, breaststroke arms and a frog kick (or treading on the spot)
    const swimW = s.dead === undefined && s.roll === undefined ? (s.swim ?? 0) : 0;
    if (swimW > 0) this.swimPose(swimW, s.stroke ?? 0, s.swimMove ?? 0, dt);

    // riding: blend the legs into the seat (the root sits on the saddle)
    const seat = s.dead === undefined && s.roll === undefined ? (s.seated ?? 0) : 0;
    if (seat > 0) {
      body.position.set(body.position.x * (1 - seat), lerp(body.position.y, SEAT.hip, seat), 0);
      body.rotation.set(0, 0, body.rotation.z * (1 - seat));
      r.hips.rotation.set(0, r.hips.rotation.y * (1 - seat), r.hips.rotation.z * (1 - seat));
      const legs = [
        [r.legR, r.kneeR, r.footR, -1],
        [r.legL, r.kneeL, r.footL, 1],
      ] as const;
      for (const [leg, knee, foot, sd] of legs) {
        leg.rotation.set(
          lerp(leg.rotation.x, SEAT.thigh, seat),
          leg.rotation.y * (1 - seat),
          lerp(leg.rotation.z, sd * SEAT.spread, seat),
        );
        knee.rotation.x = lerp(knee.rotation.x, SEAT.knee, seat);
        foot.rotation.x = lerp(foot.rotation.x, SEAT.foot, seat);
      }
    }
    r.kneeR.rotation.z = SEAT.shinIn * seat;
    r.kneeL.rotation.z = -SEAT.shinIn * seat;
    // sitting on a bench: pelvis on the seat, thighs forward, shins down, feet flat (and swinging a little)
    if (sitK > 0) {
      const hipLocal = ((s.sitY ?? 0.56) + 0.1) / this.scale;
      body.position.set(body.position.x * (1 - sitK), lerp(body.position.y, hipLocal, sitK), 0);
      body.rotation.set(0, 0, body.rotation.z * (1 - sitK));
      r.hips.rotation.set(0, r.hips.rotation.y * (1 - sitK), r.hips.rotation.z * (1 - sitK));
      // shorter folk (children) dangle their feet; adults plant them
      const reach = hipLocal - ANKLE - 0.01 - THIGH * Math.cos(1.25);
      const shin = Math.acos(clamp(reach / SHIN, -1, 1)); // shin angle from vertical needed to reach the ground
      const legs = [
        [r.legR, r.kneeR, r.footR, -1],
        [r.legL, r.kneeL, r.footL, 1],
      ] as const;
      for (const [leg, knee, foot, sd] of legs) {
        const dangle = reach > SHIN ? Math.sin(this.t * 2.2 + sd) * 0.25 : 0;
        const shinA = (reach > SHIN ? 0.05 : -shin * 0.6) + dangle; // feet tuck back under when the seat is low
        leg.rotation.set(
          lerp(leg.rotation.x, -1.25, sitK),
          leg.rotation.y * (1 - sitK),
          lerp(leg.rotation.z, sd * 0.08, sitK),
        );
        knee.rotation.x = lerp(knee.rotation.x, 1.25 + shinA, sitK);
        foot.rotation.x = lerp(foot.rotation.x, -shinA, sitK);
      }
    }

    // --- Secondary motion: cape and plume on springs, pushed by speed, starts and stops, turns and the wind ---
    const now = performance.now() * 0.001;
    const gust = windGust(now);
    const yaw = this.root.rotation.y,
      sy = Math.sin(yaw),
      cy = Math.cos(yaw);
    const windFwd = (wind.x * sy + wind.z * cy) * gust; // wind along the facing (+ blows at the back)
    const windSide = (wind.x * cy - wind.z * sy) * gust; // toward the model's +X (left)
    const moveAmt = Math.min(1, sp / 5);
    if (this.cape) {
      const c = this.cape;
      const flutter = Math.sin(this.t * 9) * 0.05 * (0.3 + moveAmt) + Math.sin(this.t * 13.7 + 1) * 0.035 * gust;
      const want =
        0.08 +
        moveAmt * 0.35 +
        run * 0.35 +
        flutter +
        (s.grounded ? 0 : 0.6 - 0.75 * (s.swim ?? 0)) -
        Math.min(0, P.tp) * 0.5 +
        seat * 0.45 +
        clamp(this.acc * 0.018, -0.15, 0.3) +
        Math.max(0, -windFwd) * 0.22 -
        Math.max(0, windFwd) * 0.05;
      this.capeV += ((want - c.rotation.x) * 70 - this.capeV * 8) * dt;
      c.rotation.x = clamp(c.rotation.x + this.capeV * dt, -0.05, 1.5);
      const zWant = clamp(this.turn * sp * 0.02 + windSide * 0.12, -0.35, 0.35);
      this.capeZV += ((zWant - this.capeZ) * 50 - this.capeZV * 6) * dt;
      this.capeZ += this.capeZV * dt;
      c.rotation.z = this.capeZ;
    }
    if (this.look.plume !== undefined) {
      // crest: trails back with speed, bobs with the stride, leans out on turns and in the wind
      const want = -moveAmt * 0.18 - run * 0.12 - clamp(this.acc * 0.012, -0.12, 0.2) + windFwd * 0.06;
      this.plumeXV += ((want - this.plumeX) * 120 - this.plumeXV * 7 + clamp(hipVel, -3, 3) * 4) * dt;
      this.plumeX = clamp(this.plumeX + this.plumeXV * dt, -0.45, 0.25);
      const zWant = clamp(this.turn * sp * 0.012 - windSide * 0.05, -0.25, 0.25);
      this.plumeZV += ((zWant - this.plumeZ) * 110 - this.plumeZV * 7) * dt;
      this.plumeZ += this.plumeZV * dt;
      r.plume.rotation.set(this.plumeX + Math.sin(this.t * 11) * 0.012 * gust, 0, this.plumeZ);
    }

    // foot plants (bones are posed now, so the owner can read the foot's world position)
    if (this.stepHook) {
      if (this.stepW[0]) this.stepHook(0, this.stepW[0]);
      if (this.stepW[1]) this.stepHook(1, this.stepW[1]);
    }
  }
}
