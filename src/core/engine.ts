import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Golden-hour sun: low and warm, so shadows are long and everything gets rim light.
const SUN_ELEVATION = 21; // degrees
const SUN_AZIMUTH = 292; // west: side light, never straight into the starting view

export const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 2500);

/**
 * The physical sky can output brightness in the hundreds near the sun, which
 * blows out bloom and makes metal look white. Scale it and cap it.
 */
// ======================================================================
// [atmosphere] sky shader patch: gain/roll-off, twilight + night sky, stars, overcast.
// All these uniforms are driven by src/world/atmosphere.ts (time of day, region mood, rain).
// ======================================================================
function tameSky(s: Sky, gain: number, max: number, stars: boolean) {
  const m = s.material;
  Object.assign(m.uniforms, {
    uSkyGain: { value: gain },
    uSkyMax: { value: max },
    uNight: { value: 0 },
    uNightZen: { value: new THREE.Color(0.006, 0.012, 0.034) },
    uNightHor: { value: new THREE.Color(0.03, 0.045, 0.09) },
    uGlow: { value: new THREE.Color(0, 0, 0) },
    uStars: { value: 0 },
    uOvercast: { value: 0 },
    uOverCol: { value: new THREE.Color(0.5, 0.53, 0.58) },
  });
  m.fragmentShader =
    /* glsl */ `uniform float uSkyGain, uSkyMax, uNight, uStars, uOvercast;
uniform vec3 uNightZen, uNightHor, uGlow, uOverCol;
float starHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
` +
    m.fragmentShader
      .replace(
        '// Clouds',
        // twilight and night are painted under the clouds, so the clouds still cut dark shapes into the stars
        `{
       float up = max(direction.y, 0.0);
       vec3 night = mix(uNightHor, uNightZen, pow(up, 0.55));
       // afterglow: a warm band on the horizon toward the set sun
       vec2 sd = normalize(vSunDirection.xz + 1e-5), dd = normalize(direction.xz + 1e-5);
       float toward = max(dot(sd, dd), 0.0);
       night += uGlow * (0.35 + 0.65 * toward * toward) * exp(-up * 7.0);
       texColor += night * uNight;
       ${
         stars
           ? `if (uStars > 0.001 && direction.y > 0.0) {
         vec3 sp = direction * 210.0;
         vec3 cell = floor(sp);
         float h = starHash(cell);
         if (h > 0.972) {
           vec3 c = cell + 0.25 + 0.5 * vec3(starHash(cell + 7.1), starHash(cell + 3.7), starHash(cell + 1.3));
           float d = length(sp - c);
           float tw = 0.65 + 0.35 * sin(time * (1.3 + 3.0 * h) + h * 400.0);
           float b = smoothstep(0.3, 0.0, d) * (h - 0.972) * 36.0 * tw;
           texColor += vec3(0.75, 0.82, 1.0) * b * uStars * smoothstep(0.0, 0.25, direction.y) * 0.5;
         }
       }`
           : ''
       }
     }
     // Clouds`,
      )
      .replace(
        'gl_FragColor = vec4( texColor, 1.0 );',
        `vec3 skyC = texColor * uSkyGain;
     float skyL = dot(skyC, vec3(0.2126, 0.7152, 0.0722));
     // soft roll-off that keeps the hue: bright sky near the sun stays golden instead of clipping to white
     skyC *= uSkyMax / (uSkyMax + max(skyL - uSkyMax * 0.5, 0.0));
     // overcast (rain, haunted places): pull toward a soft grey that keeps a little of its own gradient
     float skyO = dot(skyC, vec3(0.2126, 0.7152, 0.0722));
     skyC = mix(skyC, uOverCol * (0.75 + 0.6 * skyO), uOvercast * 0.88);
     gl_FragColor = vec4( skyC, 1.0 );`,
      );
  m.needsUpdate = true;
}

// Sky with atmospheric scattering and drifting clouds.
export const sky = new Sky();
sky.scale.setScalar(2000);
/** Where the sun really is (the sky shader and the sun disc). Moves with the time of day (atmosphere.ts). */
export const SKY_SUN_DIR = new THREE.Vector3().setFromSphericalCoords(
  1,
  THREE.MathUtils.degToRad(90 - SUN_ELEVATION),
  THREE.MathUtils.degToRad(SUN_AZIMUTH),
);
/** Where the moon is (the moon disc, and the key light at night). */
export const MOON_DIR = new THREE.Vector3(0, 1, 0);
const sunDir = SKY_SUN_DIR;
export const skyU = sky.material.uniforms;
skyU.turbidity.value = 7;
skyU.rayleigh.value = 2.2;
skyU.mieCoefficient.value = 0.0035;
skyU.mieDirectionalG.value = 0.8;
skyU.sunPosition.value.copy(sunDir);
if (skyU.cloudCoverage) {
  skyU.cloudCoverage.value = 0.45;
  skyU.cloudDensity.value = 0.5;
}
// The built-in sun disc is thousands of times brighter than anything else and
// makes bloom flood the screen. Hide it and draw a controlled sun instead.
if (skyU.showSunDisc) skyU.showSunDisc.value = 0;
tameSky(sky, 0.62, 0.8, true);
scene.add(sky);

