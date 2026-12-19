// Ambience types: the biomes the game reports, the finer places the ambience tells apart, and one looping bed.
export type Biome = 'town' | 'field' | 'forest' | 'marsh' | 'haunt' | 'heath';
export type AmbiencePlace = Biome | 'crypt' | 'lake';

export interface BedLayer {
  gain: GainNode;
  filter?: BiquadFilterNode;
  level: number;
}
