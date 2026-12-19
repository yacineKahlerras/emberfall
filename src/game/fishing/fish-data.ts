// The fish table: every species, which water it lives in, how common, how big, how much it is worth and how hard it fights.

export type WaterKind = 'lake' | 'marsh';
export type Rarity = 'Common' | 'Uncommon' | 'Rare' | 'Legendary';

export interface Fish {
  name: string;
  rarity: Rarity;
  waters: WaterKind[];
  weight: number;
  size: [number, number]; // cm
  value: number; // gold for an average-sized fish
  color: number;
  strength: number; // 0..1: how hard it fights
}

export const FISH: Fish[] = [
  {
    name: 'Mirror Perch',
    rarity: 'Common',
    waters: ['lake'],
    weight: 36,
    size: [16, 32],
    value: 4,
    color: 0x8f9a52,
    strength: 0.25,
  },
  {
    name: 'Silver Roach',
    rarity: 'Common',
    waters: ['lake', 'marsh'],
    weight: 30,
    size: [14, 28],
    value: 3,
    color: 0xb9c5cc,
    strength: 0.2,
  },
  {
    name: 'Brook Trout',
    rarity: 'Uncommon',
    waters: ['lake'],
    weight: 15,
    size: [28, 55],
    value: 10,
    color: 0x8a8460,
    strength: 0.5,
  },
  {
    name: 'Golden Carp',
    rarity: 'Uncommon',
    waters: ['lake'],
    weight: 12,
    size: [35, 70],
    value: 13,
    color: 0xd9a23a,
    strength: 0.45,
  },
  {
    name: 'Fen Eel',
    rarity: 'Uncommon',
    waters: ['marsh'],
    weight: 26,
    size: [50, 110],
    value: 14,
    color: 0x4a4a32,
    strength: 0.55,
  },
  {
    name: 'Murkwhisker Catfish',
    rarity: 'Rare',
    waters: ['marsh'],
    weight: 9,
    size: [60, 120],
    value: 30,
    color: 0x5a5546,
    strength: 0.75,
  },
  {
    name: 'Mirrormere Pike',
    rarity: 'Legendary',
    waters: ['lake'],
    weight: 2.2,
    size: [110, 150],
    value: 120,
    color: 0x6e8452,
    strength: 1,
  },
];
export const RARITY_XP: Record<Rarity, number> = { Common: 12, Uncommon: 30, Rare: 60, Legendary: 160 };