// Image-based lighting from the sky: soft, colored ambient light on every surface.
// The environment is re-baked from envSky as the time of day moves (bakeEnvironment, a few ms, throttled).
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
export const envSky = new Sky();
envSky.scale.setScalar(1000);
envSky.material.uniforms.turbidity.value = 7;
envSky.material.uniforms.rayleigh.value = 2.2;
envSky.material.uniforms.mieCoefficient.value = 0.0035;
envSky.material.uniforms.mieDirectionalG.value = 0.8;
envSky.material.uniforms.sunPosition.value.copy(sunDir);
if (envSky.material.uniforms.showSunDisc) envSky.material.uniforms.showSunDisc.value = 0;
tameSky(envSky, 0.7, 1.0, false);
envScene.add(envSky);
let envRT: THREE.WebGLRenderTarget | null = null;
const envCubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
const envCam = new THREE.CubeCamera(0.1, 2000, envCubeRT);
export function bakeEnvironment() {
  if (!envRT) {
    // the first bake (golden hour) exactly as before
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    return;
  }
  // re-bakes: render the sky cube and filter it into the same target (no allocations, no shader changes)
  envCam.update(renderer, envScene);
  pmrem.fromCubemap(envCubeRT.texture, envRT as unknown as THREE.WebGLCubeRenderTarget);
}
bakeEnvironment();
scene.environmentIntensity = 0.55;

scene.fog = new THREE.Fog(0xe2b48c, 90, 360);

export const sun = new THREE.DirectionalLight(0xffc48a, 2.8);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
const S = 45;
Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 260 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
/** Direction toward the key light: the sun by day, the moon at night (written by atmosphere.ts, read live). */
export const SUN_DIR = sunDir.clone();

export const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x6a5238, 0.8);
scene.add(hemi);

const _lx = new THREE.Vector3(),
  _ly = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 1, 0);
/**
 * Keeps the shadow map centered on the player so shadows stay sharp. The center is snapped to the
 * shadow map's texel grid in light space (not world XZ), so edges don't shimmer while walking, and
 * stay put while the light direction drifts slowly with the time of day.
 */
export function followSun(target: THREE.Vector3) {
  const texel = (S * 2) / sun.shadow.mapSize.x;
  // light-space basis, the same one the shadow camera's lookAt builds
  _lx.crossVectors(_up, SUN_DIR).normalize();
  _ly.crossVectors(SUN_DIR, _lx);
  const a = Math.round(target.dot(_lx) / texel) * texel;
  const b = Math.round(target.dot(_ly) / texel) * texel;
  const c = target.dot(SUN_DIR);
  sun.target.position.copy(_lx).multiplyScalar(a).addScaledVector(_ly, b).addScaledVector(SUN_DIR, c);
  sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 140);
}

// ---------- Post-processing ----------
// Only the 3D scene is rendered with MSAA (and a stencil for the player x-ray). Post passes run on plain
// half-float targets: multisampling every fullscreen pass cost ~18 ms of GPU time per frame.
const sceneRT = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  samples: 4,
  stencilBuffer: true,
});
const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  type: THREE.HalfFloatType,
  depthBuffer: false,
});
export const composer = new EffectComposer(renderer, rt);

/**
 * Renders the scene into the MSAA target, then resolves it into the composer's buffer through a guard
 * shader: one NaN/Inf pixel (a light touching a surface, a degenerate normal) would otherwise be smeared
 * by the bloom blur into big black blocks. Bad pixels are replaced and extreme HDR values capped.
 */
class ScenePass extends Pass {
  private quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader:
        'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
      uniform sampler2D tDiffuse; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv);
        // test the exponent bits directly: D3D compilers optimise isnan()/isinf() away
        uvec3 e = floatBitsToUint(c.rgb) & uvec3(0x7f800000u);
        bool bad = any(equal(e, uvec3(0x7f800000u)));
        gl_FragColor = bad ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(min(c.rgb, vec3(64.0)), c.a);
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  render(r: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    r.setRenderTarget(sceneRT);
    r.clear();
    r.render(scene, camera);
    (this.quad.material as THREE.ShaderMaterial).uniforms.tDiffuse.value = sceneRT.texture;
    r.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(r);
  }
  setSize(w: number, h: number) {
    sceneRT.setSize(w, h);
  }
}
composer.addPass(new ScenePass());

