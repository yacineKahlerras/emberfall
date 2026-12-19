import * as THREE from 'three';

/**
 * Morning ground fog: a height-based term added to three's own fog, for every built-in material
 * (and any onBeforeCompile material built on one). The fog is densest at `base` and thins out
 * exponentially with height, so it pools in the valleys, over the lake and in the fen while the hill tops
 * stand clear. The density is integrated analytically along the view ray (camera inside the fog works),
 * broken into slow drifting patches by a little value noise.
 *
 * Costs nothing while off: the whole term sits behind a uniform branch (uGFog.x == 0).
 * The uniforms are plain objects shared by reference through ShaderLib (three keeps plain-object values
 * by reference when it clones uniforms), so no material needs touching. Hand-written ShaderMaterials that
 * merge UniformsLib.fog before this module loads just don't get the term (their uniform reads 0).
 */
type Vec4Like = { x: number; y: number; z: number; w: number };
type ColorLike = { r: number; g: number; b: number };
interface GroundFogUniforms {
  fog: Vec4Like;
  col: ColorLike;
  noise: Vec4Like;
}
const globalStore = globalThis as unknown as { __groundFogU?: GroundFogUniforms };
/**
 * fog: x = density at the base (per metre, 0 = off), y = base height, z = 1 / falloff height, w = max opacity
 * col: the fog's colour (linear)
 * noise: xy = drift offset, z = patchiness 0..1
 */
export const groundFogUniforms: GroundFogUniforms = (globalStore.__groundFogU ??= {
  fog: { x: 0, y: -0.5, z: 1 / 3.2, w: 0.94 },
  col: { r: 0.8, g: 0.8, b: 0.8 },
  noise: { x: 0, y: 0, z: 0.6, w: 0 },
});

const GROUND_FOG_VERTEX_PARS = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogWorld;
#endif
`;
const GROUND_FOG_VERTEX = /* glsl */ `
#ifdef USE_FOG
  vFogWorld = transpose( mat3( viewMatrix ) ) * mvPosition.xyz + cameraPosition;
#endif
`;
const GROUND_FOG_FRAGMENT_PARS = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogWorld;
  uniform vec4 uGFog;
  uniform vec3 uGFogCol;
  uniform vec4 uGFogN;
  float gfHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float gfNoise( vec2 p ) {
    vec2 i = floor( p ), f = fract( p );
    f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( gfHash( i ), gfHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gfHash( i + vec2( 0.0, 1.0 ) ), gfHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
  }
#endif
`;
const GROUND_FOG_FRAGMENT = /* glsl */ `
#ifdef USE_FOG
  if ( uGFog.x > 0.0 ) {
    vec3 gfD = vFogWorld - cameraPosition;
    float gfL = length( gfD );
    // integral of a * exp(-b (y - base)) along the ray from the camera to this fragment
    float gfB = uGFog.z;
    float gfX = gfB * gfD.y;
    float gfF = abs( gfX ) < 1e-3 ? 1.0 - 0.5 * gfX : ( 1.0 - exp( -gfX ) ) / gfX;
    float gfI = uGFog.x * max( gfL - 2.5, 0.0 ) * exp( -gfB * max( cameraPosition.y - uGFog.y, -3.0 ) ) * gfF;
    // drifting patches: thicker banks and thinner gaps, judged where the ray meets the ground
    vec2 gfP = vFogWorld.xz * 0.022 + uGFogN.xy;
    float gfN = gfNoise( gfP ) * 0.65 + gfNoise( gfP * 2.7 + 4.3 ) * 0.35;
    gfI *= mix( 1.0, 0.25 + 1.5 * gfN, uGFogN.z );
    float gfA = min( 1.0 - exp( -gfI ), uGFog.w );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, uGFogCol, gfA );
  }
#endif
`;

{
  const chunks = THREE.ShaderChunk as unknown as Record<string, string>;
  if (!chunks.fog_fragment.includes('uGFog')) {
    chunks.fog_pars_vertex += GROUND_FOG_VERTEX_PARS;
    chunks.fog_vertex += GROUND_FOG_VERTEX;
    chunks.fog_pars_fragment += GROUND_FOG_FRAGMENT_PARS;
    chunks.fog_fragment += GROUND_FOG_FRAGMENT;
  }
  const addGroundFogUniforms = (uniforms: Record<string, { value: unknown }>) => {
    uniforms.uGFog = { value: groundFogUniforms.fog };
    uniforms.uGFogCol = { value: groundFogUniforms.col };
    uniforms.uGFogN = { value: groundFogUniforms.noise };
  };
  for (const shaderId of [
    'basic',
    'lambert',
    'phong',
    'standard',
    'physical',
    'toon',
    'matcap',
    'points',
    'sprite',
    'dashed',
  ] as const) {
    const shaderLibEntry = (THREE.ShaderLib as Record<string, { uniforms: Record<string, { value: unknown }> }>)[
      shaderId
    ];
    if (shaderLibEntry) addGroundFogUniforms(shaderLibEntry.uniforms);
  }
  // hand-written fogged ShaderMaterials created from now on (UniformsUtils.merge keeps the plain objects shared)
  addGroundFogUniforms(THREE.UniformsLib.fog as unknown as Record<string, { value: unknown }>);
}
