// What a character looks like: colours, clothes, hair, weapon and body type, read when the body is built.

/** A character's look: colours are hex numbers; optional parts are left off when undefined. */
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