/**
 * Sun shafts: screen-space light scattering (GPU Gems 3, ch. 13). Bright pixels are smeared radially
 * from the sun's screen position at half resolution, so trunks, roofs and the knight cut dark rays
 * through the glow. Fades out when the sun is off screen or behind the camera.
 */
class SunShaftPass extends Pass {
  private half = new THREE.WebGLRenderTarget(Math.ceil(window.innerWidth / 2), Math.ceil(window.innerHeight / 2), {
    type: THREE.HalfFloatType,
    depthBuffer: false,
  });
  private blur = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
      void main() {
        const int N = 40;
        vec2 delta = (vUv - uSun) * (0.92 / float(N));
        vec2 uv = vUv;
        float decay = 1.0;
        vec3 acc = vec3(0.0);
        for (int i = 0; i < N; i++) {
          uv -= delta;
          vec3 c = texture2D(tDiffuse, uv).rgb;
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          // only the brightest, sky-like pixels emit; a soft disc around the sun emits most
          vec2 d = (uv - uSun) * vec2(uAspect, 1.0);
          float near = exp(-dot(d, d) * 5.0);
          acc += c * smoothstep(0.5, 1.25, l) * (0.12 + near * 1.4) * decay;
          decay *= 0.955;
        }
        gl_FragColor = vec4(acc / float(N), 1.0);
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  private comp = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tShafts: { value: null },
        uStrength: { value: 0 },
        uColor: { value: new THREE.Color(1.0, 0.86, 0.62) },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse, tShafts; uniform float uStrength; uniform vec3 uColor; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        vec3 s = texture2D(tShafts, vUv).rgb;
        gl_FragColor = vec4(c + s * uColor * uStrength, 1.0);
      }`,
      depthTest: false,
      depthWrite: false,
    }),
  );
  strength = 0.75;
  /** Tint of the rays: warm sun, cool moon, grey mist (atmosphere.ts). */
  get color(): THREE.Color {
    return (this.comp.material as THREE.ShaderMaterial).uniforms.uColor.value;
  }
  private v = new THREE.Vector3();
  private fwd = new THREE.Vector3();
  render(r: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    // where is the sun on screen, and how much is it in view?
    this.v.copy(camera.position).addScaledVector(SUN_DIR, 1000).project(camera);
    const facing = this.fwd.set(0, 0, -1).applyQuaternion(camera.quaternion).dot(SUN_DIR);
    const sx = this.v.x * 0.5 + 0.5,
      sy = this.v.y * 0.5 + 0.5;
    const off = Math.max(0, Math.abs(this.v.x) - 1, Math.abs(this.v.y) - 1);
    const k =
      this.strength * THREE.MathUtils.smoothstep(facing, 0.05, 0.45) * (1 - THREE.MathUtils.smoothstep(off, 0, 0.8));
    const bm = this.blur.material as THREE.ShaderMaterial,
      cm = this.comp.material as THREE.ShaderMaterial;
    if (k > 0.002) {
      bm.uniforms.tDiffuse.value = readBuffer.texture;
      bm.uniforms.uSun.value.set(sx, sy);
      bm.uniforms.uAspect.value = camera.aspect;
      r.setRenderTarget(this.half);
      this.blur.render(r);
    }
    cm.uniforms.tDiffuse.value = readBuffer.texture;
    cm.uniforms.tShafts.value = this.half.texture;
    cm.uniforms.uStrength.value = k > 0.002 ? k : 0;
    r.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.comp.render(r);
  }
  setSize(w: number, h: number) {
    this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }
}
export const sunShafts = new SunShaftPass();
composer.addPass(sunShafts);
export const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.38, 0.4, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// Final color grade: warm highlights, cool shadows, a touch of contrast, vignette, and a red pulse when hurt.
export const grade = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.12 },
    uHurt: { value: 0 },
    uSaturation: { value: 1.12 },
    uTime: { value: 0 },
    uTint: { value: new THREE.Color(1, 1, 1) }, // [atmosphere] night / mood colour balance
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette, uHurt, uSaturation, uTime;
    uniform vec3 uTint;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      // split-tone: cool shadows, warm highlights
      c += mix(vec3(-0.01, 0.0, 0.025), vec3(0.03, 0.012, -0.02), smoothstep(0.2, 0.8, l));
      c = (c - 0.5) * 1.06 + 0.5;
      c *= uTint;
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d) * (1.0 + uVignette));
      c *= mix(1.0, v, 0.45);
      float edge = smoothstep(0.25, 0.75, length(d));
      c = mix(c, vec3(0.6, 0.02, 0.02), edge * uHurt * 0.75);
      // subtle film grain
      float n = fract(sin(dot(vUv * (uTime + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * 0.018;
      gl_FragColor = vec4(c, 1.0);
    }`,
});
composer.addPass(grade);

addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

/** Soft round sprite texture, shared by fireflies, motes and markers. */
export function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export const glowTexture = makeGlowTexture();

// Our own sun: a small, crisp disc (about the real sun's apparent size, a bit larger
// for readability) with a faint warm corona. Small area = small bloom, so
// looking toward it no longer washes out the screen.
function sunTexture(core: number, soft: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(core, 'rgba(255,255,255,1)');
  grd.addColorStop(Math.min(1, core + soft), 'rgba(255,255,255,0)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const sunDisc = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: sunTexture(0.55, 0.12),
    color: new THREE.Color(2.6, 2.1, 1.5),
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }),
);
sunDisc.scale.setScalar(22);
const sunCorona = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color(0.55, 0.36, 0.2),
    depthWrite: false,
    fog: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    transparent: true,
  }),
);
sunCorona.scale.setScalar(130);
sunDisc.renderOrder = sunCorona.renderOrder = -1;
scene.add(sunCorona, sunDisc);
/** [atmosphere] the sun sprites' materials: atmosphere.ts reddens them at sunset and hides them behind clouds. */
export const sunSprites = { disc: sunDisc.material, corona: sunCorona.material };

// [atmosphere] the moon: a pale, softly mottled disc with a faint cool halo (hidden by day).
function moonTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(64, 64, 52, 0, Math.PI * 2);
  g.fillStyle = '#fff';
  g.fill();
  g.save();
  g.clip();
  // maria: soft grey patches
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 14; i++) {
    const x = 30 + r() * 68,
      y = 30 + r() * 68,
      rad = 6 + r() * 16;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    grd.addColorStop(0, 'rgba(150,158,175,0.55)');
    grd.addColorStop(1, 'rgba(150,158,175,0)');
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // limb darkening
  const limb = g.createRadialGradient(64, 64, 30, 64, 64, 53);
  limb.addColorStop(0, 'rgba(0,0,0,0)');
  limb.addColorStop(1, 'rgba(40,50,70,0.35)');
  g.fillStyle = limb;
  g.fillRect(0, 0, 128, 128);
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const moonDisc = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: moonTexture(),
    color: new THREE.Color(0, 0, 0),
    depthWrite: false,
    fog: false,
    toneMapped: false,
    transparent: true,
  }),
);
moonDisc.scale.setScalar(30);
const moonHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color(0, 0, 0),
    depthWrite: false,
    fog: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    transparent: true,
  }),
);
moonHalo.scale.setScalar(170);
moonDisc.renderOrder = moonHalo.renderOrder = -2;
moonDisc.visible = moonHalo.visible = false;
scene.add(moonHalo, moonDisc);
export const moonSprites = { disc: moonDisc, halo: moonHalo };

export function updateSunSprite() {
  sunDisc.position.copy(camera.position).addScaledVector(sunDir, 900);
  sunCorona.position.copy(sunDisc.position).addScaledVector(sunDir, 10);
  if (moonDisc.visible) {
    moonDisc.position.copy(camera.position).addScaledVector(MOON_DIR, 900);
    moonHalo.position.copy(moonDisc.position).addScaledVector(MOON_DIR, 10);
  }
}

/** Shared clock uniform for wind and other shader animation. */
export const timeUniform = { value: 0 };

/**
 * Glowing point sprites with a capped on-screen size, and a fade when they get
 * close to the camera (otherwise one firefly near the lens fills the screen).
 */
export function glowPointsMaterial(color: THREE.Color, size: number, maxPx = 18) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uSize: { value: size },
      uMax: { value: maxPx },
      uMap: { value: glowTexture },
      uScale: { value: window.innerHeight / 2 },
    },
    vertexShader: /* glsl */ `
      uniform float uSize, uMax, uScale;
      varying float vFade;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float d = -mv.z;
        gl_PointSize = min(uSize * uScale / max(d, 0.001), uMax);
        vFade = smoothstep(1.5, 4.0, d);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform sampler2D uMap;
      varying float vFade;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(uColor * a * vFade, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
