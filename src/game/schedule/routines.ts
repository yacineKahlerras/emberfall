// A villager's daily routine (their role and leave / return times) and what they should be doing at a given hour.
import { daylight } from '../../world/atmosphere';
import { inWindow } from './clock';

// ---------- routines ----------
export type Role = 'home' | 'tavern' | 'fire' | 'sitter' | 'watch' | 'lantern';
export type Plan = 'day' | 'home' | 'tavern' | 'fire' | 'seat' | 'patrol';
export interface Routine {
  role: Role;
  /** carries a lantern after dark */
  lantern: boolean;
  /** index into townDoors() */
  door: number;
  /** index among the tavern / fire group */
  slot: number;
  leave: number;
  back: number;
  fireEnd: number;
}
let routinesMade = 0;
/** A villager's routine. Leave / return times are spread a little per person so the plaza empties gradually. */
export function routine(role: Role, opts: { lantern?: boolean; door?: number; slot?: number } = {}): Routine {
  const stagger = (routinesMade++ * 0.618034) % 1;
  return {
    role,
    lantern: !!opts.lantern,
    door: opts.door ?? -1,
    slot: opts.slot ?? 0,
    leave: role === 'watch' ? 0.744 : 0.746 + stagger * 0.03,
    back: role === 'watch' ? 0.266 : 0.252 + ((stagger * 7.3) % 1) * 0.022,
    fireEnd: 0.792 + stagger * 0.014,
  };
}
export function planFor(r: Routine, t = daylight.time): Plan {
  switch (r.role) {
    case 'home':
      return inWindow(t, r.leave, r.back) ? 'home' : 'day';
    case 'tavern':
      return inWindow(t, r.leave, r.back) ? 'tavern' : 'day';
    case 'fire':
      return inWindow(t, r.leave, r.fireEnd) ? 'fire' : inWindow(t, r.fireEnd, r.back) ? 'home' : 'day';
    case 'sitter':
      return inWindow(t, r.leave, r.back) ? 'seat' : 'day';
    case 'watch':
      return inWindow(t, r.leave, r.back) ? 'patrol' : 'home';
    default:
      return 'day';
  }
}
