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
function tameSky(s: Sky, gain: number, max: number) {
  const m = s.material;
  m.uniforms.uSkyGain = { value: gain };
  m.uniforms.uSkyMax = { value: max };
  m.fragmentShader = 'uniform float uSkyGain;\nuniform float uSkyMax;\n' + m.fragmentShader.replace(
    'gl_FragColor = vec4( texColor, 1.0 );',
    `vec3 skyC = texColor * uSkyGain;
     float skyL = dot(skyC, vec3(0.2126, 0.7152, 0.0722));
     // soft roll-off that keeps the hue: bright sky near the sun stays golden instead of clipping to white
     skyC *= uSkyMax / (uSkyMax + max(skyL - uSkyMax * 0.5, 0.0));
     gl_FragColor = vec4( skyC, 1.0 );`,
  );
  m.needsUpdate = true;
}

// Sky with atmospheric scattering and drifting clouds.
const sky = new Sky();
sky.scale.setScalar(2000);
const sunDir = new THREE.Vector3().setFromSphericalCoords(
  1,
  THREE.MathUtils.degToRad(90 - SUN_ELEVATION),
  THREE.MathUtils.degToRad(SUN_AZIMUTH),
);
const skyU = sky.material.uniforms;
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
tameSky(sky, 0.62, 0.8);
scene.add(sky);

// Image-based lighting from the sky: soft, colored ambient light on every surface.
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new Sky();
  envSky.scale.setScalar(1000);
  envSky.material.uniforms.turbidity.value = 7;
  envSky.material.uniforms.rayleigh.value = 2.2;
  envSky.material.uniforms.mieCoefficient.value = 0.0035;
  envSky.material.uniforms.mieDirectionalG.value = 0.8;
  envSky.material.uniforms.sunPosition.value.copy(sunDir);
  if (envSky.material.uniforms.showSunDisc) envSky.material.uniforms.showSunDisc.value = 0;
  tameSky(envSky, 0.7, 1.0);
  envScene.add(envSky);
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
}

scene.fog = new THREE.Fog(0xe2b48c, 90, 360);

export const sun = new THREE.DirectionalLight(0xffc48a, 2.8);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
const S = 45;
Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 260 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
export const SUN_DIR = sunDir.clone();

const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x6a5238, 0.8);
scene.add(hemi);

/** Keeps the shadow map centered on the player so shadows stay sharp. */
export function followSun(target: THREE.Vector3) {
  // Snap to texel grid to stop shadow edges from shimmering while moving.
  const texel = (S * 2) / 4096;
  const tx = Math.round(target.x / texel) * texel;
  const tz = Math.round(target.z / texel) * texel;
  sun.target.position.set(tx, target.y, tz);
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
const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, depthBuffer: false });
export const composer = new EffectComposer(renderer, rt);

/**
 * Renders the scene into the MSAA target, then resolves it into the composer's buffer through a guard
 * shader: one NaN/Inf pixel (a light touching a surface, a degenerate normal) would otherwise be smeared
 * by the bloom blur into big black blocks. Bad pixels are replaced and extreme HDR values capped.
 */
class ScenePass extends Pass {
  private quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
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
  }));
  render(r: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    r.setRenderTarget(sceneRT);
    r.clear();
    r.render(scene, camera);
    (this.quad.material as THREE.ShaderMaterial).uniforms.tDiffuse.value = sceneRT.texture;
    r.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(r);
  }
  setSize(w: number, h: number) { sceneRT.setSize(w, h); }
}
composer.addPass(new ScenePass());

/**
 * Sun shafts: screen-space light scattering (GPU Gems 3, ch. 13). Bright pixels are smeared radially
 * from the sun's screen position at half resolution, so trunks, roofs and the knight cut dark rays
 * through the glow. Fades out when the sun is off screen or behind the camera.
 */
class SunShaftPass extends Pass {
  private half = new THREE.WebGLRenderTarget(Math.ceil(window.innerWidth / 2), Math.ceil(window.innerHeight / 2), { type: THREE.HalfFloatType, depthBuffer: false });
  private blur = new FullScreenQuad(new THREE.ShaderMaterial({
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
    depthTest: false, depthWrite: false,
  }));
  private comp = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, tShafts: { value: null }, uStrength: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse, tShafts; uniform float uStrength; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        vec3 s = texture2D(tShafts, vUv).rgb;
        gl_FragColor = vec4(c + s * vec3(1.0, 0.86, 0.62) * uStrength, 1.0);
      }`,
    depthTest: false, depthWrite: false,
  }));
  strength = 0.75;
  private v = new THREE.Vector3();
  render(r: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    // where is the sun on screen, and how much is it in view?
    this.v.copy(camera.position).addScaledVector(SUN_DIR, 1000).project(camera);
    const facing = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).dot(SUN_DIR);
    const sx = this.v.x * 0.5 + 0.5, sy = this.v.y * 0.5 + 0.5;
    const off = Math.max(0, Math.abs(this.v.x) - 1, Math.abs(this.v.y) - 1);
    const k = this.strength * THREE.MathUtils.smoothstep(facing, 0.05, 0.45) * (1 - THREE.MathUtils.smoothstep(off, 0, 0.8));
    const bm = this.blur.material as THREE.ShaderMaterial, cm = this.comp.material as THREE.ShaderMaterial;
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
  setSize(w: number, h: number) { this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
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
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette, uHurt, uSaturation, uTime;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      // split-tone: cool shadows, warm highlights
      c += mix(vec3(-0.01, 0.0, 0.025), vec3(0.03, 0.012, -0.02), smoothstep(0.2, 0.8, l));
      c = (c - 0.5) * 1.06 + 0.5;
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
const sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({
  map: sunTexture(0.55, 0.12), color: new THREE.Color(2.6, 2.1, 1.5), depthWrite: false, fog: false, toneMapped: false,
}));
sunDisc.scale.setScalar(22);
const sunCorona = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTexture, color: new THREE.Color(0.55, 0.36, 0.2), depthWrite: false, fog: false, toneMapped: false,
  blending: THREE.AdditiveBlending, transparent: true,
}));
sunCorona.scale.setScalar(130);
sunDisc.renderOrder = sunCorona.renderOrder = -1;
scene.add(sunCorona, sunDisc);
export function updateSunSprite() {
  sunDisc.position.copy(camera.position).addScaledVector(sunDir, 900);
  sunCorona.position.copy(sunDisc.position).addScaledVector(sunDir, 10);
}

/** Shared clock uniform for wind and other shader animation. */
export const timeUniform = { value: 0 };

/**
 * Glowing point sprites with a capped on-screen size, and a fade when they get
 * close to the camera (otherwise one firefly near the lens fills the screen).
 */
export function glowPointsMaterial(color: THREE.Color, size: number, maxPx = 18) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: color }, uSize: { value: size }, uMax: { value: maxPx }, uMap: { value: glowTexture }, uScale: { value: window.innerHeight / 2 } },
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
