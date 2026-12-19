// Sample buffer types and the names of surfaces and materials the recipes know how to sound.
export type Mono = Float32Array;
export interface Stereo {
  l: Float32Array;
  r: Float32Array;
}
export type Surface = 'grass' | 'dirt' | 'stone' | 'wood' | 'water' | 'crypt';
export type Material = 'flesh' | 'bone' | 'metal' | 'slime' | 'wood' | 'shield';
